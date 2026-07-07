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

  /** SCR-004 품질 (DS-004) */
  async qualitySummary(plantCode?: string) {
    const { rows } = await this.pg.query(
      `SELECT * FROM fact_quality_kpi
        WHERE ($1::text IS NULL OR plant_code = $1)
        ORDER BY report_date DESC, plant_code LIMIT 10`,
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

  /** KPI 기준정보 사전 (04 §3) — 예외 기준값·DD 차원 포함 */
  async kpiDefinitions() {
    const { rows } = await this.pg.query(`SELECT * FROM kpi_definition ORDER BY kpi_id`);
    return rows;
  }
}
