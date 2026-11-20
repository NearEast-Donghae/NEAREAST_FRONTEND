# NEAREAST Frontend

사진으로 동해를 발견하고 출사 여행을 계획하는 Next.js 프론트엔드입니다.
`NearEast-Donghae/NEAREAST_BACKEND`의 REST API와 연결합니다.

## 로컬 실행

`.env.example`을 `.env.local`로 복사합니다. 기본 백엔드 주소는 `http://127.0.0.1:8020/api/v1`입니다.
프론트에는 OpenAI·TMAP 비밀키를 넣지 않습니다. 지도는 Leaflet/OpenStreetMap을 사용합니다.

```bash
npx --yes pnpm@12.3.4 install --frozen-lockfile
npm run dev
```

http://localhost:3000 에서 확인합니다. 백엔드 폴더에서는 `docker compose up --build -d`와 `docker compose exec backend python scripts/seed_data.py`로 실행·적재합니다.

가입·로그인, 사진 탐색·지도, 좋아요·보관, 공개/비공개 업로드, AI 계획 생성·확정·수정·저장을 연결했습니다. 로그인은 HttpOnly 쿠키와 Next.js 서버 프록시를 사용합니다.
일반 정보 질문부터 계획까지 이어지는 통합 대화 에이전트는 아직 미완성입니다.

## 검증

```bash
npm run typecheck
npm run build
npm start
```

실제 연결 범위, 한쪽에만 있는 기능, 데이터 결측치와 검증 기록은 [백엔드 연결 점검](docs/backend-integration.md)을 참고하세요.
원래 사진 출처 자료는 [credits.json](public/neareast/credits.json)에 있으며 실행 화면의 출처는 API 등록 정보를 사용합니다.
