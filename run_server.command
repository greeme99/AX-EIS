#!/bin/bash
# AX-EIS 로컬 서버 실행 (더블클릭용)
# - 프론트: http://localhost:8000/eis_prototype_v3.html
# - 백엔드: Docker 있으면 자동 기동 (API LIVE 모드), 없으면 샘플 모드
cd "$(dirname "$0")"
PORT=8000

echo "═══════════════════════════════════════"
echo "  AX-EIS 로컬 서버"
echo "═══════════════════════════════════════"

# 1) 백엔드 (Docker 설치 시)
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  (cd eis-backend && docker compose up -d) \
    && echo "✅ 백엔드 API: http://localhost:3001  → API LIVE 모드"
else
  echo "ℹ️  Docker 미실행 — 샘플 모드 (프론트 화면은 전부 동작)"
fi

# 2) 프론트 정적 서버 (이미 떠 있으면 재사용)
if lsof -i :$PORT >/dev/null 2>&1; then
  echo "✅ 프론트 서버 이미 실행 중 (포트 $PORT)"
else
  python3 -m http.server $PORT >/dev/null 2>&1 &
  echo "✅ 프론트 서버 시작 (포트 $PORT)"
fi

# 3) 브라우저 열기
sleep 1
open "http://localhost:$PORT/eis_prototype_v3.html"
echo ""
echo "🟢 EIS Portal: http://localhost:$PORT/eis_prototype_v3.html"
echo "   헤더 배지: ● API LIVE = DB 연동 / ● 샘플 = 폴백 모드"
echo ""
echo "종료: 이 터미널 창을 닫으면 프론트 서버가 종료됩니다."
echo "      백엔드 종료: cd eis-backend && docker compose down"
wait
