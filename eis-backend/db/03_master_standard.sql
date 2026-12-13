-- AX-EIS 표준 기준정보 차원 및 MDM 이벤트 멱등 수신 스키마(MASTER_DATA_STANDARD Phase 3).
CREATE SCHEMA IF NOT EXISTS eis;
SET search_path TO eis, public;

CREATE TABLE IF NOT EXISTS eis.dim_org_unit (
  org_unit_id    SERIAL PRIMARY KEY,
  org_code       VARCHAR(50) UNIQUE NOT NULL,
  org_name       VARCHAR(100) NOT NULL,
  parent_code    VARCHAR(50),
  company_code   VARCHAR(10) NOT NULL DEFAULT 'AX',
  mdm_org_id     UUID,
  source_version BIGINT NOT NULL DEFAULT 0,
  updated_at     TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS eis.dim_plant (
  plant_id       SERIAL PRIMARY KEY,
  plant_code     VARCHAR(50) UNIQUE NOT NULL,
  plant_name     VARCHAR(100) NOT NULL,
  company_code   VARCHAR(10) NOT NULL DEFAULT 'AX',
  mdm_plant_id   UUID,
  source_version BIGINT NOT NULL DEFAULT 0,
  updated_at     TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS eis.dim_customer (
  customer_id    SERIAL PRIMARY KEY,
  customer_code  VARCHAR(50) UNIQUE NOT NULL,
  customer_name  VARCHAR(200) NOT NULL,
  company_code   VARCHAR(10) NOT NULL DEFAULT 'AX',
  mdm_partner_id UUID,
  status         VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  source_version BIGINT NOT NULL DEFAULT 0,
  updated_at     TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS eis.dim_product (
  product_id     SERIAL PRIMARY KEY,
  product_code   VARCHAR(50) UNIQUE NOT NULL,
  product_name   VARCHAR(200) NOT NULL,
  item_type      VARCHAR(30) NOT NULL DEFAULT 'PRODUCT',
  company_code   VARCHAR(10) NOT NULL DEFAULT 'AX',
  mdm_item_id    UUID,
  status         VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  source_version BIGINT NOT NULL DEFAULT 0,
  updated_at     TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS eis.processed_events (
  event_id     UUID PRIMARY KEY,
  event_type   VARCHAR(200) NOT NULL,
  processed_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS eis.kpi_definition (
  kpi_id           VARCHAR(10) PRIMARY KEY,
  kpi_name         VARCHAR(50) NOT NULL,
  definition       TEXT,
  formula          TEXT,
  unit             VARCHAR(10),
  source_system    VARCHAR(30),
  agg_cycle        VARCHAR(20),
  owner_dept       VARCHAR(30),
  warn_threshold   NUMERIC,
  danger_threshold NUMERIC,
  threshold_dir    VARCHAR(5) DEFAULT 'low',
  dd_dimensions    VARCHAR(100),
  approved_by      VARCHAR(30),
  version          INT DEFAULT 1
);

CREATE TABLE IF NOT EXISTS eis.fact_exec_kpi (
  report_date    DATE NOT NULL,
  org_code       VARCHAR(50) NOT NULL REFERENCES eis.dim_org_unit(org_code),
  sales_amt      NUMERIC(15,2),
  order_amt      NUMERIC(15,2),
  shipment_amt   NUMERIC(15,2),
  otif_rate      NUMERIC(5,2),
  inventory_amt  NUMERIC(15,2),
  open_issue_cnt INT,
  PRIMARY KEY (report_date, org_code)
);

CREATE TABLE IF NOT EXISTS eis.fact_production_kpi (
  report_date           DATE NOT NULL,
  plant_code            VARCHAR(50) NOT NULL REFERENCES eis.dim_plant(plant_code),
  production_attainment NUMERIC(5,2),
  shipment_attainment   NUMERIC(5,2),
  oee                   NUMERIC(5,2),
  line_utilization      NUMERIC(5,2),
  delay_order_count     INT,
  PRIMARY KEY (report_date, plant_code)
);

CREATE TABLE IF NOT EXISTS eis.fact_quality_kpi (
  report_date        DATE NOT NULL,
  plant_code         VARCHAR(50) NOT NULL REFERENCES eis.dim_plant(plant_code),
  defect_rate_ppm    INT,
  claim_count        INT,
  capa_progress      NUMERIC(5,2),
  outgoing_pass_rate NUMERIC(5,2),
  PRIMARY KEY (report_date, plant_code)
);

CREATE TABLE IF NOT EXISTS eis.fact_scm_kpi (
  report_date            DATE NOT NULL,
  org_code               VARCHAR(50) NOT NULL,
  forecast_accuracy      NUMERIC(5,2),
  customer_plan_variance NUMERIC(5,2),
  order_variance         NUMERIC(5,2),
  mps_variance           NUMERIC(5,2),
  inventory_days         NUMERIC(6,1),
  supply_risk_count      INT,
  PRIMARY KEY (report_date, org_code)
);

CREATE TABLE IF NOT EXISTS eis.fact_rd_kpi (
  report_date            DATE NOT NULL,
  org_code               VARCHAR(50) NOT NULL,
  project_count          INT,
  delayed_project_count  INT,
  approval_pending_count INT,
  change_request_count   INT,
  PRIMARY KEY (report_date, org_code)
);

CREATE TABLE IF NOT EXISTS eis.issue_action (
  issue_id   BIGSERIAL PRIMARY KEY,
  title      VARCHAR(200) NOT NULL,
  module     VARCHAR(30) NOT NULL,
  priority   VARCHAR(10) NOT NULL DEFAULT 'mid',
  owner      VARCHAR(50),
  due_date   DATE,
  status     VARCHAR(10) NOT NULL DEFAULT 'open',
  kpi_id     VARCHAR(10) REFERENCES eis.kpi_definition(kpi_id),
  created_by VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_eis_issue_status ON eis.issue_action(status);

-- 표준 기준 차원 초기 시드 (AX / P01, 멱등)
INSERT INTO eis.dim_org_unit (org_code, org_name, parent_code, company_code)
VALUES ('AX', 'AX 전자', NULL, 'AX')
ON CONFLICT (org_code) DO NOTHING;

INSERT INTO eis.dim_plant (plant_code, plant_name, company_code)
VALUES ('P01', 'P01 사업장', 'AX')
ON CONFLICT (plant_code) DO NOTHING;
