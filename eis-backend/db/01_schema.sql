-- AX-EIS Schema v0.1 — 개발명세서 v1.2 §10~11 (Fact/Dimension + 운영성 테이블)

-- ── Dimensions ──
CREATE TABLE dim_org_unit (
  org_unit_id   SERIAL PRIMARY KEY,
  org_code      VARCHAR(20) UNIQUE NOT NULL,
  org_name      VARCHAR(50) NOT NULL,          -- 전사 / 전자부품 / 소비재
  parent_code   VARCHAR(20)
);
CREATE TABLE dim_plant (
  plant_id    SERIAL PRIMARY KEY,
  plant_code  VARCHAR(20) UNIQUE NOT NULL,     -- P1, P2
  plant_name  VARCHAR(50) NOT NULL
);
CREATE TABLE dim_customer (
  customer_id   SERIAL PRIMARY KEY,
  customer_code VARCHAR(20) UNIQUE NOT NULL,   -- A전자, B테크, C리빙, 기타
  customer_name VARCHAR(50) NOT NULL
);
CREATE TABLE dim_product (
  product_id    SERIAL PRIMARY KEY,
  product_code  VARCHAR(20) UNIQUE NOT NULL,   -- WC, IOT, PS, HA
  product_name  VARCHAR(50) NOT NULL
);

-- ── KPI 메타데이터 (04 §3 KPI 기준정보 사전) ──
CREATE TABLE kpi_definition (
  kpi_id        VARCHAR(10) PRIMARY KEY,       -- KPI-001 ~ KPI-029
  kpi_name      VARCHAR(50) NOT NULL,
  definition    TEXT,
  formula       TEXT,
  unit          VARCHAR(10),
  source_system VARCHAR(30),
  agg_cycle     VARCHAR(20),
  owner_dept    VARCHAR(30),
  warn_threshold  NUMERIC,                     -- 예외 기준값: 주의
  danger_threshold NUMERIC,                    -- 예외 기준값: 위험
  threshold_dir  VARCHAR(5) DEFAULT 'low',     -- low: 미만 시 경보 / high: 초과 시 경보
  dd_dimensions VARCHAR(100),                  -- drill-down 차원 (1차→2차→3차)
  approved_by   VARCHAR(30),                   -- DEC-003: 경영관리
  version       INT DEFAULT 1
);

-- ── Facts (일 단위 KPI 스냅샷, DS-001~008 대응) ──
CREATE TABLE fact_exec_kpi (
  report_date   DATE NOT NULL,
  org_code      VARCHAR(20) NOT NULL REFERENCES dim_org_unit(org_code),
  sales_amt     NUMERIC(15,2),
  order_amt     NUMERIC(15,2),
  shipment_amt  NUMERIC(15,2),
  otif_rate     NUMERIC(5,2),
  inventory_amt NUMERIC(15,2),
  open_issue_cnt INT,
  PRIMARY KEY (report_date, org_code)
);
CREATE TABLE fact_production_kpi (
  report_date          DATE NOT NULL,
  plant_code           VARCHAR(20) NOT NULL REFERENCES dim_plant(plant_code),
  production_attainment NUMERIC(5,2),
  shipment_attainment  NUMERIC(5,2),
  oee                  NUMERIC(5,2),
  line_utilization     NUMERIC(5,2),
  delay_order_count    INT,
  PRIMARY KEY (report_date, plant_code)
);
CREATE TABLE fact_quality_kpi (
  report_date        DATE NOT NULL,
  plant_code         VARCHAR(20) NOT NULL REFERENCES dim_plant(plant_code),
  defect_rate_ppm    INT,
  claim_count        INT,
  capa_progress      NUMERIC(5,2),
  outgoing_pass_rate NUMERIC(5,2),
  PRIMARY KEY (report_date, plant_code)
);
CREATE TABLE fact_scm_kpi (
  report_date            DATE NOT NULL,
  org_code               VARCHAR(20) NOT NULL,
  forecast_accuracy      NUMERIC(5,2),
  customer_plan_variance NUMERIC(5,2),
  order_variance         NUMERIC(5,2),
  mps_variance           NUMERIC(5,2),
  inventory_days         NUMERIC(6,1),
  supply_risk_count      INT,
  PRIMARY KEY (report_date, org_code)
);
CREATE TABLE fact_rd_kpi (
  report_date            DATE NOT NULL,
  org_code               VARCHAR(20) NOT NULL,
  project_count          INT,
  delayed_project_count  INT,
  approval_pending_count INT,
  change_request_count   INT,
  PRIMARY KEY (report_date, org_code)
);

-- ── 운영성 테이블: 이슈/액션 (DS-006, DEC-004: 유일한 쓰기 대상) ──
CREATE TABLE issue_action (
  issue_id    BIGSERIAL PRIMARY KEY,
  title       VARCHAR(200) NOT NULL,
  module      VARCHAR(30) NOT NULL,            -- 경영총괄/SCM/생산·출하/품질/R&D/영업/구매
  priority    VARCHAR(10) NOT NULL DEFAULT 'mid',  -- high/mid/low
  owner       VARCHAR(50),
  due_date    DATE,
  status      VARCHAR(10) NOT NULL DEFAULT 'open', -- open/doing/done
  kpi_id      VARCHAR(10) REFERENCES kpi_definition(kpi_id),  -- drill-down 출처 KPI
  created_by  VARCHAR(50),
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_issue_status ON issue_action(status);
