import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { CreateIssueDto, UpdateIssueDto } from './issues.dto';

@Injectable()
export class IssuesService {
  constructor(
    @Inject('PG') private readonly pg: Pool,
    @Inject('REDIS') private readonly redis: Redis,
  ) {}

  async list(status?: string, module?: string) {
    const { rows } = await this.pg.query(
      `SELECT * FROM issue_action
        WHERE ($1::text IS NULL OR status = $1)
          AND ($2::text IS NULL OR module = $2)
        ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'mid' THEN 1 ELSE 2 END, due_date NULLS LAST`,
      [status ?? null, module ?? null],
    );
    return rows;
  }

  async create(dto: CreateIssueDto) {
    const { rows } = await this.pg.query(
      `INSERT INTO issue_action (title, module, priority, owner, due_date, kpi_id, created_by)
       VALUES ($1,$2,COALESCE($3,'mid'),$4,$5,$6,$7) RETURNING *`,
      [dto.title, dto.module, dto.priority ?? null, dto.owner ?? null, dto.due_date ?? null, dto.kpi_id ?? null, dto.created_by ?? null],
    );
    await this.invalidateCache();
    return rows[0];
  }

  async update(id: number, dto: UpdateIssueDto) {
    const { rows } = await this.pg.query(
      `UPDATE issue_action SET
         title = COALESCE($2, title), priority = COALESCE($3, priority),
         owner = COALESCE($4, owner), due_date = COALESCE($5::date, due_date),
         status = COALESCE($6, status), updated_at = now()
       WHERE issue_id = $1 RETURNING *`,
      [id, dto.title ?? null, dto.priority ?? null, dto.owner ?? null, dto.due_date ?? null, dto.status ?? null],
    );
    if (!rows[0]) throw new NotFoundException(`issue ${id} not found`);
    await this.invalidateCache();
    return rows[0];
  }

  /** A등급 캐시 무효화 — 쓰기 발생 시 즉시 (04 §12 이벤트 무효화). Redis 미가동 시 무시 */
  private async invalidateCache() {
    try {
      const keys = await this.redis.keys('eis:/api/eis/issues*');
      if (keys.length) await this.redis.del(...keys);
    } catch {
      /* 캐시 우회 모드 */
    }
  }
}
