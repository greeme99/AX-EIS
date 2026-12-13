// AX-EIS 공통 드로어/모달 — 3단계 계층 드릴다운, KPI 연계 이슈 등록 모달, TV 전체화면 프리젠테이션 모달·HUD를 제공한다.
'use client';

import { useEffect, useState } from 'react';
import type { KpiDefinition } from '@/lib/eis-api';
import { evaluateKpiStatus, severityStyle } from '@/lib/kpi-thresholds';
import type { DrilldownSpec, PresentationScenario } from '@/lib/eis-domain-data';
import { KpiGauge, TrendBarLineChart } from './charts/EisCharts';

/* ── 1. 3단계 계층 드릴다운 드로어 ── */
export function DrilldownDrawer({
  spec,
  defs,
  canWriteIssues = true,
  onClose,
  onOpenIssue,
}: {
  spec: DrilldownSpec | null;
  defs: KpiDefinition[];
  canWriteIssues?: boolean;
  onClose: () => void;
  onOpenIssue: (defaults: { module: string; title: string; kpiId: string; priority: 'high' | 'mid' | 'low' }) => void;
}) {
  const [levelIdx, setLevelIdx] = useState<0 | 1 | 2>(0);
  const [selectedParent, setSelectedParent] = useState<string | null>(null);

  useEffect(() => {
    setLevelIdx(0);
    setSelectedParent(null);
  }, [spec?.key]);

  if (!spec) return null;

  const evalResult = evaluateKpiStatus(spec.kpiId, spec.currentValue, defs);
  const style = severityStyle(evalResult.severity);
  const activeLevel = spec.levels[levelIdx];

  const handleRowClick = (rowLabel: string) => {
    if (levelIdx < 2) {
      setSelectedParent(rowLabel);
      setLevelIdx((levelIdx + 1) as 0 | 1 | 2);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${spec.title} 상세 드릴다운`}
        className="relative z-10 w-full max-w-[600px] h-full bg-[var(--ax-surface)] border-l border-[var(--ax-border)] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--ax-border)] flex items-center gap-3">
          <div className="w-1.5 h-10 rounded-full shrink-0" style={{ background: style.accent }} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--ax-surface-alt)] border border-[var(--ax-border)]">
                {spec.kpiId}
              </span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${style.pillBg} ${style.pillText}`}>
                {evalResult.badgeLabel}
              </span>
              <span className="text-[11px] text-[var(--ax-muted)]">{evalResult.summary}</span>
            </div>
            <h2 className="text-base font-extrabold mt-1 truncate">{spec.title}</h2>
            <p className="text-xs text-[var(--ax-muted)]">{spec.sub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="드릴다운 닫기"
            className="w-8 h-8 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm font-bold cursor-pointer hover:border-[#1976d2]"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 게이지 + 핵심 지표 */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center">
            <div className="sm:col-span-2 rounded-xl p-3 bg-[var(--ax-surface-alt)] border border-[var(--ax-border)]">
              <KpiGauge
                value={spec.currentValue}
                min={spec.gaugeMin}
                max={spec.gaugeMax}
                warn={evalResult.spec.warn}
                danger={evalResult.spec.danger}
                dir={evalResult.spec.dir}
                unit={spec.unit}
              />
            </div>
            <div className="sm:col-span-3 grid grid-cols-2 gap-2.5">
              {spec.stats.map((st) => (
                <div key={st.label} className="rounded-xl p-3 bg-[var(--ax-surface-alt)] border border-[var(--ax-border)]">
                  <div className="text-[11px] text-[var(--ax-muted)]">{st.label}</div>
                  <div className="text-lg font-extrabold mt-0.5">{st.value}</div>
                  <div className="text-[11px] text-[var(--ax-muted)] mt-0.5">{st.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 월별 추이 차트 */}
          <div className="rounded-xl p-4 bg-[var(--ax-surface-alt)] border border-[var(--ax-border)]">
            <div className="text-xs font-bold mb-2">{spec.chartTitle}</div>
            <TrendBarLineChart
              labels={spec.labels}
              primary={spec.actual}
              primaryLabel="실적"
              primaryType={spec.chartType}
              primaryColor={style.accent}
              secondary={spec.target}
              secondaryLabel="목표"
              warnLine={evalResult.spec.warn}
              dangerLine={evalResult.spec.danger}
              unit={spec.unit}
              height={190}
            />
          </div>

          {/* 3단계 계층 드릴다운 브레드크럼 + 테이블 */}
          <div className="rounded-xl p-4 bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs">
                {spec.levels.map((lv, idx) => (
                  <div key={lv.dimensionLabel} className="flex items-center gap-1.5">
                    {idx > 0 && <span className="text-[var(--ax-muted)]">→</span>}
                    <button
                      type="button"
                      onClick={() => {
                        setLevelIdx(idx as 0 | 1 | 2);
                        if (idx === 0) setSelectedParent(null);
                      }}
                      className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                        levelIdx === idx
                          ? 'bg-[#1976d2] text-white'
                          : 'bg-[var(--ax-surface)] border border-[var(--ax-border)] text-[var(--ax-muted)] hover:text-[var(--ax-text)]'
                      }`}
                    >
                      {idx + 1}차 {lv.dimensionLabel}
                    </button>
                  </div>
                ))}
              </div>
              {selectedParent && levelIdx > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-blue-500/15 text-blue-400 font-semibold">
                  선택 맥락: {selectedParent}
                </span>
              )}
            </div>

            <div className="text-xs font-bold">{activeLevel.levelTitle}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--ax-border)] text-left text-[var(--ax-muted)]">
                    {activeLevel.headers.map((h) => (
                      <th key={h} className="py-2 pr-2 font-semibold">{h}</th>
                    ))}
                    {levelIdx < 2 && <th className="py-2 text-right">드릴다운</th>}
                  </tr>
                </thead>
                <tbody>
                  {activeLevel.rows.map((r) => {
                    const rowTone =
                      r.severity === 'danger'
                        ? 'text-red-500 font-bold'
                        : r.severity === 'warn'
                        ? 'text-amber-500 font-bold'
                        : 'text-emerald-500 font-semibold';
                    return (
                      <tr
                        key={r.id}
                        onClick={() => handleRowClick(r.cells[0])}
                        className={`border-b border-[var(--ax-border)]/50 ${
                          levelIdx < 2 ? 'cursor-pointer hover:bg-[var(--ax-surface)]' : ''
                        }`}
                      >
                        {r.cells.map((c, ci) => (
                          <td key={ci} className={`py-2 pr-2 ${ci === r.cells.length - 1 ? rowTone : ''}`}>
                            {c}
                          </td>
                        ))}
                        {levelIdx < 2 && (
                          <td className="py-2 text-right text-[11px] text-[#4f8ef7] font-semibold">하위 →</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 시사점 */}
          <div className="rounded-xl p-4 bg-[var(--ax-surface-alt)] border border-[var(--ax-border)] space-y-2">
            <div className="text-xs font-bold">시사점 및 권고 조치</div>
            {spec.insights.map((ins, idx) => (
              <div key={idx} className="flex items-start gap-2 text-xs">
                <span
                  className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                  style={{
                    background:
                      ins.severity === 'danger'
                        ? '#f75555'
                        : ins.severity === 'warn'
                        ? '#f0b429'
                        : ins.severity === 'normal'
                        ? '#2ecc8a'
                        : '#4f8ef7',
                  }}
                />
                <span className="leading-relaxed">{ins.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--ax-border)] flex items-center justify-between bg-[var(--ax-surface-alt)]">
          <span className="text-[11px] text-[var(--ax-muted)]">차원 경로: {evalResult.spec.ddDimensions}</span>
          <button
            type="button"
            disabled={!canWriteIssues}
            title={canWriteIssues ? '이 KPI로 이슈 등록' : 'PMO/Planner/Admin 권한 필요'}
            onClick={() =>
              onOpenIssue({
                module: spec.module,
                title: `[${spec.kpiId} ${evalResult.badgeLabel}] ${spec.title} 원인 분석 및 개선 조치`,
                kpiId: spec.kpiId,
                priority: evalResult.severity === 'danger' ? 'high' : 'mid',
              })
            }
            className="px-3.5 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {canWriteIssues ? '이 KPI로 이슈 등록' : '이슈 등록 (권한 필요)'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ── 2. 이슈 등록 모달 ── */
export function IssueModal({
  open,
  initial,
  saving,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial: { title: string; module: string; priority: 'high' | 'mid' | 'low'; kpiId?: string };
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    module: string;
    priority: 'high' | 'mid' | 'low';
    owner: string;
    dueDate: string;
    kpiId?: string;
  }) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial.title);
  const [module, setModule] = useState(initial.module);
  const [priority, setPriority] = useState<'high' | 'mid' | 'low'>(initial.priority);
  const [owner, setOwner] = useState('경영관리');
  const [dueDate, setDueDate] = useState('2026-12-28');

  useEffect(() => {
    if (open) {
      setTitle(initial.title);
      setModule(initial.module);
      setPriority(initial.priority);
    }
  }, [open, initial]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          void onSubmit({
            title: title.trim(),
            module,
            priority,
            owner: owner.trim(),
            dueDate,
            kpiId: initial.kpiId,
          });
        }}
        className="relative z-10 w-full max-w-[460px] rounded-2xl bg-[var(--ax-surface)] border border-[var(--ax-border)] p-5 shadow-2xl space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold">경영 이슈 · 액션 등록</h3>
          {initial.kpiId && (
            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-blue-500/15 text-blue-400">
              연계 {initial.kpiId}
            </span>
          )}
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[var(--ax-muted)]">제목</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="이슈 제목 입력"
            className="w-full px-3 py-2 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ax-muted)]">모듈</label>
            <select
              value={module}
              onChange={(e) => setModule(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
            >
              {['경영총괄', '영업', 'SCM', '생산·출하', '품질', 'R&D', '구매'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ax-muted)]">우선순위</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'high' | 'mid' | 'low')}
              className="w-full px-2.5 py-2 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
            >
              <option value="high">긴급 (높음)</option>
              <option value="mid">보통 (중간)</option>
              <option value="low">낮음</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ax-muted)]">담당자</label>
            <input
              type="text"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--ax-muted)]">완료 기한</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-xs font-semibold cursor-pointer"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? '저장 중...' : '이슈 등록'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ── 3. 프리젠테이션 시나리오 선택 모달 ── */
export function PresentationModal({
  open,
  scenarios,
  selectedKey,
  onSelectKey,
  onClose,
  onStart,
  onOpenManager,
}: {
  open: boolean;
  scenarios: Record<string, PresentationScenario>;
  selectedKey: string;
  onSelectKey: (key: string) => void;
  onClose: () => void;
  onStart: (key: string) => void;
  onOpenManager: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/65 backdrop-blur-[3px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="프리젠테이션 모드 시나리오 선택"
        className="relative z-10 w-full max-w-[640px] rounded-2xl bg-[var(--ax-surface)] border border-[var(--ax-border)] p-6 shadow-2xl space-y-4"
      >
        <div>
          <h3 className="text-lg font-extrabold">TV · 모니터 전체화면 프리젠테이션 모드</h3>
          <p className="text-xs text-[var(--ax-muted)] mt-1">
            재생할 시나리오를 선택하면 전체화면으로 전환되며 설정 간격마다 자동 순환합니다. 단축키 [H]로 제어 바를 숨김·표시할 수 있습니다.
          </p>
        </div>
        <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
          {Object.entries(scenarios).map(([key, sc]) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelectKey(key)}
              className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                selectedKey === key
                  ? 'border-[#4f8ef7] bg-blue-500/10 ring-2 ring-blue-500/25'
                  : 'border-[var(--ax-border)] bg-[var(--ax-surface-alt)] hover:border-[#4f8ef7]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">{sc.name}</strong>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-400">
                  {sc.slides.length}개 화면 · {sc.intervalSec}초 간격
                </span>
              </div>
              <div className="text-xs text-[var(--ax-muted)] mt-1">
                {sc.slides.map((s) => s.label).join(' → ')}
              </div>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenManager();
            }}
            className="px-3.5 py-2 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-xs font-semibold cursor-pointer"
          >
            시나리오 생성·수정·삭제
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[var(--ax-border)] bg-[var(--ax-surface-alt)] text-xs font-semibold cursor-pointer"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={() => onStart(selectedKey)}
              className="px-4 py-2 rounded-lg bg-[#1976d2] hover:bg-[#1565c0] text-white text-xs font-bold cursor-pointer"
            >
              전체화면 시작 ▶
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 4. 프리젠테이션 하단 제어 HUD + 토스트 ── */
export function PresentationHud({
  active,
  hudVisible,
  toast,
  scenarios,
  selectedKey,
  slideIndex,
  leftSec,
  paused,
  onSwitchScenario,
  onPrev,
  onNext,
  onTogglePause,
  onHideHud,
  onStop,
}: {
  active: boolean;
  hudVisible: boolean;
  toast: string | null;
  scenarios: Record<string, PresentationScenario>;
  selectedKey: string;
  slideIndex: number;
  leftSec: number;
  paused: boolean;
  onSwitchScenario: (k: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePause: () => void;
  onHideHud: () => void;
  onStop: () => void;
}) {
  if (!active) return null;
  const sc = scenarios[selectedKey];
  if (!sc || !sc.slides.length) return null;
  const slide = sc.slides[slideIndex % sc.slides.length];
  const pct = Math.max(0, Math.min(100, (leftSec / Math.max(1, sc.intervalSec)) * 100));

  return (
    <>
      {toast && !hudVisible && (
        <div className="fixed left-1/2 bottom-5 -translate-x-1/2 z-50 rounded-full px-4 py-2 text-xs font-semibold bg-[#111b3d]/90 text-slate-100 border border-blue-400/35 shadow-xl pointer-events-none">
          {toast}
        </div>
      )}
      {hudVisible && (
        <div className="fixed left-1/2 bottom-5 -translate-x-1/2 z-50 min-w-[540px] max-w-[95vw] rounded-xl px-4 py-2.5 bg-[#111b3d]/95 text-slate-100 border border-blue-400/45 shadow-2xl backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <span className="px-2 py-0.5 rounded-full bg-[#1976d2] text-white text-[11px]">{sc.short}</span>
              <span>{slide.label}</span>
              <span className="text-blue-300">({slideIndex + 1}/{sc.slides.length})</span>
              <span className="text-emerald-400">{paused ? '정지됨' : `${leftSec}s`}</span>
            </div>
            <div className="flex items-center gap-1">
              {Object.keys(scenarios).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onSwitchScenario(k)}
                  className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                    k === selectedKey
                      ? 'bg-[#4f8ef7] border-[#4f8ef7] text-white'
                      : 'bg-white/10 border-white/20 text-slate-200'
                  }`}
                >
                  {k}
                </button>
              ))}
              <button type="button" onClick={onPrev} className="px-2 py-1 rounded text-[11px] font-bold bg-white/10 border border-white/20 cursor-pointer">◀ 이전</button>
              <button type="button" onClick={onTogglePause} className="px-2 py-1 rounded text-[11px] font-bold bg-white/10 border border-white/20 cursor-pointer">
                {paused ? '▶ 재개' : '⏸ 일시정지'}
              </button>
              <button type="button" onClick={onNext} className="px-2 py-1 rounded text-[11px] font-bold bg-white/10 border border-white/20 cursor-pointer">다음 ▶</button>
              <button type="button" onClick={onHideHud} className="px-2 py-1 rounded text-[11px] font-bold bg-white/10 border border-white/20 cursor-pointer">숨기기 (H)</button>
              <button type="button" onClick={onStop} className="px-2 py-1 rounded text-[11px] font-bold bg-red-500/25 border border-red-400/50 text-red-200 cursor-pointer">✕ 종료</button>
            </div>
          </div>
          <div className="h-1 mt-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#4f8ef7] to-[#2ecc8a] transition-all duration-700"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </>
  );
}
