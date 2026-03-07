# orbit-web

저가 운세 리포트 웹 MVP 프로토타입입니다.

## 페이지 구성

- `index.html`: 랜딩
- `order.html`: 사용자 정보 입력
- `checkout.html`: 결제
- `report.html`: 결과 리포트
- `login.html`: 네이버/카카오/구글 로그인(mock OAuth)
- `policy/*.html`: 약관/개인정보/환불
- `support.html`: 문의/사업자정보
- `admin.html`: 로컬 운영자 콘솔(주문/이벤트/퍼널 요약)

## 실행 방법

정적 파일 기반 프로젝트이므로 아무 정적 서버로 실행할 수 있습니다.

```bash
python3 -m http.server 4173
```

브라우저에서 `http://localhost:4173` 접속 후 퍼널을 테스트합니다.

## Mock API 서버 (선택)

결제/주문/리포트 흐름을 HTTP API로 테스트하려면 아래 서버를 실행합니다.

```bash
node server/mock-api.js
```

- 기본 주소: `http://localhost:8787`
- 헬스체크: `GET /health`
- 주문 생성: `POST /api/orders`
- 소셜 로그인: `POST /api/auth/social-login`
- 결제 처리: `POST /api/orders/:orderId/pay`
- 리포트 조회: `GET /api/reports/:orderId`

## 스모크 체크

```bash
./scripts/smoke-check.sh
```

## 이벤트 로그

기본 이벤트는 브라우저 `localStorage`의 `orbit_events_v1` 키에 저장됩니다.

- `view_landing`
- `view_login`
- `view_admin`
- `click_primary_cta`
- `start_input`
- `prefill_input`
- `submit_input`
- `view_checkout`
- `click_pay`
- `purchase_success`
- `purchase_fail`
- `purchase_blocked`
- `view_report`
- `view_disclaimer`
- `scroll_depth_report`
- `click_upsell`
- `click_share`
- `click_copy_report`
- `click_download_report`
- `login_success`
- `logout`
