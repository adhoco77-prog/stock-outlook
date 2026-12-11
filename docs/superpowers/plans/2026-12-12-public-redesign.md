# 공개용 재디자인 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 대시보드를 원칙 중심의 차분한 공개용 사이트(B안)로 바꾸고, 서버를 불특정 다수 접속에 맞게 보강한다.

**Architecture:** 기존 `server.js` + `public/` 정적 파일 구조를 유지한다. 서버는 AI 채팅을 지우고 요청 제한·보안 헤더를 더한다. 화면은 `index.html` 재배치, `data.js` 콘텐츠 교체, `app.js` 정리, `styles.css` 전면 재작성.

**Tech Stack:** Node.js 18+ 내장 모듈, 순수 HTML/CSS/JS, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-12-public-redesign-design.md`

## Global Constraints

- 외부 npm 의존성 추가 금지. 빌드 단계 없음.
- 상승 = 빨강 + ▲, 하락 = 파랑 + ▼.
- 매수·매도 권유·확률 전망·자산 배분 비율 문구 금지.
- 실시간이 아닌 시세는 "기준값 · 실시간 아님" 표시.
- 외부 리소스(Google Fonts 등) 로드 금지. CSP: `script-src 'self'`, `style-src 'self' 'unsafe-inline'`.
- 요청 제한: IP당 `/api/*` 60회/분 → 429. SSE IP당 3, 전체 200.
- git 저장소 아님: 커밋 단계 없음.

## Review Focus

1. 프록시 뒤(Render)에서 모든 방문자가 한 IP로 묶여 429가 나는 경우 → `TRUST_PROXY=1`이면 `X-Forwarded-For` 첫 값 사용. (Task 1 테스트)
2. Yahoo 차단으로 전부 시뮬레이션일 때 → 카드마다 "실시간 아님", 상단 상태 "시세 연결 끊김". (Task 3 브라우저 확인)
3. 360px 모바일에서 보유 종목 표·시세 띠가 넘침 → 가로 스크롤, 레이아웃 깨짐 없음. (Task 5)
4. `stories`가 빈 배열 → 경험담 섹션·메뉴 숨김. (Task 3)
5. 다크 모드 OS에서 대비 부족 → 다크 변수 세트. (Task 4)

---

### Task 1: 서버 보강 + AI 채팅 제거

**Files:**
- Modify: `server.js` (`generateAiReply`, `/api/ai-chat`, `readBodyJson` 삭제; `handleApi` CORS 제거; 요청 제한·헤더·SSE 제한 추가)
- Modify: `render.yaml` (`TRUST_PROXY=1`), `package.json` (`"test": "node --test"`)
- Create: `test/server.test.js`

**Interfaces:**
- Produces: `clientIp(req) -> string`, `rateLimited(ip, now = Date.now()) -> boolean` (고정 1분 창, 맵은 기존 cacheSweep 타이머에서 정리). `module.exports = { clientIp, rateLimited }`이고 `require.main === module`일 때만 listen/타이머 시작.

- [ ] **Step 1: 테스트 작성** — `test/server.test.js`
  - `rateLimited('1.1.1.1', t)` 60번 false, 61번째 true; `t + 60_001`에 다시 false.
  - `clientIp({headers:{'x-forwarded-for':'9.9.9.9, 10.0.0.1'}, socket:{remoteAddress:'10.0.0.1'}})`는 `TRUST_PROXY=1`일 때 `'9.9.9.9'`, 아닐 때 `'10.0.0.1'`.
  - 서버를 `PORT=0`으로 자식 프로세스 실행 대신, 테스트에서 `require('../server.js')`의 `server`를 `listen(0)` → `GET /`에 `content-security-policy`, `x-content-type-options: nosniff`, `x-frame-options: DENY` 헤더 존재; `POST /api/ai-chat` → 404; `GET /api/market` 응답에 `access-control-allow-origin` 없음은 네트워크가 필요하니 `GET /api/nope`(404)로 확인.
  - 그래서 exports에 `server`도 포함.
- [ ] **Step 2: `npm test` 실행 → 실패 확인**
- [ ] **Step 3: 구현** — 보안 헤더는 정적·API 모든 응답에. 정적 파일 `Cache-Control: public, max-age=300`. SSE 연결 수는 IP별 카운터 + 기존 클라이언트 집합 크기로 검사, 초과 시 429. 429 본문 `{ error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' }`.
- [ ] **Step 4: `npm test`, `npm run check` 통과**

### Task 2: 콘텐츠 교체 (`data.js`)

**Files:** Modify `public/data.js`

**Interfaces:**
- Produces: `window.DASHBOARD_DATA = { gurus, checklist, regimes, stories }`
  - `gurus: [{ id, name, years, oneLine, principles: [{ quote, source, note }] }]` — 버핏, 멍거, 린치, 막스, 그레이엄, 보글, 1인당 2~3개.
  - `checklist: string[]` (4개, 구체 수치 없이), `regimes: [{ title, rules: string[] }]` (상승/횡보/하락, 수치 일반화), `stories: []`.
  - 삭제: `buildScenarios`, `buildRisks`, `buildInsights`, `sectors`, `strategies`, `mindsets`, `mindsetRegimes`.
- 인용문: 널리 기록된 것만, 한국어 의역, `source`에 출처. `note`는 "포기하지 말고 다시" 톤의 2문장 이내.

- [ ] **Step 1: 교체 작성**
- [ ] **Step 2: `node --check public/data.js` 통과, `grep -E "확률|유망|60%|매수하세요|추천" public/data.js` 결과 없음**

### Task 3: 화면 구조 + 로직 (`index.html`, `app.js`)

**Files:** Modify `public/index.html`, `public/app.js`; Create `public/favicon.svg`

**Interfaces:**
- Consumes: Task 2의 `DASHBOARD_DATA`; 기존 API(`/api/market`, `/api/stock`, `/api/batch`, `/api/news`, `/api/stream`).
- Produces (Task 4가 스타일링할 class): `.ticker-strip`, `.today-principle`, `.market-cards`, `.card`, `.chg.up`/`.chg.down`, `.stale`(실시간 아님), `.guru-grid`, `.guru-card`, `.checklist`, `.regimes`, `.stories`, `.site-footer`.

- [ ] **Step 1: `index.html` 재배치** — 스펙 5절 순서. 메뉴: 시장 / 종목 / 원칙 (/ 경험담: `stories` 있을 때만). `<title>K-US Market Pulse · 한·미 증시와 투자 원칙 노트</title>`, description·OG 메타, `favicon.svg`. Google Fonts·ambient-bg·AI 버튼/서랍·outlook·strategy 섹션 삭제. 푸터: 면책 고지 + "시세: Yahoo Finance(지연·누락 가능), 종목 검색: Naver" + "인용문은 한국어 의역입니다".
- [ ] **Step 2: `app.js` 정리** — AI·시나리오·리스크·섹터·전략·인사이트 렌더 함수와 핸들러 삭제. `diagnoseStock` → `stockFacts(stock) -> { pos52, vsMa }`만 반환, 문구 없음; 보유 표 "현황 진단" 열 삭제. 티커는 정지된 한 줄(`.ticker-strip`). 등락 표기 함수 `fmtChange(pct) -> '▲1.23%' | '▼1.23%'` 하나로 통일. 시세 `source !== 'live'`이면 카드에 `.stale` + "기준값 · 실시간 아님". 오늘의 원칙: 모든 원칙을 평탄화해 `dayIndex = Math.floor(Date.now()/86400000) % n`, "다른 원칙 보기"는 +1. `stories.length === 0`이면 섹션·메뉴 `hidden`.
- [ ] **Step 3: `npm run check` 통과, 브라우저 콘솔 오류 없음, `grep -n "ai-\|Scenario\|buildRisks\|strateg" public/*.js public/index.html` 결과 없음**

### Task 4: 스타일 재작성 (`styles.css`)

**Files:** Modify `public/styles.css` (전면 교체)

- [ ] **Step 1: 작성** — CSS 변수로 라이트 기본 + `@media (prefers-color-scheme: dark)`. 시스템 글꼴 스택 `Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`. `--up: #d63a3a; --down: #2f6fd6` (다크에서 밝게 조정). 그림자 최소, 애니메이션 없음, `prefers-reduced-motion`. `:focus-visible` 외곽선. 본문 최대 폭 ~1120px. 360px까지 반응형, 표·시세 띠는 `overflow-x: auto`.
- [ ] **Step 2: 라이트/다크에서 본문·보조 텍스트 대비 4.5:1 이상 (값으로 확인)**

### Task 5: 브라우저 검증

- [ ] **Step 1:** 서버 재시작 후 데스크톱(1280) 스크린샷 — B안 순서, 색 관례 확인.
- [ ] **Step 2:** 모바일(375) 스크린샷 — 넘침 없음.
- [ ] **Step 3:** 종목 검색(삼성전자), 보유 종목 추가/삭제, 차트 기간 전환, "다른 원칙 보기" 동작.
- [ ] **Step 4:** `npm test`, `npm run check` 최종 통과. README의 API 목록에서 ai-chat 제거, 설명 갱신.
