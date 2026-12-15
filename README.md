# AX-EIS

AX-EIS는 전사 경영지표(매출·수주·생산·품질·설비·재고·조달/원가), 사업장/제품/고객 차원 분석, 보고서 내보내기(CSV/JSON) 및 이슈 트래킹을 제공하는 경영정보시스템(EIS)이다.

## 기술 스택 및 배치

| 항목 | 구성 |
|---|---|
| Backend API | `eis-backend` (NestJS · TypeScript, `:4100`, PostgreSQL `axedp.eis` + Redis `:16379`) |
| Frontend Web | `eis-web` (Next.js 16 `output: 'standalone'` · React 19 · TypeScript, `:3008`) |
| Auth / SSO | Keycloak(`ax-enterprise`) OIDC `ax-eis-web` |
| Master Sync | MDM `org.updated`(`eis.dim_plant` AX/P01·P02), `item.*`(`eis.dim_product`), `partner.*`(`eis.dim_customer`) 실시간 Projection |

## 실행 및 검증

```bash
# 백엔드 빌드 및 테스트
cd eis-backend && npm run build && npm test

# 프론트엔드 빌드
cd eis-web && npm run build
```

상세 화면·기능 명세는 루트의 `01_개발요구기능정의서_v1.2.md` ~ `05_통합개발마스터플랜_v1.2.md` 및 `HANDOFF_EIS_WEB.md`를 참고한다.
