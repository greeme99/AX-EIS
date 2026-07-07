import { Controller, Get, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { KpiService } from './kpi.service';
import { CacheGrade } from '../common/cache.interceptor';
import { RbacGuard } from '../common/rbac.guard';

/**
 * KPI 조회 API — 개발명세서 v1.2 §7 화면-데이터-API 매핑
 *   SCR-001 exec / SCR-002 scm / SCR-003 production / SCR-004 quality / SCR-005 rd
 * 캐시: B등급(1~5분). 공통 파라미터: fromDate, toDate, orgUnit, plantCode (§8)
 */
@Controller()
@UseGuards(RbacGuard)
export class KpiController {
  constructor(private readonly svc: KpiService) {}

  @Get('exec/summary')
  @UseInterceptors(CacheGrade('B'))
  execSummary(@Query('orgUnit') orgUnit = 'ALL', @Query('toDate') toDate?: string) {
    return this.svc.execSummary(orgUnit, toDate);
  }

  @Get('production/summary')
  @UseInterceptors(CacheGrade('B'))
  productionSummary(@Query('plantCode') plantCode?: string, @Query('fromDate') fromDate?: string, @Query('toDate') toDate?: string) {
    return this.svc.productionSummary(plantCode, fromDate, toDate);
  }

  @Get('scm/summary')
  @UseInterceptors(CacheGrade('B'))
  scmSummary(@Query('orgUnit') orgUnit = 'ALL') {
    return this.svc.scmSummary(orgUnit);
  }

  @Get('quality/summary')
  @UseInterceptors(CacheGrade('B'))
  qualitySummary(@Query('plantCode') plantCode?: string) {
    return this.svc.qualitySummary(plantCode);
  }

  @Get('rd/summary')
  @UseInterceptors(CacheGrade('C'))
  rdSummary(@Query('orgUnit') orgUnit = 'ALL') {
    return this.svc.rdSummary(orgUnit);
  }

  @Get('kpi/definitions')
  @UseInterceptors(CacheGrade('D'))
  kpiDefinitions() {
    return this.svc.kpiDefinitions();
  }
}
