// AX-EIS 거버넌스·협업·관리 뷰(주간회의 요약 · 정기 보고 · 알림·이슈 · 이슈·액션 칸반 보드 · 시나리오 관리 · 기준정보·KPI 사전)를 제공한다.
'use client';

import { useState } from 'react';
import {
  eisApi,
  formatKstDate,
  type EisIssue,
  type ExecSummary,
  type IngestLogRow,
  type KpiDefinition,
  type MasterSummary,
  type ProductionPoint,
  type QualityPoint,
  type RdSummary,
  type SourceHealthRow,
} from '@/lib/eis-api';
import { evaluateKpiStatus, type AutoAlertItem } from '@/lib/kpi-thresholds';
import {
  AVAILABLE_PRESENTATION_PAGES,
  type PageId,
  type PresentationScenario,
} from '@/lib/eis-domain-data';

interface IssueTrigger {
  module: string;
  title: string;
  kpiId?: string;
  priority: 'high' | 'mid' | 'low';
}

/* ── 6. 주간 경영회의 요약 ── */
export function WeeklyView({
  execData,
  prodData,
  qualData,
  rdData,
  defs,
  issues,
}: {
  execData: ExecSummary | null;
  prodData: ProductionPoint[];
  qualData: QualityPoint[];
  rdData: RdSummary | null;
  defs: KpiDefinition[];
  issues: EisIssue[];
}) {
  const latestP01 = prodData.filter((r) => r.plant_code === 'P01').slice(-1)[0];
  const latestP02 = prodData.filter((r) => r.plant_code === 'P02').slice(-1)[0];
  const avgProd = ((Number(latestP01?.production_attainment ?? 96.6) + Number(latestP02?.production_attainment ?? 98.7)) / 2);
  const otif = Number(execData?.otif_rate ?? 98.4);
  const q01 = qualData.find((q) => q.plant_code === 'P01') ?? qualData[0];
  const q02 = qualData.find((q) => q.plant_code === 'P02') ?? qualData[1];
  const ppm = q01?.defect_rate_ppm ?? 1240;
  const claims = (q01?.claim_count ?? 3) + (q02?.claim_count ?? 1);

  const signals = [
    { kpiId: 'KPI-001', label: '월 매출 달성률', val: 94.2, display: '94.2%', meta: '목표 100% · 전주비 ▲ 0.8%p' },
    { kpiId: 'KPI-007', label: '생산 달성률', val: avgProd, display: `${avgProd.toFixed(1)}%`, meta: '목표 95% · 전월비 ▲ 0.4%p' },
    { kpiId: 'KPI-004', label: 'OTIF 납기준수율', val: otif, display: `${otif.toFixed(1)}%`, meta: '목표 95% · 정상 달성' },
    { kpiId: 'KPI-008', label: 'P01 공정 불량률', val: ppm, display: `${ppm.toLocaleString()} PPM`, meta: '기준 <1,000 PPM 초과' },
    { kpiId: 'KPI-021', label: '시장 클레임', val: claims, display: `${claims}건`, meta: '기준 <3건 · 집중 모니터링' },
    { kpiId: 'KPI-028', label: '영업이익률', val: 8.7, display: '8.7%', meta: '목표 9.0% · 전월비 ▲ 0.3%p' },
  ];

  const rows = [
    { div: '영업', name: '매출 달성률', w2: '91.5%', w3: '93.4%', w4: '94.2%', diff: '▲ 0.8%p', target: '100%', sev: '주의' },
    { div: '영업', name: '수주잔량(억)', w2: '232', w3: '239', w4: '247', diff: '▲ 8억', target: '≥200억', sev: '정상' },
    { div: '생산', name: '생산 달성률', w2: '96.5%', w3: '97.2%', w4: `${avgProd.toFixed(1)}%`, diff: '▲ 0.4%p', target: '95%', sev: '정상' },
    { div: '생산', name: 'OTIF 납기준수율', w2: '97.8%', w3: '98.1%', w4: `${otif.toFixed(1)}%`, diff: '▲ 0.3%p', target: '95%', sev: '정상' },
    { div: '품질', name: 'P01 불량률(PPM)', w2: '1,100', w3: '980', w4: ppm.toLocaleString(), diff: '▲ 260', target: '<1,000', sev: '주의' },
    { div: '품질', name: '시장 클레임(건)', w2: '3', w3: '3', w4: String(claims), diff: '▲ 1건', target: '<3', sev: '주의' },
    { div: 'R&D', name: '진행 과제 / 지연', w2: '9 / 1', w3: '9 / 1', w4: `${rdData?.project_count ?? 9} / ${rdData?.delayed_project_count ?? 1}`, diff: '유지', target: '지연 0', sev: '정상' },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">주간 경영회의 요약</h1>
          <p className="text-xs text-[var(--ax-muted)]">2026년 12월 2주차 · 전주 대비 KPI 신호등 및 경영 결정 안건</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface)] text-xs font-bold cursor-pointer print:hidden"
        >
          PDF 저장
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {signals.map((s) => {
          const ev = evaluateKpiStatus(s.kpiId, s.val, defs);
          const dotCls =
            ev.severity === 'danger' ? 'bg-red-500 shadow-[0_0_8px_#f75555]' : ev.severity === 'warn' ? 'bg-amber-400 shadow-[0_0_8px_#f0b429]' : 'bg-emerald-400 shadow-[0_0_8px_#2ecc8a]';
          const textCls =
            ev.severity === 'danger' ? 'text-red-500' : ev.severity === 'warn' ? 'text-amber-500' : 'text-emerald-500';
          return (
            <div key={s.label} className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] flex items-center gap-3.5">
              <div className={`w-4 h-4 rounded-full shrink-0 ${dotCls}`} />
              <div>
                <div className="text-xs font-bold text-[var(--ax-muted)]">{s.label}</div>
                <div className={`text-xl font-extrabold ${textCls}`}>{s.display}</div>
                <div className="text-[11px] text-[var(--ax-muted)]">{s.meta}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-3">전주 대비 주요 KPI 변동</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-2 pr-3">구분</th>
                <th className="py-2 pr-3">KPI 항목</th>
                <th className="py-2 pr-3">전전주</th>
                <th className="py-2 pr-3">전주</th>
                <th className="py-2 pr-3">금주</th>
                <th className="py-2 pr-3">변동</th>
                <th className="py-2 pr-3">목표</th>
                <th className="py-2">신호</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name} className="border-b border-[var(--ax-border)]/50">
                  <td className="py-2 pr-3">{r.div}</td>
                  <td className="py-2 pr-3 font-bold">{r.name}</td>
                  <td className="py-2 pr-3">{r.w2}</td>
                  <td className="py-2 pr-3">{r.w3}</td>
                  <td className="py-2 pr-3 font-bold">{r.w4}</td>
                  <td className="py-2 pr-3">{r.diff}</td>
                  <td className="py-2 pr-3">{r.target}</td>
                  <td className="py-2">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${r.sev === '주의' ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'}`}>
                      {r.sev}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] space-y-2.5">
        <h2 className="text-sm font-bold">핵심 이슈 및 회의 안건 (DB issue_action 실연동)</h2>
        {issues.filter((i) => i.status !== 'done').map((it) => (
          <div key={String(it.issue_id)} className="p-3 rounded-lg bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] border-l-4 border-l-[#f0b429] text-xs">
            <div className="font-bold">[{it.module}] {it.title}</div>
            <div className="text-[var(--ax-muted)] mt-0.5">
              담당 {it.owner ?? '-'} · 우선순위 {it.priority} · 기한 {formatKstDate(it.due_date)} · 상태 {it.status}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── 7. 정기 보고 ── */
export function ReportsView({
  orgUnit = 'ALL',
  plantCode,
}: {
  orgUnit?: string;
  plantCode?: string;
}) {
  const reports = [
    { kind: '주간 경영회의', cycle: '매주 월요일', last: '2026-12-07', next: '2026-12-14', owner: '경영기획팀', status: '준비중' },
    { kind: '월간 결산 보고', cycle: '익월 5일', last: '2026-12-05', next: '2027-01-05', owner: '재무팀', status: '예정' },
    { kind: '분기 경영검토 (QMR)', cycle: '분기말 익월', last: '2026-10-08', next: '2027-01-10', owner: '전 부문장', status: '예정' },
    { kind: 'R&D 기술위원회', cycle: '월 1회', last: '2026-12-10', next: '2027-01-10', owner: '연구소장', status: '완료' },
  ];
  const csvUrl = eisApi.reportExportUrl('csv', orgUnit, plantCode || undefined);
  const jsonUrl = eisApi.reportExportUrl('json', orgUnit, plantCode || undefined);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">정기 보고</h1>
          <p className="text-xs text-[var(--ax-muted)]">주간 · 월간 · 분기 경영회의 보고 자료 일정 및 CSV/JSON/PDF 내보내기</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <a
            href={csvUrl}
            download="ax-eis-report.csv"
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            CSV 다운로드 (Excel)
          </a>
          <a
            href={jsonUrl}
            download="ax-eis-report.json"
            className="px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface)] text-xs font-bold"
          >
            JSON 리포트
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface)] text-xs font-bold cursor-pointer"
          >
            PDF 인쇄
          </button>
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-3">보고 주기 및 현황</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-2 pr-3">보고 종류</th>
                <th className="py-2 pr-3">주기</th>
                <th className="py-2 pr-3">최근 보고일</th>
                <th className="py-2 pr-3">다음 보고일</th>
                <th className="py-2 pr-3">담당</th>
                <th className="py-2">상태</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.kind} className="border-b border-[var(--ax-border)]/50">
                  <td className="py-2.5 pr-3 font-bold">{r.kind}</td>
                  <td className="py-2.5 pr-3">{r.cycle}</td>
                  <td className="py-2.5 pr-3">{r.last}</td>
                  <td className="py-2.5 pr-3">{r.next}</td>
                  <td className="py-2.5 pr-3">{r.owner}</td>
                  <td className="py-2.5">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-400">{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 p-3 rounded-lg bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] text-xs text-[var(--ax-muted)]">
          Phase 2에서 UniERP·MES·QMS·SCM 전사 일배치 집계 연동 후 자동 보고서 패키징 기능이 확장됩니다.
        </div>
      </div>
    </section>
  );
}

/* ── 8. 알림 · 이슈 경보 센터 ── */
export function AlertsView({
  alerts,
  canWriteIssues = true,
  onOpenIssueModal,
}: {
  alerts: AutoAlertItem[];
  canWriteIssues?: boolean;
  onOpenIssueModal: (d: IssueTrigger) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'danger' | 'warn' | 'info'>('all');
  const visible = filter === 'all' ? alerts : alerts.filter((a) => a.severity === filter);

  const counts = {
    all: alerts.length,
    danger: alerts.filter((a) => a.severity === 'danger').length,
    warn: alerts.filter((a) => a.severity === 'warn').length,
    info: alerts.filter((a) => a.severity === 'info').length,
  };

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">알림 / 이슈 경보 센터</h1>
        <p className="text-xs text-[var(--ax-muted)]">KPI 임계치(warn/danger) 자동 감시 경보 및 미결 이슈 통합 피드</p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {([
          ['all', `전체 (${counts.all})`],
          ['danger', `위험/긴급 (${counts.danger})`],
          ['warn', `주의/경고 (${counts.warn})`],
          ['info', `정보 (${counts.info})`],
        ] as const).map(([k, lb]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer border ${
              filter === k
                ? 'bg-[#1976d2] border-[#1976d2] text-white'
                : 'bg-[var(--ax-surface)] border-[var(--ax-border)] text-[var(--ax-muted)]'
            }`}
          >
            {lb}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {visible.map((al) => {
          const leftBorder =
            al.severity === 'danger' ? 'border-l-[#f75555]' : al.severity === 'warn' ? 'border-l-[#f0b429]' : 'border-l-[#4f8ef7]';
          const pill =
            al.severity === 'danger' ? 'bg-red-500/15 text-red-500' : al.severity === 'warn' ? 'bg-amber-500/15 text-amber-500' : 'bg-blue-500/15 text-blue-400';
          return (
            <div key={al.id} className={`p-4 rounded-xl bg-[var(--ax-surface)] border border-[var(--ax-border)] border-l-4 ${leftBorder} flex flex-wrap items-center justify-between gap-3`}>
              <div className="space-y-1 flex-1 min-w-[240px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${pill}`}>{al.statusLabel}</span>
                  <span className="text-sm font-bold">{al.title}</span>
                </div>
                <p className="text-xs text-[var(--ax-muted)]">{al.desc}</p>
                <div className="text-[11px] text-[var(--ax-muted)]">{al.time} · 모듈 {al.module}</div>
              </div>
              {al.source === 'threshold' && (
                <button
                  type="button"
                  disabled={!canWriteIssues}
                  onClick={() => onOpenIssueModal({ module: al.module, title: al.title, kpiId: al.kpiId, priority: al.severity === 'danger' ? 'high' : 'mid' })}
                  className="px-3 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {canWriteIssues ? '이슈로 전환' : '쓰기 권한 필요'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ── 9. 이슈 · 액션 보드 (SCR-006 칸반 + 필터 + 인라인 편집 CRUD) ── */
export function IssuesBoardView({
  issues,
  canWriteIssues = true,
  onOpenNewModal,
  onStatusChange,
  onUpdateIssue,
}: {
  issues: EisIssue[];
  canWriteIssues?: boolean;
  onOpenNewModal: () => void;
  onStatusChange: (id: number | string, next: 'open' | 'doing' | 'done') => Promise<void>;
  onUpdateIssue: (
    id: number | string,
    payload: { title?: string; priority?: 'high' | 'mid' | 'low'; owner?: string; due_date?: string },
  ) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [priFilter, setPriFilter] = useState<'ALL' | 'high' | 'mid' | 'low'>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editOwner, setEditOwner] = useState('');
  const [editPriority, setEditPriority] = useState<'high' | 'mid' | 'low'>('mid');
  const [editDue, setEditDue] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const cols: Array<{ key: 'open' | 'doing' | 'done'; label: string }> = [
    { key: 'open', label: '등록 (Open)' },
    { key: 'doing', label: '진행 중 (Doing)' },
    { key: 'done', label: '종결 (Done)' },
  ];

  const modules = Array.from(new Set(issues.map((i) => i.module)));
  const filteredIssues = issues.filter((it) => {
    if (moduleFilter !== 'ALL' && it.module !== moduleFilter) return false;
    if (priFilter !== 'ALL' && it.priority !== priFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${it.title} ${it.owner ?? ''} ${it.module} ${it.kpi_id ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const priBar = (p: EisIssue['priority']) =>
    p === 'high' ? 'border-l-[#f75555]' : p === 'mid' ? 'border-l-[#f0b429]' : 'border-l-[#2ecc8a]';

  const startEdit = (it: EisIssue) => {
    setEditingId(String(it.issue_id));
    setEditTitle(it.title);
    setEditOwner(it.owner ?? '');
    setEditPriority(it.priority);
    const rawDue = formatKstDate(it.due_date);
    setEditDue(rawDue === '-' ? '' : rawDue);
  };

  const saveEdit = async (id: number | string) => {
    if (!editTitle.trim()) return;
    setSavingEdit(true);
    try {
      await onUpdateIssue(id, {
        title: editTitle.trim(),
        owner: editOwner.trim() || undefined,
        priority: editPriority,
        due_date: editDue || undefined,
      });
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">이슈 · 액션 보드</h1>
          <p className="text-xs text-[var(--ax-muted)]">등록 → 진행 → 종결 흐름 관리 · 쓰기 허용 테이블 issue_action (DEC-004)</p>
        </div>
        <div className="flex items-center gap-2">
          {!canWriteIssues && (
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-500 text-[11px] font-bold">
              읽기 전용 (PMO/Planner/Admin 권한 필요)
            </span>
          )}
          <button
            type="button"
            disabled={!canWriteIssues}
            onClick={onOpenNewModal}
            className="px-3.5 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            + 이슈 등록
          </button>
        </div>
      </div>

      {/* 이슈 필터 바 */}
      <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[var(--ax-surface)] border border-[var(--ax-border)] text-xs">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="제목·담당자·KPI 검색"
          className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)]"
        />
        <select
          aria-label="이슈 모듈 필터"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)]"
        >
          <option value="ALL">전체 모듈</option>
          {modules.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <select
          aria-label="이슈 우선순위 필터"
          value={priFilter}
          onChange={(e) => setPriFilter(e.target.value as 'ALL' | 'high' | 'mid' | 'low')}
          className="px-2.5 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)]"
        >
          <option value="ALL">전체 우선순위</option>
          <option value="high">긴급 (High)</option>
          <option value="mid">보통 (Mid)</option>
          <option value="low">낮음 (Low)</option>
        </select>
        <span className="text-[var(--ax-muted)] font-semibold">{filteredIssues.length}건 표시</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {cols.map((col) => {
          const list = filteredIssues.filter((it) => it.status === col.key);
          return (
            <div key={col.key} className="rounded-xl p-3.5 bg-[var(--ax-surface)] border border-[var(--ax-border)] space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--ax-border)]">
                <span className="text-sm font-bold">{col.label}</span>
                <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-[var(--ax-surface-alt)] border border-[var(--ax-border)]">
                  {list.length}
                </span>
              </div>
              {list.length === 0 ? (
                <div className="text-xs text-[var(--ax-muted)] py-6 text-center">항목 없음</div>
              ) : (
                list.map((it) => {
                  const isEditing = editingId === String(it.issue_id);
                  return (
                    <div
                      key={String(it.issue_id)}
                      className={`p-3 rounded-lg bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] border-l-4 ${priBar(it.priority)} space-y-2`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ax-muted)]">
                        <span className="font-bold text-[var(--ax-text)]">[{it.module}]</span>
                        <div className="flex items-center gap-1.5">
                          {it.kpi_id && <span className="font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400">{it.kpi_id}</span>}
                          {canWriteIssues && !isEditing && (
                            <button
                              type="button"
                              onClick={() => startEdit(it)}
                              className="px-1.5 py-0.5 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)] text-[10px] font-bold cursor-pointer"
                            >
                              수정
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2 text-xs">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-2 py-1 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)]"
                          />
                          <div className="grid grid-cols-3 gap-1.5">
                            <input
                              type="text"
                              value={editOwner}
                              onChange={(e) => setEditOwner(e.target.value)}
                              placeholder="담당자"
                              className="px-2 py-1 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)]"
                            />
                            <select
                              value={editPriority}
                              onChange={(e) => setEditPriority(e.target.value as 'high' | 'mid' | 'low')}
                              className="px-1.5 py-1 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)]"
                            >
                              <option value="high">긴급</option>
                              <option value="mid">보통</option>
                              <option value="low">낮음</option>
                            </select>
                            <input
                              type="date"
                              value={editDue}
                              onChange={(e) => setEditDue(e.target.value)}
                              className="px-1.5 py-1 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)]"
                            />
                          </div>
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-1 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)] text-[11px] cursor-pointer"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void saveEdit(it.issue_id)}
                              className="px-2.5 py-1 rounded bg-[#1976d2] text-white text-[11px] font-bold cursor-pointer"
                            >
                              {savingEdit ? '저장 중' : '저장'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="text-xs font-bold leading-snug">{it.title}</div>
                          <div className="text-[11px] text-[var(--ax-muted)]">
                            담당 {it.owner ?? '미지정'} · 기한 {formatKstDate(it.due_date)}
                          </div>
                        </>
                      )}

                      <div className="flex justify-end gap-1.5 pt-1">
                        {it.status === 'open' && (
                          <button type="button" disabled={!canWriteIssues} onClick={() => void onStatusChange(it.issue_id, 'doing')} className="px-2.5 py-1 rounded bg-[#1976d2] text-white text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                            진행 시작 ▶
                          </button>
                        )}
                        {it.status === 'doing' && (
                          <button type="button" disabled={!canWriteIssues} onClick={() => void onStatusChange(it.issue_id, 'done')} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                            종결 ✓
                          </button>
                        )}
                        {it.status === 'done' && (
                          <button type="button" disabled={!canWriteIssues} onClick={() => void onStatusChange(it.issue_id, 'doing')} className="px-2.5 py-1 rounded border border-[var(--ax-border)] bg-[var(--ax-surface)] text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                            재오픈 ↩
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ── 10. 프리젠테이션 시나리오 관리 ── */
export function ScenariosView({
  scenarios,
  onSaveScenario,
  onDeleteScenario,
  onResetDefaults,
  onPlayScenario,
}: {
  scenarios: Record<string, PresentationScenario>;
  onSaveScenario: (key: string, sc: PresentationScenario, playAfter: boolean) => void;
  onDeleteScenario: (key: string) => void;
  onResetDefaults: () => void;
  onPlayScenario: (key: string) => void;
}) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [code, setCode] = useState('D');
  const [name, setName] = useState('');
  const [intervalSec, setIntervalSec] = useState(10);
  const [slides, setSlides] = useState<PageId[]>(['dashboard', 'sales', 'production', 'quality']);

  const resetForm = () => {
    setEditingKey(null);
    const nextCode = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((ch) => !scenarios[ch]) ?? `S${Object.keys(scenarios).length + 1}`;
    setCode(nextCode);
    setName('');
    setIntervalSec(10);
    setSlides(['dashboard', 'sales', 'production', 'quality']);
  };

  const editForm = (k: string) => {
    const sc = scenarios[k];
    if (!sc) return;
    setEditingKey(k);
    setCode(k);
    setName(sc.name);
    setIntervalSec(sc.intervalSec);
    setSlides(sc.slides.map((s) => s.id));
  };

  const toggleSlide = (id: PageId) => {
    setSlides((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveSlide = (idx: number, delta: number) => {
    const nxt = idx + delta;
    if (nxt < 0 || nxt >= slides.length) return;
    const copy = [...slides];
    [copy[idx], copy[nxt]] = [copy[nxt], copy[idx]];
    setSlides(copy);
  };

  const handleSave = (playAfter: boolean) => {
    if (!slides.length) return;
    const cleanKey = (editingKey ?? code).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'D';
    const mapped = slides.map((id) => AVAILABLE_PRESENTATION_PAGES.find((p) => p.id === id) ?? { id, label: id });
    onSaveScenario(
      cleanKey,
      {
        name: name.trim() || `시나리오 ${cleanKey} · 사용자 정의 월보드`,
        short: `시나리오 ${cleanKey}`,
        intervalSec: Math.min(300, Math.max(3, intervalSec)),
        slides: mapped,
      },
      playAfter,
    );
    if (!playAfter) resetForm();
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">월보드 · 프리젠테이션 시나리오 관리</h1>
          <p className="text-xs text-[var(--ax-muted)]">전체화면 순환 재생 시나리오를 생성·수정·삭제하고 즉시 재생합니다. 재생 중 [H]로 제어 바를 전환합니다.</p>
        </div>
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={onResetDefaults} className="px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface)] font-semibold cursor-pointer">
            기본(A·B·C) 초기화
          </button>
          <button type="button" onClick={resetForm} className="px-3 py-1.5 rounded-lg bg-[#1976d2] text-white font-bold cursor-pointer">
            + 새 시나리오
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] space-y-3">
          <h2 className="text-sm font-bold">등록된 시나리오 ({Object.keys(scenarios).length}개)</h2>
          {Object.entries(scenarios).map(([k, sc]) => (
            <div key={k} className="p-3.5 rounded-xl bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-400">{sc.short}</span>
                  <strong className="text-xs">{sc.name}</strong>
                </div>
                <span className="text-[11px] text-[var(--ax-muted)]">{sc.slides.length}개 화면 · {sc.intervalSec}초</span>
              </div>
              <div className="text-xs text-[var(--ax-muted)]">{sc.slides.map((s, i) => `${i + 1}. ${s.label}`).join(' → ')}</div>
              <div className="flex gap-2 text-xs pt-1">
                <button type="button" onClick={() => onPlayScenario(k)} className="px-3 py-1 rounded-lg bg-[#1976d2] text-white font-bold cursor-pointer">
                  ▶ 전체화면 재생
                </button>
                <button type="button" onClick={() => editForm(k)} className="px-3 py-1 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface)] cursor-pointer">
                  수정
                </button>
                <button type="button" onClick={() => onDeleteScenario(k)} className="px-3 py-1 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface)] text-red-400 cursor-pointer">
                  삭제
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)] space-y-3">
          <h2 className="text-sm font-bold">{editingKey ? `시나리오 ${editingKey} 수정` : '새 시나리오 생성'}</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-[var(--ax-muted)]">시나리오 코드</label>
              <input
                value={code}
                readOnly={Boolean(editingKey)}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-[var(--ax-muted)]">전환 간격 (초)</label>
              <input
                type="number"
                min={3}
                max={300}
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value) || 10)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)]"
              />
            </div>
          </div>
          <div className="space-y-1 text-xs">
            <label className="font-bold text-[var(--ax-muted)]">시나리오 명칭</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 시나리오 D · 품질·생산 주간 집중 관제"
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)]"
            />
          </div>
          <div className="space-y-1.5 text-xs">
            <label className="font-bold text-[var(--ax-muted)]">포함할 화면 (클릭해 추가/제거)</label>
            <div className="flex flex-wrap gap-1.5">
              {AVAILABLE_PRESENTATION_PAGES.map((p) => {
                const picked = slides.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleSlide(p.id)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                      picked ? 'bg-blue-500/15 border-[#4f8ef7] text-[#4f8ef7]' : 'bg-[var(--ax-surface-alt)] border-[var(--ax-border)]'
                    }`}
                  >
                    {picked ? '✓ ' : '+ '}{p.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <label className="font-bold text-[var(--ax-muted)]">선택된 재생 순서 ({slides.length}개)</label>
            <div className="space-y-1.5 p-2.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] min-h-[72px]">
              {slides.map((id, idx) => {
                const label = AVAILABLE_PRESENTATION_PAGES.find((p) => p.id === id)?.label ?? id;
                return (
                  <div key={`${id}-${idx}`} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[var(--ax-surface)] border border-[var(--ax-border)]">
                    <span><strong>{idx + 1}.</strong> {label}</span>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => moveSlide(idx, -1)} className="px-1.5 py-0.5 rounded border border-[var(--ax-border)] cursor-pointer">▲</button>
                      <button type="button" onClick={() => moveSlide(idx, 1)} className="px-1.5 py-0.5 rounded border border-[var(--ax-border)] cursor-pointer">▼</button>
                      <button type="button" onClick={() => setSlides((s) => s.filter((_, i) => i !== idx))} className="px-1.5 py-0.5 rounded border border-[var(--ax-border)] cursor-pointer">✕</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1 text-xs">
            <button type="button" onClick={() => handleSave(false)} className="px-3.5 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] font-bold cursor-pointer">
              저장
            </button>
            <button type="button" onClick={() => handleSave(true)} className="px-3.5 py-1.5 rounded-lg bg-[#1976d2] text-white font-bold cursor-pointer">
              ▶ 저장 후 즉시 재생
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── 11. 표준 기준정보 · KPI 사전 ── */
export function MasterKpiView({
  master,
  defs,
  ingestLogs = [],
  sourcesHealth = [],
}: {
  master: MasterSummary | null;
  defs: KpiDefinition[];
  ingestLogs?: IngestLogRow[];
  sourcesHealth?: SourceHealthRow[];
}) {
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">표준 기준정보 · KPI 사전</h1>
        <p className="text-xs text-[var(--ax-muted)]">MDM 동기화 차원(dim_org_unit · dim_plant · dim_product · dim_customer) 및 KPI 임계치 사전</p>
      </div>

      {sourcesHealth.length > 0 && (
        <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
          <h2 className="text-sm font-bold mb-2">원천 도메인 API 연계 가용성 (STD-ARC-07)</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
            {sourcesHealth.map((src) => {
              const ok = src.status === 'online';
              return (
                <div key={src.system} className="p-2.5 rounded-lg bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold">{src.system}</div>
                    <div className="text-[10px] text-[var(--ax-muted)] truncate max-w-[140px]">{src.url.replace(/^http:\/\/127\.0\.0\.1/, '')}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ok ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                    {src.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
        <h2 className="text-sm font-bold mb-2">KPI 기준정보 사전 ({defs.length}건 · 임계치 경보 기준)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-1.5 pr-2">ID</th>
                <th className="py-1.5 pr-2">KPI명</th>
                <th className="py-1.5 pr-2">산식</th>
                <th className="py-1.5 pr-2">주의 / 위험</th>
                <th className="py-1.5 pr-2">원천</th>
                <th className="py-1.5">드릴다운 차원</th>
              </tr>
            </thead>
            <tbody>
              {defs.map((d) => (
                <tr key={d.kpi_id} className="border-b border-[var(--ax-border)]/50">
                  <td className="py-1.5 pr-2 font-mono font-semibold">{d.kpi_id}</td>
                  <td className="py-1.5 pr-2 font-semibold">{d.kpi_name}</td>
                  <td className="py-1.5 pr-2">{d.formula}</td>
                  <td className="py-1.5 pr-2 font-mono">
                    {d.threshold_dir === 'info'
                      ? '정보성'
                      : `${d.threshold_dir === 'high' ? '≥' : '<'}${d.warn_threshold} / ${d.threshold_dir === 'high' ? '≥' : '<'}${d.danger_threshold} ${d.unit}`}
                  </td>
                  <td className="py-1.5 pr-2">{d.source_system}</td>
                  <td className="py-1.5">{d.dd_dimensions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl p-4 bg-[var(--ax-surface)] border border-[var(--ax-border)]">
        <h2 className="text-sm font-bold mb-2">도메인 집계 파이프라인 수집 이력 ({ingestLogs.length}건)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                <th className="py-1.5 pr-2">원천 시스템</th>
                <th className="py-1.5 pr-2">도메인</th>
                <th className="py-1.5 pr-2">기준일</th>
                <th className="py-1.5 pr-2">범위 코드</th>
                <th className="py-1.5 pr-2">상태</th>
                <th className="py-1.5">수집 시각</th>
              </tr>
            </thead>
            <tbody>
              {ingestLogs.map((l) => (
                <tr key={String(l.ingest_id)} className="border-b border-[var(--ax-border)]/50">
                  <td className="py-1.5 pr-2 font-bold">{l.source_system}</td>
                  <td className="py-1.5 pr-2 font-mono">{l.domain}</td>
                  <td className="py-1.5 pr-2">{formatKstDate(l.report_date)}</td>
                  <td className="py-1.5 pr-2 font-mono">{l.scope_code}</td>
                  <td className="py-1.5 pr-2">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500">{l.status}</span>
                  </td>
                  <td className="py-1.5 text-[var(--ax-muted)]">{formatKstDate(l.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
