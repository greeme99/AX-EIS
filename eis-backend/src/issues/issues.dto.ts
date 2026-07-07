/** 이슈/액션 DTO — issue_action 테이블 (DS-006) 대응 */
export class CreateIssueDto {
  title!: string;
  module!: string;          // 경영총괄/SCM/생산·출하/품질/R&D/영업/구매
  priority?: 'high' | 'mid' | 'low';
  owner?: string;
  due_date?: string;        // YYYY-MM-DD
  kpi_id?: string;          // drill-down 출처 KPI (예: KPI-020)
  created_by?: string;
}

export class UpdateIssueDto {
  title?: string;
  priority?: 'high' | 'mid' | 'low';
  owner?: string;
  due_date?: string;
  status?: 'open' | 'doing' | 'done';  // DF-05: 종결 또는 재오픈
}
