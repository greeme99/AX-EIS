// AX-EIS 전사 경영정보시스템 메인 쉘 — 표준 GNB·12탭, Keycloak PKCE(STD-AUTH-01), RBAC, 실데이터 추이·경보·드릴다운·TV 프리젠테이션을 통합한다.
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  eisApi,
  setEisAuthHeaders,
  type AuthMeResponse,
  type EisIssue,
  type ExecSummary,
  type IngestLogRow,
  type KpiDefinition,
  type MasterSummary,
  type ProcurementSummaryResponse,
  type ProductionPoint,
  type QualityPoint,
  type RdSummary,
  type SalesSummaryResponse,
  type ScmSummary,
  type SourceHealthRow,
} from '@/lib/eis-api';
import {
  completeKeycloakCallback,
  getStoredOidcSession,
  logoutKeycloak,
  refreshKeycloakSession,
  startKeycloakLogin,
  type OidcSession,
} from '@/lib/oidc-pkce';
import { buildThresholdAlerts } from '@/lib/kpi-thresholds';
import {
  buildDrilldownSpec,
  DEFAULT_SCENARIOS,
  type GlobalFilters,
  type PageId,
  type PresentationScenario,
} from '@/lib/eis-domain-data';
import {
  DrilldownDrawer,
  IssueModal,
  PresentationHud,
  PresentationModal,
} from './EisModals';
import { DashboardView } from './views/DashboardView';
import {
  ProcurementView,
  ProductionView,
  QualityView,
  RdView,
  SalesView,
  ScmView,
} from './views/OperationViews';
import {
  AlertsView,
  IssuesBoardView,
  MasterKpiView,
  ReportsView,
  ScenariosView,
  WeeklyView,
} from './views/GovernanceViews';

const SCEN_STORAGE_KEY = 'eis_pres_scenarios_v1';

const NAV_TABS: Array<{ id: PageId; label: string; isHome?: boolean }> = [
  { id: 'dashboard', label: '경영 대시보드', isHome: true },
  { id: 'sales', label: '영업·매출' },
  { id: 'scm', label: 'SCM 종합' },
  { id: 'procurement', label: '구매 관제' },
  { id: 'production', label: '생산·출하' },
  { id: 'quality', label: '품질 (QMS)' },
  { id: 'rd', label: 'R&D·기술' },
  { id: 'weekly', label: '주간회의 요약' },
  { id: 'reports', label: '정기 보고' },
  { id: 'alerts', label: '알림·이슈' },
  { id: 'issues', label: '이슈·액션 보드' },
  { id: 'scenarios', label: '시나리오 관리' },
  { id: 'master', label: '기준정보·KPI' },
];

export function EisShell() {
  const [tab, setTab] = useState<PageId>('dashboard');
  const [filters, setFilters] = useState<GlobalFilters>({
    orgUnit: 'ALL',
    plantCode: '',
    customer: 'ALL',
    product: 'ALL',
    monthIdx: 5,
  });

  // Keycloak PKCE + 개발용 역할 전환 상태
  const [authReady, setAuthReady] = useState(false);
  const [oidcSession, setOidcSession] = useState<OidcSession | null>(null);
  const [devRole, setDevRole] = useState<'pmo' | 'planner' | 'viewer'>('pmo');
  const [authMe, setAuthMe] = useState<AuthMeResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clockText, setClockText] = useState('');

  const [execData, setExecData] = useState<ExecSummary | null>(null);
  const [execTrends, setExecTrends] = useState<ExecSummary[]>([]);
  const [salesData, setSalesData] = useState<SalesSummaryResponse | null>(null);
  const [procurementData, setProcurementData] = useState<ProcurementSummaryResponse | null>(null);
  const [prodData, setProdData] = useState<ProductionPoint[]>([]);
  const [qualData, setQualData] = useState<QualityPoint[]>([]);
  const [qualTrends, setQualTrends] = useState<QualityPoint[]>([]);
  const [scmData, setScmData] = useState<ScmSummary | null>(null);
  const [scmTrends, setScmTrends] = useState<ScmSummary[]>([]);
  const [rdData, setRdData] = useState<RdSummary | null>(null);
  const [rdTrends, setRdTrends] = useState<RdSummary[]>([]);
  const [defs, setDefs] = useState<KpiDefinition[]>([]);
  const [master, setMaster] = useState<MasterSummary | null>(null);
  const [ingestLogs, setIngestLogs] = useState<IngestLogRow[]>([]);
  const [sourcesHealth, setSourcesHealth] = useState<SourceHealthRow[]>([]);
  const [issues, setIssues] = useState<EisIssue[]>([]);

  // 드릴다운 / 이슈 등록 모달 상태
  const [ddKey, setDdKey] = useState<string | null>(null);
  const [issueModal, setIssueModal] = useState<{
    open: boolean;
    title: string;
    module: string;
    priority: 'high' | 'mid' | 'low';
    kpiId?: string;
  }>({ open: false, title: '', module: '경영총괄', priority: 'mid' });
  const [savingIssue, setSavingIssue] = useState(false);

  // TV 전체화면 프리젠테이션 상태
  const [scenarios, setScenarios] = useState<Record<string, PresentationScenario>>(() => DEFAULT_SCENARIOS);
  const [presModalOpen, setPresModalOpen] = useState(false);
  const [selectedScenKey, setSelectedScenKey] = useState('A');
  const [presActive, setPresActive] = useState(false);
  const [presPaused, setPresPaused] = useState(false);
  const [presIndex, setPresIndex] = useState(0);
  const [presLeftSec, setPresLeftSec] = useState(10);
  const [presHudVisible, setPresHudVisible] = useState(false);
  const [presToast, setPresToast] = useState<string | null>(null);

  // 시계
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClockText(
        new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Asia/Seoul',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(now),
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // OIDC PKCE 콜백 처리 및 세션 초기화
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cbSession = await completeKeycloakCallback();
        let session = cbSession ?? getStoredOidcSession();
        if (session && Date.now() > session.expiresAt - 60_000) {
          session = await refreshKeycloakSession(session);
        }
        if (!active) return;
        setOidcSession(session);
        setEisAuthHeaders(
          session?.accessToken
            ? { accessToken: session.accessToken }
            : { devRole },
        );
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setAuthReady(true);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 개발용 역할 또는 OIDC 세션 변경 시 API 헤더 동기화
  useEffect(() => {
    setEisAuthHeaders(
      oidcSession?.accessToken
        ? { accessToken: oidcSession.accessToken }
        : { devRole },
    );
  }, [oidcSession, devRole]);

  // localStorage 시나리오 복원
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SCEN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, PresentationScenario>;
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          setScenarios(parsed);
          setSelectedScenKey(Object.keys(parsed)[0]);
        }
      }
    } catch {
      /* 기본 시나리오 사용 */
    }
  }, []);

  const persistScenarios = useCallback((next: Record<string, PresentationScenario>) => {
    setScenarios(next);
    try {
      localStorage.setItem(SCEN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!authReady) return;
    setLoading(true);
    setError(null);
    try {
      const [ex, exTr, sl, po, pr, qu, quTr, sc, scTr, rd, rdTr, kd, ms, ig, sh, is, me] = await Promise.all([
        eisApi.execSummary(filters.orgUnit),
        eisApi.execTrends(filters.orgUnit),
        eisApi.salesSummary(filters.orgUnit),
        eisApi.procurementSummary(),
        eisApi.productionSummary(filters.plantCode || undefined),
        eisApi.qualitySummary(filters.plantCode || undefined),
        eisApi.qualityTrends(filters.plantCode || undefined),
        eisApi.scmSummary(filters.orgUnit),
        eisApi.scmTrends(filters.orgUnit),
        eisApi.rdSummary(filters.orgUnit),
        eisApi.rdTrends(filters.orgUnit),
        eisApi.kpiDefinitions(),
        eisApi.masterSummary(),
        eisApi.ingestStatus(),
        eisApi.sourcesHealth().catch(() => []),
        eisApi.listIssues(),
        eisApi.authMe(),
      ]);
      setExecData(ex);
      setExecTrends(exTr);
      setSalesData(sl);
      setProcurementData(po);
      setProdData(pr);
      setQualData(qu);
      setQualTrends(quTr);
      setScmData(sc);
      setScmTrends(scTr);
      setRdData(rd);
      setRdTrends(rdTr);
      setDefs(kd);
      setMaster(ms);
      setIngestLogs(ig);
      setSourcesHealth(sh);
      setIssues(is);
      setAuthMe(me);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [authReady, filters.orgUnit, filters.plantCode, oidcSession, devRole]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const canWriteIssues = authMe?.canWriteIssues ?? (oidcSession?.canWriteIssues ?? devRole !== 'viewer');

  const latestProdByPlant = useMemo(() => {
    const map = new Map<string, ProductionPoint>();
    for (const row of prodData) {
      const prev = map.get(row.plant_code);
      if (!prev || row.report_date > prev.report_date) map.set(row.plant_code, row);
    }
    return Array.from(map.values());
  }, [prodData]);

  const alerts = useMemo(
    () =>
      buildThresholdAlerts({
        exec: execData,
        prodLatest: latestProdByPlant,
        qualLatest: qualData,
        scm: scmData,
        rd: rdData,
        defs,
        issues,
        salesAttainmentPct: 94.2,
      }),
    [execData, latestProdByPlant, qualData, scmData, rdData, defs, issues],
  );

  const openIssueCnt = useMemo(() => issues.filter((i) => i.status !== 'done').length, [issues]);
  const alertCnt = useMemo(() => alerts.filter((a) => a.severity === 'danger' || a.severity === 'warn').length, [alerts]);

  const ddSpec = useMemo(() => {
    if (!ddKey) return null;
    return buildDrilldownSpec(ddKey, {
      exec: execData,
      prodData,
      qualData,
      scm: scmData,
      rd: rdData,
      master,
      salesLatest: salesData?.latest ?? null,
      procurementLatest: procurementData?.latest ?? [],
    });
  }, [ddKey, execData, prodData, qualData, scmData, rdData, master, salesData, procurementData]);

  const openIssueWithDefaults = useCallback(
    (d: { module: string; title: string; kpiId?: string; priority: 'high' | 'mid' | 'low' }) => {
      if (!canWriteIssues) return;
      setDdKey(null);
      setIssueModal({ open: true, ...d });
    },
    [canWriteIssues],
  );

  const handleCreateIssue = async (payload: {
    title: string;
    module: string;
    priority: 'high' | 'mid' | 'low';
    owner: string;
    dueDate: string;
    kpiId?: string;
  }) => {
    setSavingIssue(true);
    try {
      await eisApi.createIssue(payload);
      setIssueModal((prev) => ({ ...prev, open: false }));
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingIssue(false);
    }
  };

  const handleStatusChange = async (id: number | string, status: 'open' | 'doing' | 'done') => {
    try {
      await eisApi.updateIssueStatus(id, status);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleUpdateIssue = async (
    id: number | string,
    payload: { title?: string; priority?: 'high' | 'mid' | 'low'; owner?: string; due_date?: string },
  ) => {
    try {
      await eisApi.updateIssue(id, payload);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // 프리젠테이션 제어
  const startPresentation = useCallback(
    (key: string) => {
      const sc = scenarios[key] ?? Object.values(scenarios)[0];
      if (!sc || !sc.slides.length) return;
      const targetKey = scenarios[key] ? key : Object.keys(scenarios)[0];
      setPresModalOpen(false);
      setSelectedScenKey(targetKey);
      setPresIndex(0);
      setPresLeftSec(sc.intervalSec);
      setPresPaused(false);
      setPresHudVisible(false);
      setPresActive(true);
      setTab(sc.slides[0].id);
      setPresToast(`${sc.short} 전체화면 시작 · 제어창 [H] · 일시정지 [Space] · 종료 [ESC]`);
      document.body.classList.add('eis-presentation-mode');
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    },
    [scenarios],
  );

  const stopPresentation = useCallback(() => {
    setPresActive(false);
    setPresHudVisible(false);
    setPresToast(null);
    document.body.classList.remove('eis-presentation-mode');
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!presToast) return;
    const t = setTimeout(() => setPresToast(null), 2800);
    return () => clearTimeout(t);
  }, [presToast]);

  useEffect(() => {
    if (!presActive || presPaused) return;
    const sc = scenarios[selectedScenKey];
    if (!sc || !sc.slides.length) return;
    const id = setInterval(() => {
      setPresLeftSec((prev) => {
        if (prev <= 1) {
          setPresIndex((idx) => {
            const nxt = (idx + 1) % sc.slides.length;
            setTab(sc.slides[nxt].id);
            return nxt;
          });
          return sc.intervalSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [presActive, presPaused, scenarios, selectedScenKey]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && presActive) stopPresentation();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPresModalOpen(false);
        setDdKey(null);
        if (presActive) stopPresentation();
        return;
      }
      if (!presActive) return;
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const sc = scenarios[selectedScenKey];
      if (!sc || !sc.slides.length) return;
      if (e.key === 'h' || e.key === 'H' || e.key === 'ㅗ' || e.key === '?') {
        e.preventDefault();
        setPresHudVisible((v) => !v);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setPresPaused((p) => !p);
        setPresHudVisible(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nxt = (presIndex + 1) % sc.slides.length;
        setPresIndex(nxt);
        setTab(sc.slides[nxt].id);
        setPresLeftSec(sc.intervalSec);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prv = (presIndex - 1 + sc.slides.length) % sc.slides.length;
        setPresIndex(prv);
        setTab(sc.slides[prv].id);
        setPresLeftSec(sc.intervalSec);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [presActive, presIndex, scenarios, selectedScenKey, stopPresentation]);

  const activeTabLabel = NAV_TABS.find((t) => t.id === tab)?.label ?? '경영 대시보드';

  return (
    <div className="min-h-screen flex flex-col">
      {/* STD-UI-00 GNB 헤더 (60px, #111b3d) */}
      <header
        data-ax-current-menu={activeTabLabel}
        className="eis-chrome-bar h-[60px] bg-[#111b3d] text-white px-5 flex items-center justify-between shadow-sm"
      >
        <div className="flex items-center gap-3">
          <span className="text-lg font-extrabold tracking-tight">AX-EIS</span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#1976d2] text-white">EIS HQ</span>
          <span className="hidden xl:inline text-xs text-slate-300">
            전사 경영정보시스템 · AX 전자 (PG axedp.eis)
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="hidden md:inline font-mono text-slate-300">{clockText}</span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[11px]">
            ● API LIVE
          </span>

          {/* Keycloak PKCE SSO / RBAC 역할 컨트롤 (STD-AUTH-01) */}
          {oidcSession ? (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/10 border border-white/15">
              <span className="font-bold text-slate-100">{oidcSession.username}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#1976d2] text-[10px] font-extrabold uppercase">
                {authMe?.role ?? oidcSession.role}
              </span>
              <button
                type="button"
                onClick={() => logoutKeycloak()}
                className="ml-1 px-1.5 py-0.5 rounded bg-red-500/25 hover:bg-red-500/40 text-red-200 font-semibold cursor-pointer"
              >
                로그아웃
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <select
                aria-label="개발용 RBAC 역할 선택"
                value={devRole}
                onChange={(e) => setDevRole(e.target.value as 'pmo' | 'planner' | 'viewer')}
                className="bg-[#1b2a57] border border-slate-500 rounded px-2 py-1 text-[11px] font-semibold text-white"
              >
                <option value="pmo">역할: PMO (쓰기)</option>
                <option value="planner">역할: Planner (쓰기)</option>
                <option value="viewer">역할: Viewer (읽기)</option>
              </select>
              <button
                type="button"
                onClick={() => void startKeycloakLogin()}
                className="px-2.5 py-1 rounded-md border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-600 text-emerald-100 font-bold cursor-pointer whitespace-nowrap"
              >
                SSO 로그인
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setPresModalOpen(true)}
            className="px-2.5 py-1 rounded-md border border-blue-400/50 bg-blue-500/20 hover:bg-[#1976d2] text-white font-bold cursor-pointer whitespace-nowrap"
          >
            TV 발표
          </button>
          <div className="flex items-center gap-2" data-ax-tools />
        </div>
      </header>

      {/* STD-UI-00 / 03 / 05 메뉴 탭바 (52px, #1b2a57) */}
      <nav className="eis-chrome-bar min-h-[52px] bg-[#1b2a57] text-white px-4 flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-1">
          {NAV_TABS.map((t) => {
            const active = tab === t.id;
            const badgeVal =
              t.id === 'alerts'
                ? alertCnt
                : t.id === 'issues'
                ? openIssueCnt
                : t.id === 'scenarios'
                ? Object.keys(scenarios).length
                : null;
            return (
              <button
                key={t.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-[0.85rem] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#1976d2] text-white' : 'text-slate-200 hover:bg-[#233770]'
                }`}
              >
                {t.isHome && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M3 10.5L12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
                  </svg>
                )}
                <span>{t.label}</span>
                {badgeVal !== null && badgeVal > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                      t.id === 'alerts' ? 'bg-red-500 text-white' : 'bg-white/20 text-white'
                    }`}
                  >
                    {badgeVal}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-2.5 py-1 rounded bg-[#233770] hover:bg-[#1976d2] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          새로고침
        </button>
      </nav>

      {/* 메인 콘텐츠 */}
      <main className="eis-main-container flex-1 max-w-[1440px] w-full mx-auto p-5 space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-semibold">
            API 통신 오류 — {error}
          </div>
        )}

        {loading && !execData ? (
          <div className="p-12 text-center text-sm text-[var(--ax-muted)]">경영 지표를 불러오는 중입니다...</div>
        ) : (
          <>
            {tab === 'dashboard' && (
              <DashboardView
                execData={execData}
                execTrends={execTrends}
                salesData={salesData}
                prodData={prodData}
                qualData={qualData}
                qualTrends={qualTrends}
                scmData={scmData}
                rdData={rdData}
                defs={defs}
                master={master}
                issues={issues}
                alerts={alerts}
                canWriteIssues={canWriteIssues}
                filters={filters}
                onChangeFilters={(nxt) => setFilters((prev) => ({ ...prev, ...nxt }))}
                onResetFilters={() => setFilters({ orgUnit: 'ALL', plantCode: '', customer: 'ALL', product: 'ALL', monthIdx: 5 })}
                onOpenDrilldown={(k) => setDdKey(k)}
                onNavigate={(p) => setTab(p)}
                onOpenIssueModal={openIssueWithDefaults}
              />
            )}
            {tab === 'sales' && (
              <SalesView
                execData={execData}
                execTrends={execTrends}
                salesData={salesData}
                scmTrends={scmTrends}
                master={master}
                defs={defs}
                canWriteIssues={canWriteIssues}
                onOpenDrilldown={(k) => setDdKey(k)}
                onOpenIssueModal={openIssueWithDefaults}
              />
            )}
            {tab === 'scm' && (
              <ScmView
                scmData={scmData}
                scmTrends={scmTrends}
                master={master}
                defs={defs}
                canWriteIssues={canWriteIssues}
                onOpenDrilldown={(k) => setDdKey(k)}
                onOpenIssueModal={openIssueWithDefaults}
              />
            )}
            {tab === 'procurement' && (
              <ProcurementView
                procurementData={procurementData}
                defs={defs}
                canWriteIssues={canWriteIssues}
                onOpenDrilldown={(k) => setDdKey(k)}
                onOpenIssueModal={openIssueWithDefaults}
              />
            )}
            {tab === 'production' && (
              <ProductionView
                prodData={prodData}
                plantCode={filters.plantCode}
                onChangePlant={(p) => setFilters((prev) => ({ ...prev, plantCode: p }))}
                defs={defs}
                canWriteIssues={canWriteIssues}
                onOpenDrilldown={(k) => setDdKey(k)}
                onOpenIssueModal={openIssueWithDefaults}
              />
            )}
            {tab === 'quality' && (
              <QualityView
                qualData={qualData}
                qualTrends={qualTrends}
                defs={defs}
                canWriteIssues={canWriteIssues}
                onOpenDrilldown={(k) => setDdKey(k)}
                onOpenIssueModal={openIssueWithDefaults}
              />
            )}
            {tab === 'rd' && (
              <RdView
                rdData={rdData}
                rdTrends={rdTrends}
                defs={defs}
                onOpenDrilldown={(k) => setDdKey(k)}
              />
            )}
            {tab === 'weekly' && (
              <WeeklyView
                execData={execData}
                prodData={prodData}
                qualData={qualData}
                rdData={rdData}
                defs={defs}
                issues={issues}
              />
            )}
            {tab === 'reports' && <ReportsView orgUnit={filters.orgUnit} plantCode={filters.plantCode} />}
            {tab === 'alerts' && (
              <AlertsView
                alerts={alerts}
                canWriteIssues={canWriteIssues}
                onOpenIssueModal={openIssueWithDefaults}
              />
            )}
            {tab === 'issues' && (
              <IssuesBoardView
                issues={issues}
                canWriteIssues={canWriteIssues}
                onOpenNewModal={() =>
                  openIssueWithDefaults({ module: '경영총괄', title: '', priority: 'mid' })
                }
                onStatusChange={handleStatusChange}
                onUpdateIssue={handleUpdateIssue}
              />
            )}
            {tab === 'scenarios' && (
              <ScenariosView
                scenarios={scenarios}
                onSaveScenario={(key, sc, playAfter) => {
                  const next = { ...scenarios, [key]: sc };
                  persistScenarios(next);
                  setSelectedScenKey(key);
                  if (playAfter) startPresentation(key);
                }}
                onDeleteScenario={(key) => {
                  if (Object.keys(scenarios).length <= 1) return;
                  const copy = { ...scenarios };
                  delete copy[key];
                  persistScenarios(copy);
                }}
                onResetDefaults={() => persistScenarios(DEFAULT_SCENARIOS)}
                onPlayScenario={startPresentation}
              />
            )}
            {tab === 'master' && (
              <MasterKpiView
                master={master}
                defs={defs}
                ingestLogs={ingestLogs}
                sourcesHealth={sourcesHealth}
              />
            )}
          </>
        )}
      </main>

      {/* 3단계 계층 드릴다운 드로어 */}
      <DrilldownDrawer
        spec={ddSpec}
        defs={defs}
        canWriteIssues={canWriteIssues}
        onClose={() => setDdKey(null)}
        onOpenIssue={openIssueWithDefaults}
      />

      {/* KPI 연계 이슈 등록 모달 */}
      <IssueModal
        open={issueModal.open}
        initial={{
          title: issueModal.title,
          module: issueModal.module,
          priority: issueModal.priority,
          kpiId: issueModal.kpiId,
        }}
        saving={savingIssue}
        onClose={() => setIssueModal((p) => ({ ...p, open: false }))}
        onSubmit={handleCreateIssue}
      />

      {/* TV 전체화면 프리젠테이션 모달 + HUD */}
      <PresentationModal
        open={presModalOpen}
        scenarios={scenarios}
        selectedKey={selectedScenKey}
        onSelectKey={setSelectedScenKey}
        onClose={() => setPresModalOpen(false)}
        onStart={startPresentation}
        onOpenManager={() => setTab('scenarios')}
      />

      <PresentationHud
        active={presActive}
        hudVisible={presHudVisible}
        toast={presToast}
        scenarios={scenarios}
        selectedKey={selectedScenKey}
        slideIndex={presIndex}
        leftSec={presLeftSec}
        paused={presPaused}
        onSwitchScenario={(k) => {
          const sc = scenarios[k];
          if (!sc || !sc.slides.length) return;
          setSelectedScenKey(k);
          setPresIndex(0);
          setTab(sc.slides[0].id);
          setPresLeftSec(sc.intervalSec);
        }}
        onPrev={() => {
          const sc = scenarios[selectedScenKey];
          if (!sc || !sc.slides.length) return;
          const prv = (presIndex - 1 + sc.slides.length) % sc.slides.length;
          setPresIndex(prv);
          setTab(sc.slides[prv].id);
          setPresLeftSec(sc.intervalSec);
        }}
        onNext={() => {
          const sc = scenarios[selectedScenKey];
          if (!sc || !sc.slides.length) return;
          const nxt = (presIndex + 1) % sc.slides.length;
          setPresIndex(nxt);
          setTab(sc.slides[nxt].id);
          setPresLeftSec(sc.intervalSec);
        }}
        onTogglePause={() => setPresPaused((p) => !p)}
        onHideHud={() => setPresHudVisible(false)}
        onStop={stopPresentation}
      />
    </div>
  );
}
