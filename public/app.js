(() => {
  const DATA = window.DASHBOARD_DATA;
  const STORAGE_KEY = 'kus_market_pulse_holdings_v1';
  const POLL_MS = 60000;
  const EXCHANGE_NAMES = { KSC: '코스피', KOE: '코스닥', NMS: '나스닥', NYQ: '뉴욕증권거래소', PCX: 'NYSE Arca', NGM: '나스닥' };
  const HOLDINGS_REFRESH_MS = 30000; // SSE ticks every 6s; holdings don't need that rate and it eats the per-IP API budget.

  // Every principle, flattened, so "오늘의 원칙" can pick one by date.
  const ALL_PRINCIPLES = DATA.gurus.flatMap((g) => g.principles.map((p) => ({ ...p, guru: g.name })));

  const state = {
    range: '1mo',
    markets: [],
    principleIdx: Math.floor(Date.now() / 86400000) % ALL_PRINCIPLES.length,
    currentSearchedStock: null,
    holdings: loadHoldings(),
    lastHoldingsRefresh: 0,
  };

  // Escape any text that comes from the network or user input before putting it in innerHTML.
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(link) {
    if (typeof link !== 'string') return '#';
    try {
      const u = new URL(link);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '#';
    } catch (_) {
      return '#';
    }
  }

  function loadHoldings() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (h) => h && typeof h.symbol === 'string' && Number.isFinite(h.qty) && Number.isFinite(h.avgPrice)
        );
      }
    } catch (_) {}
    return [];
  }

  function saveHoldings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.holdings));
    } catch (_) {}
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // Show the number as the source gives it: KRW stock prices are whole won, indices and FX keep 2 decimals.
  function fmtNum(val, currency = 'USD') {
    if (typeof val !== 'number' || Number.isNaN(val)) return '-';
    const digits = currency === 'KRW' && Number.isInteger(val) ? 0 : 2;
    return val.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function fmtCurrency(val, currency = 'USD') {
    if (typeof val !== 'number' || Number.isNaN(val)) return '-';
    if (currency === 'KRW') return `${fmtNum(val, 'KRW')}원`;
    if (currency === '%') return `${val.toFixed(2)}%`;
    if (currency === 'PTS') return val.toFixed(2);
    return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  // Korean convention: up = red ▲, down = blue ▼. The arrow keeps it readable without color.
  function fmtChange(pct) {
    if (typeof pct !== 'number' || Number.isNaN(pct)) return '<span class="chg">-</span>';
    const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
    const arrow = pct > 0 ? '▲' : pct < 0 ? '▼' : '';
    return `<span class="chg ${dir}">${arrow}${Math.abs(pct).toFixed(2)}%</span>`;
  }

  function sparkline(series, isUp) {
    if (!series || series.length < 2) return '';
    const w = 180;
    const h = 40;
    const min = Math.min(...series);
    const span = Math.max(...series) - min || 1;
    const pts = series
      .map((v, i) => `${((i / (series.length - 1)) * w).toFixed(1)},${(h - 4 - ((v - min) / span) * (h - 8)).toFixed(1)}`)
      .join(' ');
    return `<svg class="sparkline ${isUp ? 'up' : 'down'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polyline fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${pts}" />
    </svg>`;
  }

  function updateMarketSessionBadges() {
    // IANA time zones so US daylight-saving time is handled correctly.
    const zoneParts = (timeZone) => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date());
      const get = (t) => parts.find((p) => p.type === t)?.value;
      const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
      return { day, min: Number(get('hour')) * 60 + Number(get('minute')) };
    };
    const kr = zoneParts('Asia/Seoul');
    const krOpen = kr.day >= 1 && kr.day <= 5 && kr.min >= 9 * 60 && kr.min < 15 * 60 + 30;
    const us = zoneParts('America/New_York');
    const usOpen = us.day >= 1 && us.day <= 5 && us.min >= 9 * 60 + 30 && us.min < 16 * 60;

    const krEl = document.getElementById('krSessionBadge');
    const usEl = document.getElementById('usSessionBadge');
    krEl.textContent = `한국 ${krOpen ? '장중' : '장 마감'}`;
    krEl.classList.toggle('open', krOpen);
    usEl.textContent = `미국 ${usOpen ? '장중' : '장 마감'}`;
    usEl.classList.toggle('open', usOpen);
  }

  function renderTicker(markets) {
    const keys = ['kospi', 'kosdaq', 'sp500', 'nasdaq', 'usdkrw'];
    document.getElementById('tickerInner').innerHTML = keys
      .map((k) => markets.find((m) => m.key === k))
      .filter(Boolean)
      .map(
        (m) => `<span class="ticker-item${m.source === 'live' ? '' : ' stale'}">
          <span class="ticker-name">${esc(m.displayName)}</span>
          <span class="ticker-val">${fmtNum(m.price, m.currency)}</span>
          ${fmtChange(m.changePercent)}
        </span>`
      )
      .join('');
  }

  function renderMarketCards(markets) {
    const primaryKeys = ['kospi', 'kosdaq', 'sp500', 'nasdaq', 'sox', 'usdkrw'];
    document.getElementById('marketCardsGrid').innerHTML = markets
      .filter((m) => primaryKeys.includes(m.key))
      .map((m) => {
        const live = m.source === 'live';
        return `<div class="market-card${live ? '' : ' stale'}">
          <div class="market-card-head">
            <span class="market-name">${esc(m.displayName)}</span>
            <span class="market-tag">${esc(m.market)}</span>
          </div>
          <div class="market-price">${fmtNum(m.price, m.currency)}</div>
          ${fmtChange(m.changePercent)}
          ${sparkline(m.history, m.changePercent >= 0)}
          ${live ? '' : '<p class="stale-note">기준값 · 실시간 아님</p>'}
        </div>`;
      })
      .join('');
  }

  function renderSentimentAndMacro(markets) {
    const find = (k) => markets.find((m) => m.key === k);
    const vix = find('vix');
    const sp = find('sp500');

    let score = 55;
    if (vix) {
      if (vix.price < 15) score += 14;
      else if (vix.price > 22) score -= 18;
      else if (vix.price > 18) score -= 8;
    }
    if (sp) score += Math.max(-10, Math.min(10, sp.changePercent * 4));
    score = Math.round(Math.max(12, Math.min(92, score)));

    let label = '중립';
    if (score >= 70) label = '탐욕';
    else if (score >= 56) label = '다소 낙관';
    else if (score <= 35) label = '공포';
    else if (score <= 45) label = '다소 불안';

    document.getElementById('gaugeStaleNote').hidden = [vix, sp].every((m) => m && m.source === 'live');
    document.getElementById('sentimentScore').textContent = score;
    document.getElementById('sentimentLabel').textContent = label;
    document.getElementById('sentimentPointer').style.left = `${score}%`;

    document.getElementById('macroIndicators').innerHTML = ['vix', 'us10y', 'wti', 'gold', 'btc']
      .map(find)
      .filter(Boolean)
      .map(
        (m) => `<li class="${m.source === 'live' ? '' : 'stale'}">
          <span>${esc(m.displayName)}</span>
          <span><strong>${fmtCurrency(m.price, m.currency)}</strong> ${fmtChange(m.changePercent)}</span>
        </li>`
      )
      .join('');
  }

  function renderComparisonChart(markets) {
    const canvas = document.getElementById('comparisonChart');
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.getBoundingClientRect().width;
    const h = 240;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const targets = [
      { key: 'kospi', label: 'KOSPI', color: cssVar('--series-1') },
      { key: 'sp500', label: 'S&P 500', color: cssVar('--series-2') },
      { key: 'nasdaq', label: 'NASDAQ', color: cssVar('--series-3') },
    ];
    const seriesList = targets
      .map((t) => {
        const m = markets.find((x) => x.key === t.key);
        if (!m || !m.history || m.history.length < 2) return null;
        const base = m.history[0] || 1;
        const norm = m.history.map((v) => ((v - base) / base) * 100);
        return { ...t, norm, last: norm[norm.length - 1] };
      })
      .filter(Boolean);
    document.getElementById('chartStaleNote').hidden = targets.every(
      (t) => markets.find((x) => x.key === t.key)?.source === 'live'
    );
    if (!seriesList.length) return;

    const allVals = seriesList.flatMap((s) => s.norm);
    const minVal = Math.min(...allVals, -1);
    const maxVal = Math.max(...allVals, 1);
    const pad = { top: 12, right: 12, bottom: 12, left: 48 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const yOf = (v) => pad.top + ((maxVal - v) / (maxVal - minVal || 1)) * plotH;

    ctx.strokeStyle = cssVar('--grid');
    ctx.fillStyle = cssVar('--text-muted');
    ctx.font = `12px ${cssVar('--font')}`;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const val = maxVal - ((maxVal - minVal) * i) / 4;
      const y = yOf(val);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.fillText(`${val >= 0 ? '+' : ''}${val.toFixed(1)}%`, 0, y + 4);
    }

    seriesList.forEach((s) => {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      s.norm.forEach((v, idx) => {
        const x = pad.left + (idx / (s.norm.length - 1)) * plotW;
        if (idx === 0) ctx.moveTo(x, yOf(v));
        else ctx.lineTo(x, yOf(v));
      });
      ctx.stroke();
    });

    document.getElementById('comparisonLegend').innerHTML = seriesList
      .map(
        (s) => `<span class="legend-item"><span class="legend-dot" style="background:${s.color}"></span>${s.label} ${fmtChange(s.last)}</span>`
      )
      .join('');
  }

  // Neutral facts only: where the price sits in its 52-week range and versus its recent average.
  function stockFacts(stock) {
    const span = stock.high52 - stock.low52 || 1;
    const pos52 = Math.max(0, Math.min(100, ((stock.price - stock.low52) / span) * 100));
    const hist = stock.history || [];
    const ma = hist.length ? hist.reduce((a, b) => a + b, 0) / hist.length : stock.price;
    return { pos52, vsMa: ((stock.price - ma) / ma) * 100 };
  }

  function renderSearchedStock(stock) {
    state.currentSearchedStock = stock;
    const box = document.getElementById('stockDetailCard');
    box.hidden = false;
    const facts = stockFacts(stock);
    const live = stock.source === 'live';

    box.innerHTML = `<div class="stock-detail-grid">
      <div>
        <p class="stock-name">${esc(stock.name)} <span class="muted">${esc(stock.symbol)}</span></p>
        <p class="stock-price">${fmtCurrency(stock.price, stock.currency)} ${fmtChange(stock.changePercent)}</p>
        <p class="muted small">${esc(EXCHANGE_NAMES[stock.exchange] || stock.exchange || '')}${live ? '' : ' · <span class="stale-note">기준값 · 실시간 아님</span>'}</p>
        <div class="range-52w">
          <div class="range-bar"><span class="range-dot" style="left:${facts.pos52.toFixed(1)}%"></span></div>
          <div class="range-labels">
            <span>52주 최저 ${fmtCurrency(stock.low52, stock.currency)}</span>
            <span>52주 최고 ${fmtCurrency(stock.high52, stock.currency)}</span>
          </div>
        </div>
        <p class="muted small">52주 범위 중 ${facts.pos52.toFixed(0)}% 위치 · 최근 평균 대비 ${facts.vsMa >= 0 ? '+' : ''}${facts.vsMa.toFixed(2)}%</p>
      </div>
      <div>
        <div class="stock-spark">${sparkline(stock.history, stock.changePercent >= 0)}</div>
        <form class="add-holding-form" id="addHoldingForm">
          <label>수량<input type="number" step="any" min="0.0001" id="holdQtyInput" required /></label>
          <label>평균단가 (${esc(stock.currency)})<input type="number" step="any" min="0" id="holdAvgInput" value="${esc(stock.price)}" required /></label>
          <button type="submit" class="btn">내 종목에 추가</button>
        </form>
      </div>
    </div>`;

    document.getElementById('addHoldingForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const qty = parseFloat(document.getElementById('holdQtyInput').value);
      const avgPrice = parseFloat(document.getElementById('holdAvgInput').value);
      if (!qty || qty <= 0 || Number.isNaN(avgPrice)) return;
      const existing = state.holdings.find((h) => h.symbol === stock.symbol);
      if (existing) {
        const totalCost = existing.qty * existing.avgPrice + qty * avgPrice;
        existing.qty += qty;
        existing.avgPrice = totalCost / existing.qty;
      } else {
        state.holdings.push({ symbol: stock.symbol, name: stock.name, qty, avgPrice, currency: stock.currency });
      }
      saveHoldings();
      refreshHoldingsQuotes();
    });
  }

  let searchSeq = 0;
  async function searchStock(query) {
    if (!query || !query.trim()) return;
    const seq = ++searchSeq; // ignore responses from older, slower searches
    try {
      const res = await fetch(`/api/stock?q=${encodeURIComponent(query.trim())}&range=${state.range}`);
      const data = await res.json();
      if (seq !== searchSeq) return;
      if (res.ok && data.stock) renderSearchedStock(data.stock);
      else throw new Error(data.error || `HTTP ${res.status}`);
    } catch (err) {
      if (seq !== searchSeq) return;
      const box = document.getElementById('stockDetailCard');
      box.hidden = false;
      box.innerHTML = `<p class="muted">${esc(err.message)}</p>`;
    }
  }

  async function refreshHoldingsQuotes() {
    state.lastHoldingsRefresh = Date.now();
    const tbody = document.getElementById('holdingsBody');
    const summaryEl = document.getElementById('portfolioSummary');

    if (!state.holdings.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty">아직 추가한 종목이 없습니다. 위에서 종목을 조회한 뒤 "내 종목에 추가"를 눌러 보세요.</td></tr>`;
      summaryEl.innerHTML = '';
      return;
    }

    const quotesMap = {};
    try {
      const symbols = state.holdings.map((h) => h.symbol).join(',');
      const res = await fetch(`/api/batch?symbols=${encodeURIComponent(symbols)}`);
      const data = await res.json();
      (data.quotes || []).forEach((q) => {
        quotesMap[q.symbol] = q;
      });
    } catch (_) {}

    const usdkrw = state.markets.find((m) => m.key === 'usdkrw')?.price;
    let totalInvestedKrw = 0;
    let totalValueKrw = 0;

    tbody.innerHTML = state.holdings
      .map((h, idx) => {
        const q = quotesMap[h.symbol];
        const curPrice = q ? q.price : h.avgPrice;
        const pnl = (curPrice - h.avgPrice) * h.qty;
        const pnlPct = h.avgPrice ? ((curPrice - h.avgPrice) / h.avgPrice) * 100 : 0;
        const fx = h.currency === 'USD' ? usdkrw : 1;
        totalInvestedKrw += h.avgPrice * h.qty * fx;
        totalValueKrw += curPrice * h.qty * fx;
        const pnlDir = pnl > 0 ? 'up' : pnl < 0 ? 'down' : 'flat';
        const stale = q && q.source !== 'live';
        return `<tr class="${stale ? 'stale' : ''}">
          <td><strong>${esc(h.name)}</strong><br /><span class="muted small">${esc(h.symbol)}</span>${stale ? '<p class="stale-note">기준값 · 실시간 아님</p>' : ''}</td>
          <td class="num">${q ? fmtCurrency(curPrice, h.currency) : '<span class="muted">-</span>'}</td>
          <td class="num">${q ? fmtChange(q.changePercent) : '-'}</td>
          <td class="num">${h.qty.toLocaleString()}</td>
          <td class="num">${fmtCurrency(h.avgPrice, h.currency)}</td>
          <td class="num"><span class="chg ${pnlDir}">${pnl >= 0 ? '+' : ''}${fmtCurrency(pnl, h.currency)}</span><br />${fmtChange(pnlPct)}</td>
          <td><button class="btn btn-quiet btn-del" type="button" data-idx="${idx}" aria-label="${esc(h.name)} 삭제">삭제</button></td>
        </tr>`;
      })
      .join('');

    const totalPnlKrw = totalValueKrw - totalInvestedKrw;
    const totalPnlPct = totalInvestedKrw ? (totalPnlKrw / totalInvestedKrw) * 100 : 0;
    const hasUsd = state.holdings.some((h) => h.currency === 'USD');
    if (hasUsd && !usdkrw) {
      summaryEl.innerHTML = '<span class="muted">환율을 불러오는 중…</span>';
      return;
    }
    summaryEl.innerHTML = `
      <span>평가금 <strong>${Math.round(totalValueKrw).toLocaleString('ko-KR')}원</strong></span>
      <span>손익 <strong>${totalPnlKrw >= 0 ? '+' : ''}${Math.round(totalPnlKrw).toLocaleString('ko-KR')}원</strong> ${fmtChange(totalPnlPct)}</span>`;

    tbody.querySelectorAll('.btn-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.holdings.splice(Number(btn.dataset.idx), 1);
        saveHoldings();
        refreshHoldingsQuotes();
      });
    });
  }

  async function fetchLiveNews() {
    const container = document.getElementById('liveNewsFeed');
    try {
      const res = await fetch('/api/news');
      const items = (await res.json()).items || [];
      if (!items.length) {
        container.innerHTML = '<p class="muted">지금은 헤드라인을 불러올 수 없습니다.</p>';
        return;
      }
      container.innerHTML = items
        .slice(0, 5)
        .map((n) => {
          const t = new Date(n.publishedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          return `<a class="news-item" href="${esc(safeUrl(n.link))}" target="_blank" rel="noopener noreferrer">
            <span class="news-title">${esc(n.title)}</span>
            <span class="news-meta">${esc(n.publisher)} · ${esc(t)}</span>
          </a>`;
        })
        .join('');
    } catch (_) {
      container.innerHTML = '<p class="muted">지금은 헤드라인을 불러올 수 없습니다.</p>';
    }
  }

  function renderTodayPrinciple() {
    const p = ALL_PRINCIPLES[state.principleIdx];
    document.getElementById('todayQuote').textContent = `“${p.quote}”`;
    document.getElementById('todayGuru').textContent = p.guru;
    document.getElementById('todaySource').textContent = p.source;
    document.getElementById('todayNote').textContent = p.note;
    document.getElementById('principleCount').textContent = `${state.principleIdx + 1} / ${ALL_PRINCIPLES.length}`;
  }

  function renderPrinciples() {
    document.getElementById('guruGrid').innerHTML = DATA.gurus
      .map(
        (g) => `<article class="guru-card card">
          <header>
            <h3>${esc(g.name)} <span class="muted small">${esc(g.years)}</span></h3>
            <p class="guru-line">${esc(g.oneLine)}</p>
          </header>
          ${g.principles
            .map(
              (p) => `<div class="guru-principle">
                <blockquote>“${esc(p.quote)}”</blockquote>
                <p class="source">${esc(p.source)}</p>
                <p class="note">${esc(p.note)}</p>
              </div>`
            )
            .join('')}
        </article>`
      )
      .join('');

    const list = document.getElementById('investorChecklist');
    list.innerHTML = DATA.checklist
      .map((item) => `<label class="check-item"><input type="checkbox" /><span>${esc(item)}</span></label>`)
      .join('');
    const boxes = list.querySelectorAll('input');
    const result = document.getElementById('checklistResult');
    const update = () => {
      const n = Array.from(boxes).filter((b) => b.checked).length;
      result.textContent = n === boxes.length ? '모두 확인했습니다. 계획대로 움직이고 있어요.' : `${n} / ${boxes.length} 확인`;
    };
    boxes.forEach((b) => b.addEventListener('change', update));
    update();

    document.getElementById('mindsetRegimes').innerHTML = DATA.regimes
      .map(
        (r) => `<div class="card regime">
          <h3>${esc(r.title)}</h3>
          <ul>${r.rules.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </div>`
      )
      .join('');
  }

  function renderStories() {
    const stories = DATA.stories || [];
    const has = stories.length > 0;
    document.getElementById('stories').hidden = !has;
    document.getElementById('storiesNavLink').hidden = !has;
    if (!has) return;
    document.getElementById('storiesList').innerHTML = stories
      .map(
        (s) => `<article class="card story">
          <p class="muted small">${esc(s.date)}</p>
          <h3>${esc(s.title)}</h3>
          ${String(s.body || '')
            .split(/\n{2,}/)
            .map((para) => `<p>${esc(para)}</p>`)
            .join('')}
        </article>`
      )
      .join('');
  }

  function applyMarketPayload(data) {
    if (!data || !Array.isArray(data.markets) || !data.markets.length) return;
    const firstPayload = !state.markets.length;
    state.markets = data.markets;
    const statusEl = document.getElementById('connectionStatus');
    const live = data.mode === 'live';
    statusEl.classList.toggle('offline', !live);
    const allLive = data.markets.every((m) => m.source === 'live');
    document.getElementById('statusText').textContent = !live
      ? '시세 연결 끊김 · 기준값 표시'
      : pollTimer
        ? '1분마다 갱신'
        : allLive
          ? '실시간'
          : '일부 지표 지연';
    document.getElementById('lastUpdated').textContent = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });

    renderTicker(state.markets);
    renderMarketCards(state.markets);
    renderSentimentAndMacro(state.markets);
    renderComparisonChart(state.markets);
    // First payload brings the real USD/KRW rate; until then USD holdings can't be converted correctly.
    if (firstPayload || Date.now() - state.lastHoldingsRefresh >= HOLDINGS_REFRESH_MS) refreshHoldingsQuotes();
  }

  async function fetchMarketData() {
    try {
      const res = await fetch(`/api/market?range=${state.range}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      applyMarketPayload(await res.json());
    } catch (err) {
      if (!state.markets.length) {
        document.getElementById('connectionStatus').classList.add('offline');
        document.getElementById('statusText').textContent = '시세를 불러오지 못했습니다';
      }
    }
  }

  let pollTimer = null;
  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(fetchMarketData, POLL_MS);
  }

  function connectSSE() {
    if (!window.EventSource) {
      startPolling();
      return;
    }
    const es = new EventSource('/api/stream');
    // A refused stream (e.g. 429 on a shared IP) never reconnects, so fall back to polling.
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) startPolling();
    };
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'tick' && state.range === '1mo') applyMarketPayload(msg);
      } catch (_) {}
    };
  }

  function bindEvents() {
    document.getElementById('manualRefreshBtn').addEventListener('click', fetchMarketData);
    document.getElementById('refreshNewsBtn').addEventListener('click', fetchLiveNews);

    document.getElementById('nextPrincipleBtn').addEventListener('click', () => {
      state.principleIdx = (state.principleIdx + 1) % ALL_PRINCIPLES.length;
      renderTodayPrinciple();
    });

    const rangeButtons = document.querySelectorAll('#chartRangeGroup button');
    rangeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        rangeButtons.forEach((b) => {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        state.range = btn.dataset.range;
        fetchMarketData();
        if (state.currentSearchedStock) searchStock(state.currentSearchedStock.symbol);
      });
    });

    document.getElementById('stockSearchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      searchStock(document.getElementById('stockQueryInput').value);
    });

    document.querySelectorAll('.chips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.getElementById('stockQueryInput').value = chip.dataset.query;
        searchStock(chip.dataset.query);
      });
    });

    const rerenderChart = () => {
      if (state.markets.length) renderComparisonChart(state.markets);
    };
    window.addEventListener('resize', rerenderChart);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rerenderChart);
  }

  updateMarketSessionBadges();
  setInterval(updateMarketSessionBadges, 60000);
  renderTodayPrinciple();
  renderPrinciples();
  renderStories();
  refreshHoldingsQuotes();
  bindEvents();
  fetchMarketData();
  fetchLiveNews();
  connectSSE();
})();
