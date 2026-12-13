<!-- AX-EIS Next.js(eis-web) 독립 개발 세션 인계 문서 (ADR-026 기준). -->
# AX-EIS Next.js (`eis-web`) 독립 개발 인계서

| 항목 | 내용 |
|---|---|
| 저장소 | `AX-EIS` (독립 git: `https://github.com/greeme99/AX-EIS.git`, 브랜치 `main`) |
| 근거 ADR | `ADR-026` (안 A Next.js + React 19 + TS strict + Tailwind, `output: 'standalone'`, 독립 git 유지), `STD-ARC-01`, `STD-ARC-11~13` |
| 런타임 | Web `eis-web` (`:3008`, Next.js 16.5 standalone, RSS ~91 MB) · API `eis-backend` (`:4100`, NestJS) · DB PostgreSQL `axedp.eis` · Cache Redis `:16379` |
| 기준 문서 | `01_개발요구기능정의서_v1.2.md`, `02_화면정의서_v1.2.md`, `04_개발명세서_v1.2.md`, `05_통합개발마스터플랜_v1.2.md`, `eis_prototype_v3.html` |

## 1. 현재 완료된 기준선 (2026-12-14)
- **DB (`axedp.eis`).** `03_master_standard.sql` + `04_standard_kpi_seed.sql` 적용 완료. MDM 동기화 차원(`dim_org_unit` 4, `dim_plant` 2 `P01/P02`, `dim_product` 18 E2E 품목, `dim_customer` 9 E2E 거래처) + KPI 정의 7건 + Fact(생산·품질·SCM·R&D·경영) + 이슈 3건 탑재.
- **API (`eis-backend :4100`).** `GET /api/eis/{health,exec/summary,production/summary,scm/summary,quality/summary,rd/summary,kpi/definitions,master/summary,issues}`, `POST/PATCH /api/eis/issues`, MDM 내부 이벤트 수신 4종(`/api/eis/internal/events/mdm-*`) 실기동·검증 완료.
- **Web (`eis-web :3008`).** Next.js 16.5 + React 19 + TS strict + Tailwind v4 스캐폴딩 완료. `STD-UI-00~09` GNB·탭바·`ax-common.js`·시맨틱 다크모드 + 4개 기본 실연동 탭(경영총괄 / 생산·품질 / 이슈·액션 CRUD / 표준 기준정보·KPI) 빌드(`next build`, `tsc --noEmit`) 및 `:3008` standalone 서빙 검증 완료.

## 2. 신규 세션 개발 로드맵 (착수 대상)
1. **Phase 1 — 프로토타입 v3 기능 패리티 및 시각화 고도화**
   - `eis_prototype_v3.html`의 전사 11개 영역/드릴다운(사업부→고객→제품군, 공장→라인→설비, 공정→품목→불량코드)을 React 컴포넌트 + 인터랙티브 차트(트렌드·파레토·게이지·예외 경보 배지)로 구현
   - KPI 임계치(`warn_threshold` / `danger_threshold` / `threshold_dir`) 기반 자동 상태 배지(정상/주의/위험) 및 예외 건 클릭 시 이슈 등록 모달 연동
2. **Phase 2 — 전사 실데이터 연계 확장 (`axedp` 도메인 이벤트/API)**
   - `KPI-001~029` 전체 29개 KPI 정의 적재 및 `AX-ERP`·`AX-MES`·`AX-QMS`·`AX-SCM`·`AX-R&D` 실적 집계 파이프라인/배치 API 연동 (`ADR-013` 파생 도메인 비소유 원칙 준수)
   - `AX-EIS` 전용 Keycloak PKCE 로그인(`ax-eis-web`, `STD-AUTH-01`) 및 역할별 RBAC(`pmo`/`planner`/`admin` 이슈 쓰기) 적용
3. **Phase 3 — 테스트·검증 및 운영 안정화**
   - Vitest/Playwright E2E 테스트 추가, `next build` standalone 무중단 갱신 검증, 구 정적 프로토타입(`eis_prototype_v1~v3.html`) 아카이브 정리

## 3. 작업 규칙
- Linux Node PATH 사용 (`export PATH="/home/summm1/.local/share/fnm/node-versions/v22.23.5/installation/bin:$PATH"`).
- `AX-EIS` 독립 저장소 안에서만 변경·커밋하며, 타 모듈 DB 직접 JOIN 금지(`STD-ARC-07`).
- 완료 전 `npm run typecheck && npm run build` 및 `:3008` 실연동 확인 필수.
