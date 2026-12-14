# AX-EIS

전자제조 기업의 경영정보와 전사 KPI를 통합 제공하는 Executive Information System 저장소입니다.

## 주요 기능

- 경영총괄·SCM·생산·출하·품질·R&D KPI 대시보드
- 부서별 데이터 원천과 KPI 기준정보 관리
- 리포트 및 의사결정 지원 화면
- NestJS 기반 EIS API와 PostgreSQL·Redis 연계 기반

## 저장소 구조

```text
.
├── eis-backend/                 # NestJS API 백엔드
├── EIS_개발문서/                # 개발 관련 상세 문서
├── EIS_참조/                    # 참고 자료
├── index.html                   # 포털 진입점
├── eis_prototype_v*.html        # 프로토타입 화면
└── run_server.command           # 로컬 프로토타입 실행 스크립트
```

## 빠른 시작

### 프로토타입

정적 프로토타입은 저장소 루트에서 간단한 HTTP 서버로 실행할 수 있습니다.

```bash
python3 -m http.server 3008
```

브라우저에서 `http://localhost:3008/`을 엽니다.

### 백엔드

요구사항은 Node.js와 PostgreSQL·Redis입니다.

```bash
cd eis-backend
npm install
npm run build
npm run start:dev
```

데이터베이스 초기화는 `DATABASE_URL`을 설정한 뒤 실행합니다.

```bash
npm run db:init
```

## 문서

- [개발요구기능정의서 v1.2](01_개발요구기능정의서_v1.2.md)
- [화면정의서 v1.2](02_화면정의서_v1.2.md)
- [개발명세서 v1.2](04_개발명세서_v1.2.md)
- [통합개발마스터플랜 v1.2](05_통합개발마스터플랜_v1.2.md)
- [GAP 분석 및 다음 단계](06_GAP분석_다음스텝_v1.md)

## 개발 기준

- 화면 KPI는 개발명세서의 기준정보 사전과 데이터 원천 책임을 따릅니다.
- API는 화면과 데이터 계약을 먼저 확정한 뒤 구현합니다.
- 운영 환경의 인증·권한·감사 추적은 플랫폼 공통 기준과 연계합니다.
- 프로토타입과 운영형 백엔드의 책임을 분리해 단계적으로 고도화합니다.
