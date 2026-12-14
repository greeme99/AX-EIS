// AX-EIS KPI 요약·월별 추이·구매/영업 관제·보고서 Export 및 도메인 수집 이력 조회 서비스를 제공한다.
import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

@Injectable()
export class KpiService {
  constructor(@Inject('PG') private readonly pg: Pool) {}

  /** SCR-001 경영총괄 (DS-001) */
  async execSummary(orgUnit: string, toDate?: string) {
    const { rows } = await this.pg.query(
      `SELECT report_date, org_code, sales_amt, order_amt, shipment_amt,
              otif_rate, inventory_amt, open_issue_cnt
         FROM fact_exec_kpi
        WHERE org_code = $1 AND report_date <= COALESCE($2::date, CURRENT_DATE)
        ORDER BY report_date DESC LIMIT 1`,
      [orgUnit, toDate ?? null],
    );
    return rows[0] ?? null;
  }

  /** SCR-001/008 경영총괄·영업 월별 추이 */
  async execTrends(orgUnit: string, fromDate?: string, toDate?: string) {
    const { rows } = await this.pg.query(
      `SELECT report_date, org_code, sales_amt, order_amt, shipment_amt,
              otif_rate, inventory_amt, open_issue_cnt
         FROM fact_exec_kpi
        WHERE org_code = $1
          AND report_date BETWEEN COALESCE($2::date, '2026-01-01') AND COALESCE($3::date, CURRENT_DATE)
        ORDER BY report_date ASC`,
      [orgUnit, fromDate ?? null, toDate ?? null],
    );
    return rows;
  }

  /** SCR-007 구매 관제 (DS-007) — 공급사별 최신 스냅샷 + 월별 추이 + 합계 */
  async procurementSummary(supplierCode?: string) {
    const [latestRes, trendRes] = await Promise.all([
      this.pg.query(
        `SELECT DISTINCT ON (f.supplier_code)
                f.report_date, f.supplier_code, s.supplier_name, s.category,
                f.po_count, f.overdue_po_count, f.supplier_otd_rate,
                f.price_variance, f.overdue_po_amt
           FROM fact_purchase_kpi f
           JOIN dim_supplier s ON s.supplier_code = f.supplier_code
          WHERE ($1::text IS NULL OR f.supplier_code = $1)
          ORDER BY f.supplier_code, f.report_date DESC`,
        [supplierCode ?? null],
      ),
      this.pg.query(
        `SELECT f.report_date,
                SUM(f.po_count)::int AS po_count,
                SUM(f.overdue_po_count)::int AS overdue_po_count,
                ROUND(AVG(f.supplier_otd_rate), 2) AS supplier_otd_rate,
                ROUND(AVG(f.price_variance), 2) AS price_variance,
                SUM(f.overdue_po_amt) AS overdue_po_amt
           FROM fact_purchase_kpi f
          WHERE ($1::text IS NULL OR f.supplier_code = $1)
          GROUP BY f.report_date
          ORDER BY f.report_date ASC`,
        [supplierCode ?? null],
      ),
    ]);

    const latest = latestRes.rows;
    const count = Math.max(1, latest.length);
    const totals = {
      total_po_count: latest.reduce((a, r) => a + Number(r.po_count), 0),
      total_overdue_po_count: latest.reduce((a, r) => a + Number(r.overdue_po_count), 0),
      avg_supplier_otd_rate: Number(
        (latest.reduce((a, r) => a + Number(r.supplier_otd_rate), 0) / count).toFixed(2),
      ),
      avg_price_variance: Number(
        (latest.reduce((a, r) => a + Number(r.price_variance), 0) / count).toFixed(2),
      ),
      total_overdue_po_amt: latest.reduce((a, r) => a + Number(r.overdue_po_amt), 0),
    };

    return { latest, trend: trendRes.rows, totals };
  }

  /** SCR-008 영업 관제 (DS-008) — 영업이익률·수주잔량·매출 추이 */
  async salesSummary(orgUnit = 'ALL') {
    const { rows } = await this.pg.query(
      `SELECT report_date, org_code, sales_amt, op_profit_rate, order_backlog_amt, order_amt
         FROM fact_sales_kpi
        WHERE org_code = $1
        ORDER BY report_date ASC`,
      [orgUnit],
    );
    return { latest: rows[rows.length - 1] ?? null, trend: rows };
  }

  /** SCR-003 생산·출하 (DS-003) — 공장 필터 + 월별 추이 */
  async productionSummary(plantCode?: string, fromDate?: string, toDate?: string) {
    const { rows } = await this.pg.query(
      `SELECT report_date, plant_code, production_attainment, shipment_attainment,
              oee, line_utilization, delay_order_count
         FROM fact_production_kpi
        WHERE ($1::text IS NULL OR plant_code = $1)
          AND report_date BETWEEN COALESCE($2::date, '2026-01-01') AND COALESCE($3::date, CURRENT_DATE)
        ORDER BY report_date, plant_code`,
      [plantCode ?? null, fromDate ?? null, toDate ?? null],
    );
    return { trend: rows, latest: rows.slice(-2) };
  }

  /** SCR-002 SCM 종합 (DS-002) */
  async scmSummary(orgUnit: string) {
    const { rows } = await this.pg.query(
      `SELECT * FROM fact_scm_kpi WHERE org_code = $1 ORDER BY report_date DESC LIMIT 1`,
      [orgUnit],
    );
    return rows[0] ?? null;
  }

  /** SCR-002 SCM 월별 추이 */
  async scmTrends(orgUnit: string) {
    const { rows } = await this.pg.query(
      `SELECT * FROM fact_scm_kpi WHERE org_code = $1 ORDER BY report_date ASC`,
      [orgUnit],
    );
    return rows;
  }

  /** SCR-004 품질 (DS-004) — 최신 스냅샷 */
  async qualitySummary(plantCode?: string) {
    const { rows } = await this.pg.query(
      `SELECT DISTINCT ON (plant_code)
              report_date, plant_code, defect_rate_ppm, claim_count, capa_progress, outgoing_pass_rate
         FROM fact_quality_kpi
        WHERE ($1::text IS NULL OR plant_code = $1)
        ORDER BY plant_code, report_date DESC`,
      [plantCode ?? null],
    );
    return rows;
  }

  /** SCR-004 품질 월별 추이 */
  async qualityTrends(plantCode?: string) {
    const { rows } = await this.pg.query(
      `SELECT report_date, plant_code, defect_rate_ppm, claim_count, capa_progress, outgoing_pass_rate
         FROM fact_quality_kpi
        WHERE ($1::text IS NULL OR plant_code = $1)
        ORDER BY report_date ASC, plant_code ASC`,
      [plantCode ?? null],
    );
    return rows;
  }

  /** SCR-005 R&D (DS-005) */
  async rdSummary(orgUnit: string) {
    const { rows } = await this.pg.query(
      `SELECT * FROM fact_rd_kpi WHERE org_code = $1 ORDER BY report_date DESC LIMIT 1`,
      [orgUnit],
    );
    return rows[0] ?? null;
  }

  /** SCR-005 R&D 월별 추이 */
  async rdTrends(orgUnit: string) {
    const { rows } = await this.pg.query(
      `SELECT * FROM fact_rd_kpi WHERE org_code = $1 ORDER BY report_date ASC`,
      [orgUnit],
    );
    return rows;
  }

  /** KPI 기준정보 사전 (04 §3) — 예외 기준값·DD 차원 포함 */
  async kpiDefinitions() {
    const { rows } = await this.pg.query(`SELECT * FROM kpi_definition ORDER BY kpi_id`);
    return rows;
  }

  /** 도메인 집계 파이프라인 최근 수집 이력 */
  async ingestStatus() {
    const { rows } = await this.pg.query(
      `SELECT ingest_id, event_id, source_system, domain, report_date, scope_code, status, created_at
         FROM kpi_ingest_log
        ORDER BY created_at DESC, ingest_id DESC
        LIMIT 20`,
    );
    return rows;
  }

  /** 전사 경영 리포트 JSON/CSV 내보내기 데이터 생성 */
  async exportReportData(orgUnit = 'ALL', plantCode?: string) {
    const [exec, sales, procurement, production, quality, scm, rd, kpis, issuesRes] = await Promise.all([
      this.execSummary(orgUnit),
      this.salesSummary(orgUnit),
      this.procurementSummary(),
      this.productionSummary(plantCode),
      this.qualitySummary(plantCode),
      this.scmSummary(orgUnit),
      this.rdSummary(orgUnit),
      this.kpiDefinitions(),
      this.pg.query(`SELECT issue_id, title, module, priority, owner, due_date, status, kpi_id FROM issue_action ORDER BY issue_id ASC`),
    ]);

    const report = {
      generatedAt: new Date().toISOString(),
      filters: { orgUnit, plantCode: plantCode ?? 'ALL' },
      exec,
      sales: sales.latest,
      procurement: procurement.totals,
      procurementSuppliers: procurement.latest,
      productionLatest: production.latest,
      quality,
      scm,
      rd,
      kpiCount: kpis.length,
      kpis,
      issues: issuesRes.rows,
    };

    const lines: string[] = ['section,code,name,value,unit,date'];
    const addRow = (section: string, code: string, name: string, value: unknown, unit: string, date: unknown) => {
      lines.push([section, code, name, value, unit, date ? String(date).slice(0, 10) : ''].map(csvCell).join(','));
    };

    if (exec) {
      addRow('EXEC', 'KPI-001', '매출', exec.sales_amt, '원', exec.report_date);
      addRow('EXEC', 'KPI-002', '수주금액', exec.order_amt, '원', exec.report_date);
      addRow('EXEC', 'KPI-003', '출하금액', exec.shipment_amt, '원', exec.report_date);
      addRow('EXEC', 'KPI-004', 'OTIF', exec.otif_rate, '%', exec.report_date);
      addRow('EXEC', 'KPI-005', '재고금액', exec.inventory_amt, '원', exec.report_date);
    }
    if (sales.latest) {
      addRow('SALES', 'KPI-028', '영업이익률', sales.latest.op_profit_rate, '%', sales.latest.report_date);
      addRow('SALES', 'KPI-029', '수주잔량', sales.latest.order_backlog_amt, '원', sales.latest.report_date);
    }
    addRow('PROCUREMENT', 'KPI-027', '평균 공급사 납기준수율', procurement.totals.avg_supplier_otd_rate, '%', '');
    addRow('PROCUREMENT', 'PO-OVERDUE', '미납기 PO 합계', procurement.totals.total_overdue_po_count, '건', '');
    for (const sup of procurement.latest) {
      addRow('SUPPLIER', String(sup.supplier_code), String(sup.supplier_name), sup.supplier_otd_rate, '%', sup.report_date);
    }
    for (const p of production.latest) {
      addRow('PRODUCTION', `${p.plant_code}-KPI-007`, `${p.plant_code} 생산달성률`, p.production_attainment, '%', p.report_date);
      addRow('PRODUCTION', `${p.plant_code}-KPI-018`, `${p.plant_code} OEE`, p.oee, '%', p.report_date);
    }
    for (const q of quality) {
      addRow('QUALITY', `${q.plant_code}-KPI-008`, `${q.plant_code} 불량률`, q.defect_rate_ppm, 'PPM', q.report_date);
    }
    if (scm) {
      addRow('SCM', 'KPI-006', '수요예측 정확도', scm.forecast_accuracy, '%', scm.report_date);
      addRow('SCM', 'KPI-015', '재고일수', scm.inventory_days, '일', scm.report_date);
    }
    if (rd) {
      addRow('RND', 'KPI-023', '진행 과제 수', rd.project_count, '건', rd.report_date);
      addRow('RND', 'KPI-024', '지연 과제 수', rd.delayed_project_count, '건', rd.report_date);
    }
    for (const k of kpis) {
      addRow('KPI_DEF', String(k.kpi_id), String(k.kpi_name), `${k.warn_threshold ?? '-'}/${k.danger_threshold ?? '-'}`, String(k.unit ?? ''), '');
    }
    for (const it of issuesRes.rows) {
      addRow('ISSUE', `ISS-${it.issue_id}`, String(it.title), `${it.status} (${it.priority})`, String(it.module), it.due_date);
    }

    return { report, csv: `\uFEFF${lines.join('\n')}\n` };
  }
}
