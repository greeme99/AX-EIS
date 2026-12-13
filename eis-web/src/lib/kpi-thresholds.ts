// KPI 기준정보(warn/danger/dir) 기반 상태 판정 및 예외 경보 자동 생성 엔진을 제공한다.
import type {
  EisIssue,
  ExecSummary,
  KpiDefinition,
  ProductionPoint,
  QualityPoint,
  RdSummary,
  ScmSummary,
} from './eis-api';

export type KpiSeverity = 'normal' | 'warn' | 'danger' | 'info';

export interface ThresholdSpec {
  kpiId: string;
  name: string;
  unit: string;
  warn: number | null;
  danger: number | null;
  dir: 'low' | 'high' | 'info';
  ddDimensions: string;
  module: string;
}

export interface KpiEvaluation {
  severity: KpiSeverity;
  badgeLabel: string;
  summary: string;
  spec: ThresholdSpec;
}

export interface AutoAlertItem {
  id: string;
  severity: 'danger' | 'warn' | 'info';
  source: 'threshold' | 'issue';
  module: string;
  kpiId?: string;
  title: string;
  desc: string;
  metricText: string;
  time: string;
  statusLabel: string;
  issueId?: number | string;
}

/** 04_개발명세서 v1.2 §3 전체 KPI 기준치 기본 사전(DB kpi_definition으로 덮어쓴다). */
export const DEFAULT_KPI_SPECS: Record<string, ThresholdSpec> = {
  'KPI-001': { kpiId: 'KPI-001', name: '월 매출 달성률', unit: '%', warn: 95, danger: 90, dir: 'low', ddDimensions: '사업부→고객→제품군', module: '영업' },
  'KPI-002': { kpiId: 'KPI-002', name: '수주금액', unit: '%', warn: 95, danger: 90, dir: 'low', ddDimensions: '사업부→고객→제품군', module: '영업' },
  'KPI-003': { kpiId: 'KPI-003', name: '출하금액', unit: '%', warn: 95, danger: 90, dir: 'low', ddDimensions: '공장→고객→제품군', module: 'SCM' },
  'KPI-004': { kpiId: 'KPI-004', name: 'OTIF 납기준수율', unit: '%', warn: 95, danger: 90, dir: 'low', ddDimensions: '고객→공장→오더', module: 'SCM' },
  'KPI-005': { kpiId: 'KPI-005', name: '재고금액', unit: '억', warn: 110, danger: 125, dir: 'high', ddDimensions: '공장→품목군→재고유형', module: 'SCM' },
  'KPI-006': { kpiId: 'KPI-006', name: '수요예측 정확도', unit: '%', warn: 85, danger: 75, dir: 'low', ddDimensions: '고객→제품군→기간', module: 'SCM' },
  'KPI-007': { kpiId: 'KPI-007', name: '생산 달성률', unit: '%', warn: 95, danger: 90, dir: 'low', ddDimensions: '공장→라인→설비', module: '생산·출하' },
  'KPI-008': { kpiId: 'KPI-008', name: '공정 불량률(PPM)', unit: 'PPM', warn: 1000, danger: 2000, dir: 'high', ddDimensions: '공정→품목→불량코드', module: '품질' },
  'KPI-009': { kpiId: 'KPI-009', name: 'CAPA 진행률', unit: '%', warn: 80, danger: 60, dir: 'low', ddDimensions: '공장→유형→담당자', module: '품질' },
  'KPI-010': { kpiId: 'KPI-010', name: '개발과제 진척률', unit: '%', warn: 80, danger: 70, dir: 'low', ddDimensions: '부서→단계→과제', module: 'R&D' },
  'KPI-011': { kpiId: 'KPI-011', name: '핵심 이슈 건수', unit: '건', warn: 5, danger: 10, dir: 'high', ddDimensions: '모듈→조직→담당자', module: '경영총괄' },
  'KPI-012': { kpiId: 'KPI-012', name: '고객계획 변동률', unit: '%', warn: 10, danger: 20, dir: 'high', ddDimensions: '고객→제품군→주차', module: 'SCM' },
  'KPI-013': { kpiId: 'KPI-013', name: '주문 변동률', unit: '%', warn: 10, danger: 20, dir: 'high', ddDimensions: '고객→제품군→오더', module: 'SCM' },
  'KPI-014': { kpiId: 'KPI-014', name: 'MPS 변동률', unit: '%', warn: 5, danger: 15, dir: 'high', ddDimensions: '공장→제품군→주차', module: 'SCM' },
  'KPI-015': { kpiId: 'KPI-015', name: '재고일수', unit: '일', warn: 45, danger: 60, dir: 'high', ddDimensions: '공장→품목군→재고유형', module: 'SCM' },
  'KPI-016': { kpiId: 'KPI-016', name: '공급 리스크 건수', unit: '건', warn: 5, danger: 10, dir: 'high', ddDimensions: '공급사→품목→리스크유형', module: 'SCM' },
  'KPI-017': { kpiId: 'KPI-017', name: '출하 달성률', unit: '%', warn: 95, danger: 90, dir: 'low', ddDimensions: '공장→고객→오더', module: '생산·출하' },
  'KPI-018': { kpiId: 'KPI-018', name: 'OEE(설비종합효율)', unit: '%', warn: 75, danger: 65, dir: 'low', ddDimensions: '공장→라인→설비', module: '생산·출하' },
  'KPI-019': { kpiId: 'KPI-019', name: '라인 가동률', unit: '%', warn: 85, danger: 75, dir: 'low', ddDimensions: '공장→라인→교대', module: '생산·출하' },
  'KPI-020': { kpiId: 'KPI-020', name: '지연오더 수', unit: '건', warn: 5, danger: 15, dir: 'high', ddDimensions: '공장→고객→지연일수', module: '생산·출하' },
  'KPI-021': { kpiId: 'KPI-021', name: '시장 클레임 건수', unit: '건', warn: 3, danger: 7, dir: 'high', ddDimensions: '고객→품목→불량유형', module: '품질' },
  'KPI-022': { kpiId: 'KPI-022', name: '출하검사 합격률', unit: '%', warn: 98, danger: 95, dir: 'low', ddDimensions: '공장→품목→검사항목', module: '품질' },
  'KPI-023': { kpiId: 'KPI-023', name: '진행 과제 수', unit: '건', warn: null, danger: null, dir: 'info', ddDimensions: '부서→단계→과제유형', module: 'R&D' },
  'KPI-024': { kpiId: 'KPI-024', name: '지연 과제 수', unit: '건', warn: 3, danger: 5, dir: 'high', ddDimensions: '부서→단계→지연일수', module: 'R&D' },
  'KPI-025': { kpiId: 'KPI-025', name: '승인 대기 건수', unit: '건', warn: 5, danger: 10, dir: 'high', ddDimensions: '승인유형→부서→대기일수', module: 'R&D' },
  'KPI-026': { kpiId: 'KPI-026', name: '설계변경(ECO) 건수', unit: '건', warn: 5, danger: 10, dir: 'high', ddDimensions: '제품→변경사유→긴급도', module: 'R&D' },
  'KPI-027': { kpiId: 'KPI-027', name: '공급사 납기준수율', unit: '%', warn: 95, danger: 90, dir: 'low', ddDimensions: '공급사→품목→PO', module: '구매' },
  'KPI-028': { kpiId: 'KPI-028', name: '영업이익률', unit: '%', warn: 8.5, danger: 7.0, dir: 'low', ddDimensions: '사업부→제품군→고객', module: '영업' },
  'KPI-029': { kpiId: 'KPI-029', name: '수주잔량', unit: '억', warn: 200, danger: 160, dir: 'low', ddDimensions: '사업부→고객→납기월', module: '영업' },
};

/** DB kpi_definition 행과 기본 사전을 병합해 해당 KPI 기준을 반환한다. */
export function resolveKpiSpec(kpiId: string, defs: KpiDefinition[]): ThresholdSpec {
  const base = DEFAULT_KPI_SPECS[kpiId] ?? {
    kpiId,
    name: kpiId,
    unit: '',
    warn: null,
    danger: null,
    dir: 'info' as const,
    ddDimensions: '전사',
    module: '경영총괄',
  };
  const live = defs.find((d) => d.kpi_id === kpiId);
  if (!live) return base;

  const warnNum = live.warn_threshold !== null && live.warn_threshold !== '' ? Number(live.warn_threshold) : base.warn;
  const dangerNum = live.danger_threshold !== null && live.danger_threshold !== '' ? Number(live.danger_threshold) : base.danger;
  const dir = live.threshold_dir === 'high' || live.threshold_dir === 'low' ? live.threshold_dir : base.dir;

  return {
    kpiId,
    name: live.kpi_name || base.name,
    unit: live.unit || base.unit,
    warn: Number.isFinite(warnNum) ? warnNum : base.warn,
    danger: Number.isFinite(dangerNum) ? dangerNum : base.danger,
    dir,
    ddDimensions: live.dd_dimensions || base.ddDimensions,
    module: base.module,
  };
}

/** KPI 수치와 기준치를 비교해 정상/주의/위험 상태를 계산한다. */
export function evaluateKpiStatus(kpiId: string, value: number, defs: KpiDefinition[]): KpiEvaluation {
  const spec = resolveKpiSpec(kpiId, defs);
  if (spec.dir === 'info' || spec.warn === null || spec.danger === null || !Number.isFinite(value)) {
    return { severity: 'info', badgeLabel: '모니터링', summary: '정보성 지표', spec };
  }

  const unitSuffix = spec.unit === '원' ? '%' : spec.unit;
  const summary =
    spec.dir === 'low'
      ? `주의 <${spec.warn}${unitSuffix} · 위험 <${spec.danger}${unitSuffix}`
      : `주의 ≥${spec.warn}${unitSuffix} · 위험 ≥${spec.danger}${unitSuffix}`;

  let severity: KpiSeverity = 'normal';
  if (spec.dir === 'low') {
    if (value < spec.danger) severity = 'danger';
    else if (value < spec.warn) severity = 'warn';
  } else {
    if (value >= spec.danger) severity = 'danger';
    else if (value >= spec.warn) severity = 'warn';
  }

  const badgeLabel = severity === 'danger' ? '위험' : severity === 'warn' ? '주의' : '정상';
  return { severity, badgeLabel, summary, spec };
}

export function severityStyle(sev: KpiSeverity): {
  pillBg: string;
  pillText: string;
  accent: string;
  border: string;
} {
  if (sev === 'danger') {
    return {
      pillBg: 'bg-red-500/15',
      pillText: 'text-red-500',
      accent: '#f75555',
      border: 'border-t-[3px] border-t-[#f75555]',
    };
  }
  if (sev === 'warn') {
    return {
      pillBg: 'bg-amber-500/15',
      pillText: 'text-amber-500',
      accent: '#f0b429',
      border: 'border-t-[3px] border-t-[#f0b429]',
    };
  }
  if (sev === 'normal') {
    return {
      pillBg: 'bg-emerald-500/15',
      pillText: 'text-emerald-500',
      accent: '#2ecc8a',
      border: 'border-t-[3px] border-t-[#2ecc8a]',
    };
  }
  return {
    pillBg: 'bg-blue-500/15',
    pillText: 'text-blue-400',
    accent: '#4f8ef7',
    border: 'border-t-[3px] border-t-[#4f8ef7]',
  };
}

/** 실시간 PG 데이터 + KPI 임계치를 스캔해 예외 경보 목록을 자동 생성한다. */
export function buildThresholdAlerts(params: {
  exec: ExecSummary | null;
  prodLatest: ProductionPoint[];
  qualLatest: QualityPoint[];
  scm: ScmSummary | null;
  rd: RdSummary | null;
  defs: KpiDefinition[];
  issues: EisIssue[];
  salesAttainmentPct: number;
}): AutoAlertItem[] {
  const { exec, prodLatest, qualLatest, scm, rd, defs, issues, salesAttainmentPct } = params;
  const alerts: AutoAlertItem[] = [];

  const pushIfAlert = (
    kpiId: string,
    val: number,
    scopeLabel: string,
    valueText: string,
    detail: string,
  ) => {
    const ev = evaluateKpiStatus(kpiId, val, defs);
    if (ev.severity === 'warn' || ev.severity === 'danger') {
      alerts.push({
        id: `thr-${kpiId}-${scopeLabel}`,
        severity: ev.severity,
        source: 'threshold',
        module: ev.spec.module,
        kpiId,
        title: `[임계치 ${ev.badgeLabel}] ${scopeLabel} ${ev.spec.name} (${valueText})`,
        desc: `${detail} (${ev.summary})`,
        metricText: valueText,
        time: '실시간 감시',
        statusLabel: ev.badgeLabel,
      });
    }
  };

  pushIfAlert('KPI-001', salesAttainmentPct, '전사', `${salesAttainmentPct.toFixed(1)}%`, '월 매출 목표 대비 달성률이 기준치 미만입니다.');
  if (exec) {
    const otif = Number(exec.otif_rate);
    pushIfAlert('KPI-004', otif, exec.org_code, `${otif.toFixed(1)}%`, 'OTIF 정시·정량 납품률이 기준치 미만입니다.');
  }

  for (const p of prodLatest) {
    const att = Number(p.production_attainment);
    const oee = Number(p.oee);
    const delay = Number(p.delay_order_count);
    pushIfAlert('KPI-007', att, p.plant_code, `${att.toFixed(1)}%`, `${p.plant_code} 사업장 생산 달성률이 기준치 미만입니다.`);
    pushIfAlert('KPI-018', oee, p.plant_code, `${oee.toFixed(1)}%`, `${p.plant_code} 사업장 설비종합효율(OEE)이 임계치 이하입니다.`);
    pushIfAlert('KPI-020', delay, p.plant_code, `${delay}건`, `${p.plant_code} 사업장 납기 지연 오더가 누적되고 있습니다.`);
  }

  for (const q of qualLatest) {
    const ppm = Number(q.defect_rate_ppm);
    const claim = Number(q.claim_count);
    pushIfAlert('KPI-008', ppm, q.plant_code, `${ppm.toLocaleString()} PPM`, `${q.plant_code} 공정불량률이 관리 기준을 초과했습니다.`);
    pushIfAlert('KPI-021', claim, q.plant_code, `${claim}건`, `${q.plant_code} 시장/고객 클레임 건수가 기준 이상입니다.`);
  }

  if (scm) {
    const acc = Number(scm.forecast_accuracy);
    const days = Number(scm.inventory_days);
    pushIfAlert('KPI-006', acc, 'SCM', `${acc.toFixed(1)}%`, '수요예측 정확도가 기준치에 미달했습니다.');
    pushIfAlert('KPI-015', days, 'SCM', `${days.toFixed(1)}일`, '재고 소진일수가 목표 범위를 초과했습니다.');
  }

  if (rd) {
    pushIfAlert('KPI-024', rd.delayed_project_count, 'R&D', `${rd.delayed_project_count}건`, 'R&D 개발 과제 지연이 감지되었습니다.');
  }

  // 등록/진행 중인 실데이터 이슈도 경보 센터에 통합 노출
  for (const it of issues) {
    if (it.status === 'done') continue;
    const sev: 'danger' | 'warn' | 'info' =
      it.priority === 'high' ? 'danger' : it.priority === 'mid' ? 'warn' : 'info';
    alerts.push({
      id: `iss-${it.issue_id}`,
      severity: sev,
      source: 'issue',
      module: it.module,
      kpiId: it.kpi_id ?? undefined,
      title: `[${it.module}] ${it.title}`,
      desc: `담당 ${it.owner ?? '미지정'} · 상태 ${it.status === 'doing' ? '진행 중' : '등록'}`,
      metricText: it.priority.toUpperCase(),
      time: it.due_date ? `기한 ${String(it.due_date).slice(0, 10)}` : '진행 이슈',
      statusLabel: it.status === 'doing' ? '조치중' : '등록됨',
      issueId: it.issue_id,
    });
  }

  const order = { danger: 0, warn: 1, info: 2 };
  return alerts.sort((a, b) => order[a.severity] - order[b.severity]);
}
