// AX-EIS Keycloak Authorization Code + PKCE(S256) 무의존성 브라우저 인증 클라이언트(STD-AUTH-01, ax-eis-web)를 제공한다.

export const KEYCLOAK_ISSUER =
  process.env.NEXT_PUBLIC_KEYCLOAK_ISSUER ?? 'http://localhost:8081/realms/ax-enterprise';
export const KEYCLOAK_CLIENT_ID =
  process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID ?? 'ax-eis-web';

const PKCE_STATE_KEY = 'ax_eis_pkce_state';
const PKCE_VERIFIER_KEY = 'ax_eis_pkce_verifier';
const OIDC_SESSION_KEY = 'ax_eis_oidc_session';

export interface OidcSession {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt: number;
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

function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function randomUrlSafe(len = 32): string {
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  return base64UrlEncode(buf);
}

async function sha256Challenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const seg = token.split('.')[1];
    if (!seg) return {};
    const b64 = seg.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(b64)
        .split('')
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    );
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function extractEisRole(claims: Record<string, unknown>): {
  role: string;
  roles: string[];
  canWriteIssues: boolean;
} {
  const realmAccess = claims.realm_access as { roles?: unknown[] } | undefined;
  const raw = [
    ...(Array.isArray(realmAccess?.roles) ? realmAccess.roles : []),
    ...(Array.isArray(claims.roles) ? claims.roles : []),
    ...(Array.isArray(claims.portal_roles) ? claims.portal_roles : []),
  ];
  const roles = Array.from(
    new Set(raw.filter((r): r is string => typeof r === 'string').map((r) => r.toLowerCase())),
  );
  const canWriteIssues = roles.some((r) => WRITE_ROLES.has(r));
  const role =
    roles.find((r) => WRITE_ROLES.has(r)) ??
    roles.find((r) => r.startsWith('eis:')) ??
    roles[0] ??
    'viewer';
  return { role, roles, canWriteIssues };
}

function buildSessionFromTokens(tokens: {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
}): OidcSession {
  const claims = decodeJwtPayload(tokens.access_token);
  const { role, roles, canWriteIssues } = extractEisRole(claims);
  const expiresIn = Number(tokens.expires_in ?? 900);
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    idToken: tokens.id_token,
    expiresAt: Date.now() + expiresIn * 1000,
    username: String(claims.preferred_username ?? claims.name ?? claims.sub ?? 'sso-user'),
    role,
    roles,
    canWriteIssues,
  };
}

export function getStoredOidcSession(): OidcSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(OIDC_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OidcSession;
    if (!parsed?.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveOidcSession(session: OidcSession | null): void {
  if (typeof window === 'undefined') return;
  if (!session) {
    sessionStorage.removeItem(OIDC_SESSION_KEY);
    return;
  }
  sessionStorage.setItem(OIDC_SESSION_KEY, JSON.stringify(session));
}

/** Keycloak PKCE 로그인 페이지로 리다이렉트한다. */
export async function startKeycloakLogin(): Promise<void> {
  const verifier = randomUrlSafe(48);
  const state = randomUrlSafe(24);
  const challenge = await sha256Challenge(verifier);
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(PKCE_STATE_KEY, state);

  const redirectUri = `${window.location.origin}/`;
  const params = new URLSearchParams({
    client_id: KEYCLOAK_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid profile email ax-claims',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  window.location.assign(`${KEYCLOAK_ISSUER}/protocol/openid-connect/auth?${params.toString()}`);
}

/** Authorization Code 콜백을 처리해 토큰을 교환하고 sessionStorage에 저장한다. */
export async function completeKeycloakCallback(): Promise<OidcSession | null> {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state) return null;

  const expectedState = sessionStorage.getItem(PKCE_STATE_KEY);
  const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
  sessionStorage.removeItem(PKCE_STATE_KEY);
  sessionStorage.removeItem(PKCE_VERIFIER_KEY);

  window.history.replaceState({}, document.title, window.location.pathname);

  if (!expectedState || state !== expectedState || !verifier) {
    throw new Error('PKCE state 검증에 실패했습니다.');
  }

  const res = await fetch(`${KEYCLOAK_ISSUER}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: KEYCLOAK_CLIENT_ID,
      code,
      code_verifier: verifier,
      redirect_uri: `${window.location.origin}/`,
    }),
  });
  if (!res.ok) {
    throw new Error(`Keycloak 토큰 교환 실패 (HTTP ${res.status})`);
  }
  const tokens = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    id_token?: string;
    expires_in?: number;
  };
  const session = buildSessionFromTokens(tokens);
  saveOidcSession(session);
  return session;
}

/** 만료 임박 또는 만료된 세션을 refresh_token으로 갱신한다. */
export async function refreshKeycloakSession(session: OidcSession): Promise<OidcSession | null> {
  if (!session.refreshToken) {
    saveOidcSession(null);
    return null;
  }
  try {
    const res = await fetch(`${KEYCLOAK_ISSUER}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: KEYCLOAK_CLIENT_ID,
        refresh_token: session.refreshToken,
      }),
    });
    if (!res.ok) {
      saveOidcSession(null);
      return null;
    }
    const tokens = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      id_token?: string;
      expires_in?: number;
    };
    const next = buildSessionFromTokens({
      ...tokens,
      id_token: tokens.id_token ?? session.idToken,
    });
    saveOidcSession(next);
    return next;
  } catch {
    saveOidcSession(null);
    return null;
  }
}

/** 로컬 OIDC 세션을 삭제하고 Keycloak 로그아웃 엔드포인트로 이동한다. */
export function logoutKeycloak(): void {
  const current = getStoredOidcSession();
  saveOidcSession(null);
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams({
    client_id: KEYCLOAK_CLIENT_ID,
    post_logout_redirect_uri: `${window.location.origin}/`,
  });
  if (current?.idToken) params.set('id_token_hint', current.idToken);
  window.location.assign(`${KEYCLOAK_ISSUER}/protocol/openid-connect/logout?${params.toString()}`);
}
