<!-- AX-EIS Next.js(eis-web) 독립 개발 세션 인계 문서 (ADR-026 기준). -->
# AX-EIS Next.js (`eis-web`) 개발 기준서

| 항목 | 내용 |
|---|---|
| 저장소 | `AX-EIS` (독립 git: `https://github.com/greeme99/AX-EIS.git`, 브랜치 `main`) |
| 근거 ADR | `ADR-026` (안 A Next.js + React 19 + TS strict + Tailwind, `output: 'standalone'`, 독립 git 유지), `STD-ARC-01`, `STD-ARC-11~13`, `STD-AUTH-01` |
| 런타임 | Web `eis-web` (`:3008`, Next.js 16.5 standalone) · API `eis-backend` (`:4100`, NestJS) · DB PostgreSQL `axedp.eis` · Cache Redis `:16379` · SSO Keycloak `:8081` (`ax-eis-web`) |
| 기준 문서 | `01_개발요구기능정의서_v1.2.md`, `02_화면정의서_v1.2.md`, `04_개발명세서_v1.2.md`, `05_통합개발마스터플랜_v1.2.md` |

## 1. Phase 1~3 완료 현황 (2026-12-14)
- **Phase 1 — 기능 패리티·차트·임계치 경보·3단계 드릴다운 (`eis-web`).**
  - 전사 11개 영역(경영 대시보드, 영업·매출, SCM 종합, 생산·출하, 품질 QMS, R&D·기술, 주간회의 요약, 정기 보고, 알림·이슈, 이슈·액션 보드, 시나리오 관리 + TV 전체화면 프리젠테이션) 및 기준정보·KPI 사전 구현 완료.
  - 무의존성 인터랙티브 SVG 차트 7종(스파크라인·게이지·트렌드 바/라인·파레토·레이더·도넛·스택 바), KPI 임계치(`warn_threshold` / `danger_threshold` / `threshold_dir`) 자동 상태 배지·경보 생성, 3단계 계층 드릴다운 드로어(`사업부→고객→제품군`, `공장→라인→설비`, `공정→품목→불량코드`) 및 이슈 등록 모달 연동.
- **Phase 2 — 29개 KPI 적재, 도메인 집계 수집 파이프라인, Keycloak PKCE + RBAC (`eis-backend` + `eis-web`).**
  - `eis-backend/db/05_kpi_29_and_facts.sql`로 `KPI-001~029` 전체 29개 KPI 기준정보 및 6개월 Fact 추이(`fact_exec_kpi`, `fact_production_kpi`, `fact_quality_kpi`, `fact_scm_kpi`, `fact_rd_kpi`), `eis.kpi_ingest_log` 적재 완료.
  - 추이·상태 API(`/api/eis/{exec,quality,scm,rd}/trends`, `/api/eis/ingest/status`, `/api/eis/auth/me`) 및 도메인 집계 멱등 수신 API(`POST /api/eis/internal/kpi/ingest`, `GET /api/eis/internal/kpi/sources-health`) 구현 (`ADR-013` 파생 도메인 비소유·`STD-ARC-07` 직접 JOIN 금지 준수).
  - Keycloak `ax-enterprise` 공개 클라이언트 `ax-eis-web` PKCE(`S256`) 브라우저 로그인(`src/lib/oidc-pkce.ts`), 백엔드 RS256 JWKS 검증(`src/common/rbac.guard.ts`), `pmo`/`planner`/`admin` 이슈 쓰기 RBAC UI 적용.
- **Phase 3 — 테스트·아카이브·운영 검증.**
  - `eis-web` 단위 테스트(`npm test`: `node --test --experimental-strip-types tests/*.test.ts`) 5/5 통과.
  - `eis-backend` 통합 테스트(`npm run test:integration`: `node --test test/eis-api.integration.test.mjs`) 3/3 통과.
  - 구 정적 프로토타입(`eis_prototype_v1~v3.html`)을 `archive/legacy-prototypes/`로 아카이브하고 `index.html`을 `:3008`로 연결.
- **Phase 4 — 중급 관제(`SCR-007` 구매 · `DS-007/008`), 보고서 내보내기, 이슈 편집 확장.**
  - `eis-backend/db/06_procurement_and_sales_facts.sql`로 `dim_supplier`(5개사), `fact_purchase_kpi`(30행), `fact_sales_kpi`(18행) 적재.
  - `GET /api/eis/procurement/summary`, `GET /api/eis/sales/summary`, `GET /api/eis/reports/export?format=csv|json` 추가 및 원천 도메인 헬스 경로(`AX-ERP/MES/QMS/SCM/R&D`) 정비.
  - `eis-web`에 `ProcurementView`(SCR-007 구매 관제, `KPI-027` 3단계 드릴다운 `공급사→품목→PO`, 파레토), `fact_sales_kpi` 실데이터 연동, CSV/JSON 다운로드, 이슈 필터·인라인 편집, 원천 연계 가용성 배지 추가.

## 2. 실행 및 검증 명령
- Linux Node PATH 설정: `export PATH="/home/summm1/.local/share/fnm/node-versions/v22.23.5/installation/bin:$PATH"`
- `eis-web` 검증·빌드: `cd eis-web && npm test && npm run typecheck && npm run build && cp -r .next/static .next/standalone/.next/`
- `eis-backend` 빌드·통합 테스트: `cd eis-backend && npm run build && npm run test:integration`
- `AX-EIS` 독립 저장소 안에서만 변경·커밋하며, 타 모듈 DB 직접 JOIN을 금지한다(`STD-ARC-07`).
