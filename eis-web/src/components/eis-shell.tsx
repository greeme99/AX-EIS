// AX-EIS 전사 경영정보시스템 메인 쉘 — 표준 GNB·탭바(STD-UI-00~09)와 실데이터 KPI·이슈·기준정보 화면을 제공한다.
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  eisApi,
  type EisIssue,
  type ExecSummary,
  type KpiDefinition,
  type MasterSummary,
  type ProductionPoint,
  type QualityPoint,
  type RdSummary,
  type ScmSummary,
} from '@/lib/eis-api';

type TabId = 'exec' | 'prod' | 'issues' | 'master';

const TABS: Array<{ id: TabId; label: string; isHome?: boolean }> = [
  { id: 'exec', label: '경영총괄', isHome: true },
  { id: 'prod', label: '생산·품질' },
  { id: 'issues', label: '이슈·액션' },
  { id: 'master', label: '표준 기준정보·KPI' },
];

function fmtEok(v: string | number | undefined): string {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return '-';
  return `${(n / 100_000_000).toFixed(1)}억`;
}

function fmtPct(v: string | number | undefined): string {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? `${n.toFixed(1)}%` : '-';
}

export function EisShell() {
  const [tab, setTab] = useState<TabId>('exec');
  const [orgUnit, setOrgUnit] = useState<'ALL' | 'ELEC' | 'CONS'>('ALL');
  const [plantCode, setPlantCode] = useState<'' | 'P01' | 'P02'>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [execData, setExecData] = useState<ExecSummary | null>(null);
  const [prodData, setProdData] = useState<ProductionPoint[]>([]);
  const [qualData, setQualData] = useState<QualityPoint[]>([]);
  const [scmData, setScmData] = useState<ScmSummary | null>(null);
  const [rdData, setRdData] = useState<RdSummary | null>(null);
  const [defs, setDefs] = useState<KpiDefinition[]>([]);
  const [master, setMaster] = useState<MasterSummary | null>(null);
  const [issues, setIssues] = useState<EisIssue[]>([]);
  const [issueFilter, setIssueFilter] = useState<string>('');

  const [newTitle, setNewTitle] = useState('');
  const [newModule, setNewModule] = useState('품질');
  const [newPriority, setNewPriority] = useState<'high' | 'mid' | 'low'>('mid');
  const [newOwner, setNewOwner] = useState('경영관리');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ex, pr, qu, sc, rd, kd, ms, is] = await Promise.all([
        eisApi.execSummary(orgUnit),
        eisApi.productionSummary(plantCode || undefined),
        eisApi.qualitySummary(plantCode || undefined),
        eisApi.scmSummary(orgUnit),
        eisApi.rdSummary(orgUnit),
        eisApi.kpiDefinitions(),
        eisApi.masterSummary(),
        eisApi.listIssues(issueFilter || undefined),
      ]);
      setExecData(ex);
      setProdData(pr);
      setQualData(qu);
      setScmData(sc);
      setRdData(rd);
      setDefs(kd);
      setMaster(ms);
      setIssues(is);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgUnit, plantCode, issueFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const latestProdByPlant = useMemo(() => {
    const map = new Map<string, ProductionPoint>();
    for (const row of prodData) {
      const prev = map.get(row.plant_code);
      if (!prev || row.report_date > prev.report_date) map.set(row.plant_code, row);
    }
    return Array.from(map.values());
  }, [prodData]);

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    try {
      await eisApi.createIssue({
        title: newTitle.trim(),
        module: newModule,
        priority: newPriority,
        owner: newOwner.trim() || undefined,
      });
      setNewTitle('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, status: 'open' | 'doing' | 'done') => {
    try {
      await eisApi.updateIssueStatus(id, status);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const activeTabLabel = TABS.find((t) => t.id === tab)?.label ?? '경영총괄';

  return (
    <div className="min-h-screen flex flex-col">
      {/* STD-UI-00 GNB 헤더 (60px, #111b3d) */}
      <header
        data-ax-current-menu={activeTabLabel}
        className="h-[60px] bg-[#111b3d] text-white px-5 flex items-center justify-between shadow-sm"
      >
        <div className="flex items-center gap-3">
          <span className="text-lg font-extrabold tracking-tight">AX-EIS</span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#1976d2] text-white">EIS HQ</span>
          <span className="hidden md:inline text-xs text-slate-300">
            전사 경영정보시스템 · AX 전자 (PG axedp.eis)
          </span>
        </div>
        <div className="flex items-center gap-2" data-ax-tools />
      </header>

      {/* STD-UI-00 / 03 / 05 메뉴 탭바 (52px, #1b2a57, 0.9rem, 700) */}
      <nav className="h-[52px] bg-[#1b2a57] text-white px-5 flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-1">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-md text-[0.9rem] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#1976d2] text-white' : 'text-slate-200 hover:bg-[#233770]'
                }`}
              >
                {t.isHome && (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M3 10.5L12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
                  </svg>
                )}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* 공통 컨텍스트 필터 */}
        <div className="flex items-center gap-2 text-xs">
          <select
            aria-label="조직 필터"
            value={orgUnit}
            onChange={(e) => setOrgUnit(e.target.value as 'ALL' | 'ELEC' | 'CONS')}
            className="bg-[#111b3d] border border-slate-600 rounded px-2 py-1 text-white"
          >
            <option value="ALL">전사 (AX)</option>
            <option value="ELEC">전자부품사업부</option>
            <option value="CONS">스마트디바이스부</option>
          </select>
          <select
            aria-label="사업장 필터"
            value={plantCode}
            onChange={(e) => setPlantCode(e.target.value as '' | 'P01' | 'P02')}
            className="bg-[#111b3d] border border-slate-600 rounded px-2 py-1 text-white"
          >
            <option value="">전 사업장</option>
            <option value="P01">P01 사업장</option>
            <option value="P02">P02 사업장</option>
          </select>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-2.5 py-1 rounded bg-[#233770] hover:bg-[#1976d2] text-white font-semibold cursor-pointer"
          >
            새로고침
          </button>
        </div>
      </nav>

      {/* 메인 콘텐츠 */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto p-5 space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            API 통신 오류 — {error}
          </div>
        )}

        {loading && !execData ? (
          <div className="p-10 text-center text-sm text-[var(--ax-muted)]">경영 지표를 불러오는 중입니다...</div>
        ) : null}

        {tab === 'exec' && (
          <section className="space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: '매출 실적', val: fmtEok(execData?.sales_amt), sub: execData?.org_code ?? orgUnit },
                { label: '수주 금액', val: fmtEok(execData?.order_amt), sub: '당월 누적' },
                { label: '출하 금액', val: fmtEok(execData?.shipment_amt), sub: '당월 누적' },
                { label: 'OTIF 준수율', val: fmtPct(execData?.otif_rate), sub: '목표 95.0%' },
                { label: '재고 자산', val: fmtEok(execData?.inventory_amt), sub: `재고일수 ${scmData?.inventory_days ?? '-'}일` },
                { label: '미결 이슈', val: `${issues.filter((i) => i.status !== 'done').length}건`, sub: `전체 ${issues.length}건` },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] shadow-xs"
                >
                  <div className="text-xs font-semibold text-[var(--ax-muted)]">{card.label}</div>
                  <div className="text-2xl font-extrabold mt-1">{card.val}</div>
                  <div className="text-[11px] text-[var(--ax-muted)] mt-1">{card.sub}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* 공장별 생산·품질 요약 */}
              <div className="lg:col-span-2 rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
                <h2 className="text-sm font-bold mb-3">사업장별 생산·품질 최신 스냅샷 (AX / P01·P02)</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                        <th className="py-2 pr-3">사업장</th>
                        <th className="py-2 pr-3">기준일</th>
                        <th className="py-2 pr-3">생산 달성률</th>
                        <th className="py-2 pr-3">출하 달성률</th>
                        <th className="py-2 pr-3">OEE</th>
                        <th className="py-2 pr-3">라인 가동률</th>
                        <th className="py-2">지연 오더</th>
                      </tr>
                    </thead>
                    <tbody>
                      {latestProdByPlant.map((p) => (
                        <tr key={p.plant_code} className="border-b border-[var(--ax-border)]/60">
                          <td className="py-2 pr-3 font-bold">{p.plant_code}</td>
                          <td className="py-2 pr-3">{String(p.report_date).slice(0, 10)}</td>
                          <td className="py-2 pr-3">{fmtPct(p.production_attainment)}</td>
                          <td className="py-2 pr-3">{fmtPct(p.shipment_attainment)}</td>
                          <td className="py-2 pr-3 font-semibold text-[#1976d2]">{fmtPct(p.oee)}</td>
                          <td className="py-2 pr-3">{fmtPct(p.line_utilization)}</td>
                          <td className="py-2">{p.delay_order_count}건</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SCM / R&D 요약 */}
              <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] space-y-3">
                <h2 className="text-sm font-bold">SCM · R&amp;D 운영 지표</h2>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[var(--ax-surface-alt)]">
                    <div className="text-[var(--ax-muted)]">예측 정확도</div>
                    <div className="text-base font-bold mt-0.5">{fmtPct(scmData?.forecast_accuracy)}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--ax-surface-alt)]">
                    <div className="text-[var(--ax-muted)]">공급 리스크</div>
                    <div className="text-base font-bold mt-0.5">{scmData?.supply_risk_count ?? 0}건</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--ax-surface-alt)]">
                    <div className="text-[var(--ax-muted)]">진행 R&amp;D 과제</div>
                    <div className="text-base font-bold mt-0.5">{rdData?.project_count ?? 0}건</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--ax-surface-alt)]">
                    <div className="text-[var(--ax-muted)]">설계변경(ECO)</div>
                    <div className="text-base font-bold mt-0.5">{rdData?.change_request_count ?? 0}건</div>
                  </div>
                </div>
                <div className="pt-2 border-t border-[var(--ax-border)] text-xs text-[var(--ax-muted)] flex justify-between">
                  <span>MDM 동기화 품목 {master?.products.length ?? 0}종</span>
                  <span>거래처 {master?.customers.length ?? 0}곳</span>
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'prod' && (
          <section className="space-y-4">
            <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
              <h2 className="text-sm font-bold mb-3">월별 생산·OEE 추이 (axedp.eis.fact_production_kpi)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                      <th className="py-2 pr-3">일자</th>
                      <th className="py-2 pr-3">사업장</th>
                      <th className="py-2 pr-3">생산 달성률</th>
                      <th className="py-2 pr-3">OEE</th>
                      <th className="py-2 pr-3">라인 가동률</th>
                      <th className="py-2">지연 오더</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prodData.map((r) => (
                      <tr key={`${r.report_date}-${r.plant_code}`} className="border-b border-[var(--ax-border)]/50">
                        <td className="py-1.5 pr-3">{String(r.report_date).slice(0, 10)}</td>
                        <td className="py-1.5 pr-3 font-semibold">{r.plant_code}</td>
                        <td className="py-1.5 pr-3">{fmtPct(r.production_attainment)}</td>
                        <td className="py-1.5 pr-3 text-[#1976d2] font-semibold">{fmtPct(r.oee)}</td>
                        <td className="py-1.5 pr-3">{fmtPct(r.line_utilization)}</td>
                        <td className="py-1.5">{r.delay_order_count}건</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
              <h2 className="text-sm font-bold mb-3">사업장별 품질 지표 (axedp.eis.fact_quality_kpi)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {qualData.map((q) => (
                  <div key={`${q.report_date}-${q.plant_code}`} className="p-3 rounded-lg bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] text-xs space-y-1">
                    <div className="font-bold text-sm">{q.plant_code} ({String(q.report_date).slice(0, 10)})</div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>불량률: <strong>{q.defect_rate_ppm.toLocaleString()} PPM</strong></div>
                      <div>클레임: <strong>{q.claim_count}건</strong></div>
                      <div>CAPA 진척: <strong>{fmtPct(q.capa_progress)}</strong></div>
                      <div>출하 합격률: <strong>{fmtPct(q.outgoing_pass_rate)}</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === 'issues' && (
          <section className="space-y-4">
            <form
              onSubmit={handleCreateIssue}
              className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] flex flex-wrap gap-2 items-center"
            >
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="경영 이슈·조치 제목 입력"
                className="flex-1 min-w-[220px] px-3 py-1.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
              />
              <select
                value={newModule}
                onChange={(e) => setNewModule(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
              >
                <option value="품질">품질</option>
                <option value="SCM">SCM</option>
                <option value="생산·출하">생산·출하</option>
                <option value="R&D">R&amp;D</option>
                <option value="경영총괄">경영총괄</option>
              </select>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as 'high' | 'mid' | 'low')}
                className="px-2.5 py-1.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
              >
                <option value="high">긴급</option>
                <option value="mid">보통</option>
                <option value="low">낮음</option>
              </select>
              <input
                type="text"
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value)}
                placeholder="담당자"
                className="w-[140px] px-2.5 py-1.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded bg-[#1976d2] hover:bg-[#1565c0] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? '저장 중' : '+ 이슈 등록'}
              </button>
            </form>

            <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold">이슈·액션 현황 (DEC-004 유일 쓰기 테이블)</h2>
                <div className="flex gap-1 text-xs">
                  {['', 'open', 'doing', 'done'].map((st) => (
                    <button
                      key={st || 'all'}
                      type="button"
                      onClick={() => setIssueFilter(st)}
                      className={`px-2.5 py-1 rounded cursor-pointer ${
                        issueFilter === st ? 'bg-[#1976d2] text-white font-bold' : 'bg-[var(--ax-surface-alt)]'
                      }`}
                    >
                      {st || '전체'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                {issues.map((it) => (
                  <div
                    key={it.issue_id}
                    className="p-3 rounded-lg bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold mr-2">[{it.module}]</span>
                      <span className="text-sm font-semibold">{it.title}</span>
                      <div className="text-[var(--ax-muted)] mt-0.5">
                        담당 {it.owner ?? '-'} · 우선순위 {it.priority} · 기한 {it.due_date ? String(it.due_date).slice(0, 10) : '-'}
                      </div>
                    </div>
                    <select
                      aria-label={`이슈 ${it.issue_id} 상태`}
                      value={it.status}
                      onChange={(e) => void handleStatusChange(it.issue_id, e.target.value as 'open' | 'doing' | 'done')}
                      className="px-2 py-1 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)] text-xs font-semibold"
                    >
                      <option value="open">open</option>
                      <option value="doing">doing</option>
                      <option value="done">done</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === 'master' && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
                <h2 className="text-sm font-bold mb-2">MDM 동기화 품목 차원 ({master?.products.length ?? 0}건)</h2>
                <div className="max-h-[300px] overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                        <th className="py-1.5 pr-2">품목코드</th>
                        <th className="py-1.5 pr-2">품목명</th>
                        <th className="py-1.5 pr-2">유형</th>
                        <th className="py-1.5">회사</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(master?.products ?? []).map((p) => (
                        <tr key={p.product_code} className="border-b border-[var(--ax-border)]/50">
                          <td className="py-1.5 pr-2 font-mono font-semibold">{p.product_code}</td>
                          <td className="py-1.5 pr-2">{p.product_name}</td>
                          <td className="py-1.5 pr-2">{p.item_type}</td>
                          <td className="py-1.5">{p.company_code}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
                <h2 className="text-sm font-bold mb-2">MDM 동기화 거래처 차원 ({master?.customers.length ?? 0}건)</h2>
                <div className="max-h-[300px] overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                        <th className="py-1.5 pr-2">거래처코드</th>
                        <th className="py-1.5 pr-2">거래처명</th>
                        <th className="py-1.5 pr-2">회사</th>
                        <th className="py-1.5">상태</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(master?.customers ?? []).map((c) => (
                        <tr key={c.customer_code} className="border-b border-[var(--ax-border)]/50">
                          <td className="py-1.5 pr-2 font-mono font-semibold">{c.customer_code}</td>
                          <td className="py-1.5 pr-2">{c.customer_name}</td>
                          <td className="py-1.5 pr-2">{c.company_code}</td>
                          <td className="py-1.5">{c.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
              <h2 className="text-sm font-bold mb-2">KPI 기준정보 사전 ({defs.length}건)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                      <th className="py-1.5 pr-2">ID</th>
                      <th className="py-1.5 pr-2">KPI명</th>
                      <th className="py-1.5 pr-2">산식</th>
                      <th className="py-1.5 pr-2">원천</th>
                      <th className="py-1.5 pr-2">주관부서</th>
                      <th className="py-1.5">드릴다운 차원</th>
                    </tr>
                  </thead>
                  <tbody>
                    {defs.map((d) => (
                      <tr key={d.kpi_id} className="border-b border-[var(--ax-border)]/50">
                        <td className="py-1.5 pr-2 font-mono font-semibold">{d.kpi_id}</td>
                        <td className="py-1.5 pr-2 font-semibold">{d.kpi_name}</td>
                        <td className="py-1.5 pr-2">{d.formula}</td>
                        <td className="py-1.5 pr-2">{d.source_system}</td>
                        <td className="py-1.5 pr-2">{d.owner_dept}</td>
                        <td className="py-1.5">{d.dd_dimensions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
