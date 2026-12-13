// AX-EIS KPI 조회 및 인증 컨텍스트 API 컨트롤러를 제공한다.
import { Controller, Get, Query, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { KpiService } from './kpi.service';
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

  @Get('auth/me')
  authMe(@Req() req: { headers?: Record<string, string | string[] | undefined> }) {
    return resolveAuthContext(req);
  }
}
