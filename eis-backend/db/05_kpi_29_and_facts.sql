-- AX-EIS Phase 2: KPI 29개 전수 기준정보, 월별 Fact 추이(6개월) 및 도메인 집계 수집 로그(kpi_ingest_log) 적재(멱등).
SET search_path TO eis, public;

-- ── 도메인 집계 수집 이력 테이블 (ADR-013 파생 도메인 비소유 원칙 준수) ──
CREATE TABLE IF NOT EXISTS eis.kpi_ingest_log (
  ingest_id     BIGSERIAL PRIMARY KEY,
  event_id      UUID,
  source_system VARCHAR(30) NOT NULL,
  domain        VARCHAR(20) NOT NULL,
  report_date   DATE NOT NULL,
  scope_code    VARCHAR(50) NOT NULL,
  status        VARCHAR(20) NOT NULL,
  payload       JSONB,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_kpi_ingest_created ON eis.kpi_ingest_log(created_at DESC);

-- ── KPI 기준정보 전수 29개 (04_개발명세서_v1.2 §3) ──
INSERT INTO eis.kpi_definition (
  kpi_id, kpi_name, definition, formula, unit, source_system, agg_cycle,
  owner_dept, warn_threshold, danger_threshold, threshold_dir, dd_dimensions, approved_by
) VALUES
  ('KPI-001', '매출',             '기준 기간 내 확정 매출',              '매출 합계',                 '원',  'AX-ERP',     '일/월',   '경영관리',    95,   90,   'low',  '사업부→고객→제품군',      '경영관리'),
  ('KPI-002', '수주금액',         '기준 기간 신규/유효 수주 금액',       '수주 합계',                 '원',  'AX-ERP',     '일/월',   '영업기획',    95,   90,   'low',  '사업부→고객→제품군',      '경영관리'),
  ('KPI-003', '출하금액',         '기준 기간 출하 확정 금액',            '출하 합계',                 '원',  'AX-ERP/MES', '일/월',   'SCM/물류',    95,   90,   'low',  '공장→고객→제품군',        '경영관리'),
  ('KPI-004', 'OTIF',             '정시·정량 납품율',                    '정시정량건수/전체납품건수', '%',   'AX-SCM/ERP', '일/주',   'SCM-01',      95,   90,   'low',  '고객→공장→오더',          '경영관리'),
  ('KPI-005', '재고금액',         '기준 시점 재고 자산 금액',            '재고수량×단가',             '원',  'AX-ERP/WMS', '일',      '재고관리',    110,  125,  'high', '공장→품목군→재고유형',    '경영관리'),
  ('KPI-006', '수요예측 정확도',  '예측 대비 실제 수요 정확도',          '1 - MAPE',                  '%',   'AX-SCM',     '주/월',   'SCM기획',     85,   75,   'low',  '고객→제품군→기간',        '경영관리'),
  ('KPI-007', '생산 달성률',      '계획 대비 생산 실적 달성률',          '생산실적/생산계획',         '%',   'AX-MES',     '일/주',   'PROD-01',     95,   90,   'low',  '공장→라인→설비',          '경영관리'),
  ('KPI-008', '불량률(PPM)',      '총 생산 대비 불량 비율',              '불량수량/총생산수량',       'PPM', 'AX-QMS/MES', '일/주',   'QA-01',       1000, 2000, 'high', '공정→품목→불량코드',      '경영관리'),
  ('KPI-009', 'CAPA 진행률',      '등록 CAPA 중 완료 비율',              '완료건수/전체건수',         '%',   'AX-QMS',     '주',      'QA-01',       80,   60,   'low',  '공장→유형→담당자',        '경영관리'),
  ('KPI-010', '개발과제 진척률',  '과제 계획 대비 실제 진척',            '완료단계/전체단계',         '%',   'AX-R&D',     '주',      'RND-01',      80,   70,   'low',  '부서→단계→과제',          '경영관리'),
  ('KPI-011', '핵심 이슈 건수',   '미종결 우선순위 높음 이슈 수',        'COUNT(high AND open/doing)','건',  'AX-EIS',     '실시간',  '경영기획/PMO', 5,   10,   'high', '모듈→조직→담당자',        '경영관리'),
  ('KPI-012', '고객계획 변동률',  '전주 대비 고객 수요계획 변동 비율',   'Σ|당주-전주|/Σ전주',        '%',   'AX-SCM',     '주',      'SCM기획',     10,   20,   'high', '고객→제품군→주차',        '경영관리'),
  ('KPI-013', '주문 변동률',      '확정주문의 계획 대비 변동 비율',      'Σ|실주문-계획|/Σ계획',      '%',   'AX-SCM/ERP', '주',      '영업기획',    10,   20,   'high', '고객→제품군→오더',        '경영관리'),
  ('KPI-014', 'MPS 변동률',       'MPS 확정 후 변경 비율',               '변경수량/확정수량',         '%',   'AX-SCM',     '주',      '생산관리/SCM', 5,   15,   'high', '공장→제품군→주차',        '경영관리'),
  ('KPI-015', '재고일수',         '재고금액 기준 소진 가능 일수',        '재고금액/일평균 출하원가',  '일',  'AX-ERP/WMS', '일',      '재고관리',    45,   60,   'high', '공장→품목군→재고유형',    '경영관리'),
  ('KPI-016', '공급 리스크 건수', '공급부족·납기임박 경고 항목 수',      'COUNT(리스크 룰 위반)',     '건',  'AX-SCM',     '일',      '구매/SCM',    5,    10,   'high', '공급사→품목→리스크유형',  '경영관리'),
  ('KPI-017', '출하 달성률',      '계획 대비 출하 실적 달성률',          '출하실적/출하계획',         '%',   'AX-WMS/ERP', '일/주',   'SCM-01',      95,   90,   'low',  '공장→고객→오더',          '경영관리'),
  ('KPI-018', 'OEE',              '설비종합효율',                        '가동률×성능×양품률',        '%',   'AX-MES',     '일/주',   'PROD-01',     75,   65,   'low',  '공장→라인→설비',          '경영관리'),
  ('KPI-019', '라인 가동률',      '계획가동시간 대비 실가동시간',        '실가동시간/계획가동시간',   '%',   'AX-MES',     '일',      'PROD-01',     85,   75,   'low',  '공장→라인→교대',          '경영관리'),
  ('KPI-020', '지연오더 수',      '납기 경과 미출하 오더 수',            'COUNT(납기경과 미출하)',    '건',  'AX-ERP/MES', '일',      'PLAN-01',     5,    15,   'high', '공장→고객→지연일수',      '경영관리'),
  ('KPI-021', '고객 클레임 건수', '기간 내 접수된 고객 클레임 수',       'COUNT(접수 클레임)',        '건',  'AX-QMS',     '일/주',   'QA-01',       3,    7,    'high', '고객→품목→불량유형',      '경영관리'),
  ('KPI-022', '출하검사 합격률',  '검사 로트 중 합격 비율',              '합격로트/검사로트',         '%',   'AX-QMS',     '일/주',   'QA-01',       98,   95,   'low',  '공장→품목→검사항목',      '경영관리'),
  ('KPI-023', '진행 과제 수',     '진행 상태 개발과제 수',               'COUNT(status=진행)',        '건',  'AX-R&D',     '주',      'RND-01',      NULL, NULL, 'info', '부서→단계→과제유형',      '경영관리'),
  ('KPI-024', '지연 과제 수',     '계획 완료일 경과 과제 수',            'COUNT(계획일경과 미완료)',  '건',  'AX-R&D',     '주',      'RND-01',      3,    5,    'high', '부서→단계→지연일수',      '경영관리'),
  ('KPI-025', '승인 대기 건수',   '승인 대기 상태 항목 수',              'COUNT(status=승인대기)',    '건',  'AX-R&D',     '일/주',   'RND-01',      5,    10,   'high', '승인유형→부서→대기일수',  '경영관리'),
  ('KPI-026', '설계변경 건수',    '기간 내 발생 설계변경(ECO) 수',       'COUNT(ECO 발행)',           '건',  'AX-R&D/QMS', '주',      'RND-01',      5,    10,   'high', '제품→변경사유→긴급도',    '경영관리'),
  ('KPI-027', '공급사 납기준수율','PO 납기 준수 비율',                   '정시입고건수/전체입고건수', '%',   'AX-ERP/SCM', '일/주',   '구매',        95,   90,   'low',  '공급사→품목→PO',          '경영관리'),
  ('KPI-028', '영업이익률',       '매출 대비 영업이익 비율',             '영업이익/매출',             '%',   'AX-ERP',     '월',      '경영관리',    8.5,  7.0,  'low',  '사업부→제품군→고객',      '경영관리'),
  ('KPI-029', '수주잔량',         '미출하 수주 잔량 금액',               'Σ(수주금액-출하금액)',      '억',  'AX-ERP',     '일',      '영업기획',    200,  160,  'low',  '사업부→고객→납기월',      '경영관리')
ON CONFLICT (kpi_id) DO UPDATE SET
  kpi_name         = EXCLUDED.kpi_name,
  definition       = EXCLUDED.definition,
  formula          = EXCLUDED.formula,
  unit             = EXCLUDED.unit,
  source_system    = EXCLUDED.source_system,
  agg_cycle        = EXCLUDED.agg_cycle,
  owner_dept       = EXCLUDED.owner_dept,
  warn_threshold   = EXCLUDED.warn_threshold,
  danger_threshold = EXCLUDED.danger_threshold,
  threshold_dir    = EXCLUDED.threshold_dir,
  dd_dimensions    = EXCLUDED.dd_dimensions,
  approved_by      = EXCLUDED.approved_by;

-- ── 월별 경영총괄 추이 (2026-07 ~ 2026-12, ALL / ELEC / CONS) ──
INSERT INTO eis.fact_exec_kpi (report_date, org_code, sales_amt, order_amt, shipment_amt, otif_rate, inventory_amt, open_issue_cnt) VALUES
  ('2026-07-31','ALL', 16500000000, 19800000000, 16200000000, 96.8, 8600000000, 4),
  ('2026-08-31','ALL', 17100000000, 20400000000, 16800000000, 97.2, 8750000000, 3),
  ('2026-09-30','ALL', 17800000000, 21100000000, 17450000000, 97.6, 8900000000, 3),
  ('2026-10-31','ALL', 18300000000, 21900000000, 17950000000, 97.9, 9050000000, 2),
  ('2026-11-30','ALL', 17600000000, 22100000000, 17300000000, 98.1, 9200000000, 3),
  ('2026-07-31','ELEC',10200000000, 12300000000, 10050000000, 96.2, 5300000000, 3),
  ('2026-08-31','ELEC',10600000000, 12650000000, 10400000000, 96.7, 5400000000, 2),
  ('2026-09-30','ELEC',11050000000, 13100000000, 10850000000, 97.1, 5500000000, 2),
  ('2026-10-31','ELEC',11400000000, 13600000000, 11180000000, 97.5, 5550000000, 1),
  ('2026-11-30','ELEC',10950000000, 13750000000, 10720000000, 97.7, 5650000000, 2),
  ('2026-07-31','CONS', 6300000000,  7500000000,  6150000000, 97.7, 3300000000, 1),
  ('2026-08-31','CONS', 6500000000,  7750000000,  6400000000, 98.0, 3350000000, 1),
  ('2026-09-30','CONS', 6750000000,  8000000000,  6600000000, 98.4, 3400000000, 1),
  ('2026-10-31','CONS', 6900000000,  8300000000,  6770000000, 98.6, 3500000000, 1),
  ('2026-11-30','CONS', 6650000000,  8350000000,  6580000000, 98.8, 3550000000, 1)
ON CONFLICT (report_date, org_code) DO NOTHING;

-- ── 월별 품질 추이 (2026-07 ~ 2026-12, P01 / P02) ──
INSERT INTO eis.fact_quality_kpi (report_date, plant_code, defect_rate_ppm, claim_count, capa_progress, outgoing_pass_rate) VALUES
  ('2026-07-31','P01',1520,3,74.0,99.1), ('2026-07-31','P02',920,1,86.0,99.6),
  ('2026-08-31','P01',1380,4,77.0,99.2), ('2026-08-31','P02',890,1,87.5,99.6),
  ('2026-09-30','P01',1200,2,80.0,99.3), ('2026-09-30','P02',850,0,89.0,99.7),
  ('2026-10-31','P01',1100,3,82.5,99.4), ('2026-10-31','P02',820,1,90.0,99.7),
  ('2026-11-30','P01', 980,2,85.0,99.6), ('2026-11-30','P02',790,1,90.5,99.8)
ON CONFLICT (report_date, plant_code) DO NOTHING;

-- ── 월별 SCM 추이 (2026-07 ~ 2026-12, ALL / ELEC / CONS) ──
INSERT INTO eis.fact_scm_kpi (report_date, org_code, forecast_accuracy, customer_plan_variance, order_variance, mps_variance, inventory_days, supply_risk_count) VALUES
  ('2026-07-31','ALL',84.5,9.2,8.2,5.1,44.0,4),
  ('2026-08-31','ALL',85.8,8.4,6.4,4.7,42.5,3),
  ('2026-09-30','ALL',86.4,8.9,11.5,4.9,41.8,4),
  ('2026-10-31','ALL',88.0,7.5,5.1,4.0,40.4,2),
  ('2026-11-30','ALL',88.6,7.9,6.8,4.2,40.1,3),
  ('2026-07-31','ELEC',83.2,9.8,8.9,5.4,46.0,3),
  ('2026-08-31','ELEC',84.9,8.9,6.8,4.9,44.2,2),
  ('2026-09-30','ELEC',85.5,9.4,12.1,5.2,43.1,3),
  ('2026-10-31','ELEC',87.2,7.9,5.5,4.2,41.5,2),
  ('2026-11-30','ELEC',87.9,8.1,7.2,4.4,41.0,2),
  ('2026-12-14','ELEC',88.4,7.6,5.8,4.1,40.3,2),
  ('2026-07-31','CONS',86.8,8.1,7.0,4.5,40.5,1),
  ('2026-08-31','CONS',87.4,7.5,5.8,4.3,39.8,1),
  ('2026-09-30','CONS',88.1,8.0,10.3,4.4,39.2,1),
  ('2026-10-31','CONS',89.5,6.8,4.4,3.6,38.4,0),
  ('2026-11-30','CONS',89.9,7.4,6.1,3.8,38.2,1),
  ('2026-12-14','CONS',90.6,6.3,4.7,3.3,37.9,0)
ON CONFLICT (report_date, org_code) DO NOTHING;

-- ── 월별 R&D 추이 (2026-07 ~ 2026-12, ALL / ELEC / CONS) ──
INSERT INTO eis.fact_rd_kpi (report_date, org_code, project_count, delayed_project_count, approval_pending_count, change_request_count) VALUES
  ('2026-07-31','ALL',7,2,3,4),
  ('2026-08-31','ALL',8,2,2,3),
  ('2026-09-30','ALL',8,1,3,5),
  ('2026-10-31','ALL',9,1,2,4),
  ('2026-11-30','ALL',9,1,2,3),
  ('2026-12-14','ELEC',6,1,1,2),
  ('2026-12-14','CONS',3,0,1,1)
ON CONFLICT (report_date, org_code) DO NOTHING;

-- ── 초기 도메인 집계 수집 이력 5건 ──
INSERT INTO eis.kpi_ingest_log (source_system, domain, report_date, scope_code, status, payload)
SELECT v.source_system, v.domain, v.report_date::date, v.scope_code, v.status, v.payload::jsonb
FROM (VALUES
  ('AX-ERP', 'exec',       '2026-12-13', 'ALL', 'APPLIED', '{"sales_amt":19400000000,"otif_rate":98.4}'),
  ('AX-MES', 'production', '2026-12-13', 'P01', 'APPLIED', '{"production_attainment":96.6,"oee":74.2}'),
  ('AX-QMS', 'quality',    '2026-12-14', 'P01', 'APPLIED', '{"defect_rate_ppm":1240,"capa_progress":84.0}'),
  ('AX-SCM', 'scm',        '2026-12-14', 'ALL', 'APPLIED', '{"forecast_accuracy":89.2,"inventory_days":39.5}'),
  ('AX-R&D', 'rd',         '2026-12-14', 'ALL', 'APPLIED', '{"project_count":9,"delayed_project_count":1}')
) AS v(source_system, domain, report_date, scope_code, status, payload)
WHERE NOT EXISTS (
  SELECT 1 FROM eis.kpi_ingest_log l
  WHERE l.source_system = v.source_system AND l.domain = v.domain AND l.report_date = v.report_date::date AND l.scope_code = v.scope_code
);
