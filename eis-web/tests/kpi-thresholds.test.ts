// AX-EIS KPI 임계치 판정·경보 생성·세그먼트 변환·3단계 드릴다운·OIDC 역할 추출 단위 테스트를 제공한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildThresholdAlerts,
  evaluateKpiStatus,
  resolveKpiSpec,
} from '../src/lib/kpi-thresholds.ts';
import {
  buildDrilldownSpec,
  computeSegmentScale,
} from '../src/lib/eis-domain-data.ts';
import { extractEisRole } from '../src/lib/oidc-pkce.ts';

test('evaluateKpiStatus evaluates low and high thresholds accurately', () => {
  const defs = [
    {
      kpi_id: 'KPI-007',
      kpi_name: '생산 달성률',
      formula: '실적/계획',
      unit: '%',
      source_system: 'AX-MES',
      agg_cycle: '일',
      owner_dept: 'PROD-01',
      warn_threshold: '95',
      danger_threshold: '90',
      threshold_dir: 'low',
      dd_dimensions: '공장→라인→설비',
    },
    {
      kpi_id: 'KPI-008',
      kpi_name: '불량률(PPM)',
      formula: '불량/생산',
      unit: 'PPM',
      source_system: 'AX-QMS',
      agg_cycle: '일',
      owner_dept: 'QA-01',
      warn_threshold: '1000',
      danger_threshold: '2000',
      threshold_dir: 'high',
      dd_dimensions: '공정→품목→불량코드',
    },
  ];

  assert.equal(evaluateKpiStatus('KPI-007', 96.5, defs).severity, 'normal');
  assert.equal(evaluateKpiStatus('KPI-007', 93.0, defs).severity, 'warn');
  assert.equal(evaluateKpiStatus('KPI-007', 88.5, defs).severity, 'danger');

  assert.equal(evaluateKpiStatus('KPI-008', 780, defs).severity, 'normal');
  assert.equal(evaluateKpiStatus('KPI-008', 1240, defs).severity, 'warn');
  assert.equal(evaluateKpiStatus('KPI-008', 2100, defs).severity, 'danger');
  assert.equal(evaluateKpiStatus('KPI-023', 9, defs).severity, 'info');
});

test('resolveKpiSpec overrides default threshold with live DB kpi_definition', () => {
  const spec = resolveKpiSpec('KPI-018', [
    {
      kpi_id: 'KPI-018',
      kpi_name: 'OEE 커스텀',
      formula: '가동×성능×양품',
      unit: '%',
      source_system: 'AX-MES',
      agg_cycle: '일',
      owner_dept: 'PROD-01',
      warn_threshold: '80',
      danger_threshold: '70',
      threshold_dir: 'low',
      dd_dimensions: '공장→라인→설비',
    },
  ]);
  assert.equal(spec.name, 'OEE 커스텀');
  assert.equal(spec.warn, 80);
  assert.equal(spec.danger, 70);
});

test('buildThresholdAlerts detects breaches and sorts danger before warn/info', () => {
  const alerts = buildThresholdAlerts({
    exec: {
      report_date: '2026-12-13',
      org_code: 'ALL',
      sales_amt: '19400000000',
      order_amt: '22800000000',
      shipment_amt: '18950000000',
      otif_rate: '88.5', // danger (<90)
      inventory_amt: '9150000000',
      open_issue_cnt: 3,
    },
    prodLatest: [
      {
        report_date: '2026-12-13',
        plant_code: 'P01',
        production_attainment: '96.6',
        shipment_attainment: '97.8',
        oee: '74.2', // warn (<75)
        line_utilization: '87.8',
        delay_order_count: 2,
      },
    ],
    qualLatest: [
      {
        report_date: '2026-12-14',
        plant_code: 'P01',
        defect_rate_ppm: 1240, // warn (>=1000)
        claim_count: 3, // warn (>=3)
        capa_progress: '84.0',
        outgoing_pass_rate: '99.5',
      },
    ],
    scm: null,
    rd: null,
    defs: [],
    issues: [],
    salesAttainmentPct: 94.2, // warn (<95)
  });

  assert.ok(alerts.length >= 4);
  assert.equal(alerts[0].severity, 'danger');
  assert.equal(alerts[0].kpiId, 'KPI-004');
});

test('computeSegmentScale and buildDrilldownSpec produce deterministic 3-level hierarchy', () => {
  const f1 = computeSegmentScale(
    { orgUnit: 'ELEC', plantCode: 'P01', customer: 'ALL', product: 'ALL', monthIdx: 5 },
    null,
  );
  const f2 = computeSegmentScale(
    { orgUnit: 'ELEC', plantCode: 'P01', customer: 'ALL', product: 'ALL', monthIdx: 5 },
    null,
  );
  assert.equal(f1.volumeFactor, f2.volumeFactor);
  assert.equal(f1.rateShift, f2.rateShift);

  const dd = buildDrilldownSpec('defect', {
    exec: null,
    prodData: [],
    qualData: [{ report_date: '2026-12-14', plant_code: 'P01', defect_rate_ppm: 1240, claim_count: 3, capa_progress: '84', outgoing_pass_rate: '99.5' }],
    scm: null,
    rd: null,
    master: null,
  });
  assert.equal(dd.levels.length, 3);
  assert.equal(dd.levels[0].dimensionLabel, '공정');
  assert.equal(dd.levels[1].dimensionLabel, '품목');
  assert.equal(dd.levels[2].dimensionLabel, '불량코드');
});

test('extractEisRole enforces RBAC write permissions for PMO/Planner/Admin vs Viewer', () => {
  assert.equal(extractEisRole({ realm_access: { roles: ['eis:pmo'] } }).canWriteIssues, true);
  assert.equal(extractEisRole({ roles: ['portal-admin'] }).canWriteIssues, true);
  assert.equal(extractEisRole({ realm_access: { roles: ['viewer'] } }).canWriteIssues, false);
});

test('KPI-027 procurement threshold and 3-level supplier->item->PO drilldown work accurately', () => {
  assert.equal(evaluateKpiStatus('KPI-027', 96.2, []).severity, 'normal');
  assert.equal(evaluateKpiStatus('KPI-027', 93.0, []).severity, 'warn');
  assert.equal(evaluateKpiStatus('KPI-027', 87.5, []).severity, 'danger');

  const dd = buildDrilldownSpec('procurement', {
    exec: null,
    prodData: [],
    qualData: [],
    scm: null,
    rd: null,
    master: null,
    procurementLatest: [
      {
        report_date: '2026-12-14',
        supplier_code: 'SUP-001',
        supplier_name: '한성반도체',
        category: '반도체',
        po_count: 48,
        overdue_po_count: 6,
        supplier_otd_rate: '87.50',
        price_variance: '3.20',
        overdue_po_amt: '420000000',
      },
    ],
  });
  assert.equal(dd.kpiId, 'KPI-027');
  assert.equal(dd.levels.length, 3);
  assert.equal(dd.levels[0].dimensionLabel, '공급사');
  assert.equal(dd.levels[1].dimensionLabel, '품목');
  assert.equal(dd.levels[2].dimensionLabel, 'PO');
});
