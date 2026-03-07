# orbit-web

모바일 중심 저가 사주 리포트 MVP입니다.

현재 기본 브랜치 흐름:
- `nyangsaju-cat-ui`: 캐릭터 중심 브랜드 시안
- `toss-ui-stitch`: Stitch 레퍼런스 기반 토스 스타일 시안

## 페이지 구성

- `index.html`: 랜딩
- `login.html`: 네이버/카카오/구글 로그인
- `auth-callback.html`: OAuth callback 처리
- `order.html`: 사용자 정보 입력
- `checkout.html`: 결제
- `report.html`: 결과 리포트
- `policy/*.html`: 약관/개인정보/환불
- `support.html`: 문의/사업자정보
- `admin.html`: 운영자 콘솔

## 빠른 실행

런칭용 테스트는 단일 서버 실행만으로 가능합니다.

```bash
node server/app-server.js
```

기본 주소:
- 웹: `http://localhost:4173`
- 헬스체크: `http://localhost:4173/health`
- API: `http://localhost:4173/api/*`

## 서버 구성

### 1. 런칭용 단일 서버

`server/app-server.js`
- 정적 파일 서빙
- 주문/결제/리포트 API
- 로그인 mock API
- 운영자 요약 API
- 파일 기반 데이터 저장(`data/mock-db.json`)

### 2. 레거시 mock API

`server/mock-api.js`
- API만 별도 포트에서 띄우는 테스트 서버

## API 요약

- `GET /health`
- `POST /api/orders`
- `POST /api/orders/:orderId/pay`
- `GET /api/orders/:orderId`
- `GET /api/reports/:orderId`
- `POST /api/auth/social-login`
- `POST /api/events`
- `GET /api/admin/summary`

## 프런트 동작 방식

- 서버 API가 응답하면 주문/결제/리포트를 서버 기준으로 저장합니다.
- 서버 API가 없거나 실패하면 localStorage fallback으로 동작합니다.
- 따라서 정적 서버만으로도 UI 테스트는 가능하고, `app-server.js`로 실행하면 실제 런칭 흐름에 더 가깝게 테스트할 수 있습니다.

## OAuth 설정

기본값은 `assets/oauth-config.js` 에서 모두 `enabled: false` 이며 mock 로그인으로 동작합니다.

실제 OAuth redirect 테스트를 하려면:
1. `assets/oauth-config.example.js` 값을 참고해 `assets/oauth-config.js`에 각 공급자 `clientId`를 입력합니다.
2. Redirect URI를 아래처럼 등록합니다.
   - 네이버: `http://127.0.0.1:4173/auth-callback.html?provider=naver`
   - 카카오: `http://127.0.0.1:4173/auth-callback.html?provider=kakao`
   - 구글: `http://127.0.0.1:4173/auth-callback.html?provider=google`
3. 공급자별 `enabled`를 `true`로 변경합니다.

주의:
- 현재 callback 이후 토큰 교환은 mock 세션 기준입니다.
- 실제 서비스 오픈 전에는 provider secret 검증과 사용자 정보 조회를 서버에 구현해야 합니다.

## 검증

```bash
./scripts/smoke-check.sh
```

## 데이터 저장

- 서버 저장 파일: `data/mock-db.json`
- 브라우저 fallback 저장: `localStorage`

## 런칭 전 남은 체크리스트

- 실제 PG 연동
- 실사업자 정보 반영
- 실제 OAuth 서버 검증
- 개인정보/환불 정책 문안 확정
- 분석 리포트 생성 로직 고도화
