import { Module, Global } from '@nestjs/common';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { KpiModule } from './kpi/kpi.module';
import { IssuesModule } from './issues/issues.module';
import { EisMdmSyncModule } from './integration/mdm-sync.module';

/**
 * 1차(Sprint 4) 모듈 구성:
 * - KpiModule: exec/scm/production/quality/rd summary (읽기 전용)
 * - IssuesModule: 이슈/액션 CRUD (DEC-004: 유일한 쓰기 대상)
 * 개발명세서 v1.2 §6의 11개 모듈은 중급 단계에서 분리 확장한다.
 */
@Global()
@Module({
  imports: [KpiModule, IssuesModule, EisMdmSyncModule],
  providers: [
    {
      provide: 'PG',
      useFactory: () => new Pool({ connectionString: process.env.DATABASE_URL }),
    },
    {
      provide: 'REDIS',
      useFactory: () => {
        // Redis 미가동 환경에서도 API 기동 가능 (캐시 인터셉터가 우회 처리)
        const client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
          lazyConnect: false,
          maxRetriesPerRequest: 1,
          retryStrategy: () => null, // 재시도 없음 — 미가동 시 즉시 실패 → 캐시 우회
        });
        client.on('error', (e) => console.warn(`[redis] ${e.message} — 캐시 우회 모드`));
        return client;
      },
    },
  ],
  exports: ['PG', 'REDIS'],
})
export class AppModule {}
