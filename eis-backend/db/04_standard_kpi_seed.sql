-- AX-EIS 표준 회사코드(AX)·사업장(P01/P02) 기준 KPI 정의·월별 실적·이슈 시드(멱등).
SET search_path TO eis, public;

INSERT INTO eis.dim_org_unit (org_code, org_name, parent_code, company_code) VALUES
  ('ALL',  '전사 (AX 전자)', NULL, 'AX'),
  ('ELEC', '전자부품사업부',  'ALL', 'AX'),
  ('CONS', '스마트디바이스부', 'ALL', 'AX')
ON CONFLICT (org_code) DO UPDATE SET org_name = EXCLUDED.org_name, company_code = 'AX';

INSERT INTO eis.kpi_definition (kpi_id, kpi_name, formula, unit, source_system, agg_cycle, owner_dept, warn_threshold, danger_threshold, threshold_dir, dd_dimensions, approved_by) VALUES
  ('KPI-001', '매출',        '매출 합계',                '원', 'AX-ERP',     '일/월', '경영관리',   95, 90,  'low',  '사업부→고객→제품군',      '경영관리'),
  ('KPI-004', 'OTIF',       '정시정량건수/전체납품건수', '%',  'SCM/ERP',    '일/주', 'SCM-01',     95, 90,  'low',  '고객→공장→오더',          '경영관리'),
  ('KPI-007', '생산 달성률', '생산실적/생산계획',        '%',  'AX-MES',     '일/주', 'PROD-01',    95, 90,  'low',  '공장→라인→품목',          '경영관리'),
  ('KPI-017', '출하 달성률', '출하실적/출하계획',        '%',  'WMS/ERP',    '일/주', 'SCM-01',     95, 90,  'low',  '공장→고객→오더',          '경영관리'),
  ('KPI-018', 'OEE',        '가동률×성능×양품률',       '%',  'AX-MES',     '일/주', 'PROD-01',    75, 65,  'low',  '공장→라인→설비',          '경영관리'),
  ('KPI-020', '지연오더 수', 'COUNT(납기경과 미출하)',   '건', 'ERP/MES',    '일',    'PLAN-01',     5, 15,  'high', '공장→고객→지연일수',      '경영관리'),
  ('KPI-008', '불량률(PPM)', '불량수량/총생산수량',      'PPM','QMS/MES',    '일/주', 'QA-01',    1000, 2000, 'high', '공정→품목→불량코드',      '경영관리')
ON CONFLICT (kpi_id) DO NOTHING;

INSERT INTO eis.fact_production_kpi VALUES
  ('2026-07-31','P01',94.5,95.9,71.2,85.2,5), ('2026-07-31','P02',97.8,98.1,76.4,90.8,3),
  ('2026-08-31','P01',95.2,96.5,72.1,86.0,4), ('2026-08-31','P02',98.0,98.4,76.9,91.1,2),
  ('2026-09-30','P01',95.8,97.1,72.8,86.4,4), ('2026-09-30','P02',98.2,98.8,77.3,91.5,2),
  ('2026-10-31','P01',94.9,96.8,71.9,85.8,3), ('2026-10-31','P02',98.1,99.0,77.6,91.4,2),
  ('2026-11-30','P01',96.1,97.4,73.5,87.1,3), ('2026-11-30','P02',98.4,99.1,78.1,92.0,1),
  ('2026-12-13','P01',96.6,97.8,74.2,87.8,2), ('2026-12-13','P02',98.7,99.3,78.8,92.4,1)
ON CONFLICT (report_date, plant_code) DO NOTHING;

INSERT INTO eis.fact_exec_kpi VALUES
  ('2026-12-13','AX',  19400000000, 22800000000, 18950000000, 98.4, 9150000000, 3),
  ('2026-12-13','ALL', 19400000000, 22800000000, 18950000000, 98.4, 9150000000, 3),
  ('2026-12-13','ELEC',12100000000, 14200000000, 11850000000, 97.9, 5600000000, 2),
  ('2026-12-13','CONS', 7300000000,  8600000000,  7100000000, 99.1, 3550000000, 1)
ON CONFLICT (report_date, org_code) DO NOTHING;

INSERT INTO eis.fact_quality_kpi VALUES
  ('2026-12-14','P01',1240,3,84.0,99.5),
  ('2026-12-14','P02', 780,1,91.0,99.8)
ON CONFLICT (report_date, plant_code) DO NOTHING;

INSERT INTO eis.fact_scm_kpi VALUES
  ('2026-12-14','ALL',89.2,7.1,5.4,3.8,39.5,2),
  ('2026-12-14','AX', 89.2,7.1,5.4,3.8,39.5,2)
ON CONFLICT (report_date, org_code) DO NOTHING;

INSERT INTO eis.fact_rd_kpi VALUES
  ('2026-12-14','ALL',9,1,2,3),
  ('2026-12-14','AX', 9,1,2,3)
ON CONFLICT (report_date, org_code) DO NOTHING;

INSERT INTO eis.issue_action (title, module, priority, owner, due_date, status, kpi_id, created_by)
SELECT v.title, v.module, v.priority, v.owner, v.due_date::date, v.status, v.kpi_id, 'seed'
FROM (VALUES
  ('P01 SMT 1라인(WC-SMT-01) 납땜 브리지 불량(DEF-SOL-01) 대응', '품질', 'high', '최품질(QA-01)', '2026-12-20', 'doing', 'KPI-008'),
  ('한빛전자(CUST-E2E-001) Q4 긴급 증량 오더 MPS 재조정', 'SCM', 'mid', '한기획(PLAN-01)', '2026-12-22', 'open', 'KPI-004'),
  ('스마트 제어모듈 A1(PRD-E2E-001) KC/EMC 시험 완료 확인', 'R&D', 'low', '정연구(RND-01)', '2026-12-18', 'done', 'KPI-007')
) AS v(title, module, priority, owner, due_date, status, kpi_id)
WHERE NOT EXISTS (SELECT 1 FROM eis.issue_action WHERE title = v.title);
