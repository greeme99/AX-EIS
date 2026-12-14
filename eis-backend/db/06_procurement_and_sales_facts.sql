-- AX-EIS Phase 4: DS-007 구매 관제(dim_supplier · fact_purchase_kpi) 및 DS-008 영업 관제(fact_sales_kpi) 스키마·시드(멱등).
SET search_path TO eis, public;

-- ── 공급사 차원 테이블 (SCR-007 구매 관제) ──
CREATE TABLE IF NOT EXISTS eis.dim_supplier (
  supplier_code VARCHAR(30) PRIMARY KEY,
  supplier_name VARCHAR(80) NOT NULL,
  category      VARCHAR(30) NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
);

INSERT INTO eis.dim_supplier (supplier_code, supplier_name, category, status) VALUES
  ('SUP-001', '한성반도체',   '반도체',   'ACTIVE'),
  ('SUP-002', '대원PCB',      '기판',     'ACTIVE'),
  ('SUP-003', '코리아MLCC',   '수동소자', 'ACTIVE'),
  ('SUP-004', '세광정밀',     '기구물',   'ACTIVE'),
  ('SUP-005', '글로벌커넥터', '커넥터',   'ACTIVE')
ON CONFLICT (supplier_code) DO NOTHING;

-- ── DS-007 구매 KPI Fact (SCR-007 / KPI-027) ──
CREATE TABLE IF NOT EXISTS eis.fact_purchase_kpi (
  report_date       DATE NOT NULL,
  supplier_code     VARCHAR(30) NOT NULL REFERENCES eis.dim_supplier(supplier_code),
  po_count          INT NOT NULL,
  overdue_po_count  INT NOT NULL,
  supplier_otd_rate NUMERIC(5,2) NOT NULL,
  price_variance    NUMERIC(5,2) NOT NULL,
  overdue_po_amt    NUMERIC(15,2) NOT NULL,
  PRIMARY KEY (report_date, supplier_code)
);

INSERT INTO eis.fact_purchase_kpi (
  report_date, supplier_code, po_count, overdue_po_count, supplier_otd_rate, price_variance, overdue_po_amt
) VALUES
  ('2026-07-31','SUP-001', 42, 6, 86.2,  3.1, 410000000),
  ('2026-07-31','SUP-002', 36, 2, 95.1,  0.8,  95000000),
  ('2026-07-31','SUP-003', 50, 5, 90.4,  2.4, 240000000),
  ('2026-07-31','SUP-004', 28, 1, 96.8, -0.5,  42000000),
  ('2026-07-31','SUP-005', 31, 1, 97.2,  0.3,  38000000),

  ('2026-08-31','SUP-001', 44, 5, 88.1,  2.8, 360000000),
  ('2026-08-31','SUP-002', 38, 2, 95.6,  0.7,  88000000),
  ('2026-08-31','SUP-003', 52, 4, 91.8,  2.1, 210000000),
  ('2026-08-31','SUP-004', 30, 1, 97.0, -0.3,  39000000),
  ('2026-08-31','SUP-005', 33, 1, 97.4,  0.4,  34000000),

  ('2026-09-30','SUP-001', 46, 5, 89.0,  2.5, 340000000),
  ('2026-09-30','SUP-002', 39, 1, 96.4,  0.5,  64000000),
  ('2026-09-30','SUP-003', 54, 4, 92.5,  1.9, 195000000),
  ('2026-09-30','SUP-004', 31, 1, 97.4, -0.2,  35000000),
  ('2026-09-30','SUP-005', 35, 0, 98.5,  0.2,         0),

  ('2026-10-31','SUP-001', 45, 4, 90.2,  2.2, 295000000),
  ('2026-10-31','SUP-002', 40, 1, 96.8,  0.4,  58000000),
  ('2026-10-31','SUP-003', 53, 3, 93.4,  1.6, 162000000),
  ('2026-10-31','SUP-004', 32, 1, 97.6, -0.4,  31000000),
  ('2026-10-31','SUP-005', 36, 1, 97.9,  0.1,  28000000),

  ('2026-11-30','SUP-001', 47, 5, 88.9,  2.7, 355000000),
  ('2026-11-30','SUP-002', 41, 2, 95.8,  0.6,  82000000),
  ('2026-11-30','SUP-003', 55, 4, 92.7,  1.8, 188000000),
  ('2026-11-30','SUP-004', 33, 0, 98.4, -0.2,         0),
  ('2026-11-30','SUP-005', 37, 1, 98.1,  0.2,  26000000),

  ('2026-12-14','SUP-001', 48, 6, 87.5,  3.2, 420000000),
  ('2026-12-14','SUP-002', 42, 1, 96.9,  0.5,  62000000),
  ('2026-12-14','SUP-003', 56, 4, 92.8,  2.1, 215000000),
  ('2026-12-14','SUP-004', 34, 1, 97.8, -0.3,  34000000),
  ('2026-12-14','SUP-005', 38, 1, 98.2,  0.1,  29000000)
ON CONFLICT (report_date, supplier_code) DO NOTHING;

-- ── DS-008 영업 KPI Fact (SCR-008 / KPI-028, KPI-029) ──
CREATE TABLE IF NOT EXISTS eis.fact_sales_kpi (
  report_date       DATE NOT NULL,
  org_code          VARCHAR(50) NOT NULL REFERENCES eis.dim_org_unit(org_code),
  sales_amt         NUMERIC(15,2) NOT NULL,
  op_profit_rate    NUMERIC(5,2) NOT NULL,
  order_backlog_amt NUMERIC(15,2) NOT NULL,
  order_amt         NUMERIC(15,2) NOT NULL,
  PRIMARY KEY (report_date, org_code)
);

INSERT INTO eis.fact_sales_kpi (
  report_date, org_code, sales_amt, op_profit_rate, order_backlog_amt, order_amt
) VALUES
  ('2026-07-31','ALL',  16500000000, 7.80, 21000000000, 19800000000),
  ('2026-08-31','ALL',  17100000000, 8.00, 21500000000, 20400000000),
  ('2026-09-30','ALL',  17800000000, 8.10, 22200000000, 21100000000),
  ('2026-10-31','ALL',  18300000000, 8.20, 22800000000, 21900000000),
  ('2026-11-30','ALL',  17600000000, 8.40, 23900000000, 22100000000),
  ('2026-12-13','ALL',  19400000000, 8.70, 24700000000, 22800000000),

  ('2026-07-31','ELEC', 10200000000, 8.30, 13400000000, 12300000000),
  ('2026-08-31','ELEC', 10600000000, 8.50, 13800000000, 12650000000),
  ('2026-09-30','ELEC', 11050000000, 8.70, 14200000000, 13100000000),
  ('2026-10-31','ELEC', 11400000000, 8.80, 14600000000, 13600000000),
  ('2026-11-30','ELEC', 10950000000, 9.00, 15200000000, 13750000000),
  ('2026-12-13','ELEC', 12100000000, 9.20, 15800000000, 14200000000),

  ('2026-07-31','CONS',  6300000000, 7.00,  7600000000,  7500000000),
  ('2026-08-31','CONS',  6500000000, 7.20,  7700000000,  7750000000),
  ('2026-09-30','CONS',  6750000000, 7.30,  8000000000,  8000000000),
  ('2026-10-31','CONS',  6900000000, 7.40,  8200000000,  8300000000),
  ('2026-11-30','CONS',  6650000000, 7.60,  8700000000,  8350000000),
  ('2026-12-13','CONS',  7300000000, 7.90,  8900000000,  8600000000)
ON CONFLICT (report_date, org_code) DO NOTHING;
