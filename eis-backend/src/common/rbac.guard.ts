import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/**
 * RBAC 1차 — 개발명세서 v1.2 §13 + DEC-004 (2026-07-07 확정)
 *   - KPI 조회: 전 역할 읽기 전용
 *   - 쓰기(POST/PATCH): 이슈/액션 경로만, PMO/Planner/Admin 역할만 허용
 * 1차는 X-User-Role 헤더 기반(Mock Auth, 개발스택 정의서 §3).
 * 사내 SSO/JWT 전환 시 이 가드의 역할 추출부만 교체한다.
 */
const WRITE_ROLES = ['pmo', 'planner', 'admin'];

@Injectable()
export class RbacGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (req.method === 'GET') return true; // 읽기: 전 역할 허용

    // 쓰기: 이슈/액션 경로 외에는 차단 (DEC-004)
    if (!req.path.includes('/issues')) {
      throw new ForbiddenException('쓰기는 이슈/액션에만 허용됩니다 (DEC-004)');
    }
    const role = String(req.headers['x-user-role'] ?? '').toLowerCase();
    if (!WRITE_ROLES.includes(role)) {
      throw new ForbiddenException(`이슈 쓰기 권한 없음 (role=${role || '미지정'})`);
    }
    return true;
  }
}
