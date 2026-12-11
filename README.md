# K-US Market Pulse (stock-outlook)

한·미 증시를 차분하게 확인하고, 투자 구루의 원칙으로 마음을 다잡는 공개용 투자 노트. 외부 npm 의존성 없이 Node.js 내장 모듈만 사용합니다.

## 실행

요구사항: Node.js 18 이상

```bash
npm start            # http://localhost:3456
npm run dev          # 파일 변경 시 자동 재시작
npm run check        # 문법 검사
npm test             # 서버 테스트
npm run check:prices # 실행 중인 사이트 숫자를 네이버·Yahoo 원본과 대조 (서버를 켠 상태에서)
```

Windows에서는 `start.bat`을 더블클릭하면 서버 실행과 함께 브라우저가 열립니다.

포트 변경: PowerShell `$env:PORT=4000; npm start` / bash `PORT=4000 npm start`
로컬 전용으로 열기: `HOST=127.0.0.1` (기본값 `0.0.0.0`은 같은 네트워크의 다른 기기에서도 접속 가능)
프록시(Render 등) 뒤에서 실행할 때는 `TRUST_PROXY=<앞단 프록시 수>`(Render는 Cloudflare·내부 프록시를 거쳐 3)로 실제 방문자 IP 기준 요청 제한을 적용합니다. 방문자가 보낸 `X-Forwarded-For` 앞부분은 무시합니다 (`render.yaml`에 설정됨).

## 구조

| 파일 | 역할 |
|---|---|
| `server.js` | 정적 파일 서버 + API (국내 시세·환율·뉴스: 네이버, 해외 시세·차트: Yahoo Finance, SSE 스트림), 요청 제한·보안 헤더 |
| `scripts/check-prices.js` | 화면 숫자를 원본 출처와 대조하는 점검 스크립트 |
| `public/index.html` | 대시보드 마크업 |
| `public/app.js` | 렌더링·이벤트·내 종목(localStorage, 서버로 보내지 않음) 로직 |
| `public/data.js` | 구루의 원칙, 점검 체크리스트, 장세별 마음가짐, 경험담 콘텐츠 |
| `test/server.test.js` | 서버 테스트 (`node --test`) |

## API

- `GET /api/market?range=1d|5d|1mo|3mo|6mo|1y` 주요 지수·매크로 스냅샷
- `GET /api/stock?q=삼성전자|NVDA|247540` 종목 조회 (못 찾으면 404)
- `GET /api/batch?symbols=AAPL,005930.KS` 다종목 시세
- `GET /api/news` 네이버 증권 주요 뉴스 (5분 캐시, 실패 시 빈 목록)
- `GET /api/stream` SSE 6초 주기 시세 푸시 (IP당 10개, 전체 200개 · 연결이 거부되면 1분 주기 갱신으로 전환)

모든 `/api/*` 요청은 IP당 분당 60회로 제한됩니다(초과 시 429).

## 경험담 추가하기

`public/data.js`의 `stories` 배열에 글을 넣으면 "나의 경험담" 섹션과 메뉴가 나타납니다. 문단은 빈 줄로 나눕니다.

```js
stories: [
  { date: '2026-12-12', title: '처음 겪은 큰 손실', body: '첫 문단...\n\n둘째 문단...' },
],
```

Yahoo 접속이 실패하면 내장 기준값을 회색으로 "기준값 · 실시간 아님"과 함께 표시하고, 상단 상태가 "시세 연결 끊김"으로 바뀝니다.
이 사이트는 투자 권유가 아닙니다.
