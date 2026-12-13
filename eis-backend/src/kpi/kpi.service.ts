// AX-EIS KPI 요약·월별 추이·기준정보 및 도메인 수집 이력 조회 서비스를 제공한다.
import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';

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
}
