// AX-EIS KPI 조회, 보고서 내보내기(CSV/JSON) 및 인증 컨텍스트 API 컨트롤러를 제공한다.
import { Controller, Get, Query, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { KpiService } from './kpi.service';

interface ExportResponse {
  setHeader(name: string, value: string): void;
  send(body: string): void;
  json(body: unknown): void;
}
import { CacheGrade } from '../common/cache.interceptor';
import { RbacGuard, resolveAuthContext } from '../common/rbac.guard';

@Controller()
@UseGuards(RbacGuard)
export class KpiController {
  constructor(private readonly svc: KpiService) {}

  @Get('exec/summary')
  @UseInterceptors(CacheGrade('B'))
  execSummary(@Query('orgUnit') orgUnit = 'ALL', @Query('toDate') toDate?: string) {
    return this.svc.execSummary(orgUnit, toDate);
  }

  @Get('exec/trends')
  @UseInterceptors(CacheGrade('B'))
  execTrends(
    @Query('orgUnit') orgUnit = 'ALL',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.svc.execTrends(orgUnit, fromDate, toDate);
  }

  @Get('procurement/summary')
  @UseInterceptors(CacheGrade('B'))
  procurementSummary(@Query('supplierCode') supplierCode?: string) {
    return this.svc.procurementSummary(supplierCode);
  }

  @Get('sales/summary')
  @UseInterceptors(CacheGrade('B'))
  salesSummary(@Query('orgUnit') orgUnit = 'ALL') {
    return this.svc.salesSummary(orgUnit);
  }

  @Get('production/summary')
  @UseInterceptors(CacheGrade('B'))
  productionSummary(
    @Query('plantCode') plantCode?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.svc.productionSummary(plantCode, fromDate, toDate);
  }

  @Get('scm/summary')
  @UseInterceptors(CacheGrade('B'))
  scmSummary(@Query('orgUnit') orgUnit = 'ALL') {
    return this.svc.scmSummary(orgUnit);
  }

  @Get('scm/trends')
  @UseInterceptors(CacheGrade('B'))
  scmTrends(@Query('orgUnit') orgUnit = 'ALL') {
    return this.svc.scmTrends(orgUnit);
  }

  @Get('quality/summary')
  @UseInterceptors(CacheGrade('B'))
  qualitySummary(@Query('plantCode') plantCode?: string) {
    return this.svc.qualitySummary(plantCode);
  }

  @Get('quality/trends')
  @UseInterceptors(CacheGrade('B'))
  qualityTrends(@Query('plantCode') plantCode?: string) {
    return this.svc.qualityTrends(plantCode);
  }

  @Get('rd/summary')
  @UseInterceptors(CacheGrade('C'))
  rdSummary(@Query('orgUnit') orgUnit = 'ALL') {
    return this.svc.rdSummary(orgUnit);
  }

  @Get('rd/trends')
  @UseInterceptors(CacheGrade('C'))
  rdTrends(@Query('orgUnit') orgUnit = 'ALL') {
    return this.svc.rdTrends(orgUnit);
  }

  @Get('kpi/definitions')
  @UseInterceptors(CacheGrade('D'))
  kpiDefinitions() {
    return this.svc.kpiDefinitions();
  }

  @Get('ingest/status')
  @UseInterceptors(CacheGrade('A'))
  ingestStatus() {
    return this.svc.ingestStatus();
  }

  @Get('reports/export')
  async exportReport(
    @Query('format') format = 'json',
    @Query('orgUnit') orgUnit = 'ALL',
    @Query('plantCode') plantCode: string | undefined,
    @Res() res: ExportResponse,
  ) {
    const { report, csv } = await this.svc.exportReportData(orgUnit, plantCode);
    if (String(format).toLowerCase() === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="ax-eis-report.csv"');
      res.send(csv);
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json({
      success: true,
      message: '',
      data: report,
      meta: { generatedAt: report.generatedAt },
    });
  }

  @Get('auth/me')
  authMe(@Req() req: { headers?: Record<string, string | string[] | undefined> }) {
    return resolveAuthContext(req);
  }
}
