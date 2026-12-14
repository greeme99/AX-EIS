// AX-EIS 백엔드 API(:4100) 타입 정의, 인증 헤더 주입 및 호출 클라이언트를 제공한다.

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

export interface IngestLogRow {
  ingest_id: string | number;
  event_id: string | null;
  source_system: string;
  domain: string;
  report_date: string;
  scope_code: string;
  status: string;
  created_at: string;
}

export interface SourceHealthRow {
  system: string;
  url: string;
  status: string;
}

export interface PurchaseSupplierRow {
  report_date: string;
  supplier_code: string;
  supplier_name: string;
  category: string;
  po_count: number;
  overdue_po_count: number;
  supplier_otd_rate: string;
  price_variance: string;
  overdue_po_amt: string;
}

export interface PurchaseTrendPoint {
  report_date: string;
  po_count: number;
  overdue_po_count: number;
  supplier_otd_rate: string;
  price_variance: string;
  overdue_po_amt: string;
}

export interface ProcurementSummaryResponse {
  latest: PurchaseSupplierRow[];
  trend: PurchaseTrendPoint[];
  totals: {
    total_po_count: number;
    total_overdue_po_count: number;
    avg_supplier_otd_rate: number;
    avg_price_variance: number;
    total_overdue_po_amt: number;
  };
}

export interface SalesPoint {
  report_date: string;
  org_code: string;
  sales_amt: string;
  op_profit_rate: string;
  order_backlog_amt: string;
  order_amt: string;
}

export interface SalesSummaryResponse {
  latest: SalesPoint | null;
  trend: SalesPoint[];
}

export interface AuthMeResponse {
  authenticated: boolean;
  source: 'jwt' | 'dev-header' | 'anonymous';
  username: string;
  role: string;
  roles: string[];
  canWriteIssues: boolean;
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

let authHeadersState: { accessToken?: string | null; devRole?: string } = { devRole: 'pmo' };

/** API 호출에 사용할 인증 헤더(Bearer JWT 우선, 미로그인 시 개발용 X-User-Role)를 설정한다. */
export function setEisAuthHeaders(next: { accessToken?: string | null; devRole?: string }): void {
  authHeadersState = { ...next };
}

function buildAuthHeaders(extra?: HeadersInit): Record<string, string> {
  const merged: Record<string, string> = {};
  if (extra instanceof Headers) {
    extra.forEach((v, k) => {
      merged[k] = v;
    });
  } else if (Array.isArray(extra)) {
    for (const [k, v] of extra) merged[k] = v;
  } else if (extra) {
    Object.assign(merged, extra);
  }
  if (authHeadersState.accessToken) {
    merged.Authorization = `Bearer ${authHeadersState.accessToken}`;
  } else if (authHeadersState.devRole) {
    merged['X-User-Role'] = authHeadersState.devRole;
  }
  return merged;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = buildAuthHeaders(init?.headers);
  const res = await fetch(path, { cache: 'no-store', ...init, headers });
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
  execTrends: (orgUnit = 'ALL') =>
    fetchJson<ExecSummary[]>(`/api/eis/exec/trends?orgUnit=${encodeURIComponent(orgUnit)}`),
  productionSummary: async (plantCode?: string) => {
    const res = await fetchJson<{ trend: ProductionPoint[]; latest: ProductionPoint[] } | ProductionPoint[]>(
      `/api/eis/production/summary${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`,
    );
    return Array.isArray(res) ? res : (res?.trend ?? []);
  },
  qualitySummary: (plantCode?: string) =>
    fetchJson<QualityPoint[]>(`/api/eis/quality/summary${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`),
  qualityTrends: (plantCode?: string) =>
    fetchJson<QualityPoint[]>(`/api/eis/quality/trends${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`),
  scmSummary: (orgUnit = 'ALL') =>
    fetchJson<ScmSummary | null>(`/api/eis/scm/summary?orgUnit=${encodeURIComponent(orgUnit)}`),
  scmTrends: (orgUnit = 'ALL') =>
    fetchJson<ScmSummary[]>(`/api/eis/scm/trends?orgUnit=${encodeURIComponent(orgUnit)}`),
  rdSummary: (orgUnit = 'ALL') =>
    fetchJson<RdSummary | null>(`/api/eis/rd/summary?orgUnit=${encodeURIComponent(orgUnit)}`),
  rdTrends: (orgUnit = 'ALL') =>
    fetchJson<RdSummary[]>(`/api/eis/rd/trends?orgUnit=${encodeURIComponent(orgUnit)}`),
  kpiDefinitions: () => fetchJson<KpiDefinition[]>('/api/eis/kpi/definitions'),
  masterSummary: () => fetchJson<MasterSummary>('/api/eis/master/summary'),
  procurementSummary: (supplierCode?: string) =>
    fetchJson<ProcurementSummaryResponse>(
      `/api/eis/procurement/summary${supplierCode ? `?supplierCode=${encodeURIComponent(supplierCode)}` : ''}`,
    ),
  salesSummary: (orgUnit = 'ALL') =>
    fetchJson<SalesSummaryResponse>(`/api/eis/sales/summary?orgUnit=${encodeURIComponent(orgUnit)}`),
  ingestStatus: () => fetchJson<IngestLogRow[]>('/api/eis/ingest/status'),
  sourcesHealth: () => fetchJson<SourceHealthRow[]>('/api/eis/internal/kpi/sources-health'),
  authMe: () => fetchJson<AuthMeResponse>('/api/eis/auth/me'),
  reportExportUrl: (format: 'csv' | 'json', orgUnit = 'ALL', plantCode?: string) => {
    const params = new URLSearchParams({ format, orgUnit });
    if (plantCode) params.set('plantCode', plantCode);
    return `/api/eis/reports/export?${params.toString()}`;
  },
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
      headers: { 'Content-Type': 'application/json' },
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),
  updateIssue: (
    id: number | string,
    payload: {
      title?: string;
      priority?: 'high' | 'mid' | 'low';
      owner?: string;
      due_date?: string;
      status?: 'open' | 'doing' | 'done';
    },
  ) =>
    fetchJson<EisIssue>(`/api/eis/issues/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
