// AX-EIS Keycloak RS256 JWKS 검증 및 DEC-004 기반 RBAC 가드를 제공한다.
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createPublicKey, verify, type JsonWebKey, type KeyObject } from 'crypto';

export interface EisAuthContext {
  authenticated: boolean;
  source: 'jwt' | 'dev-header' | 'anonymous';
  username: string;
  role: string;
  roles: string[];
  canWriteIssues: boolean;
}

const WRITE_ROLES = new Set([
  'pmo',
  'planner',
  'admin',
  'eis:pmo',
  'eis:planner',
  'eis:admin',
  'portal-admin',
  'portal-master',
  'portal-pmo',
  'platform:admin',
]);

const JWKS_TTL_MS = 5 * 60 * 1000;
let cachedKeys: { fetchedAt: number; keys: Map<string, KeyObject> } | null = null;

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as Record<string, unknown>;
}

async function fetchJwksKeys(forceRefresh = false): Promise<Map<string, KeyObject>> {
  if (!forceRefresh && cachedKeys && Date.now() - cachedKeys.fetchedAt < JWKS_TTL_MS) {
    return cachedKeys.keys;
  }
  const jwksUri =
    process.env.KEYCLOAK_JWKS_URI?.trim() ||
    'http://127.0.0.1:8081/realms/ax-enterprise/protocol/openid-connect/certs';

  const res = await fetch(jwksUri, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) {
    throw new UnauthorizedException(`Keycloak JWKS 조회 실패 (HTTP ${res.status})`);
  }
  const body = (await res.json()) as { keys?: Array<JsonWebKey & { kid?: string; use?: string; alg?: string }> };
  const map = new Map<string, KeyObject>();
  for (const jwk of body.keys ?? []) {
    if (jwk.kid && jwk.kty === 'RSA' && (!jwk.use || jwk.use === 'sig')) {
      map.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }));
    }
  }
  cachedKeys = { fetchedAt: Date.now(), keys: map };
  return map;
}

async function verifyBearerJwt(token: string): Promise<Record<string, unknown>> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new UnauthorizedException('유효하지 않은 JWT 형식입니다.');
  }
  const [headerSeg, payloadSeg, sigSeg] = parts;
  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = decodeBase64UrlJson(headerSeg);
    payload = decodeBase64UrlJson(payloadSeg);
  } catch {
    throw new UnauthorizedException('JWT 디코딩에 실패했습니다.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new UnauthorizedException('지원하지 않는 JWT 서명 알고리즘입니다.');
  }

  let keys = await fetchJwksKeys(false);
  let pubKey = keys.get(header.kid);
  if (!pubKey) {
    keys = await fetchJwksKeys(true);
    pubKey = keys.get(header.kid);
  }
  if (!pubKey) {
    throw new UnauthorizedException('일치하는 JWKS 공개키(kid)를 찾을 수 없습니다.');
  }

  const ok = verify(
    'RSA-SHA256',
    Buffer.from(`${headerSeg}.${payloadSeg}`),
    pubKey,
    Buffer.from(sigSeg, 'base64url'),
  );
  if (!ok) {
    throw new UnauthorizedException('JWT 서명 검증에 실패했습니다.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === 'number' && payload.exp < nowSec) {
    throw new UnauthorizedException('만료된 JWT 토큰입니다.');
  }
  return payload;
}

function extractRolesFromClaims(claims: Record<string, unknown>): string[] {
  const realmAccess = claims.realm_access as { roles?: unknown[] } | undefined;
  const raw = [
    ...(Array.isArray(realmAccess?.roles) ? realmAccess.roles : []),
    ...(Array.isArray(claims.roles) ? claims.roles : []),
    ...(Array.isArray(claims.portal_roles) ? claims.portal_roles : []),
  ];
  return Array.from(
    new Set(raw.filter((r): r is string => typeof r === 'string').map((r) => r.toLowerCase())),
  );
}

/** 요청 헤더(Bearer JWT 우선, 미로그인 시 개발용 X-User-Role 폴백)에서 인증·권한 컨텍스트를 추출한다. */
export async function resolveAuthContext(req: {
  headers?: Record<string, string | string[] | undefined>;
  eisAuth?: EisAuthContext;
}): Promise<EisAuthContext> {
  if (req.eisAuth) return req.eisAuth;
  const headers = req.headers ?? {};
  const authHeader = String(headers.authorization ?? '').trim();

  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException('Bearer 토큰이 비어 있습니다.');
    }
    const claims = await verifyBearerJwt(token);
    const roles = extractRolesFromClaims(claims);
    const canWriteIssues = roles.some((r) => WRITE_ROLES.has(r));
    const primaryRole =
      roles.find((r) => WRITE_ROLES.has(r)) ??
      roles.find((r) => r.startsWith('eis:')) ??
      roles[0] ??
      'viewer';
    const ctx: EisAuthContext = {
      authenticated: true,
      source: 'jwt',
      username: String(claims.preferred_username ?? claims.name ?? claims.sub ?? 'sso-user'),
      role: primaryRole,
      roles,
      canWriteIssues,
    };
    req.eisAuth = ctx;
    return ctx;
  }

  const devRole = String(headers['x-user-role'] ?? '').trim().toLowerCase();
  if (devRole) {
    const ctx: EisAuthContext = {
      authenticated: false,
      source: 'dev-header',
      username: `dev-${devRole}`,
      role: devRole,
      roles: [devRole],
      canWriteIssues: WRITE_ROLES.has(devRole),
    };
    req.eisAuth = ctx;
    return ctx;
  }

  const anon: EisAuthContext = {
    authenticated: false,
    source: 'anonymous',
    username: 'guest',
    role: 'viewer',
    roles: ['viewer'],
    canWriteIssues: false,
  };
  req.eisAuth = anon;
  return anon;
}

@Injectable()
export class RbacGuard implements CanActivate {
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const auth = await resolveAuthContext(req);

    if (req.method === 'GET') {
      return true;
    }

    if (!String(req.path ?? '').includes('/issues')) {
      throw new ForbiddenException('쓰기는 이슈/액션에만 허용됩니다 (DEC-004)');
    }
    if (process.env.OIDC_REQUIRED === 'true' && auth.source !== 'jwt') {
      throw new UnauthorizedException('Keycloak SSO 로그인이 필요합니다.');
    }
    if (!auth.canWriteIssues) {
      throw new ForbiddenException(`이슈 쓰기 권한 없음 (role=${auth.role})`);
    }
    return true;
  }
}
