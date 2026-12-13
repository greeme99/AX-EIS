// AX-EIS NestJS 루트 애플리케이션 모듈(KPI 조회·이슈 CRUD·MDM 동기화·도메인 KPI 수집 파이프라인)을 구성한다.
import { Module, Global } from '@nestjs/common';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { KpiModule } from './kpi/kpi.module';
import { IssuesModule } from './issues/issues.module';
import { EisMdmSyncModule } from './integration/mdm-sync.module';
import { KpiIngestModule } from './integration/kpi-ingest.module';

@Global()
@Module({
  imports: [KpiModule, IssuesModule, EisMdmSyncModule, KpiIngestModule],
  providers: [
    {
      provide: 'PG',
      useFactory: () => new Pool({ connectionString: process.env.DATABASE_URL }),
    },
    {
      provide: 'REDIS',
      useFactory: () => {
        const client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
          lazyConnect: false,
          maxRetriesPerRequest: 1,
          retryStrategy: () => null,
        });
        client.on('error', (e) => console.warn(`[redis] ${e.message} — 캐시 우회 모드`));
        return client;
      },
    },
  ],
  exports: ['PG', 'REDIS'],
})
export class AppModule {}
