// AX-EIS 운영 관제 5개 영역(영업/매출 · SCM 종합 · 생산·출하 · 품질 QMS · R&D/기술) 뷰 컴포넌트를 제공한다.
'use client';

import type {
  ExecSummary,
  KpiDefinition,
  MasterSummary,
  ProcurementSummaryResponse,
  ProductionPoint,
  QualityPoint,
  RdSummary,
  SalesSummaryResponse,
  ScmSummary,
} from '@/lib/eis-api';
import { formatKstDate } from '@/lib/eis-api';
import { evaluateKpiStatus, severityStyle } from '@/lib/kpi-thresholds';
import { TREND_MONTHS } from '@/lib/eis-domain-data';
import {
  DonutChart,
  KpiGauge,
  ParetoChart,
  StackedBarChart,
  TrendBarLineChart,
} from '../charts/EisCharts';

interface IssueTrigger {
  module: string;
  title: string;
  kpiId?: string;
  priority: 'high' | 'mid' | 'low';
}

function MetricCard({
  kpiId,
  title,
  numVal,
  display,
  sub,
  defs,
  onClick,
}: {
  kpiId: string;
  title: string;
  numVal: number;
  display: string;
  sub: string;
  defs: KpiDefinition[];
  onClick?: () => void;
}) {
  const ev = evaluateKpiStatus(kpiId, numVal, defs);
  const st = severityStyle(ev.severity);
  return (
    <div
      onClick={onClick}
      className={`rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] ${st.border} ${
        onClick ? 'cursor-pointer hover:border-[#4f8ef7]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--ax-muted)]">{title}</span>
        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${st.pillBg} ${st.pillText}`}>
          {ev.badgeLabel}
        </span>
      </div>
      <div className="text-2xl font-extrabold mt-1.5" style={{ color: st.accent }}>{display}</div>
      <div className="text-[11px] text-[var(--ax-muted)] mt-1">{sub}</div>
    </div>
  );
}

/* ── 1. 영업 / 매출 관제 (SCR-008) ── */
export function SalesView({
  execData,
  execTrends,
  salesData,
  scmTrends,
  master,
  defs,
  canWriteIssues = true,
  onOpenDrilldown,
  onOpenIssueModal,
}: {
  execData: ExecSummary | null;
  execTrends: ExecSummary[];
  salesData: SalesSummaryResponse | null;
  scmTrends: ScmSummary[];
  master: MasterSummary | null;
  defs: KpiDefinition[];
  canWriteIssues?: boolean;
  onOpenDrilldown: (key: string) => void;
  onOpenIssueModal: (d: IssueTrigger) => void;
}) {
  const salesEok = Number(salesData?.latest?.sales_amt ?? execData?.sales_amt ?? 19_400_000_000) / 1e8;
  const orderEok = Number(salesData?.latest?.order_amt ?? execData?.order_amt ?? 22_800_000_000) / 1e8;
  const backlogEok = Math.round(Number(salesData?.latest?.order_backlog_amt ?? 24_700_000_000) / 1e8);
  const opProfitRate = Number(salesData?.latest?.op_profit_rate ?? 8.7);
  const salesLabels = salesData?.trend?.length
    ? salesData.trend.map((s) => `${formatKstDate(s.report_date).slice(5, 7)}월`)
    : execTrends.length
    ? execTrends.map((e) => `${formatKstDate(e.report_date).slice(5, 7)}월`)
    : [...TREND_MONTHS];
  const orderVarianceSeries = scmTrends.length
    ? scmTrends.map((s) => Number(s.order_variance))
    : [8.2, 6.4, 11.5, 5.1, 14.3, 15.0];
  const backlogTrendSeries = salesData?.trend?.length
    ? salesData.trend.map((s) => Math.round(Number(s.order_backlog_amt) / 1e8))
    : [210, 215, 222, 228, 239, backlogEok];
  const customers = master?.customers ?? [];
  const custRows = [
    { name: customers[0]?.customer_name ?? '한빛전자', channel: 'OEM', order: 68.0, ship: 57.8, rate: 85.0, gap: -15.0, sev: 'warn' as const },
    { name: customers[1]?.customer_name ?? '세진테크', channel: 'B2B', order: 42.5, ship: 41.9, rate: 98.6, gap: 1.4, sev: 'normal' as const },
    { name: customers[2]?.customer_name ?? '넥스트모빌리티', channel: 'ODM', order: 35.0, ship: 34.2, rate: 97.7, gap: 2.3, sev: 'normal' as const },
    { name: customers[3]?.customer_name ?? '코어반도체', channel: 'OEM', order: 28.0, ship: 26.1, rate: 93.2, gap: -6.8, sev: 'warn' as const },
    { name: customers[4]?.customer_name ?? '동방정밀', channel: 'B2B', order: 22.0, ship: 22.5, rate: 102.3, gap: 4.1, sev: 'normal' as const },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">영업 / 매출 관제</h1>
          <p className="text-xs text-[var(--ax-muted)]">수주·매출 실적, 채널 구성 및 고객별 수주/납품 현황 (SCR-008)</p>
        </div>
        <button
          type="button"
          disabled={!canWriteIssues}
          onClick={() => onOpenIssueModal({ module: '영업', title: '영업/수주 편차 및 마진 점검 이슈', kpiId: 'KPI-001', priority: 'mid' })}
          className="px-3 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          + 영업 이슈 등록
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard kpiId="KPI-001" title="당월 확정 매출" numVal={94.2} display={`${salesEok.toFixed(1)}억`} sub="목표 대비 94.2%" defs={defs} onClick={() => onOpenDrilldown('sales')} />
        <MetricCard kpiId="KPI-002" title="신규 수주금액" numVal={102.4} display={`${orderEok.toFixed(1)}억`} sub="당월 유효 수주" defs={defs} onClick={() => onOpenDrilldown('sales')} />
        <MetricCard kpiId="KPI-029" title="수주잔량" numVal={backlogEok} display={`${backlogEok}억`} sub="fact_sales_kpi 실연동" defs={defs} onClick={() => onOpenDrilldown('backlog')} />
        <MetricCard kpiId="KPI-028" title="영업이익률" numVal={opProfitRate} display={`${opProfitRate.toFixed(1)}%`} sub="목표 9.0% · fact_sales_kpi" defs={defs} onClick={() => onOpenDrilldown('profit')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">채널별 매출 구성 (2026년 누계)</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-3">대기업납품 · B2B · OEM · ODM · 기타</p>
          <DonutChart
            centerLabel={`${salesEok.toFixed(0)}억`}
            slices={[
              { label: '대기업납품', value: 48, color: '#4f8ef7' },
              { label: 'B2B/자가', value: 22, color: '#2ecc8a' },
              { label: 'OEM', value: 16, color: '#f0b429' },
              { label: 'ODM', value: 10, color: '#f75555' },
              { label: '기타', value: 4, color: '#8a92b2' },
            ]}
          />
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">수주잔량 월별 추이 (억원)</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">fact_sales_kpi (경고 &lt;200억)</p>
          <TrendBarLineChart
            labels={salesLabels}
            primary={backlogTrendSeries}
            primaryLabel="수주잔량"
            primaryType="bar"
            primaryColor="#2ecc8a"
            warnLine={200}
            dangerLine={160}
            unit="억"
          />
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">수요예측 vs 실제 수주 편차율</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">10% 초과 시 빨간색 경보 (KPI-013)</p>
          <TrendBarLineChart
            labels={salesLabels}
            primary={orderVarianceSeries}
            primaryLabel="수주 편차율"
            primaryType="bar"
            primaryColor="#4f8ef7"
            warnLine={10}
            dangerLine={20}
            highlightAbove={10}
            unit="%"
          />
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-3">고객사별 수주 · 납품 현황 ({master?.customers.length ?? 0}개 MDM 거래처 중 주요)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-2 pr-3">고객사</th>
                <th className="py-2 pr-3">채널</th>
                <th className="py-2 pr-3">수주(억)</th>
                <th className="py-2 pr-3">납품(억)</th>
                <th className="py-2 pr-3">달성률</th>
                <th className="py-2 pr-3">예측 편차</th>
                <th className="py-2 pr-3">상태</th>
                <th className="py-2 text-right">조치</th>
              </tr>
            </thead>
            <tbody>
              {custRows.map((c) => (
                <tr key={c.name} className="border-b border-[var(--ax-border)]/50">
                  <td className="py-2 pr-3 font-bold">{c.name}</td>
                  <td className="py-2 pr-3">{c.channel}</td>
                  <td className="py-2 pr-3">{c.order.toFixed(1)}</td>
                  <td className="py-2 pr-3">{c.ship.toFixed(1)}</td>
                  <td className="py-2 pr-3 font-semibold">{c.rate.toFixed(1)}%</td>
                  <td className={`py-2 pr-3 font-semibold ${c.gap < -5 ? 'text-red-500' : 'text-emerald-500'}`}>
                    {c.gap > 0 ? `+${c.gap}%` : `${c.gap}%`}
                  </td>
                  <td className="py-2 pr-3">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${c.sev === 'warn' ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'}`}>
                      {c.sev === 'warn' ? '주의' : '정상'}
                    </span>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      disabled={!canWriteIssues}
                      onClick={() =>
                        onOpenIssueModal({
                          module: '영업',
                          title: `[영업] ${c.name} 수주 편차(${c.gap}%) 대응`,
                          kpiId: 'KPI-001',
                          priority: c.sev === 'warn' ? 'high' : 'low',
                        })
                      }
                      className="px-2 py-0.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] hover:border-[#1976d2] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      이슈
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ── 2. SCM 종합 관제 (SCR-002) ── */
export function ScmView({
  scmData,
  scmTrends,
  master,
  defs,
  canWriteIssues = true,
  onOpenDrilldown,
  onOpenIssueModal,
}: {
  scmData: ScmSummary | null;
  scmTrends: ScmSummary[];
  master: MasterSummary | null;
  defs: KpiDefinition[];
  canWriteIssues?: boolean;
  onOpenDrilldown: (key: string) => void;
  onOpenIssueModal: (d: IssueTrigger) => void;
}) {
  const scmLabels = scmTrends.length
    ? scmTrends.map((s) => `${formatKstDate(s.report_date).slice(5, 7)}월`)
    : [...TREND_MONTHS];
  const forecastSeries = scmTrends.length
    ? scmTrends.map((s) => Number(s.forecast_accuracy))
    : [84.5, 85.8, 86.4, 88.0, 88.6, 89.2];
  const products = master?.products ?? [];
  const itemRows = [
    { code: products[0]?.product_code ?? 'PRD-E2E-001', name: products[0]?.product_name ?? '스마트 제어모듈 A1', plan: 50000, actual: 48200, due: '2026-12-26', risk: '주의' },
    { code: products[1]?.product_code ?? 'PRD-E2E-002', name: products[1]?.product_name ?? '고효율 전원보드 P2', plan: 30000, actual: 29800, due: '2026-12-28', risk: '정상' },
    { code: products[2]?.product_code ?? 'PRD-E2E-003', name: products[2]?.product_name ?? 'IoT 엣지센서 S3', plan: 20000, actual: 16400, due: '2026-12-22', risk: '지연위험' },
    { code: products[3]?.product_code ?? 'PRD-E2E-004', name: products[3]?.product_name ?? '무선충전 코일모듈', plan: 15000, actual: 15300, due: '2026-12-29', risk: '초과달성' },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">SCM 종합 관제</h1>
          <p className="text-xs text-[var(--ax-muted)]">수요예측 · 계획변동 · 재고일수 · 공급 리스크 통합 현황 (fact_scm_kpi 실연동)</p>
        </div>
        <button
          type="button"
          disabled={!canWriteIssues}
          onClick={() => onOpenIssueModal({ module: 'SCM', title: 'SCM 공급 리스크 및 MPS 재조정 이슈', kpiId: 'KPI-016', priority: 'high' })}
          className="px-3 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          + SCM 이슈 등록
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <MetricCard kpiId="KPI-006" title="수요예측 정확도" numVal={Number(scmData?.forecast_accuracy ?? 89.2)} display={`${Number(scmData?.forecast_accuracy ?? 89.2).toFixed(1)}%`} sub="목표 ≥85%" defs={defs} onClick={() => onOpenDrilldown('delivery')} />
        <MetricCard kpiId="KPI-012" title="고객계획 변동률" numVal={Number(scmData?.customer_plan_variance ?? 7.1)} display={`${Number(scmData?.customer_plan_variance ?? 7.1).toFixed(1)}%`} sub="주의 ≥10%" defs={defs} />
        <MetricCard kpiId="KPI-013" title="주문 변동률" numVal={Number(scmData?.order_variance ?? 5.4)} display={`${Number(scmData?.order_variance ?? 5.4).toFixed(1)}%`} sub="주의 ≥10%" defs={defs} />
        <MetricCard kpiId="KPI-014" title="MPS 변동률" numVal={Number(scmData?.mps_variance ?? 3.8)} display={`${Number(scmData?.mps_variance ?? 3.8).toFixed(1)}%`} sub="주의 ≥5%" defs={defs} />
        <MetricCard kpiId="KPI-015" title="재고일수" numVal={Number(scmData?.inventory_days ?? 39.5)} display={`${Number(scmData?.inventory_days ?? 39.5).toFixed(1)}일`} sub="주의 ≥45일" defs={defs} />
        <MetricCard kpiId="KPI-016" title="공급 리스크" numVal={Number(scmData?.supply_risk_count ?? 2)} display={`${scmData?.supply_risk_count ?? 2}건`} sub="주의 ≥5건" defs={defs} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">수요예측 정확도 추이 (%)</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">fact_scm_kpi 월별 실데이터 (목표 ≥85%)</p>
          <TrendBarLineChart
            labels={scmLabels}
            primary={forecastSeries}
            primaryLabel="수요예측 정확도"
            primaryType="line"
            primaryColor="#2ecc8a"
            warnLine={85}
            dangerLine={75}
            unit="%"
          />
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">재고 구성 추이 (억원)</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">수입부품 · 재공품 · 완제품 스택</p>
          <StackedBarChart
            labels={[...TREND_MONTHS]}
            series={[
              { label: '수입부품', color: '#4f8ef7', data: [38, 41, 35, 37, 40, 42] },
              { label: '재공품', color: '#f0b429', data: [22, 20, 24, 21, 19, 23] },
              { label: '완제품', color: '#2ecc8a', data: [18, 15, 20, 17, 14, 19] },
            ]}
          />
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-3">주요 품목 납기 현황 (MDM 품목 마스터 연계)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-2 pr-3">품목코드</th>
                <th className="py-2 pr-3">품명</th>
                <th className="py-2 pr-3">계획수량</th>
                <th className="py-2 pr-3">실적수량</th>
                <th className="py-2 pr-3">달성률</th>
                <th className="py-2 pr-3">납기일</th>
                <th className="py-2 pr-3">상태</th>
                <th className="py-2 text-right">조치</th>
              </tr>
            </thead>
            <tbody>
              {itemRows.map((it) => {
                const rate = (it.actual / it.plan) * 100;
                const pill =
                  it.risk === '지연위험'
                    ? 'bg-red-500/15 text-red-500'
                    : it.risk === '주의'
                    ? 'bg-amber-500/15 text-amber-500'
                    : 'bg-emerald-500/15 text-emerald-500';
                return (
                  <tr key={it.code} className="border-b border-[var(--ax-border)]/50">
                    <td className="py-2 pr-3 font-mono font-semibold">{it.code}</td>
                    <td className="py-2 pr-3 font-bold">{it.name}</td>
                    <td className="py-2 pr-3">{it.plan.toLocaleString()}</td>
                    <td className="py-2 pr-3">{it.actual.toLocaleString()}</td>
                    <td className="py-2 pr-3 font-semibold">{rate.toFixed(1)}%</td>
                    <td className="py-2 pr-3">{it.due}</td>
                    <td className="py-2 pr-3"><span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${pill}`}>{it.risk}</span></td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        disabled={!canWriteIssues}
                        onClick={() => onOpenIssueModal({ module: 'SCM', title: `[SCM] ${it.name}(${it.code}) 납기 리스크 대응`, kpiId: 'KPI-016', priority: it.risk === '지연위험' ? 'high' : 'mid' })}
                        className="px-2 py-0.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        이슈
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ── 2-1. 구매 관제 (SCR-007) ── */
export function ProcurementView({
  procurementData,
  defs,
  canWriteIssues = true,
  onOpenDrilldown,
  onOpenIssueModal,
}: {
  procurementData: ProcurementSummaryResponse | null;
  defs: KpiDefinition[];
  canWriteIssues?: boolean;
  onOpenDrilldown: (key: string) => void;
  onOpenIssueModal: (d: IssueTrigger) => void;
}) {
  const suppliers = procurementData?.latest ?? [];
  const trend = procurementData?.trend ?? [];
  const totals = procurementData?.totals ?? {
    total_po_count: 218,
    total_overdue_po_count: 13,
    avg_supplier_otd_rate: 94.64,
    avg_price_variance: 1.12,
    total_overdue_po_amt: 760_000_000,
  };

  const labels = trend.length
    ? trend.map((t) => `${formatKstDate(t.report_date).slice(5, 7)}월`)
    : [...TREND_MONTHS];
  const otdSeries = trend.length ? trend.map((t) => Number(t.supplier_otd_rate)) : [93.1, 94.0, 94.8, 95.2, 94.8, 94.6];
  const overdueSeries = trend.length ? trend.map((t) => Number(t.overdue_po_count)) : [15, 13, 11, 10, 12, 13];
  const paretoItems = suppliers.length
    ? suppliers.map((s) => ({
        label: s.supplier_name,
        count: Math.round(Number(s.overdue_po_amt) / 1_000_000),
      }))
    : [
        { label: '한성반도체', count: 420 },
        { label: '코리아MLCC', count: 215 },
        { label: '대원PCB', count: 62 },
        { label: '세광정밀', count: 34 },
        { label: '글로벌커넥터', count: 29 },
      ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">구매 · 공급사 관제</h1>
          <p className="text-xs text-[var(--ax-muted)]">fact_purchase_kpi 실데이터 · 공급사 납기준수율, 미납기 PO 및 단가 변동률 통합 현황 (SCR-007)</p>
        </div>
        <button
          type="button"
          disabled={!canWriteIssues}
          onClick={() => onOpenIssueModal({ module: '구매', title: '공급사 납기 지연 및 대체 소싱 검토', kpiId: 'KPI-027', priority: 'high' })}
          className="px-3 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          + 구매 이슈 등록
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard
          kpiId="KPI-027"
          title="공급사 납기준수율 (OTD)"
          numVal={totals.avg_supplier_otd_rate}
          display={`${totals.avg_supplier_otd_rate.toFixed(1)}%`}
          sub="주의 <95% · 위험 <90%"
          defs={defs}
          onClick={() => onOpenDrilldown('procurement')}
        />
        <MetricCard
          kpiId="KPI-023"
          title="발주 진행 PO 건수"
          numVal={totals.total_po_count}
          display={`${totals.total_po_count}건`}
          sub={`공급사 ${suppliers.length || 5}개사 합계`}
          defs={defs}
          onClick={() => onOpenDrilldown('procurement')}
        />
        <MetricCard
          kpiId="KPI-020"
          title="미납기 PO 건수"
          numVal={totals.total_overdue_po_count}
          display={`${totals.total_overdue_po_count}건`}
          sub={`미납기 금액 ${(totals.total_overdue_po_amt / 1e8).toFixed(2)}억`}
          defs={defs}
          onClick={() => onOpenDrilldown('procurement')}
        />
        <MetricCard
          kpiId="KPI-014"
          title="평균 단가 변동률"
          numVal={Math.abs(totals.avg_price_variance)}
          display={`${totals.avg_price_variance > 0 ? '+' : ''}${totals.avg_price_variance.toFixed(2)}%`}
          sub="원자재 기준 단가 대비"
          defs={defs}
          onClick={() => onOpenDrilldown('procurement')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">공급사 납기준수율 &amp; 미납기 PO 추이</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">좌: 납기준수율(%) · 우: 미납기 PO(건)</p>
          <TrendBarLineChart
            labels={labels}
            primary={otdSeries}
            primaryLabel="공급사 OTD"
            primaryType="line"
            primaryColor="#4f8ef7"
            rightSeries={overdueSeries}
            rightLabel="미납기 PO"
            rightColor="#f75555"
            warnLine={95}
            dangerLine={90}
            unit="%"
          />
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">공급사별 미납기 PO 금액 분포 (백만원)</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">상위 지연 공급사 파레토 집중도</p>
          <ParetoChart items={paretoItems} unit="백만원" />
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold">공급사별 납기 · 단가 리스크 현황 (드릴다운: 공급사→품목→PO)</h2>
          <button
            type="button"
            onClick={() => onOpenDrilldown('procurement')}
            className="text-xs text-[#4f8ef7] font-bold cursor-pointer"
          >
            3단계 드릴다운 열기 →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-2 pr-3">공급사코드</th>
                <th className="py-2 pr-3">공급사명</th>
                <th className="py-2 pr-3">자재군</th>
                <th className="py-2 pr-3">발주 PO</th>
                <th className="py-2 pr-3">미납기 PO</th>
                <th className="py-2 pr-3">미납기 금액</th>
                <th className="py-2 pr-3">납기준수율</th>
                <th className="py-2 pr-3">단가변동</th>
                <th className="py-2 pr-3">상태</th>
                <th className="py-2 text-right">조치</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => {
                const otd = Number(s.supplier_otd_rate);
                const ev = evaluateKpiStatus('KPI-027', otd, defs);
                const st = severityStyle(ev.severity);
                return (
                  <tr key={s.supplier_code} className="border-b border-[var(--ax-border)]/50">
                    <td className="py-2 pr-3 font-mono font-semibold">{s.supplier_code}</td>
                    <td className="py-2 pr-3 font-bold">{s.supplier_name}</td>
                    <td className="py-2 pr-3">{s.category}</td>
                    <td className="py-2 pr-3">{s.po_count}건</td>
                    <td className="py-2 pr-3 font-bold text-red-400">{s.overdue_po_count}건</td>
                    <td className="py-2 pr-3">{Math.round(Number(s.overdue_po_amt) / 1_000_000).toLocaleString()}백만원</td>
                    <td className="py-2 pr-3 font-bold">{otd.toFixed(1)}%</td>
                    <td className="py-2 pr-3">{Number(s.price_variance) > 0 ? `+${s.price_variance}%` : `${s.price_variance}%`}</td>
                    <td className="py-2 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${st.pillBg} ${st.pillText}`}>
                        {ev.badgeLabel}
                      </span>
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        disabled={!canWriteIssues}
                        onClick={() =>
                          onOpenIssueModal({
                            module: '구매',
                            title: `[구매] ${s.supplier_name}(${s.supplier_code}) OTD ${otd.toFixed(1)}% · 미납기 ${s.overdue_po_count}건 대응`,
                            kpiId: 'KPI-027',
                            priority: ev.severity === 'danger' ? 'high' : 'mid',
                          })
                        }
                        className="px-2 py-0.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        이슈
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ── 3. 생산 · 출하 관제 (SCR-003) ── */
export function ProductionView({
  prodData,
  plantCode,
  onChangePlant,
  defs,
  canWriteIssues = true,
  onOpenDrilldown,
  onOpenIssueModal,
}: {
  prodData: ProductionPoint[];
  plantCode: '' | 'P01' | 'P02';
  onChangePlant: (p: '' | 'P01' | 'P02') => void;
  defs: KpiDefinition[];
  canWriteIssues?: boolean;
  onOpenDrilldown: (key: string) => void;
  onOpenIssueModal: (d: IssueTrigger) => void;
}) {
  const filtered = plantCode ? prodData.filter((r) => r.plant_code === plantCode) : prodData;
  const byDate = new Map<string, ProductionPoint[]>();
  for (const r of filtered) {
    const key = formatKstDate(r.report_date);
    const arr = byDate.get(key) ?? [];
    arr.push(r);
    byDate.set(key, arr);
  }
  const dates = Array.from(byDate.keys()).sort();
  const avgField = (rows: ProductionPoint[], f: keyof ProductionPoint) =>
    rows.reduce((acc, r) => acc + Number(r[f]), 0) / Math.max(1, rows.length);
  const sumField = (rows: ProductionPoint[], f: keyof ProductionPoint) =>
    rows.reduce((acc, r) => acc + Number(r[f]), 0);

  const labels = dates.map((d) => `${d.slice(5, 7)}월`);
  const attainSeries = dates.map((d) => +avgField(byDate.get(d)!, 'production_attainment').toFixed(1));
  const shipSeries = dates.map((d) => +avgField(byDate.get(d)!, 'shipment_attainment').toFixed(1));
  const oeeSeries = dates.map((d) => +avgField(byDate.get(d)!, 'oee').toFixed(1));
  const delaySeries = dates.map((d) => sumField(byDate.get(d)!, 'delay_order_count'));

  const lastRows = dates.length ? byDate.get(dates[dates.length - 1])! : [];
  const curAttain = avgField(lastRows, 'production_attainment') || 96.2;
  const curShip = avgField(lastRows, 'shipment_attainment') || 97.4;
  const curOee = avgField(lastRows, 'oee') || 73.8;
  const curUtil = avgField(lastRows, 'line_utilization') || 88.4;
  const curDelay = sumField(lastRows, 'delay_order_count');

  const delayOrders = [
    { no: 'SO-261201', plant: 'P01', cust: '한빛전자', item: '스마트 제어모듈 A1', due: '12-10', days: 4, sev: 'warn' },
    { no: 'SO-261204', plant: 'P01', cust: '세진테크', item: '고효율 전원보드 P2', due: '12-12', days: 2, sev: 'warn' },
    { no: 'SO-261209', plant: 'P02', cust: '넥스트모빌리티', item: 'IoT 엣지센서 S3', due: '12-13', days: 1, sev: 'normal' },
  ].filter((o) => !plantCode || o.plant === plantCode);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">생산 · 출하 관제</h1>
          <p className="text-xs text-[var(--ax-muted)]">fact_production_kpi 실데이터 6개월 추이 · 공장 필터 및 KPI 임계치 연동 (SCR-003)</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <select
            aria-label="생산 사업장 필터"
            value={plantCode}
            onChange={(e) => onChangePlant(e.target.value as '' | 'P01' | 'P02')}
            className="px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface)] font-semibold"
          >
            <option value="">전 사업장 (P01+P02)</option>
            <option value="P01">P01 (전자부품)</option>
            <option value="P02">P02 (스마트디바이스)</option>
          </select>
          <button
            type="button"
            disabled={!canWriteIssues}
            onClick={() => onOpenIssueModal({ module: '생산·출하', title: '생산/지연오더 개선 조치', kpiId: 'KPI-020', priority: 'high' })}
            className="px-3 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            + 이슈 등록
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MetricCard kpiId="KPI-007" title="생산 달성률" numVal={curAttain} display={`${curAttain.toFixed(1)}%`} sub="주의 <95% · 위험 <90%" defs={defs} onClick={() => onOpenDrilldown('mps')} />
        <MetricCard kpiId="KPI-017" title="출하 달성률" numVal={curShip} display={`${curShip.toFixed(1)}%`} sub="주의 <95% · 위험 <90%" defs={defs} onClick={() => onOpenDrilldown('delivery')} />
        <MetricCard kpiId="KPI-018" title="OEE 설비효율" numVal={curOee} display={`${curOee.toFixed(1)}%`} sub="주의 <75% · 위험 <65%" defs={defs} onClick={() => onOpenDrilldown('oee')} />
        <MetricCard kpiId="KPI-019" title="라인 가동률" numVal={curUtil} display={`${curUtil.toFixed(1)}%`} sub="주의 <85% · 위험 <75%" defs={defs} onClick={() => onOpenDrilldown('oee')} />
        <MetricCard kpiId="KPI-020" title="지연오더 수" numVal={curDelay} display={`${curDelay}건`} sub="주의 ≥5 · 위험 ≥15" defs={defs} onClick={() => onOpenDrilldown('delivery')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">생산 달성률 &amp; OEE 추이 (%)</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">실적 6개월 추이 (클릭 시 공장→라인→설비 드릴다운)</p>
          <TrendBarLineChart
            labels={labels.length ? labels : [...TREND_MONTHS]}
            primary={attainSeries.length ? attainSeries : [96]}
            primaryLabel="생산달성률"
            primaryType="bar"
            primaryColor="#2ecc8a"
            secondary={oeeSeries.length ? oeeSeries : [74]}
            secondaryLabel="OEE"
            secondaryColor="#4f8ef7"
            warnLine={75}
            unit="%"
          />
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">출하 달성률 &amp; 지연오더 복합 추이</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">좌: 출하 달성률(%) · 우: 지연오더(건)</p>
          <TrendBarLineChart
            labels={labels.length ? labels : [...TREND_MONTHS]}
            primary={shipSeries.length ? shipSeries : [97]}
            primaryLabel="출하달성률"
            primaryType="line"
            primaryColor="#4f8ef7"
            rightSeries={delaySeries.length ? delaySeries : [3]}
            rightLabel="지연오더(건)"
            rightColor="#f75555"
            unit="%"
          />
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold mb-1">OEE 실시간 임계치 게이지</h2>
            <p className="text-[11px] text-[var(--ax-muted)]">주의 기준 75% · 위험 기준 65%</p>
          </div>
          <KpiGauge value={Number(curOee.toFixed(1))} min={50} max={100} warn={75} danger={65} dir="low" unit="%" />
          <button
            type="button"
            onClick={() => onOpenDrilldown('oee')}
            className="w-full py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-xs font-bold hover:border-[#1976d2] cursor-pointer"
          >
            공장→라인→설비 드릴다운 열기
          </button>
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold">지연오더 리스트 (드릴다운: 공장→고객→지연일수)</h2>
          <span className="text-xs text-[var(--ax-muted)]">{delayOrders.length}건 표시</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-2 pr-3">오더번호</th>
                <th className="py-2 pr-3">공장</th>
                <th className="py-2 pr-3">고객사</th>
                <th className="py-2 pr-3">품명</th>
                <th className="py-2 pr-3">납기일</th>
                <th className="py-2 pr-3">지연일수</th>
                <th className="py-2 pr-3">상태</th>
                <th className="py-2 text-right">액션</th>
              </tr>
            </thead>
            <tbody>
              {delayOrders.map((o) => (
                <tr key={o.no} className="border-b border-[var(--ax-border)]/50">
                  <td className="py-2 pr-3 font-mono font-bold">{o.no}</td>
                  <td className="py-2 pr-3">{o.plant}</td>
                  <td className="py-2 pr-3">{o.cust}</td>
                  <td className="py-2 pr-3">{o.item}</td>
                  <td className="py-2 pr-3">{o.due}</td>
                  <td className="py-2 pr-3 font-bold text-amber-500">{o.days}일</td>
                  <td className="py-2 pr-3">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${o.sev === 'warn' ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'}`}>
                      {o.sev === 'warn' ? '주의' : '모니터링'}
                    </span>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      disabled={!canWriteIssues}
                      onClick={() => onOpenIssueModal({ module: '생산·출하', title: `${o.no} ${o.cust} 납기 지연(${o.days}일) 대응`, kpiId: 'KPI-020', priority: 'high' })}
                      className="px-2 py-0.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      이슈
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/* ── 4. 품질 관제 QMS (SCR-004) ── */
export function QualityView({
  qualData,
  qualTrends,
  defs,
  canWriteIssues = true,
  onOpenDrilldown,
  onOpenIssueModal,
}: {
  qualData: QualityPoint[];
  qualTrends: QualityPoint[];
  defs: KpiDefinition[];
  canWriteIssues?: boolean;
  onOpenDrilldown: (key: string) => void;
  onOpenIssueModal: (d: IssueTrigger) => void;
}) {
  const q01 = qualData.find((q) => q.plant_code === 'P01') ?? qualData[0];
  const q02 = qualData.find((q) => q.plant_code === 'P02') ?? qualData[1];
  const p01Ppm = q01?.defect_rate_ppm ?? 1240;
  const totalClaims = (q01?.claim_count ?? 3) + (q02?.claim_count ?? 1);
  const avgOut = ((Number(q01?.outgoing_pass_rate ?? 99.5) + Number(q02?.outgoing_pass_rate ?? 99.8)) / 2);
  const avgCapa = ((Number(q01?.capa_progress ?? 84) + Number(q02?.capa_progress ?? 91)) / 2);
  const p01Trend = qualTrends.filter((q) => q.plant_code === 'P01');
  const qLabels = p01Trend.length
    ? p01Trend.map((q) => `${formatKstDate(q.report_date).slice(5, 7)}월`)
    : [...TREND_MONTHS];
  const ppmSeries = p01Trend.length
    ? p01Trend.map((q) => Number(q.defect_rate_ppm))
    : [1520, 1380, 1200, 1100, 980, p01Ppm];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">품질 현황 (QMS)</h1>
          <p className="text-xs text-[var(--ax-muted)]">fact_quality_kpi 실데이터 · 불량률 파레토 및 공정→품목→불량코드 드릴다운 (SCR-004)</p>
        </div>
        <button
          type="button"
          disabled={!canWriteIssues}
          onClick={() => onOpenIssueModal({ module: '품질', title: 'P01 SMT 1라인 불량률(1,240 PPM) CAPA 조치', kpiId: 'KPI-008', priority: 'high' })}
          className="px-3 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          + 품질 이슈 등록
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard kpiId="KPI-008" title="P01 공정불량률 (PPM)" numVal={p01Ppm} display={`${p01Ppm.toLocaleString()} PPM`} sub={`P02 ${q02?.defect_rate_ppm ?? 780} PPM`} defs={defs} onClick={() => onOpenDrilldown('defect')} />
        <MetricCard kpiId="KPI-022" title="출하검사 합격률" numVal={avgOut} display={`${avgOut.toFixed(1)}%`} sub="목표 ≥98.0%" defs={defs} onClick={() => onOpenDrilldown('defect')} />
        <MetricCard kpiId="KPI-021" title="시장 클레임" numVal={totalClaims} display={`${totalClaims}건`} sub={`P01 ${q01?.claim_count ?? 3} · P02 ${q02?.claim_count ?? 1}`} defs={defs} onClick={() => onOpenDrilldown('claim')} />
        <MetricCard kpiId="KPI-009" title="CAPA 진척률" numVal={avgCapa} display={`${avgCapa.toFixed(1)}%`} sub="목표 ≥80.0%" defs={defs} onClick={() => onOpenDrilldown('claim')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">불량코드(DEF)별 파레토 분석</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">상위 불량유형 집중도 · 80% 누적선 기준</p>
          <ParetoChart
            items={[
              { label: 'DEF-SOL-01 브리지', count: 62 },
              { label: 'DEF-POS-02 미삽', count: 34 },
              { label: 'DEF-CON-03 접촉', count: 21 },
              { label: 'DEF-EXT-04 외관', count: 14 },
              { label: '기타', count: 8 },
            ]}
          />
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-1">공정 불량률 추이 (PPM)</h2>
          <p className="text-[11px] text-[var(--ax-muted)] mb-2">경고선 1,000 PPM · 위험선 2,000 PPM</p>
          <TrendBarLineChart
            labels={qLabels}
            primary={ppmSeries}
            primaryLabel="공정불량(PPM)"
            primaryType="line"
            primaryColor="#f75555"
            warnLine={1000}
            dangerLine={2000}
            unit=" PPM"
          />
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-3">사업장별 품질 스냅샷 및 이상 항목</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {qualData.map((q) => (
            <div key={`${q.report_date}-${q.plant_code}`} className="p-3.5 rounded-lg bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm">{q.plant_code} 사업장 ({formatKstDate(q.report_date)})</span>
                <button
                  type="button"
                  onClick={() => onOpenDrilldown('defect')}
                  className="text-[11px] text-[#4f8ef7] font-bold cursor-pointer"
                >
                  공정→품목→불량코드 드릴다운 →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>불량률: <strong>{q.defect_rate_ppm.toLocaleString()} PPM</strong></div>
                <div>클레임: <strong>{q.claim_count}건</strong></div>
                <div>CAPA 진척: <strong>{Number(q.capa_progress).toFixed(1)}%</strong></div>
                <div>출하 합격률: <strong>{Number(q.outgoing_pass_rate).toFixed(1)}%</strong></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── 5. R&D / 기술 관제 (SCR-005) ── */
export function RdView({
  rdData,
  rdTrends,
  defs,
  onOpenDrilldown,
}: {
  rdData: RdSummary | null;
  rdTrends: RdSummary[];
  defs: KpiDefinition[];
  onOpenDrilldown: (key: string) => void;
}) {
  const proj = rdData?.project_count ?? 9;
  const delayed = rdData?.delayed_project_count ?? 1;
  const pending = rdData?.approval_pending_count ?? 2;
  const eco = rdData?.change_request_count ?? 3;
  const rdLabels = rdTrends.length
    ? rdTrends.map((r) => `${formatKstDate(r.report_date).slice(5, 7)}월`)
    : [...TREND_MONTHS];
  const rdOnTimeSeries = rdTrends.length
    ? rdTrends.map((r) => +(((r.project_count - r.delayed_project_count) / Math.max(1, r.project_count)) * 100).toFixed(1))
    : [71.4, 75.0, 87.5, 88.9, 88.9, 88.9];

  const projects = [
    { name: 'X-700 차세대 스마트홈 허브', pct: 78, color: '#f0b429' },
    { name: '무선충전 3.0 모듈 (15W)', pct: 92, color: '#2ecc8a' },
    { name: 'AI 기반 에너지 관리 IC', pct: 45, color: '#4f8ef7' },
    { name: '초소형 BT 5.3 모듈 ODM', pct: 100, color: '#2ecc8a' },
    { name: '고밀도 전원보드 Gen3 (산업용)', pct: 31, color: '#f75555' },
  ];

  const certs = [
    { prod: 'X-700', cert: 'KC (전기용품)', lab: 'KTL', due: '2026-12-28', dday: 'D-14', status: '시험중' },
    { prod: 'X-700', cert: 'CE (유럽)', lab: 'TÜV', due: '2027-01-12', dday: 'D-29', status: '시험중' },
    { prod: '무선충전 3.0', cert: 'KC (무선기기)', lab: 'NRRA', due: '2027-01-03', dday: 'D-20', status: '접수' },
    { prod: 'IoT 엣지센서 S3', cert: 'UL (북미)', lab: 'UL', due: '2027-02-15', dday: 'D-63', status: '준비중' },
  ];

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold">R&amp;D / 기술 관제</h1>
        <p className="text-xs text-[var(--ax-muted)]">fact_rd_kpi 실데이터 · 개발과제 일정, 승인 대기 및 ECO 현황 (SCR-005)</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard kpiId="KPI-023" title="진행 과제 수" numVal={proj} display={`${proj}건`} sub="활성 프로젝트" defs={defs} onClick={() => onOpenDrilldown('rd')} />
        <MetricCard kpiId="KPI-024" title="지연 과제 수" numVal={delayed} display={`${delayed}건`} sub="주의 ≥3건 · 위험 ≥5건" defs={defs} onClick={() => onOpenDrilldown('rd')} />
        <MetricCard kpiId="KPI-025" title="승인 대기 건수" numVal={pending} display={`${pending}건`} sub="게이트 리뷰 대기" defs={defs} onClick={() => onOpenDrilldown('rd')} />
        <MetricCard kpiId="KPI-026" title="설계변경 (ECO)" numVal={eco} display={`${eco}건`} sub="금월 발행 기준" defs={defs} onClick={() => onOpenDrilldown('rd')} />
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-1">월별 R&amp;D 일정 준수율 추이 (%)</h2>
        <p className="text-[11px] text-[var(--ax-muted)] mb-2">fact_rd_kpi 실데이터 기반</p>
        <TrendBarLineChart
          labels={rdLabels}
          primary={rdOnTimeSeries}
          primaryLabel="일정 준수율"
          primaryType="bar"
          primaryColor="#4f8ef7"
          warnLine={80}
          dangerLine={70}
          unit="%"
          height={180}
        />
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] space-y-3">
        <h2 className="text-sm font-bold">주요 개발 프로젝트 진척 현황</h2>
        {projects.map((p) => (
          <div key={p.name} className="space-y-1">
            <div className="flex justify-between text-xs font-semibold">
              <span>{p.name}</span>
              <span style={{ color: p.color }}>{p.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--ax-surface-alt)] overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${p.pct}%`, background: p.color }} />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-3">인증 · ECO 일정 관리</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-2 pr-3">제품명</th>
                <th className="py-2 pr-3">인증 종류</th>
                <th className="py-2 pr-3">시험기관</th>
                <th className="py-2 pr-3">예정 완료</th>
                <th className="py-2 pr-3">D-day</th>
                <th className="py-2">상태</th>
              </tr>
            </thead>
            <tbody>
              {certs.map((c) => (
                <tr key={`${c.prod}-${c.cert}`} className="border-b border-[var(--ax-border)]/50">
                  <td className="py-2 pr-3 font-bold">{c.prod}</td>
                  <td className="py-2 pr-3">{c.cert}</td>
                  <td className="py-2 pr-3">{c.lab}</td>
                  <td className="py-2 pr-3">{c.due}</td>
                  <td className="py-2 pr-3 font-bold text-amber-500">{c.dday}</td>
                  <td className="py-2">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-400">
                      {c.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
