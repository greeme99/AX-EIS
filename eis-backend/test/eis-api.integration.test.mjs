// AX-EIS 백엔드 API(:4100) Phase 2/3 통합 테스트(29개 KPI · 추이 · 도메인 집계 멱등 수신 · RBAC/JWKS 경계)를 실행한다.
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

const API_BASE = process.env.EIS_API_BASE ?? 'http://127.0.0.1:4100/api/eis';
const INTERNAL_SECRET = process.env.INTERNAL_EVENT_SECRET ?? 'ax-internal-dev-secret';

async function req(path, init = {}) {
  const res = await fetch(`${API_BASE}${path}`, init);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

test('GET /kpi/definitions returns all 29 standard KPIs and trend endpoints return arrays', async () => {
  const defs = await req('/kpi/definitions');
  assert.equal(defs.status, 200);
  assert.equal(defs.body.data.length, 29);

  for (const ep of [
    '/exec/trends?orgUnit=ALL',
    '/quality/trends',
    '/scm/trends?orgUnit=ALL',
    '/rd/trends?orgUnit=ALL',
    '/ingest/status',
  ]) {
    const r = await req(ep);
    assert.equal(r.status, 200, `${ep} failed`);
    assert.ok(Array.isArray(r.body.data), `${ep} data is not array`);
    assert.ok(r.body.data.length >= 5, `${ep} should have >= 5 rows`);
  }
});

test('POST /internal/kpi/ingest enforces secret and idempotent event deduplication', async () => {
  const unauth = await req('/internal/kpi/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Event-Secret': 'wrong-secret' },
    body: JSON.stringify({}),
  });
  assert.equal(unauth.status, 401);

  const eventId = randomUUID();
  const payload = {
    eventId,
    sourceSystem: 'AX-TEST',
    domain: 'rd',
    reportDate: '2026-12-14',
    scopeCode: 'ALL',
    metrics: {
      project_count: 9,
      delayed_project_count: 1,
      approval_pending_count: 2,
      change_request_count: 3,
    },
  };

  const first = await req('/internal/kpi/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Event-Secret': INTERNAL_SECRET },
    body: JSON.stringify(payload),
  });
  assert.equal(first.status, 200);
  assert.equal(first.body.data.status, 'APPLIED');

  const second = await req('/internal/kpi/ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Event-Secret': INTERNAL_SECRET },
    body: JSON.stringify(payload),
  });
  assert.equal(second.status, 200);
  assert.equal(second.body.data.status, 'DUPLICATE');

  execSync(
    `docker exec ax-postgres psql -U greeme -d axedp -c "DELETE FROM eis.kpi_ingest_log WHERE event_id = '${eventId}'; DELETE FROM eis.processed_events WHERE event_id = '${eventId}';"`,
    { stdio: 'ignore' },
  );
});

test('RBAC guard rejects viewer writes (403), invalid JWT (401), and permits pmo issue CRUD with KPI-028 FK', async () => {
  const viewerRes = await req('/issues', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-User-Role': 'viewer' },
    body: JSON.stringify({ title: '권한 차단 테스트', module: '영업' }),
  });
  assert.equal(viewerRes.status, 403);

  const badJwt = await req('/auth/me', {
    headers: { Authorization: 'Bearer invalid.jwt.token' },
  });
  assert.equal(badJwt.status, 401);

  const created = await req('/issues', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-User-Role': 'pmo' },
    body: JSON.stringify({
      title: '__INTEGRATION_TEST_KPI_028__',
      module: '영업',
      priority: 'mid',
      kpi_id: 'KPI-028',
      created_by: 'integration-test',
    }),
  });
  assert.equal(created.status, 201);
  const issueId = created.body.data.issue_id;

  const patched = await req(`/issues/${issueId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-User-Role': 'pmo' },
    body: JSON.stringify({ status: 'done' }),
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.data.status, 'done');

  execSync(
    `docker exec ax-postgres psql -U greeme -d axedp -c "DELETE FROM eis.issue_action WHERE issue_id = ${Number(issueId)};"`,
    { stdio: 'ignore' },
  );
});
