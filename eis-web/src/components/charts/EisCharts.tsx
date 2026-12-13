// AX-EIS 무의존성 인터랙티브 SVG 차트 컴포넌트 모음(스파크라인·게이지·트렌드·파레토·레이더·도넛·스택 바).
'use client';

import { useState } from 'react';

/* ── 1. 스파크라인 ── */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const pts = values.length >= 2 ? values : [0, 0];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const w = 180;
  const h = 36;
  const pad = 4;

  const coords = pts.map((v, i) => ({
    x: pad + (i / (pts.length - 1)) * (w - pad * 2),
    y: pad + (1 - (v - min) / range) * (h - pad * 2),
  }));

  const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${h} L${coords[0].x.toFixed(1)},${h} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-9 overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={`sp-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#sp-${color.replace('#', '')})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="3.2" fill={color} stroke="var(--ax-surface)" strokeWidth="1.5" />
    </svg>
  );
}

/* ── 2. 반원형 KPI 게이지 ── */
export function KpiGauge({
  value,
  min,
  max,
  warn,
  danger,
  dir,
  unit,
}: {
  value: number;
  min: number;
  max: number;
  warn: number | null;
  danger: number | null;
  dir: 'low' | 'high' | 'info';
  unit: string;
}) {
  const span = Math.max(1, max - min);
  const clamp = (v: number) => Math.max(0, Math.min(1, (v - min) / span));
  const ratio = clamp(value);

  const cx = 100;
  const cy = 92;
  const r = 70;
  const arcPoint = (t: number) => {
    const angle = Math.PI * (1 - t);
    return { x: cx + r * Math.cos(angle), y: cy - r * Math.sin(angle) };
  };
  const arcPath = (t0: number, t1: number) => {
    const p0 = arcPoint(t0);
    const p1 = arcPoint(t1);
    return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A ${r} ${r} 0 0 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  };

  let needleColor = '#2ecc8a';
  if (dir === 'low' && danger !== null && warn !== null) {
    if (value < danger) needleColor = '#f75555';
    else if (value < warn) needleColor = '#f0b429';
  } else if (dir === 'high' && danger !== null && warn !== null) {
    if (value >= danger) needleColor = '#f75555';
    else if (value >= warn) needleColor = '#f0b429';
  } else if (dir === 'info') {
    needleColor = '#4f8ef7';
  }

  const endPt = arcPoint(ratio);
  const wPt = warn !== null ? arcPoint(clamp(warn)) : null;

  return (
    <svg viewBox="0 0 200 112" className="w-full max-w-[220px] mx-auto">
      <path d={arcPath(0, 1)} fill="none" stroke="var(--ax-border)" strokeWidth="14" strokeLinecap="round" />
      <path d={arcPath(0, ratio)} fill="none" stroke={needleColor} strokeWidth="14" strokeLinecap="round" />
      {wPt && <circle cx={wPt.x} cy={wPt.y} r="3.5" fill="#f0b429" stroke="var(--ax-surface)" strokeWidth="1.5" />}
      <line x1={cx} y1={cy} x2={endPt.x} y2={endPt.y} stroke={needleColor} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="4.5" fill={needleColor} />
      <text x={cx} y={cy - 18} textAnchor="middle" fill="var(--ax-text)" fontSize="16" fontWeight="800">
        {Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1)}
        <tspan fontSize="11" fill="var(--ax-muted)"> {unit}</tspan>
      </text>
      <text x="26" y="106" textAnchor="middle" fill="var(--ax-muted)" fontSize="9.5">{min}</text>
      <text x="174" y="106" textAnchor="middle" fill="var(--ax-muted)" fontSize="9.5">{max}</text>
    </svg>
  );
}

/* ── 3. 트렌드 바/라인 + 목표·임계선 + 듀얼축 차트 ── */
export interface TrendBarLineProps {
  labels: string[];
  primary: number[];
  primaryLabel: string;
  primaryType?: 'bar' | 'line';
  primaryColor?: string;
  secondary?: number[];
  secondaryLabel?: string;
  secondaryColor?: string;
  rightSeries?: number[];
  rightLabel?: string;
  rightColor?: string;
  warnLine?: number | null;
  dangerLine?: number | null;
  unit?: string;
  height?: number;
  highlightAbove?: number;
}

export function TrendBarLineChart({
  labels,
  primary,
  primaryLabel,
  primaryType = 'bar',
  primaryColor = '#4f8ef7',
  secondary,
  secondaryLabel = '목표',
  secondaryColor = '#f0b429',
  rightSeries,
  rightLabel,
  rightColor = '#f75555',
  warnLine,
  dangerLine,
  unit = '',
  height = 220,
  highlightAbove,
}: TrendBarLineProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const count = Math.max(1, labels.length);
  const w = 520;
  const h = height;
  const pad = { l: 42, r: rightSeries ? 36 : 16, t: 16, b: 28 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;

  const leftCandidates = [...primary, ...(secondary ?? [])];
  if (warnLine !== undefined && warnLine !== null) leftCandidates.push(warnLine);
  if (dangerLine !== undefined && dangerLine !== null) leftCandidates.push(dangerLine);
  const rawMin = Math.min(...leftCandidates);
  const rawMax = Math.max(...leftCandidates);
  const yMin = primaryType === 'bar' && rawMin > 0 && rawMin < rawMax * 0.4 ? 0 : Math.floor(rawMin - (rawMax - rawMin || 10) * 0.15);
  const yMax = Math.ceil(rawMax + (rawMax - rawMin || 10) * 0.12);
  const ySpan = Math.max(1, yMax - yMin);

  const yPos = (v: number) => pad.t + (1 - (v - yMin) / ySpan) * innerH;
  const xStep = innerW / count;
  const xCenter = (i: number) => pad.l + xStep * (i + 0.5);

  const rightMax = rightSeries ? Math.max(5, ...rightSeries) * 1.2 : 10;
  const yRight = (v: number) => pad.t + (1 - v / rightMax) * innerH;

  const lineOf = (vals: number[], yFn: (v: number) => number) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xCenter(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(' ');

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + ySpan * t);

  return (
    <div className="relative w-full select-none">
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ax-muted)] mb-1.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ background: primaryColor }} />
          {primaryLabel}
        </span>
        {secondary && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 inline-block border-t-2 border-dashed" style={{ borderColor: secondaryColor }} />
            {secondaryLabel}
          </span>
        )}
        {rightSeries && rightLabel && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ background: rightColor }} />
            {rightLabel} (우축)
          </span>
        )}
        {dangerLine !== undefined && dangerLine !== null && (
          <span className="inline-flex items-center gap-1 text-red-400">
            <span className="w-3 border-t border-dashed border-red-400 inline-block" /> 위험선({dangerLine})
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }}>
        {ticks.map((tk, idx) => {
          const y = yPos(tk);
          return (
            <g key={idx}>
              <line x1={pad.l} y1={y} x2={w - pad.r} y2={y} stroke="var(--ax-border)" strokeDasharray="3 3" strokeOpacity="0.7" />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" fill="var(--ax-muted)" fontSize="10">
                {tk >= 1000 ? Math.round(tk).toLocaleString() : tk.toFixed(ySpan <= 15 ? 1 : 0)}
              </text>
            </g>
          );
        })}

        {warnLine !== undefined && warnLine !== null && (
          <line
            x1={pad.l}
            y1={yPos(warnLine)}
            x2={w - pad.r}
            y2={yPos(warnLine)}
            stroke="#f0b429"
            strokeDasharray="5 4"
            strokeWidth="1.4"
          />
        )}
        {dangerLine !== undefined && dangerLine !== null && (
          <line
            x1={pad.l}
            y1={yPos(dangerLine)}
            x2={w - pad.r}
            y2={yPos(dangerLine)}
            stroke="#f75555"
            strokeDasharray="4 4"
            strokeWidth="1.4"
          />
        )}

        {primaryType === 'bar' ? (
          primary.map((v, i) => {
            const bw = Math.min(28, xStep * 0.48);
            const y = yPos(v);
            const barH = Math.max(2, pad.t + innerH - y);
            const fill = highlightAbove !== undefined && v > highlightAbove ? '#f75555' : primaryColor;
            return (
              <rect
                key={i}
                x={xCenter(i) - (rightSeries ? bw * 0.85 : bw / 2)}
                y={y}
                width={rightSeries ? bw * 0.78 : bw}
                height={barH}
                rx="4"
                fill={fill}
                fillOpacity={hoverIdx === i ? 1 : 0.82}
              />
            );
          })
        ) : (
          <>
            <path
              d={`${lineOf(primary, yPos)} L${xCenter(count - 1).toFixed(1)},${(pad.t + innerH).toFixed(1)} L${xCenter(0).toFixed(1)},${(pad.t + innerH).toFixed(1)} Z`}
              fill={primaryColor}
              fillOpacity="0.12"
            />
            <path d={lineOf(primary, yPos)} fill="none" stroke={primaryColor} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {primary.map((v, i) => (
              <circle
                key={i}
                cx={xCenter(i)}
                cy={yPos(v)}
                r={hoverIdx === i ? 5 : 3.5}
                fill={primaryColor}
                stroke="var(--ax-surface)"
                strokeWidth="1.5"
              />
            ))}
          </>
        )}

        {rightSeries &&
          rightSeries.map((v, i) => {
            const bw = Math.min(20, xStep * 0.34);
            const y = yRight(v);
            return (
              <rect
                key={`r-${i}`}
                x={xCenter(i) + 2}
                y={y}
                width={bw}
                height={Math.max(2, pad.t + innerH - y)}
                rx="3"
                fill={rightColor}
                fillOpacity={hoverIdx === i ? 0.95 : 0.78}
              />
            );
          })}

        {rightSeries &&
          [0, 0.5, 1].map((t, i) => {
            const val = Math.round(rightMax * t);
            return (
              <text key={`rt-${i}`} x={w - pad.r + 6} y={yRight(val) + 3} fill="var(--ax-muted)" fontSize="10">
                {val}
              </text>
            );
          })}

        {secondary && (
          <path
            d={lineOf(secondary, yPos)}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeDasharray="5 4"
            strokeLinecap="round"
          />
        )}

        {labels.map((lb, i) => (
          <g key={lb}>
            <text x={xCenter(i)} y={h - 8} textAnchor="middle" fill="var(--ax-muted)" fontSize="10.5">
              {lb}
            </text>
            <rect
              x={pad.l + xStep * i}
              y={pad.t}
              width={xStep}
              height={innerH + 16}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>

      {hoverIdx !== null && primary[hoverIdx] !== undefined && (
        <div
          className="pointer-events-none absolute top-7 right-2 rounded-lg px-2.5 py-1.5 text-[11px] bg-[#111b3d] text-white shadow-md border border-slate-600"
        >
          <div className="font-bold">{labels[hoverIdx]}</div>
          <div>{primaryLabel}: {primary[hoverIdx].toLocaleString()}{unit}</div>
          {secondary && secondary[hoverIdx] !== undefined && (
            <div className="text-amber-300">{secondaryLabel}: {secondary[hoverIdx].toLocaleString()}{unit}</div>
          )}
          {rightSeries && rightSeries[hoverIdx] !== undefined && (
            <div className="text-red-300">{rightLabel}: {rightSeries[hoverIdx].toLocaleString()}</div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── 4. 파레토 차트 (내림차순 막대 + 누적 비중선) ── */
export function ParetoChart({
  items,
  unit = '건',
  height = 210,
}: {
  items: Array<{ label: string; count: number; color?: string }>;
  unit?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const sorted = [...items].sort((a, b) => b.count - a.count);
  const total = Math.max(1, sorted.reduce((acc, s) => acc + s.count, 0));
  const maxCnt = Math.max(1, ...sorted.map((s) => s.count));

  let cum = 0;
  const enriched = sorted.map((s) => {
    cum += s.count;
    return { ...s, cumPct: (cum / total) * 100 };
  });

  const w = 500;
  const h = height;
  const pad = { l: 38, r: 38, t: 18, b: 30 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const xStep = innerW / Math.max(1, enriched.length);
  const xCenter = (i: number) => pad.l + xStep * (i + 0.5);
  const yCount = (c: number) => pad.t + (1 - c / (maxCnt * 1.15)) * innerH;
  const yPct = (p: number) => pad.t + (1 - p / 100) * innerH;
  const cumPath = enriched.map((e, i) => `${i === 0 ? 'M' : 'L'}${xCenter(i).toFixed(1)},${yPct(e.cumPct).toFixed(1)}`).join(' ');

  return (
    <div className="relative w-full select-none">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }}>
        <line x1={pad.l} y1={yPct(80)} x2={w - pad.r} y2={yPct(80)} stroke="#f0b429" strokeDasharray="4 4" strokeWidth="1.2" />
        <text x={w - pad.r + 4} y={yPct(80) + 3} fill="#f0b429" fontSize="9.5">80%</text>
        {enriched.map((item, i) => {
          const bw = Math.min(36, xStep * 0.55);
          const y = yCount(item.count);
          return (
            <g key={item.label} onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)}>
              <rect
                x={xCenter(i) - bw / 2}
                y={y}
                width={bw}
                height={Math.max(2, pad.t + innerH - y)}
                rx="4"
                fill={item.color ?? (item.cumPct <= 80 ? '#f75555' : '#4f8ef7')}
                fillOpacity={hoverIdx === i ? 1 : 0.8}
              />
              <text x={xCenter(i)} y={h - 9} textAnchor="middle" fill="var(--ax-muted)" fontSize="10">
                {item.label}
              </text>
            </g>
          );
        })}
        <path d={cumPath} fill="none" stroke="#f0b429" strokeWidth="2.2" strokeLinecap="round" />
        {enriched.map((e, i) => (
          <circle key={`pt-${e.label}`} cx={xCenter(i)} cy={yPct(e.cumPct)} r="3.5" fill="#f0b429" stroke="var(--ax-surface)" strokeWidth="1.2" />
        ))}
      </svg>
      {hoverIdx !== null && enriched[hoverIdx] && (
        <div className="pointer-events-none absolute top-2 right-2 rounded-lg px-2.5 py-1.5 text-[11px] bg-[#111b3d] text-white shadow-md border border-slate-600">
          <div className="font-bold">{enriched[hoverIdx].label}</div>
          <div>발생: {enriched[hoverIdx].count}{unit} · 누적 {enriched[hoverIdx].cumPct.toFixed(1)}%</div>
        </div>
      )}
    </div>
  );
}

/* ── 5. 레이더 차트 ── */
export function RadarChart({
  labels,
  actual,
  target,
  height = 220,
}: {
  labels: string[];
  actual: number[];
  target: number[];
  height?: number;
}) {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const r = 78;
  const minVal = 60;
  const maxVal = 105;
  const n = labels.length;

  const pt = (idx: number, val: number) => {
    const ratio = Math.max(0.1, Math.min(1, (val - minVal) / (maxVal - minVal)));
    const angle = -Math.PI / 2 + (idx / n) * Math.PI * 2;
    return { x: cx + r * ratio * Math.cos(angle), y: cy + r * ratio * Math.sin(angle) };
  };

  const poly = (vals: number[]) =>
    vals.map((v, i) => {
      const p = pt(i, v);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full mx-auto" style={{ height }}>
      {[75, 90, 105].map((lv) => (
        <polygon
          key={lv}
          points={poly(Array(n).fill(lv))}
          fill="none"
          stroke="var(--ax-border)"
          strokeWidth="1"
        />
      ))}
      {labels.map((lb, i) => {
        const edge = pt(i, maxVal);
        const angle = -Math.PI / 2 + (i / n) * Math.PI * 2;
        const lx = cx + (r + 22) * Math.cos(angle);
        const ly = cy + (r + 16) * Math.sin(angle);
        return (
          <g key={lb}>
            <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="var(--ax-border)" strokeWidth="1" />
            <text x={lx} y={ly + 3} textAnchor="middle" fill="var(--ax-muted)" fontSize="10" fontWeight="600">
              {lb}
            </text>
          </g>
        );
      })}
      <polygon points={poly(target)} fill="none" stroke="#f0b429" strokeWidth="1.5" strokeDasharray="4 3" />
      <polygon points={poly(actual)} fill="rgba(79,142,247,0.18)" stroke="#4f8ef7" strokeWidth="2" />
      {actual.map((v, i) => {
        const p = pt(i, v);
        return <circle key={i} cx={p.x} cy={p.y} r="3.2" fill="#4f8ef7" />;
      })}
    </svg>
  );
}

/* ── 6. 도넛 차트 ── */
export function DonutChart({
  slices,
  centerLabel,
  unit = '%',
}: {
  slices: Array<{ label: string; value: number; color: string }>;
  centerLabel: string;
  unit?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = Math.max(1, slices.reduce((acc, s) => acc + s.value, 0));
  const r = 56;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex items-center justify-center gap-5 flex-wrap">
      <svg viewBox="0 0 150 150" className="w-[148px] h-[148px] shrink-0">
        {slices.map((s, i) => {
          const len = (s.value / total) * circ;
          const dashOffset = -offset;
          offset += len;
          return (
            <circle
              key={s.label}
              cx="75"
              cy="75"
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={hover === i ? 22 : 18}
              strokeDasharray={`${len} ${circ}`}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 75 75)"
              className="transition-all cursor-pointer"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          );
        })}
        <text x="75" y="72" textAnchor="middle" fill="var(--ax-text)" fontSize="13" fontWeight="800">
          {hover !== null ? `${slices[hover].value}${unit}` : centerLabel}
        </text>
        <text x="75" y="88" textAnchor="middle" fill="var(--ax-muted)" fontSize="9.5">
          {hover !== null ? slices[hover].label : '구성 비중'}
        </text>
      </svg>
      <div className="space-y-1.5 text-xs">
        {slices.map((s, i) => (
          <div
            key={s.label}
            className={`flex items-center justify-between gap-4 px-2 py-0.5 rounded cursor-pointer ${hover === i ? 'bg-[var(--ax-surface-alt)] font-bold' : ''}`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="font-semibold">{s.value}{unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── 7. 스택 바 차트 ── */
export function StackedBarChart({
  labels,
  series,
  unit = '억',
  height = 220,
}: {
  labels: string[];
  series: Array<{ label: string; color: string; data: number[] }>;
  unit?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 500;
  const h = height;
  const pad = { l: 38, r: 16, t: 16, b: 28 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const count = Math.max(1, labels.length);
  const totals = labels.map((_, i) => series.reduce((acc, s) => acc + (s.data[i] ?? 0), 0));
  const maxVal = Math.max(10, ...totals) * 1.15;
  const xStep = innerW / count;
  const xCenter = (i: number) => pad.l + xStep * (i + 0.5);
  const yOf = (v: number) => pad.t + (1 - v / maxVal) * innerH;

  return (
    <div className="relative w-full select-none">
      <div className="flex flex-wrap gap-3 text-[11px] text-[var(--ax-muted)] mb-1.5">
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }}>
        {labels.map((lb, i) => {
          let acc = 0;
          const bw = Math.min(30, xStep * 0.5);
          return (
            <g key={lb} onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)}>
              {series.map((s) => {
                const v = s.data[i] ?? 0;
                const yTop = yOf(acc + v);
                const yBot = yOf(acc);
                acc += v;
                return (
                  <rect
                    key={s.label}
                    x={xCenter(i) - bw / 2}
                    y={yTop}
                    width={bw}
                    height={Math.max(1, yBot - yTop)}
                    fill={s.color}
                    fillOpacity={hoverIdx === i ? 1 : 0.86}
                  />
                );
              })}
              <text x={xCenter(i)} y={h - 8} textAnchor="middle" fill="var(--ax-muted)" fontSize="10.5">
                {lb}
              </text>
            </g>
          );
        })}
      </svg>
      {hoverIdx !== null && (
        <div className="pointer-events-none absolute top-7 right-2 rounded-lg px-2.5 py-1.5 text-[11px] bg-[#111b3d] text-white shadow-md border border-slate-600">
          <div className="font-bold">{labels[hoverIdx]} (합계 {totals[hoverIdx]}{unit})</div>
          {series.map((s) => (
            <div key={s.label}>{s.label}: {s.data[hoverIdx]}{unit}</div>
          ))}
        </div>
      )}
    </div>
  );
}
