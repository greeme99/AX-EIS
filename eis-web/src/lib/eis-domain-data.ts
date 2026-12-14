// AX-EIS 전사 11개 영역 뷰 모델, 글로벌 필터 세그먼트 변환, 3단계 계층 드릴다운 및 프리젠테이션 시나리오 데이터를 구성한다.
import type {
  ExecSummary,
  MasterSummary,
  ProductionPoint,
  PurchaseSupplierRow,
  QualityPoint,
  RdSummary,
  SalesPoint,
  ScmSummary,
} from './eis-api';

export type PageId =
  | 'dashboard'
  | 'sales'
  | 'scm'
  | 'procurement'
  | 'production'
  | 'quality'
  | 'rd'
  | 'weekly'
  | 'reports'
  | 'alerts'
  | 'issues'
  | 'scenarios'
  | 'master';

export interface GlobalFilters {
  orgUnit: 'ALL' | 'ELEC' | 'CONS';
  plantCode: '' | 'P01' | 'P02';
  customer: string; // 'ALL' | customer_code
  product: string;  // 'ALL' | product_code
  monthIdx: number; // 0..5 (7월~12월 실데이터/추이 슬라이스)
}

export const TREND_MONTHS = ['7월', '8월', '9월', '10월', '11월', '12월'] as const;

/** 글로벌 필터 기반 결정적 비중/편차 변환 계수 */
const ORG_WEIGHTS: Record<string, number> = { ALL: 1, ELEC: 0.62, CONS: 0.38 };

export function computeSegmentScale(filters: GlobalFilters, master: MasterSummary | null): {
  volumeFactor: number;
  rateShift: number;
  activeLabel: string;
} {
  const orgFactor = ORG_WEIGHTS[filters.orgUnit] ?? 1;
  const custFactor = filters.customer === 'ALL' ? 1 : 0.28;
  const prodFactor = filters.product === 'ALL' ? 1 : 0.24;
  const plantFactor = filters.plantCode === '' ? 1 : filters.plantCode === 'P01' ? 0.61 : 0.39;
  const volumeFactor = orgFactor * custFactor * prodFactor * plantFactor;

  const isFiltered =
    filters.orgUnit !== 'ALL' ||
    filters.plantCode !== '' ||
    filters.customer !== 'ALL' ||
    filters.product !== 'ALL';

  let rateShift = 0;
  if (isFiltered) {
    const key = `${filters.orgUnit}|${filters.plantCode}|${filters.customer}|${filters.product}|${filters.monthIdx}`;
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 997;
    rateShift = +(((h / 997) * 2 - 1) * 2.2).toFixed(1);
  }

  const parts: string[] = [];
  if (filters.orgUnit !== 'ALL') {
    const orgName = master?.orgs.find((o) => o.org_code === filters.orgUnit)?.org_name ?? filters.orgUnit;
    parts.push(orgName);
  }
  if (filters.plantCode !== '') parts.push(`${filters.plantCode} 사업장`);
  if (filters.customer !== 'ALL') {
    const cName = master?.customers.find((c) => c.customer_code === filters.customer)?.customer_name ?? filters.customer;
    parts.push(cName);
  }
  if (filters.product !== 'ALL') {
    const pName = master?.products.find((p) => p.product_code === filters.product)?.product_name ?? filters.product;
    parts.push(pName);
  }

  return {
    volumeFactor,
    rateShift,
    activeLabel: parts.length ? parts.join(' × ') : '전사 (AX 전자)',
  };
}

/** 3단계 계층 드릴다운 데이터 모델 */
export interface DrilldownLevel {
  levelTitle: string;
  dimensionLabel: string;
  headers: string[];
  rows: Array<{
    id: string;
    cells: string[];
    severity?: 'normal' | 'warn' | 'danger';
    nextKey?: string; // 하위 단계 필터 키
  }>;
}

export interface DrilldownSpec {
  key: string;
  kpiId: string;
  title: string;
  sub: string;
  module: string;
  unit: string;
  currentValue: number;
  gaugeMin: number;
  gaugeMax: number;
  stats: Array<{ label: string; value: string; sub: string }>;
  chartTitle: string;
  chartType: 'bar' | 'line';
  labels: string[];
  actual: number[];
  target: number[];
  levels: [DrilldownLevel, DrilldownLevel, DrilldownLevel];
  insights: Array<{ severity: 'danger' | 'warn' | 'normal' | 'info'; text: string }>;
}

/** KPI 카드별 3단계 계층 드릴다운(사업부→고객→제품군 / 공장→라인→설비 / 공정→품목→불량코드 등)을 조립한다. */
export function buildDrilldownSpec(
  key: string,
  ctx: {
    exec: ExecSummary | null;
    prodData: ProductionPoint[];
    qualData: QualityPoint[];
    scm: ScmSummary | null;
    rd: RdSummary | null;
    master: MasterSummary | null;
    salesLatest?: SalesPoint | null;
    procurementLatest?: PurchaseSupplierRow[];
  },
): DrilldownSpec {
  const customers = ctx.master?.customers ?? [];
  const products = ctx.master?.products ?? [];
  const custName = (i: number, fallback: string) => customers[i]?.customer_name ?? fallback;
  const prodName = (i: number, fallback: string) => products[i]?.product_name ?? fallback;

  const latestP01 = ctx.prodData.filter((r) => r.plant_code === 'P01').slice(-1)[0];
  const latestP02 = ctx.prodData.filter((r) => r.plant_code === 'P02').slice(-1)[0];
  const q01 = ctx.qualData.find((r) => r.plant_code === 'P01') ?? ctx.qualData[0];
  const q02 = ctx.qualData.find((r) => r.plant_code === 'P02') ?? ctx.qualData[1];

  const salesEok = Number(ctx.exec?.sales_amt ?? 19_400_000_000) / 100_000_000;
  const orderEok = Number(ctx.exec?.order_amt ?? 22_800_000_000) / 100_000_000;
  const otifVal = Number(ctx.exec?.otif_rate ?? 98.4);

  switch (key) {
    case 'sales': {
      const rate = 94.2;
      return {
        key,
        kpiId: 'KPI-001',
        title: '월 매출 · 달성률',
        sub: '1차 사업부 → 2차 고객 → 3차 제품군 드릴다운',
        module: '영업',
        unit: '%',
        currentValue: rate,
        gaugeMin: 75,
        gaugeMax: 105,
        stats: [
          { label: '확정 매출', value: `${salesEok.toFixed(1)}억`, sub: `수주 ${orderEok.toFixed(1)}억` },
          { label: '매출 달성률', value: `${rate.toFixed(1)}%`, sub: '목표 대비 (주의 <95%)' },
          { label: '전자부품(ELEC)', value: '121.0억', sub: '비중 62.4%' },
          { label: '스마트디바이스', value: '73.0억', sub: '비중 37.6%' },
        ],
        chartTitle: '월별 매출 실적 vs 목표 (억원)',
        chartType: 'bar',
        labels: [...TREND_MONTHS],
        actual: [165, 171, 178, 183, 176, Number(salesEok.toFixed(1))],
        target: [175, 175, 185, 185, 190, 206],
        levels: [
          {
            levelTitle: '1차 · 사업부별 매출',
            dimensionLabel: '사업부',
            headers: ['사업부', '매출(억)', '목표(억)', '달성률', '상태'],
            rows: [
              { id: 'ELEC', cells: ['전자부품사업부 (ELEC)', '121.0', '130.0', '93.1%', '주의'], severity: 'warn', nextKey: 'ELEC' },
              { id: 'CONS', cells: ['스마트디바이스부 (CONS)', '73.0', '76.0', '96.1%', '정상'], severity: 'normal', nextKey: 'CONS' },
            ],
          },
          {
            levelTitle: '2차 · 주요 고객사별 실적',
            dimensionLabel: '고객',
            headers: ['고객사', '채널', '매출(억)', '달성률', '상태'],
            rows: [
              { id: 'c1', cells: [custName(0, '한빛전자'), 'OEM', '62.4', '88.5%', '위험'], severity: 'danger' },
              { id: 'c2', cells: [custName(1, '세진테크'), 'B2B', '44.8', '97.4%', '정상'], severity: 'normal' },
              { id: 'c3', cells: [custName(2, '넥스트모빌리티'), 'ODM', '38.2', '95.5%', '정상'], severity: 'normal' },
              { id: 'c4', cells: [custName(3, '코어반도체'), 'B2B', '28.6', '92.3%', '주의'], severity: 'warn' },
              { id: 'c5', cells: [custName(4, '동방정밀'), '기타', '20.0', '101.2%', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 제품군·품목별 매출',
            dimensionLabel: '제품군',
            headers: ['품목명', '유형', '매출(억)', '달성률', '상태'],
            rows: [
              { id: 'p1', cells: [prodName(0, '스마트 제어모듈 A1'), 'PRODUCT', '58.4', '91.2%', '주의'], severity: 'warn' },
              { id: 'p2', cells: [prodName(1, '고효율 전원보드 P2'), 'PRODUCT', '49.1', '98.2%', '정상'], severity: 'normal' },
              { id: 'p3', cells: [prodName(2, 'IoT 엣지센서 S3'), 'PRODUCT', '46.5', '94.9%', '주의'], severity: 'warn' },
              { id: 'p4', cells: [prodName(3, '무선충전 코일모듈'), 'SEMI', '40.0', '97.6%', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'danger', text: `${custName(0, '한빛전자')} Q4 발주 조정으로 전자부품사업부 달성률이 주의 구간(93.1%)으로 하락했습니다.` },
          { severity: 'normal', text: '스마트디바이스부는 목표 대비 96.1%로 정상 궤도를 유지하고 있습니다.' },
          { severity: 'info', text: '원인 품목인 제어모듈 A1 출하 일정을 생산·SCM 탭과 연계 점검하십시오.' },
        ],
      };
    }

    case 'profit': {
      const opRate = Number(ctx.salesLatest?.op_profit_rate ?? 8.7);
      const liveSalesEok = Number(ctx.salesLatest?.sales_amt ?? ctx.exec?.sales_amt ?? 19_400_000_000) / 1e8;
      return {
        key,
        kpiId: 'KPI-028',
        title: '영업이익률',
        sub: '1차 사업부 → 2차 제품군 → 3차 고객 드릴다운',
        module: '영업',
        unit: '%',
        currentValue: opRate,
        gaugeMin: 4,
        gaugeMax: 14,
        stats: [
          { label: '영업이익률', value: `${opRate.toFixed(1)}%`, sub: '목표 9.0% (주의 <8.5%)' },
          { label: '매출총이익률', value: '14.2%', sub: '원가율 85.8%' },
          { label: '판관비율', value: '5.5%', sub: '전월 대비 -0.2%p' },
          { label: '영업이익액', value: `${((liveSalesEok * opRate) / 100).toFixed(1)}억`, sub: '당월 확정' },
        ],
        chartTitle: '월별 영업이익률 추이 (%)',
        chartType: 'line',
        labels: [...TREND_MONTHS],
        actual: [7.8, 8.0, 8.1, 8.2, 8.4, 8.7],
        target: [9.0, 9.0, 9.0, 9.0, 9.0, 9.0],
        levels: [
          {
            levelTitle: '1차 · 사업부별 수익성',
            dimensionLabel: '사업부',
            headers: ['사업부', '매출(억)', '이익률', '목표비', '상태'],
            rows: [
              { id: 'ELEC', cells: ['전자부품사업부', '121.0', '9.2%', '+0.2%p', '정상'], severity: 'normal' },
              { id: 'CONS', cells: ['스마트디바이스부', '73.0', '7.9%', '-1.1%p', '주의'], severity: 'warn' },
            ],
          },
          {
            levelTitle: '2차 · 제품군별 공헌이익',
            dimensionLabel: '제품군',
            headers: ['제품명', '매출원가율', '이익률', '전월비', '상태'],
            rows: [
              { id: 'pr1', cells: [prodName(0, '스마트 제어모듈 A1'), '83.5%', '10.4%', '+0.5%p', '정상'], severity: 'normal' },
              { id: 'pr2', cells: [prodName(1, '고효율 전원보드 P2'), '86.8%', '7.8%', '-0.4%p', '주의'], severity: 'warn' },
              { id: 'pr3', cells: [prodName(2, 'IoT 엣지센서 S3'), '85.1%', '8.9%', '+0.2%p', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 고객사별 마진',
            dimensionLabel: '고객',
            headers: ['고객사', '단가할인율', '이익률', '여신상태', '상태'],
            rows: [
              { id: 'cu1', cells: [custName(0, '한빛전자'), '2.8%', '7.4%', '정상', '주의'], severity: 'warn' },
              { id: 'cu2', cells: [custName(1, '세진테크'), '1.2%', '9.8%', '정상', '정상'], severity: 'normal' },
              { id: 'cu3', cells: [custName(2, '넥스트모빌리티'), '1.5%', '9.1%', '정상', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'normal', text: '판관비율 개선(-0.2%p)으로 전사 영업이익률이 6개월 연속 우상향 중입니다.' },
          { severity: 'warn', text: '스마트디바이스부(7.9%) 원자재 단가 상승분 가격 전가 검토가 필요합니다.' },
        ],
      };
    }

    case 'backlog': {
      const backlogEok = Math.round(Number(ctx.salesLatest?.order_backlog_amt ?? 24_700_000_000) / 1e8);
      return {
        key,
        kpiId: 'KPI-029',
        title: '수주잔량',
        sub: '1차 사업부 → 2차 고객 → 3차 납기월 드릴다운',
        module: '영업',
        unit: '억',
        currentValue: backlogEok,
        gaugeMin: 120,
        gaugeMax: 300,
        stats: [
          { label: '총 수주잔량', value: `${backlogEok}억`, sub: '목표 ≥200억' },
          { label: '당월 수주', value: `${orderEok.toFixed(1)}억`, sub: '신규 유입 포함' },
          { label: '익월 출하예정', value: '195억', sub: '커버리지 78.9%' },
          { label: '수주 잔량비', value: `${(backlogEok / Math.max(1, salesEok)).toFixed(2)}개월`, sub: '매출 대비' },
        ],
        chartTitle: '월별 수주잔량 추이 (억원)',
        chartType: 'bar',
        labels: [...TREND_MONTHS],
        actual: [210, 215, 222, 228, 239, 247],
        target: [200, 205, 210, 220, 230, 240],
        levels: [
          {
            levelTitle: '1차 · 사업부별 수주잔량',
            dimensionLabel: '사업부',
            headers: ['사업부', '잔량(억)', '익월출하(억)', '비중', '상태'],
            rows: [
              { id: 'b1', cells: ['전자부품사업부', '158', '124', '64.0%', '정상'], severity: 'normal' },
              { id: 'b2', cells: ['스마트디바이스부', '89', '71', '36.0%', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '2차 · 고객별 잔량 분포',
            dimensionLabel: '고객',
            headers: ['고객사', '잔량(억)', '익월출하(억)', '변동', '상태'],
            rows: [
              { id: 'bc1', cells: [custName(0, '한빛전자'), '82', '65', '증량 협의', '주의'], severity: 'warn' },
              { id: 'bc2', cells: [custName(1, '세진테크'), '63', '58', '+6억', '정상'], severity: 'normal' },
              { id: 'bc3', cells: [custName(2, '넥스트모빌리티'), '54', '42', '+4억', '정상'], severity: 'normal' },
              { id: 'bc4', cells: [custName(3, '코어반도체'), '48', '30', '+2억', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 납기월별 출하 스케줄',
            dimensionLabel: '납기월',
            headers: ['납기월', '배정금액(억)', 'CAPA 부하', '리스크', '상태'],
            rows: [
              { id: 'bm1', cells: ['2026-12 (잔여)', '52', '96%', '긴급 증량', '주의'], severity: 'warn' },
              { id: 'bm2', cells: ['2027-01', '128', '89%', '정상', '정상'], severity: 'normal' },
              { id: 'bm3', cells: ['2027-02', '67', '72%', '여유', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'normal', text: '수주잔량 247억으로 목표(200억) 대비 안정적 파이프라인을 확보했습니다.' },
          { severity: 'warn', text: `${custName(0, '한빛전자')} 긴급 증량 오더 반영 시 12월 잔여 CAPA 부하(96%) 관리가 필요합니다.` },
        ],
      };
    }

    case 'mps':
    case 'oee': {
      const isOee = key === 'oee';
      const p01Val = Number((isOee ? latestP01?.oee : latestP01?.production_attainment) ?? (isOee ? 74.2 : 96.6));
      const p02Val = Number((isOee ? latestP02?.oee : latestP02?.production_attainment) ?? (isOee ? 78.8 : 98.7));
      const avgVal = Number(((p01Val + p02Val) / 2).toFixed(1));
      const p01Series = ctx.prodData
        .filter((r) => r.plant_code === 'P01')
        .map((r) => Number(isOee ? r.oee : r.production_attainment));
      const labels = ctx.prodData.filter((r) => r.plant_code === 'P01').map((r) => `${r.report_date.slice(5, 7)}월`);

      return {
        key,
        kpiId: isOee ? 'KPI-018' : 'KPI-007',
        title: isOee ? 'OEE (설비종합효율)' : '생산 달성률',
        sub: '1차 공장(P01/P02) → 2차 라인(WC) → 3차 설비 드릴다운',
        module: '생산·출하',
        unit: '%',
        currentValue: avgVal,
        gaugeMin: isOee ? 55 : 85,
        gaugeMax: isOee ? 95 : 105,
        stats: [
          { label: '전사 평균', value: `${avgVal.toFixed(1)}%`, sub: isOee ? '주의 <75%' : '주의 <95%' },
          { label: 'P01 사업장', value: `${p01Val.toFixed(1)}%`, sub: p01Val < (isOee ? 75 : 95) ? '주의 구간' : '정상' },
          { label: 'P02 사업장', value: `${p02Val.toFixed(1)}%`, sub: '목표 달성' },
          { label: '라인 가동률', value: `${Number(latestP01?.line_utilization ?? 87.8).toFixed(1)}%`, sub: 'P01 기준' },
        ],
        chartTitle: isOee ? 'P01 월별 OEE 추이 (%)' : 'P01 월별 생산 달성률 추이 (%)',
        chartType: 'line',
        labels: labels.length ? labels : [...TREND_MONTHS],
        actual: p01Series.length ? p01Series : isOee ? [71.2, 72.1, 72.8, 71.9, 73.5, 74.2] : [94.5, 95.2, 95.8, 94.9, 96.1, 96.6],
        target: Array(Math.max(labels.length, 6)).fill(isOee ? 75 : 95),
        levels: [
          {
            levelTitle: '1차 · 공장(사업장)별 성과',
            dimensionLabel: '공장',
            headers: ['사업장', '생산달성률', 'OEE', '가동률', '상태'],
            rows: [
              { id: 'P01', cells: ['P01 (전자부품)', `${Number(latestP01?.production_attainment ?? 96.6).toFixed(1)}%`, `${Number(latestP01?.oee ?? 74.2).toFixed(1)}%`, `${Number(latestP01?.line_utilization ?? 87.8).toFixed(1)}%`, Number(latestP01?.oee ?? 74.2) < 75 ? '주의' : '정상'], severity: Number(latestP01?.oee ?? 74.2) < 75 ? 'warn' : 'normal' },
              { id: 'P02', cells: ['P02 (스마트디바이스)', `${Number(latestP02?.production_attainment ?? 98.7).toFixed(1)}%`, `${Number(latestP02?.oee ?? 78.8).toFixed(1)}%`, `${Number(latestP02?.line_utilization ?? 92.4).toFixed(1)}%`, '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '2차 · 작업장(라인)별 효율',
            dimensionLabel: '라인',
            headers: ['라인 코드', '사업장', '달성률', 'OEE', '상태'],
            rows: [
              { id: 'WC-SMT-01', cells: ['WC-SMT-01 (SMT 1라인)', 'P01', '93.4%', '70.8%', '주의'], severity: 'warn' },
              { id: 'WC-SMT-02', cells: ['WC-SMT-02 (SMT 2라인)', 'P01', '98.1%', '77.5%', '정상'], severity: 'normal' },
              { id: 'WC-ASM-01', cells: ['WC-ASM-01 (조립 1라인)', 'P02', '99.2%', '79.4%', '정상'], severity: 'normal' },
              { id: 'WC-PKG-01', cells: ['WC-PKG-01 (포장라인)', 'P02', '98.3%', '78.1%', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 핵심 설비별 손실 분석',
            dimensionLabel: '설비',
            headers: ['설비명', '가동률', '성능률', '양품률(OEE)', '상태'],
            rows: [
              { id: 'EQ-RFL-01', cells: ['리플로우 오븐 #1 (WC-SMT-01)', '86.2%', '84.5%', '69.4%', '위험'], severity: 'danger' },
              { id: 'EQ-MNT-01', cells: ['고속 칩마운터 #1 (WC-SMT-01)', '89.0%', '88.0%', '75.2%', '정상'], severity: 'normal' },
              { id: 'EQ-AOI-01', cells: ['3D AOI 검사기 #1', '94.1%', '91.2%', '84.3%', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'warn', text: `P01 OEE가 ${Number(latestP01?.oee ?? 74.2).toFixed(1)}%로 임계치(75%)를 소폭 하회 중입니다.` },
          { severity: 'danger', text: 'WC-SMT-01 리플로우 오븐 #1 온도 프로파일 재튜닝에 따른 비가동 손실이 핵심 원인입니다.' },
        ],
      };
    }

    case 'delivery': {
      return {
        key,
        kpiId: 'KPI-004',
        title: 'OTIF · 납기준수율',
        sub: '1차 고객 → 2차 공장 → 3차 오더 드릴다운',
        module: 'SCM',
        unit: '%',
        currentValue: otifVal,
        gaugeMin: 85,
        gaugeMax: 100,
        stats: [
          { label: '전사 OTIF', value: `${otifVal.toFixed(1)}%`, sub: '목표 ≥95.0%' },
          { label: 'P01 출하달성', value: `${Number(latestP01?.shipment_attainment ?? 97.8).toFixed(1)}%`, sub: '지연 2건' },
          { label: 'P02 출하달성', value: `${Number(latestP02?.shipment_attainment ?? 99.3).toFixed(1)}%`, sub: '지연 1건' },
          { label: '총 지연오더', value: `${(latestP01?.delay_order_count ?? 2) + (latestP02?.delay_order_count ?? 1)}건`, sub: '실시간 집계' },
        ],
        chartTitle: '월별 출하/납기준수율 추이 (%)',
        chartType: 'line',
        labels: [...TREND_MONTHS],
        actual: [96.8, 97.2, 97.6, 97.9, 98.1, Number(otifVal.toFixed(1))],
        target: [95, 95, 95, 95, 95, 95],
        levels: [
          {
            levelTitle: '1차 · 고객사별 납기준수율',
            dimensionLabel: '고객',
            headers: ['고객사', '납품건수', '지연건수', 'OTIF', '상태'],
            rows: [
              { id: 'd1', cells: [custName(0, '한빛전자'), '820', '12', '98.5%', '정상'], severity: 'normal' },
              { id: 'd2', cells: [custName(1, '세진테크'), '610', '9', '98.5%', '정상'], severity: 'normal' },
              { id: 'd3', cells: [custName(2, '넥스트모빌리티'), '450', '16', '96.4%', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '2차 · 사업장별 출하 이행',
            dimensionLabel: '공장',
            headers: ['사업장', '출하 달성률', '지연오더', '평균 리드타임', '상태'],
            rows: [
              { id: 'dp1', cells: ['P01 사업장', `${Number(latestP01?.shipment_attainment ?? 97.8).toFixed(1)}%`, `${latestP01?.delay_order_count ?? 2}건`, '3.4일', '정상'], severity: 'normal' },
              { id: 'dp2', cells: ['P02 사업장', `${Number(latestP02?.shipment_attainment ?? 99.3).toFixed(1)}%`, `${latestP02?.delay_order_count ?? 1}건`, '2.8일', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 지연 오더 상세',
            dimensionLabel: '오더',
            headers: ['오더번호', '고객사', '품목', '지연일수', '상태'],
            rows: [
              { id: 'SO-261201', cells: ['SO-261201', custName(0, '한빛전자'), prodName(0, '제어모듈 A1'), '4일', '주의'], severity: 'warn' },
              { id: 'SO-261204', cells: ['SO-261204', custName(1, '세진테크'), prodName(1, '전원보드 P2'), '2일', '정상'], severity: 'normal' },
              { id: 'SO-261209', cells: ['SO-261209', custName(2, '넥스트모빌리티'), prodName(2, 'IoT센서 S3'), '1일', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'normal', text: `전사 OTIF가 ${otifVal.toFixed(1)}%로 목표치(95.0%)를 여유 있게 상회하고 있습니다.` },
          { severity: 'info', text: 'P01 잔여 지연오더 2건은 원자재 입고 완료 후 금주 내 출하 예정입니다.' },
        ],
      };
    }

    case 'defect': {
      const p01Ppm = q01?.defect_rate_ppm ?? 1240;
      const p02Ppm = q02?.defect_rate_ppm ?? 780;
      const avgPpm = Math.round((p01Ppm + p02Ppm) / 2);
      return {
        key,
        kpiId: 'KPI-008',
        title: '공정 불량률 (PPM)',
        sub: '1차 공정 → 2차 품목 → 3차 불량코드(DEF) 드릴다운',
        module: '품질',
        unit: 'PPM',
        currentValue: p01Ppm,
        gaugeMin: 0,
        gaugeMax: 2500,
        stats: [
          { label: 'P01 불량률', value: `${p01Ppm.toLocaleString()} PPM`, sub: '주의 ≥1,000 PPM' },
          { label: 'P02 불량률', value: `${p02Ppm.toLocaleString()} PPM`, sub: '정상 (<1,000)' },
          { label: '전사 평균', value: `${avgPpm.toLocaleString()} PPM`, sub: '목표 1,000 PPM' },
          { label: '출하 합격률', value: `${Number(q01?.outgoing_pass_rate ?? 99.5).toFixed(1)}%`, sub: `CAPA ${Number(q01?.capa_progress ?? 84).toFixed(0)}%` },
        ],
        chartTitle: 'P01 공정 불량률 추이 (PPM)',
        chartType: 'line',
        labels: [...TREND_MONTHS],
        actual: [1520, 1380, 1200, 1100, 980, p01Ppm],
        target: [1000, 1000, 1000, 1000, 1000, 1000],
        levels: [
          {
            levelTitle: '1차 · 공정별 불량률',
            dimensionLabel: '공정',
            headers: ['공정/라인', '사업장', '불량률(PPM)', '점유율', '상태'],
            rows: [
              { id: 'proc1', cells: ['SMT 리플로우 (WC-SMT-01)', 'P01', '1,890', '52%', '위험'], severity: 'danger' },
              { id: 'proc2', cells: ['조립 공정 (WC-ASM-01)', 'P01', '820', '23%', '정상'], severity: 'normal' },
              { id: 'proc3', cells: ['최종검사 공정', 'P02', '540', '15%', '정상'], severity: 'normal' },
              { id: 'proc4', cells: ['수입검사 공정', '공통', '360', '10%', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '2차 · 품목별 불량 분포',
            dimensionLabel: '품목',
            headers: ['품목명', '생산수량', '불량수량', 'PPM', '상태'],
            rows: [
              { id: 'qp1', cells: [prodName(0, '스마트 제어모듈 A1'), '42,000', '78', '1,857', '위험'], severity: 'danger' },
              { id: 'qp2', cells: [prodName(1, '고효율 전원보드 P2'), '35,000', '31', '886', '정상'], severity: 'normal' },
              { id: 'qp3', cells: [prodName(2, 'IoT 엣지센서 S3'), '28,000', '22', '786', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 불량코드(DEF)별 파레토 원인',
            dimensionLabel: '불량코드',
            headers: ['불량코드', '불량명', '발생건수', '비중', '조치'],
            rows: [
              { id: 'DEF-SOL-01', cells: ['DEF-SOL-01', '납땜 브리지(Solder Bridge)', '62건', '47.3%', '조치중'], severity: 'danger' },
              { id: 'DEF-POS-02', cells: ['DEF-POS-02', '칩 틀어짐/미삽', '34건', '26.0%', '분석중'], severity: 'warn' },
              { id: 'DEF-CON-03', cells: ['DEF-CON-03', '커넥터 접촉불량', '21건', '16.0%', '대책완료'], severity: 'normal' },
              { id: 'DEF-EXT-04', cells: ['DEF-EXT-04', '외관 스크래치', '14건', '10.7%', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'danger', text: `P01 SMT 1라인(WC-SMT-01) 납땜 브리지 불량(DEF-SOL-01)이 전체 불량의 47.3%를 차지합니다.` },
          { severity: 'warn', text: 'P01 불량률(1,240 PPM)이 경고 기준(1,000 PPM)을 초과해 CAPA 진척 모니터링이 필요합니다.' },
        ],
      };
    }

    case 'claim': {
      const totalClaims = (q01?.claim_count ?? 3) + (q02?.claim_count ?? 1);
      return {
        key,
        kpiId: 'KPI-021',
        title: '고객 클레임 현황',
        sub: '1차 고객 → 2차 품목 → 3차 불량유형 드릴다운',
        module: '품질',
        unit: '건',
        currentValue: totalClaims,
        gaugeMin: 0,
        gaugeMax: 10,
        stats: [
          { label: '당월 클레임', value: `${totalClaims}건`, sub: '주의 ≥3건 · 위험 ≥7건' },
          { label: 'P01 귀책', value: `${q01?.claim_count ?? 3}건`, sub: '대응 진행 중' },
          { label: 'P02 귀책', value: `${q02?.claim_count ?? 1}건`, sub: '종결 처리' },
          { label: 'CAPA 진척률', value: `${Number(q01?.capa_progress ?? 84).toFixed(0)}%`, sub: '목표 ≥80%' },
        ],
        chartTitle: '월별 시장 클레임 추이 (건)',
        chartType: 'bar',
        labels: [...TREND_MONTHS],
        actual: [3, 4, 2, 3, 3, totalClaims],
        target: [3, 3, 3, 3, 3, 3],
        levels: [
          {
            levelTitle: '1차 · 고객별 클레임 접수',
            dimensionLabel: '고객',
            headers: ['고객사', '접수건수', '주요 이슈', '진행상태', '심각도'],
            rows: [
              { id: 'cl1', cells: [custName(0, '한빛전자'), '2건', '납땜 브리지/접촉불량', '분석중', '주의'], severity: 'warn' },
              { id: 'cl2', cells: [custName(1, '세진테크'), '1건', '외관 라벨 오부착', '조치완료', '정상'], severity: 'normal' },
              { id: 'cl3', cells: [custName(2, '넥스트모빌리티'), '1건', '펌웨어 초기화 지연', '대책수립', '주의'], severity: 'warn' },
            ],
          },
          {
            levelTitle: '2차 · 품목별 클레임 내역',
            dimensionLabel: '품목',
            headers: ['품목명', '사업장', '건수', '출하합격률', '상태'],
            rows: [
              { id: 'clp1', cells: [prodName(0, '스마트 제어모듈 A1'), 'P01', '2건', '99.5%', '주의'], severity: 'warn' },
              { id: 'clp2', cells: [prodName(2, 'IoT 엣지센서 S3'), 'P01', '1건', '99.5%', '정상'], severity: 'normal' },
              { id: 'clp3', cells: [prodName(1, '고효율 전원보드 P2'), 'P02', '1건', '99.8%', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 클레임 불량유형 분류',
            dimensionLabel: '불량유형',
            headers: ['유형코드', '설명', '건수', 'CAPA 연계', '상태'],
            rows: [
              { id: 'ct1', cells: ['CLM-HW-01', '솔더 크랙/접촉불량', '2건', 'CAPA-2612-01', '진행중'], severity: 'warn' },
              { id: 'ct2', cells: ['CLM-SW-02', '부팅 타임아웃', '1건', 'ECO-2612-03', '검증중'], severity: 'normal' },
              { id: 'ct3', cells: ['CLM-PKG-03', '포장 라벨 오류', '1건', '종결', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'warn', text: `당월 고객 클레임 ${totalClaims}건으로 주의 기준(3건)을 초과하여 전수 선별 검사 강화 중입니다.` },
          { severity: 'info', text: 'P01 CAPA 진척률 84%로 기준(80%)을 상회하며 순조롭게 해소 중입니다.' },
        ],
      };
    }

    case 'procurement': {
      const sups = ctx.procurementLatest ?? [];
      const avgOtd = sups.length
        ? Number((sups.reduce((a, s) => a + Number(s.supplier_otd_rate), 0) / sups.length).toFixed(1))
        : 94.6;
      const totalPo = sups.reduce((a, s) => a + Number(s.po_count), 0) || 218;
      const overduePo = sups.reduce((a, s) => a + Number(s.overdue_po_count), 0) || 13;
      const overdueAmtM = Math.round(sups.reduce((a, s) => a + Number(s.overdue_po_amt), 0) / 1_000_000) || 760;
      return {
        key,
        kpiId: 'KPI-027',
        title: '공급사 납기준수율 (구매 관제)',
        sub: '1차 공급사 → 2차 품목 → 3차 미납기 PO 드릴다운',
        module: '구매',
        unit: '%',
        currentValue: avgOtd,
        gaugeMin: 80,
        gaugeMax: 100,
        stats: [
          { label: '평균 납기준수율', value: `${avgOtd}%`, sub: '주의 <95% · 위험 <90%' },
          { label: '발주 진행 PO', value: `${totalPo}건`, sub: '당월 누계' },
          { label: '미납기 PO', value: `${overduePo}건`, sub: `지연금액 ${overdueAmtM}백만원` },
          { label: '위험 공급사', value: `${sups.filter((s) => Number(s.supplier_otd_rate) < 90).length}곳`, sub: 'OTD <90% 기준' },
        ],
        chartTitle: '월별 공급사 평균 납기준수율 추이 (%)',
        chartType: 'line',
        labels: [...TREND_MONTHS],
        actual: [93.1, 94.0, 94.8, 95.2, 94.8, avgOtd],
        target: [95, 95, 95, 95, 95, 95],
        levels: [
          {
            levelTitle: '1차 · 공급사별 납기 이행 현황',
            dimensionLabel: '공급사',
            headers: ['공급사', '자재군', 'PO건수', 'OTD', '상태'],
            rows: sups.length
              ? sups.map((s) => {
                  const r = Number(s.supplier_otd_rate);
                  const sev = r < 90 ? 'danger' : r < 95 ? 'warn' : 'normal';
                  return {
                    id: s.supplier_code,
                    cells: [s.supplier_name, s.category, `${s.po_count}건`, `${r.toFixed(1)}%`, sev === 'danger' ? '위험' : sev === 'warn' ? '주의' : '정상'],
                    severity: sev,
                  };
                })
              : [
                  { id: 'SUP-001', cells: ['한성반도체', '반도체', '48건', '87.5%', '위험'], severity: 'danger' },
                  { id: 'SUP-003', cells: ['코리아MLCC', '수동소자', '56건', '92.8%', '주의'], severity: 'warn' },
                ],
          },
          {
            levelTitle: '2차 · 주요 자재 품목별 납기 지연',
            dimensionLabel: '품목',
            headers: ['품목코드', '자재명', '공급사', '미납기(백만원)', '상태'],
            rows: [
              { id: 'MAT-MCU-01', cells: ['MAT-MCU-01', '차량용 MCU 32bit', '한성반도체', '280', '위험'], severity: 'danger' },
              { id: 'MAT-PMIC-02', cells: ['MAT-PMIC-02', '전력제어 PMIC', '한성반도체', '140', '위험'], severity: 'danger' },
              { id: 'MAT-MLCC-03', cells: ['MAT-MLCC-03', '적층 세라믹 커패시터', '코리아MLCC', '215', '주의'], severity: 'warn' },
            ],
          },
          {
            levelTitle: '3차 · 미납기 PO 상세 내역',
            dimensionLabel: 'PO',
            headers: ['PO 번호', '공급사', '품목', '지연일수', '금액(백만원)'],
            rows: [
              { id: 'PO-2612-104', cells: ['PO-2612-104', '한성반도체', 'MCU 32bit', '8일', '180'], severity: 'danger' },
              { id: 'PO-2612-119', cells: ['PO-2612-119', '한성반도체', '전력 PMIC', '6일', '140'], severity: 'danger' },
              { id: 'PO-2612-128', cells: ['PO-2612-128', '코리아MLCC', 'MLCC 100nF', '4일', '125'], severity: 'warn' },
            ],
          },
        ],
        insights: [
          { severity: 'danger', text: '한성반도체 납기준수율(87.5%)이 위험 기준(90%) 미만으로 반도체 리드타임 대체 소싱 검토가 필요합니다.' },
          { severity: 'warn', text: '코리아MLCC 단가 변동률(+2.1%) 및 미납기 4건에 대한 납기 독촉이 진행 중입니다.' },
        ],
      };
    }

    case 'rd':
    default: {
      const proj = ctx.rd?.project_count ?? 9;
      const delayed = ctx.rd?.delayed_project_count ?? 1;
      const pending = ctx.rd?.approval_pending_count ?? 2;
      const eco = ctx.rd?.change_request_count ?? 3;
      const progressPct = Number((((proj - delayed) / Math.max(1, proj)) * 100).toFixed(1));
      return {
        key: 'rd',
        kpiId: 'KPI-010',
        title: 'R&D 과제 진척 · 일정',
        sub: '1차 부서 → 2차 단계 → 3차 과제 드릴다운',
        module: 'R&D',
        unit: '%',
        currentValue: progressPct,
        gaugeMin: 50,
        gaugeMax: 100,
        stats: [
          { label: '정상 진척률', value: `${progressPct}%`, sub: `전체 ${proj}건 중 지연 ${delayed}건` },
          { label: '진행 과제', value: `${proj}건`, sub: '활성 R&D 프로젝트' },
          { label: '승인 대기', value: `${pending}건`, sub: '게이트 리뷰 대기' },
          { label: '설계변경(ECO)', value: `${eco}건`, sub: '금월 발행' },
        ],
        chartTitle: '월별 R&D 일정 준수율 추이 (%)',
        chartType: 'bar',
        labels: [...TREND_MONTHS],
        actual: [82.0, 84.5, 86.0, 87.5, 88.0, progressPct],
        target: [85, 85, 85, 85, 85, 85],
        levels: [
          {
            levelTitle: '1차 · 연구조직별 과제 현황',
            dimensionLabel: '부서',
            headers: ['부서', '과제수', '지연', '승인대기', '상태'],
            rows: [
              { id: 'r1', cells: ['선행제어연구소', '4건', '0건', '1건', '정상'], severity: 'normal' },
              { id: 'r2', cells: ['전력전자개발팀', '3건', '1건', '1건', '주의'], severity: 'warn' },
              { id: 'r3', cells: ['IoT플랫폼팀', '2건', '0건', '0건', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '2차 · NPI/개발 단계별 분포',
            dimensionLabel: '단계',
            headers: ['게이트 단계', '과제수', '평균 진척률', '병목 여부', '상태'],
            rows: [
              { id: 'st1', cells: ['EVT (기술검증)', '3건', '62%', '부품 수급', '주의'], severity: 'warn' },
              { id: 'st2', cells: ['DVT (설계검증)', '4건', '84%', '인증 시험중', '정상'], severity: 'normal' },
              { id: 'st3', cells: ['PVT (양산이관)', '2건', '95%', '없음', '정상'], severity: 'normal' },
            ],
          },
          {
            levelTitle: '3차 · 주요 과제별 상세',
            dimensionLabel: '과제',
            headers: ['과제명', '품목연계', '진척률', '목표일', '상태'],
            rows: [
              { id: 'prj1', cells: ['차세대 제어모듈 A2', prodName(0, '제어모듈 A1'), '92%', '2026-12-28', '정상'], severity: 'normal' },
              { id: 'prj2', cells: ['고밀도 전원보드 Gen3', prodName(1, '전원보드 P2'), '58%', '2027-01-15', '지연'], severity: 'danger' },
              { id: 'prj3', cells: ['저전력 BLE 5.3 센서', prodName(2, 'IoT센서 S3'), '86%', '2027-01-30', '정상'], severity: 'normal' },
            ],
          },
        ],
        insights: [
          { severity: 'normal', text: `진행 과제 ${proj}건 중 지연 ${delayed}건으로 전체 일정 준수율(${progressPct}%)이 양호합니다.` },
          { severity: 'warn', text: '전력전자개발팀 고밀도 전원보드 Gen3 과제의 부품 샘플 리드타임 단축이 필요합니다.' },
        ],
      };
    }
  }
}

export interface PresentationSlide {
  id: PageId;
  label: string;
}

export interface PresentationScenario {
  name: string;
  short: string;
  intervalSec: number;
  slides: PresentationSlide[];
}

export const AVAILABLE_PRESENTATION_PAGES: PresentationSlide[] = [
  { id: 'dashboard', label: '경영 대시보드' },
  { id: 'sales', label: '영업 / 매출' },
  { id: 'scm', label: 'SCM 종합' },
  { id: 'procurement', label: '구매 관제' },
  { id: 'production', label: '생산 · 출하' },
  { id: 'quality', label: '품질 (QMS)' },
  { id: 'rd', label: 'R&D / 기술' },
  { id: 'weekly', label: '주간회의 요약' },
  { id: 'reports', label: '정기 보고' },
  { id: 'alerts', label: '알림 · 이슈' },
  { id: 'issues', label: '이슈 · 액션 보드' },
];

export const DEFAULT_SCENARIOS: Record<string, PresentationScenario> = {
  A: {
    name: '시나리오 A · 임원 종합 브리핑 (집무실/회의실 TV)',
    short: '시나리오 A',
    intervalSec: 10,
    slides: [
      { id: 'dashboard', label: '경영 대시보드' },
      { id: 'sales', label: '영업 / 매출' },
      { id: 'weekly', label: '주간회의 요약' },
      { id: 'reports', label: '정기 보고' },
    ],
  },
  B: {
    name: '시나리오 B · 생산·SCM·품질 현장 관제 (공장 상황실)',
    short: '시나리오 B',
    intervalSec: 10,
    slides: [
      { id: 'production', label: '생산 · 출하' },
      { id: 'scm', label: 'SCM 종합' },
      { id: 'quality', label: '품질 (QMS)' },
      { id: 'alerts', label: '알림 · 이슈' },
    ],
  },
  C: {
    name: '시나리오 C · 전사 Value Chain + R&D Full-Cycle (로비/PMO)',
    short: '시나리오 C',
    intervalSec: 10,
    slides: [
      { id: 'dashboard', label: '경영 대시보드' },
      { id: 'sales', label: '영업 / 매출' },
      { id: 'scm', label: 'SCM 종합' },
      { id: 'production', label: '생산 · 출하' },
      { id: 'quality', label: '품질 (QMS)' },
      { id: 'rd', label: 'R&D / 기술' },
      { id: 'issues', label: '이슈 · 액션 보드' },
    ],
  },
};
