import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { IssuesService } from './issues.service';
import { CreateIssueDto, UpdateIssueDto } from './issues.dto';
import { CacheGrade } from '../common/cache.interceptor';
import { RbacGuard } from '../common/rbac.guard';

/**
 * 이슈/액션 API — 개발명세서 v1.2 §9 (DS-006)
 * DEC-004: 유일한 쓰기 허용 대상. 쓰기는 RbacGuard로 역할 검증.
 * 캐시: A등급(10~30초) + 쓰기 시 무효화.
 */
@Controller('issues')
@UseGuards(RbacGuard)
export class IssuesController {
  constructor(private readonly svc: IssuesService) {}

  @Get()
  @UseInterceptors(CacheGrade('A'))
  list(@Query('status') status?: string, @Query('module') module?: string) {
    return this.svc.list(status, module);
  }

  @Post()
  create(@Body() dto: CreateIssueDto) {
    return this.svc.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateIssueDto) {
    return this.svc.update(Number(id), dto);
  }
}
