// AX-EIS 백엔드 API(:4100) 타입 정의 및 호출 클라이언트를 제공한다.

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: { generatedAt: string };
}

export interface ExecSummary {
  report_date: string;
  org_code: string;
  sales_amt: string;
  order_amt: string;
  shipment_amt: string;
  otif_rate: string;
  inventory_amt: string;
  open_issue_cnt: number;
}

export interface ProductionPoint {
  report_date: string;
  plant_code: string;
  production_attainment: string;
  shipment_attainment: string;
  oee: string;
  line_utilization: string;
  delay_order_count: number;
}

export interface QualityPoint {
  report_date: string;
  plant_code: string;
  defect_rate_ppm: number;
  claim_count: number;
  capa_progress: string;
  outgoing_pass_rate: string;
}

export interface ScmSummary {
  report_date: string;
  org_code: string;
  forecast_accuracy: string;
  customer_plan_variance: string;
  order_variance: string;
  mps_variance: string;
  inventory_days: string;
  supply_risk_count: number;
}

export interface RdSummary {
  report_date: string;
  org_code: string;
  project_count: number;
  delayed_project_count: number;
  approval_pending_count: number;
  change_request_count: number;
}

export interface KpiDefinition {
  kpi_id: string;
  kpi_name: string;
  definition?: string | null;
  formula: string;
  unit: string;
  source_system: string;
  agg_cycle: string;
  owner_dept: string;
  warn_threshold: string | number | null;
  danger_threshold: string | number | null;
  threshold_dir: string | null;
  dd_dimensions: string;
  approved_by?: string | null;
}

export interface EisIssue {
  issue_id: number | string;
  title: string;
  module: string;
  priority: 'high' | 'mid' | 'low';
  owner: string | null;
  due_date: string | null;
  status: 'open' | 'doing' | 'done';
  kpi_id: string | null;
  created_by: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface MasterSummary {
  orgs: Array<{ org_code: string; org_name: string; company_code: string }>;
  plants: Array<{ plant_code: string; plant_name: string; company_code: string }>;
  products: Array<{ product_code: string; product_name: string; item_type: string; company_code: string; status: string }>;
  customers: Array<{ customer_code: string; customer_name: string; company_code: string; status: string }>;
}

/** UTC ISO 또는 YYYY-MM-DD 문자열을 KST(Asia/Seoul) YYYY-MM-DD로 변환한다. */
export function formatKstDate(value: string | null | undefined): string {
  if (!value) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return String(value).slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: 'no-store', ...init });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`EIS API ${res.status}: ${text.slice(0, 160)}`);
  }
  const env = (await res.json()) as ApiEnvelope<T>;
  return env.data;
}

export const eisApi = {
  execSummary: (orgUnit = 'ALL') =>
    fetchJson<ExecSummary | null>(`/api/eis/exec/summary?orgUnit=${encodeURIComponent(orgUnit)}`),
  productionSummary: async (plantCode?: string) => {
    const res = await fetchJson<{ trend: ProductionPoint[]; latest: ProductionPoint[] } | ProductionPoint[]>(
      `/api/eis/production/summary${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`,
    );
    return Array.isArray(res) ? res : (res?.trend ?? []);
  },
  qualitySummary: (plantCode?: string) =>
    fetchJson<QualityPoint[]>(`/api/eis/quality/summary${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`),
  scmSummary: (orgUnit = 'ALL') =>
    fetchJson<ScmSummary | null>(`/api/eis/scm/summary?orgUnit=${encodeURIComponent(orgUnit)}`),
  rdSummary: (orgUnit = 'ALL') =>
    fetchJson<RdSummary | null>(`/api/eis/rd/summary?orgUnit=${encodeURIComponent(orgUnit)}`),
  kpiDefinitions: () => fetchJson<KpiDefinition[]>('/api/eis/kpi/definitions'),
  masterSummary: () => fetchJson<MasterSummary>('/api/eis/master/summary'),
  listIssues: (status?: string) =>
    fetchJson<EisIssue[]>(`/api/eis/issues${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  createIssue: (payload: {
    title: string;
    module: string;
    priority: string;
    owner?: string;
    dueDate?: string;
    kpiId?: string;
  }) =>
    fetchJson<EisIssue>('/api/eis/issues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-User-Role': 'pmo' },
      body: JSON.stringify({
        title: payload.title,
        module: payload.module,
        priority: payload.priority,
        owner: payload.owner || undefined,
        due_date: payload.dueDate || undefined,
        kpi_id: payload.kpiId || undefined,
        created_by: 'eis-web',
      }),
    }),
  updateIssueStatus: (id: number | string, status: 'open' | 'doing' | 'done') =>
    fetchJson<EisIssue>(`/api/eis/issues/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-User-Role': 'pmo' },
      body: JSON.stringify({ status }),
    }),
};
