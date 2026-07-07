# AX-EIS Backend — Sprint 4 스캐폴드 v0.1

개발명세서 v1.2 기준 NestJS + PostgreSQL + Redis 1차 구현. (2026-07-07)

## 실행

```bash
# 1) Docker로 전체 스택 (DB 스키마+시드 자동 적재)
docker compose up -d

# 2) 또는 로컬 개발
cp .env.example .env
npm install
npm run db:init      # psql 필요
npm run start:dev    # http://localhost:3001
```

## API (공통 prefix: /api/eis — 명세서 §7~9)

| Method | Path | 캐시 등급 | 비고 |
|---|---|---|---|
| GET | /exec/summary?orgUnit=ALL | B (2분) | SCR-001 |
| GET | /scm/summary?orgUnit=ALL | B | SCR-002 |
| GET | /production/summary?plantCode=P1 | B | SCR-003, 공장 필터 |
| GET | /quality/summary | B | SCR-004 |
| GET | /rd/summary | C (30분) | SCR-005 |
| GET | /kpi/definitions | D (일) | KPI 기준정보 사전 29종 |
| GET | /issues?status=open | A (20초) | SCR-006 |
| POST | /issues | — | 쓰기: X-User-Role: pmo/planner/admin 필요 (DEC-004) |
| PATCH | /issues/:id | — | 상태 이동 open→doing→done, 재오픈 |

쓰기 예시:
```bash
curl -X POST localhost:3001/api/eis/issues \
  -H 'Content-Type: application/json' -H 'X-User-Role: pmo' \
  -d '{"title":"테스트 이슈","module":"SCM","priority":"high","kpi_id":"KPI-020"}'
```

## 확정된 설계 결정 (2026-07-07)

- DEC-002: 샘플/Seed 데이터 (`db/02_seed.sql`, 프로토타입 v2 수치와 정합). 배치 연동 전환 시 fact_* 테이블 적재 잡만 추가
- DEC-004: 쓰기는 이슈/액션만 — `RbacGuard`가 경로+역할로 강제
- 캐시: §12 신선도 등급 A~D → `CacheGrade('A'|'B'|'C'|'D')` 인터셉터, 쓰기 시 즉시 무효화
- 인증: 1차 Mock (X-User-Role 헤더). SSO/JWT 전환 시 `rbac.guard.ts`의 역할 추출부만 교체

## 프론트엔드 연동 (eis_prototype_v3.html — 완료)

v3는 로드 시 API를 자동 감지한다:
- **API LIVE**: 생산·출하 화면(KPI/차트/공장필터)과 이슈 보드(조회/등록/상태이동)가 이 백엔드 사용. 헤더 배지 `● API LIVE`
- **API 미가동**: v2와 동일한 내장 샘플 + localStorage 폴백. 배지 `● 샘플`
- Redis 미가동 시에도 API는 캐시 우회로 정상 응답 (graceful degradation)

검증 완료 (2026-07-07): API 8개 시나리오 curl + jsdom 통합 테스트 13건 PASS (오프라인 폴백 4 + 라이브 9)

## 다음 단계 (샘플 → 배치 전환)

1. UniERP/MES/QMS 추출 뷰 확정 (책임부서: 04 §5)
2. 일배치 적재 잡 (node-cron 또는 Airflow) → fact_* upsert
3. 생산 계획/실적 수량 컬럼 추가 (현재 달성률만 — 계획 vs 실적 차트는 샘플 유지 중)
4. TimescaleDB 확장은 집계량 증가 시점에 검토 (개발스택 정의서 §6.3)

## 미구현 (중급 이후)

리포트 내보내기 API, KPI 목표값 관리, 알림/조기경보, 구매(SCR-007)·영업(SCR-008) API — DEC-006에 따라 재무 KPI는 중급에서 추가.
