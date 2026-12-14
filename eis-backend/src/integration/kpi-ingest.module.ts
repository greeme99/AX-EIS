// AX-EIS 전사 도메인(ERP·MES·QMS·SCM·R&D·구매·영업) KPI 실적 집계 멱등 수신 파이프라인 및 원천 헬스 체크 모듈을 제공한다.
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Logger,
  Module,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import type Redis from 'ioredis';
import type { Pool } from 'pg';

type IngestDomain = 'exec' | 'production' | 'quality' | 'scm' | 'rd' | 'procurement' | 'sales';

interface KpiIngestPayload {
  eventId?: string;
  sourceSystem?: string;
  domain?: IngestDomain;
  reportDate?: string;
  scopeCode?: string;
  metrics?: Record<string, number>;
}

const DOMAIN_SOURCES: Array<{ system: string; url: string }> = [
  { system: 'AX-ERP', url: process.env.ERP_HEALTH_URL ?? 'http://127.0.0.1:4010/api/v1/health' },
  { system: 'AX-MES', url: process.env.MES_HEALTH_URL ?? 'http://127.0.0.1:4000/api/health' },
  { system: 'AX-QMS', url: process.env.QMS_HEALTH_URL ?? 'http://127.0.0.1:4070/api/v1/health' },
  { system: 'AX-SCM', url: process.env.SCM_HEALTH_URL ?? 'http://127.0.0.1:4090/api/v1/health' },
  { system: 'AX-R&D', url: process.env.RND_HEALTH_URL ?? 'http://127.0.0.1:4080/api/v1/health' },
];

@Controller('internal/kpi')
export class KpiIngestController {
  private readonly logger = new Logger(KpiIngestController.name);
  private readonly expectedSecret = process.env.INTERNAL_EVENT_SECRET?.trim() || '';

  constructor(
    @Inject('PG') private readonly pg: Pool,
    @Inject('REDIS') private readonly redis: Redis,
  ) {}

  private verifySecret(provided: string | undefined): void {
    if (this.expectedSecret && provided !== this.expectedSecret) {
      throw new UnauthorizedException('유효하지 않은 X-Internal-Event-Secret 헤더입니다.');
    }
  }

  private num(m: Record<string, number>, key: string, fallback = 0): number {
    const v = Number(m[key]);
    return Number.isFinite(v) ? v : fallback;
  }

  /** 원천 도메인 집계 KPI 멱등 수신 (ADR-013 / STD-ARC-07) */
  @Post('ingest')
  @HttpCode(200)
  async ingest(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() body: KpiIngestPayload,
  ) {
    this.verifySecret(secret);

    const eventId = String(body?.eventId ?? '').trim();
    const sourceSystem = String(body?.sourceSystem ?? '').trim();
    const domain = body?.domain;
    const reportDate = String(body?.reportDate ?? '').trim();
    const scopeCode = String(body?.scopeCode ?? '').trim();
    const metrics = body?.metrics ?? {};

    if (!eventId || !sourceSystem || !domain || !reportDate || !scopeCode) {
      throw new BadRequestException('eventId, sourceSystem, domain, reportDate, scopeCode는 필수입니다.');
    }
    if (!['exec', 'production', 'quality', 'scm', 'rd', 'procurement', 'sales'].includes(domain)) {
      throw new BadRequestException(`지원하지 않는 도메인입니다: ${domain}`);
    }

    const mark = await this.pg.query(
      `INSERT INTO eis.processed_events (event_id, event_type)
       VALUES ($1::uuid, $2) ON CONFLICT (event_id) DO NOTHING`,
      [eventId, `com.ax.eis.ingest.${domain}.v1`],
    );
    if ((mark.rowCount ?? 0) === 0) {
      return { status: 'DUPLICATE', eventId, domain, scopeCode };
    }

    if (domain === 'exec') {
      await this.pg.query(
        `INSERT INTO eis.fact_exec_kpi (report_date, org_code, sales_amt, order_amt, shipment_amt, otif_rate, inventory_amt, open_issue_cnt)
         VALUES ($1::date, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (report_date, org_code) DO UPDATE SET
           sales_amt      = EXCLUDED.sales_amt,
           order_amt      = EXCLUDED.order_amt,
           shipment_amt   = EXCLUDED.shipment_amt,
           otif_rate      = EXCLUDED.otif_rate,
           inventory_amt  = EXCLUDED.inventory_amt,
           open_issue_cnt = EXCLUDED.open_issue_cnt`,
        [
          reportDate,
          scopeCode,
          this.num(metrics, 'sales_amt'),
          this.num(metrics, 'order_amt'),
          this.num(metrics, 'shipment_amt'),
          this.num(metrics, 'otif_rate'),
          this.num(metrics, 'inventory_amt'),
          Math.trunc(this.num(metrics, 'open_issue_cnt')),
        ],
      );
    } else if (domain === 'production') {
      await this.pg.query(
        `INSERT INTO eis.fact_production_kpi (report_date, plant_code, production_attainment, shipment_attainment, oee, line_utilization, delay_order_count)
         VALUES ($1::date, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (report_date, plant_code) DO UPDATE SET
           production_attainment = EXCLUDED.production_attainment,
           shipment_attainment   = EXCLUDED.shipment_attainment,
           oee                   = EXCLUDED.oee,
           line_utilization      = EXCLUDED.line_utilization,
           delay_order_count     = EXCLUDED.delay_order_count`,
        [
          reportDate,
          scopeCode,
          this.num(metrics, 'production_attainment'),
          this.num(metrics, 'shipment_attainment'),
          this.num(metrics, 'oee'),
          this.num(metrics, 'line_utilization'),
          Math.trunc(this.num(metrics, 'delay_order_count')),
        ],
      );
    } else if (domain === 'quality') {
      await this.pg.query(
        `INSERT INTO eis.fact_quality_kpi (report_date, plant_code, defect_rate_ppm, claim_count, capa_progress, outgoing_pass_rate)
         VALUES ($1::date, $2, $3, $4, $5, $6)
         ON CONFLICT (report_date, plant_code) DO UPDATE SET
           defect_rate_ppm    = EXCLUDED.defect_rate_ppm,
           claim_count        = EXCLUDED.claim_count,
           capa_progress      = EXCLUDED.capa_progress,
           outgoing_pass_rate = EXCLUDED.outgoing_pass_rate`,
        [
          reportDate,
          scopeCode,
          Math.trunc(this.num(metrics, 'defect_rate_ppm')),
          Math.trunc(this.num(metrics, 'claim_count')),
          this.num(metrics, 'capa_progress'),
          this.num(metrics, 'outgoing_pass_rate'),
        ],
      );
    } else if (domain === 'scm') {
      await this.pg.query(
        `INSERT INTO eis.fact_scm_kpi (report_date, org_code, forecast_accuracy, customer_plan_variance, order_variance, mps_variance, inventory_days, supply_risk_count)
         VALUES ($1::date, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (report_date, org_code) DO UPDATE SET
           forecast_accuracy      = EXCLUDED.forecast_accuracy,
           customer_plan_variance = EXCLUDED.customer_plan_variance,
           order_variance         = EXCLUDED.order_variance,
           mps_variance           = EXCLUDED.mps_variance,
           inventory_days         = EXCLUDED.inventory_days,
           supply_risk_count      = EXCLUDED.supply_risk_count`,
        [
          reportDate,
          scopeCode,
          this.num(metrics, 'forecast_accuracy'),
          this.num(metrics, 'customer_plan_variance'),
          this.num(metrics, 'order_variance'),
          this.num(metrics, 'mps_variance'),
          this.num(metrics, 'inventory_days'),
          Math.trunc(this.num(metrics, 'supply_risk_count')),
        ],
      );
    } else if (domain === 'rd') {
      await this.pg.query(
        `INSERT INTO eis.fact_rd_kpi (report_date, org_code, project_count, delayed_project_count, approval_pending_count, change_request_count)
         VALUES ($1::date, $2, $3, $4, $5, $6)
         ON CONFLICT (report_date, org_code) DO UPDATE SET
           project_count          = EXCLUDED.project_count,
           delayed_project_count  = EXCLUDED.delayed_project_count,
           approval_pending_count = EXCLUDED.approval_pending_count,
           change_request_count   = EXCLUDED.change_request_count`,
        [
          reportDate,
          scopeCode,
          Math.trunc(this.num(metrics, 'project_count')),
          Math.trunc(this.num(metrics, 'delayed_project_count')),
          Math.trunc(this.num(metrics, 'approval_pending_count')),
          Math.trunc(this.num(metrics, 'change_request_count')),
        ],
      );
    } else if (domain === 'procurement') {
      await this.pg.query(
        `INSERT INTO eis.fact_purchase_kpi (report_date, supplier_code, po_count, overdue_po_count, supplier_otd_rate, price_variance, overdue_po_amt)
         VALUES ($1::date, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (report_date, supplier_code) DO UPDATE SET
           po_count          = EXCLUDED.po_count,
           overdue_po_count  = EXCLUDED.overdue_po_count,
           supplier_otd_rate = EXCLUDED.supplier_otd_rate,
           price_variance    = EXCLUDED.price_variance,
           overdue_po_amt    = EXCLUDED.overdue_po_amt`,
        [
          reportDate,
          scopeCode,
          Math.trunc(this.num(metrics, 'po_count')),
          Math.trunc(this.num(metrics, 'overdue_po_count')),
          this.num(metrics, 'supplier_otd_rate'),
          this.num(metrics, 'price_variance'),
          this.num(metrics, 'overdue_po_amt'),
        ],
      );
    } else if (domain === 'sales') {
      await this.pg.query(
        `INSERT INTO eis.fact_sales_kpi (report_date, org_code, sales_amt, op_profit_rate, order_backlog_amt, order_amt)
         VALUES ($1::date, $2, $3, $4, $5, $6)
         ON CONFLICT (report_date, org_code) DO UPDATE SET
           sales_amt         = EXCLUDED.sales_amt,
           op_profit_rate    = EXCLUDED.op_profit_rate,
           order_backlog_amt = EXCLUDED.order_backlog_amt,
           order_amt         = EXCLUDED.order_amt`,
        [
          reportDate,
          scopeCode,
          this.num(metrics, 'sales_amt'),
          this.num(metrics, 'op_profit_rate'),
          this.num(metrics, 'order_backlog_amt'),
          this.num(metrics, 'order_amt'),
        ],
      );
    }

    await this.pg.query(
      `INSERT INTO eis.kpi_ingest_log (event_id, source_system, domain, report_date, scope_code, status, payload)
       VALUES ($1::uuid, $2, $3, $4::date, $5, 'APPLIED', $6::jsonb)`,
      [eventId, sourceSystem, domain, reportDate, scopeCode, JSON.stringify(metrics)],
    );

    try {
      const keys = await this.redis.keys('eis:/api/eis/*');
      if (keys.length) await this.redis.del(...keys);
    } catch {
      /* 캐시 우회 모드 */
    }

    this.logger.log(`KPI ingested: ${sourceSystem} ${domain} ${scopeCode} (${reportDate})`);
    return { status: 'APPLIED', eventId, domain, scopeCode, reportDate };
  }

  /** 원천 도메인 API 가용 상태 헬스 체크 (STD-ARC-07 HTTP 연계 상태 확인) */
  @Get('sources-health')
  async sourcesHealth() {
    const results = await Promise.all(
      DOMAIN_SOURCES.map(async (src) => {
        try {
          const res = await fetch(src.url, { signal: AbortSignal.timeout(1500) });
          return { system: src.system, url: src.url, status: res.ok ? 'online' : `http-${res.status}` };
        } catch {
          return { system: src.system, url: src.url, status: 'offline' };
        }
      }),
    );
    return results;
  }
}

@Module({
  controllers: [KpiIngestController],
})
export class KpiIngestModule {}
