import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor, mixin, Type } from '@nestjs/common';
import Redis from 'ioredis';
import { Observable, of, from } from 'rxjs';
import { switchMap, tap } from 'rxjs/operators';
import { createHash } from 'crypto';

/**
 * Redis 캐시 인터셉터 — 개발명세서 v1.2 §12 데이터 신선도 등급
 *   A등급: 이슈/알림/조치 상태   → 10~30초  (기본 20s)
 *   B등급: KPI 카드/대시보드 요약 → 1~5분    (기본 120s)
 *   C등급: 회의용 리포트          → 15분~1시간 (기본 1800s)
 *   D등급: 월말/히스토리          → 일배치    (기본 86400s)
 * 키 설계: eis:{module}:{path}:{filter-hash}  (§12 키 설계 준수)
 */
const GRADE_TTL: Record<string, number> = { A: 20, B: 120, C: 1800, D: 86400 };

export function CacheGrade(grade: 'A' | 'B' | 'C' | 'D'): Type<NestInterceptor> {
  @Injectable()
  class CacheGradeInterceptor implements NestInterceptor {
    constructor(@Inject('REDIS') readonly redis: Redis) {}

    intercept(ctx: ExecutionContext, next: CallHandler): Observable<any> {
      const req = ctx.switchToHttp().getRequest();
      if (req.method !== 'GET') return next.handle(); // 쓰기는 캐시 우회 + 무효화는 서비스에서
      const filterHash = createHash('md5').update(JSON.stringify(req.query ?? {})).digest('hex').slice(0, 12);
      const key = `eis:${req.path}:${filterHash}`;
      const ttl = GRADE_TTL[grade];

      // Redis 미가동 시 캐시 우회 (graceful degradation) — API는 항상 응답
      return from(this.redis.get(key).catch(() => null)).pipe(
        switchMap((hit) => {
          if (hit) return of(JSON.parse(hit));
          return next.handle().pipe(
            tap((data) => this.redis.set(key, JSON.stringify(data), 'EX', ttl).catch(() => undefined)),
          );
        }),
      );
    }
  }
  return mixin(CacheGradeInterceptor);
}
