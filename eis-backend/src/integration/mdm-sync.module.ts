// AX-EIS MDM 조직·품목·거래처 이벤트 멱등 수신 및 헬스체크 모듈(MASTER_DATA_STANDARD Phase 3).
import {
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
import type { Pool } from 'pg';

@Controller()
export class EisHealthController {
  constructor(@Inject('PG') private readonly pg: Pool) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'ax-eis' };
  }

  @Get('master/summary')
  async masterSummary() {
    const [orgs, plants, products, customers] = await Promise.all([
      this.pg.query('SELECT org_code, org_name, company_code, updated_at FROM eis.dim_org_unit ORDER BY org_code ASC'),
      this.pg.query('SELECT plant_code, plant_name, company_code, updated_at FROM eis.dim_plant ORDER BY plant_code ASC'),
      this.pg.query('SELECT product_code, product_name, item_type, company_code, status, updated_at FROM eis.dim_product ORDER BY product_code ASC'),
      this.pg.query('SELECT customer_code, customer_name, company_code, status, updated_at FROM eis.dim_customer ORDER BY customer_code ASC'),
    ]);
    return {
      orgs: orgs.rows,
      plants: plants.rows,
      products: products.rows,
      customers: customers.rows,
    };
  }
}

@Controller('internal/events')
export class EisMdmEventsController {
  private readonly logger = new Logger(EisMdmEventsController.name);
  private readonly expectedSecret = process.env.INTERNAL_EVENT_SECRET?.trim() || '';

  constructor(@Inject('PG') private readonly pg: Pool) {}

  private verifySecret(provided: string | undefined): void {
    if (this.expectedSecret && provided !== this.expectedSecret) {
      throw new UnauthorizedException('유효하지 않은 X-Internal-Event-Secret 헤더입니다');
    }
  }

  private parseVersion(event: Record<string, unknown>, data: Record<string, unknown>): number {
    const raw = data.version ?? data.sourceVersion;
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.trunc(raw);
    if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number.parseInt(raw, 10);
    const t = typeof event.time === 'string' ? Date.parse(event.time) : Number.NaN;
    return Number.isFinite(t) ? t : Date.now();
  }

  private async markEvent(eventId: string, eventType: string): Promise<boolean> {
    const res = await this.pg.query(
      `INSERT INTO eis.processed_events (event_id, event_type) VALUES ($1::uuid, $2) ON CONFLICT (event_id) DO NOTHING`,
      [eventId, eventType],
    );
    return (res.rowCount ?? 0) > 0;
  }

  @Post('mdm-org-updated')
  @HttpCode(200)
  async orgUpdated(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: Record<string, unknown>,
  ) {
    this.verifySecret(secret);
    const eventId = String(event?.id ?? '').trim();
    const eventType = String(event?.type ?? 'com.ax.mdm.org.updated.v1');
    const data = (event?.data ?? {}) as Record<string, unknown>;
    const companyCode = String(data.companyCode ?? '').trim();
    if (!eventId || !companyCode) {
      return { status: 'INVALID', reason: 'org payload 필수 필드 누락' };
    }
    const ver = this.parseVersion(event, data);
    const fresh = await this.markEvent(eventId, eventType);
    if (!fresh) return { status: 'DUPLICATE' };

    const companyName = String(data.companyName ?? companyCode);
    const companyId = typeof data.companyId === 'string' && data.companyId ? data.companyId : null;
    await this.pg.query(
      `INSERT INTO eis.dim_org_unit (org_code, org_name, parent_code, company_code, mdm_org_id, source_version, updated_at)
       VALUES ($1, $2, NULL, $1, $3::uuid, $4, now())
       ON CONFLICT (org_code) DO UPDATE SET
         org_name = EXCLUDED.org_name,
         company_code = EXCLUDED.company_code,
         mdm_org_id = COALESCE(EXCLUDED.mdm_org_id, eis.dim_org_unit.mdm_org_id),
         source_version = EXCLUDED.source_version,
         updated_at = now()
       WHERE eis.dim_org_unit.source_version <= EXCLUDED.source_version`,
      [companyCode, companyName, companyId, ver],
    );

    const plantCode = typeof data.plantCode === 'string' ? data.plantCode.trim() : '';
    if (plantCode) {
      const plantName = String(data.plantName ?? plantCode);
      const plantId = typeof data.plantId === 'string' && data.plantId ? data.plantId : null;
      await this.pg.query(
        `INSERT INTO eis.dim_plant (plant_code, plant_name, company_code, mdm_plant_id, source_version, updated_at)
         VALUES ($1, $2, $3, $4::uuid, $5, now())
         ON CONFLICT (plant_code) DO UPDATE SET
           plant_name = EXCLUDED.plant_name,
           company_code = EXCLUDED.company_code,
           mdm_plant_id = COALESCE(EXCLUDED.mdm_plant_id, eis.dim_plant.mdm_plant_id),
           source_version = EXCLUDED.source_version,
           updated_at = now()
         WHERE eis.dim_plant.source_version <= EXCLUDED.source_version`,
        [plantCode, plantName, companyCode, plantId, ver],
      );
    }

    const plants = Array.isArray(data.plants) ? (data.plants as Array<Record<string, unknown>>) : [];
    for (const pl of plants) {
      const pCode = String(pl.plantCode ?? pl.code ?? '').trim();
      if (!pCode) continue;
      const pName = String(pl.plantName ?? pl.name ?? pCode);
      const pId = typeof pl.id === 'string' && pl.id ? pl.id : null;
      await this.pg.query(
        `INSERT INTO eis.dim_plant (plant_code, plant_name, company_code, mdm_plant_id, source_version, updated_at)
         VALUES ($1, $2, $3, $4::uuid, $5, now())
         ON CONFLICT (plant_code) DO UPDATE SET
           plant_name = EXCLUDED.plant_name,
           company_code = EXCLUDED.company_code,
           mdm_plant_id = COALESCE(EXCLUDED.mdm_plant_id, eis.dim_plant.mdm_plant_id),
           source_version = EXCLUDED.source_version,
           updated_at = now()
         WHERE eis.dim_plant.source_version <= EXCLUDED.source_version`,
        [pCode, pName, companyCode, pId, ver],
      );
    }
    this.logger.log(`MDM org synced: ${companyCode}/${plantCode || '-'}`);
    return { status: 'APPLIED', companyCode, plantCode: plantCode || null };
  }

  @Post('mdm-item-upserted')
  @HttpCode(200)
  async itemUpserted(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: Record<string, unknown>,
  ) {
    this.verifySecret(secret);
    const eventId = String(event?.id ?? '').trim();
    const eventType = String(event?.type ?? 'com.ax.mdm.item.updated.v1');
    const data = (event?.data ?? {}) as Record<string, unknown>;
    const id = String(data.id ?? data.itemId ?? '').trim();
    const itemCode = String(data.itemCode ?? '').trim();
    const itemName = String(data.itemName ?? '').trim();
    if (!eventId || !id || !itemCode || !itemName) {
      return { status: 'INVALID', reason: 'item payload 필수 필드 누락' };
    }
    const ver = this.parseVersion(event, data);
    const fresh = await this.markEvent(eventId, eventType);
    if (!fresh) return { status: 'DUPLICATE' };

    const res = await this.pg.query(
      `INSERT INTO eis.dim_product (product_code, product_name, item_type, company_code, mdm_item_id, status, source_version, updated_at)
       VALUES ($1, $2, $3, $4, $5::uuid, $6, $7, now())
       ON CONFLICT (product_code) DO UPDATE SET
         product_name = EXCLUDED.product_name,
         item_type = EXCLUDED.item_type,
         company_code = EXCLUDED.company_code,
         mdm_item_id = EXCLUDED.mdm_item_id,
         status = EXCLUDED.status,
         source_version = EXCLUDED.source_version,
         updated_at = now()
       WHERE eis.dim_product.source_version <= EXCLUDED.source_version`,
      [
        itemCode,
        itemName,
        String(data.itemType ?? 'PRODUCT'),
        String(data.companyCode ?? 'AX'),
        id,
        String(data.status ?? 'ACTIVE'),
        ver,
      ],
    );
    return { status: (res.rowCount ?? 0) > 0 ? 'APPLIED' : 'NOOP_STALE', itemCode };
  }

  @Post('mdm-item-deactivated')
  @HttpCode(200)
  async itemDeactivated(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: Record<string, unknown>,
  ) {
    this.verifySecret(secret);
    const eventId = String(event?.id ?? '').trim();
    const eventType = String(event?.type ?? 'com.ax.mdm.item.deactivated.v1');
    const data = (event?.data ?? {}) as Record<string, unknown>;
    const itemCode = String(data.itemCode ?? '').trim();
    if (!eventId || !itemCode) {
      return { status: 'INVALID', reason: 'item deactivated payload 필수 필드 누락' };
    }
    const ver = this.parseVersion(event, data);
    const fresh = await this.markEvent(eventId, eventType);
    if (!fresh) return { status: 'DUPLICATE' };

    const res = await this.pg.query(
      `UPDATE eis.dim_product SET status = $1, source_version = $2, updated_at = now()
       WHERE product_code = $3 AND source_version <= $2`,
      [String(data.status ?? 'INACTIVE'), ver, itemCode],
    );
    return { status: (res.rowCount ?? 0) > 0 ? 'APPLIED' : 'NOOP_STALE', itemCode };
  }

  @Post('mdm-partner-upserted')
  @HttpCode(200)
  async partnerUpserted(
    @Headers('x-internal-event-secret') secret: string | undefined,
    @Body() event: Record<string, unknown>,
  ) {
    this.verifySecret(secret);
    const eventId = String(event?.id ?? '').trim();
    const eventType = String(event?.type ?? 'com.ax.mdm.partner.updated.v1');
    const data = (event?.data ?? {}) as Record<string, unknown>;
    const id = String(data.id ?? data.partnerId ?? '').trim();
    const partnerCode = String(data.partnerCode ?? '').trim();
    const partnerName = String(data.partnerName ?? '').trim();
    if (!eventId || !id || !partnerCode || !partnerName) {
      return { status: 'INVALID', reason: 'partner payload 필수 필드 누락' };
    }
    const ver = this.parseVersion(event, data);
    const fresh = await this.markEvent(eventId, eventType);
    if (!fresh) return { status: 'DUPLICATE' };

    const res = await this.pg.query(
      `INSERT INTO eis.dim_customer (customer_code, customer_name, company_code, mdm_partner_id, status, source_version, updated_at)
       VALUES ($1, $2, $3, $4::uuid, $5, $6, now())
       ON CONFLICT (customer_code) DO UPDATE SET
         customer_name = EXCLUDED.customer_name,
         company_code = EXCLUDED.company_code,
         mdm_partner_id = EXCLUDED.mdm_partner_id,
         status = EXCLUDED.status,
         source_version = EXCLUDED.source_version,
         updated_at = now()
       WHERE eis.dim_customer.source_version <= EXCLUDED.source_version`,
      [partnerCode, partnerName, String(data.companyCode ?? 'AX'), id, String(data.status ?? 'ACTIVE'), ver],
    );
    return { status: (res.rowCount ?? 0) > 0 ? 'APPLIED' : 'NOOP_STALE', partnerCode };
  }
}

@Module({
  controllers: [EisHealthController, EisMdmEventsController],
})
export class EisMdmSyncModule {}
