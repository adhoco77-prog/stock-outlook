const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = Number(process.env.PORT) || 3456;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const STOCK_ALIASES = {
  '삼성전자': '005930.KS',
  '삼전': '005930.KS',
  'sk하이닉스': '000660.KS',
  '하이닉스': '000660.KS',
  'lg에너지솔루션': '373220.KS',
  '현대차': '005380.KS',
  '기아': '000270.KS',
  '네이버': '035420.KS',
  'naver': '035420.KS',
  '카카오': '035720.KS',
  '셀트리온': '068270.KS',
  '삼성바이오로직스': '207940.KS',
  '포스코홀딩스': '005490.KS',
  'kb금융': '105560.KS',
  '신한지주': '055550.KS',
  '한화에어로스페이스': '012450.KS',
  '두산에너빌리티': '034020.KS',
  '에코프로비엠': '247540.KQ',
  '알테오젠': '196170.KQ',
  '애플': 'AAPL',
  '엔비디아': 'NVDA',
  '테슬라': 'TSLA',
  '마이크로소프트': 'MSFT',
  '마소': 'MSFT',
  '구글': 'GOOGL',
  '알파벳': 'GOOGL',
  '아마존': 'AMZN',
  '메타': 'META',
  '브로드컴': 'AVGO',
  '티에스엠씨': 'TSM',
  'tsmc': 'TSM',
  '팔란티어': 'PLTR',
  '아이온큐': 'IONQ',
  'amd': 'AMD',
  '넷플릭스': 'NFLX',
  '일라이릴리': 'LLY',
  '버크셔해서웨이': 'BRK-B',
  'spy': 'SPY',
  'qqq': 'QQQ',
  'schd': 'SCHD',
  'tlt': 'TLT',
};

const MARKET_SYMBOLS = [
  { key: 'kospi', symbol: '^KS11', name: 'KOSPI', market: 'KR', currency: 'KRW' },
  { key: 'kosdaq', symbol: '^KQ11', name: 'KOSDAQ', market: 'KR', currency: 'KRW' },
  { key: 'sp500', symbol: '^GSPC', name: 'S&P 500', market: 'US', currency: 'USD' },
  { key: 'nasdaq', symbol: '^IXIC', name: 'NASDAQ', market: 'US', currency: 'USD' },
  { key: 'dow', symbol: '^DJI', name: 'DOW JONES', market: 'US', currency: 'USD' },
  { key: 'sox', symbol: '^SOX', name: '필라델피아 반도체', market: 'US', currency: 'USD' },
  { key: 'vix', symbol: '^VIX', name: 'VIX 공포지수', market: 'MACRO', currency: 'PTS' },
  { key: 'usdkrw', symbol: 'KRW=X', name: 'USD/KRW 환율', market: 'FX', currency: 'KRW' },
  { key: 'us10y', symbol: '^TNX', name: '미국채 10년물', market: 'BOND', currency: '%' },
  { key: 'wti', symbol: 'CL=F', name: 'WTI 원유', market: 'COMMODITY', currency: 'USD' },
  { key: 'gold', symbol: 'GC=F', name: '국제 금', market: 'COMMODITY', currency: 'USD' },
  { key: 'btc', symbol: 'BTC-USD', name: '비트코인', market: 'CRYPTO', currency: 'USD' },
];

const FALLBACK_QUOTES = {
  '^KS11': { price: 2485.62, prevClose: 2468.15, high52: 2896.43, low52: 2360.18, name: 'KOSPI' },
  '^KQ11': { price: 712.45, prevClose: 705.90, high52: 912.60, low52: 675.30, name: 'KOSDAQ' },
  '^GSPC': { price: 6042.18, prevClose: 6018.40, high52: 6099.97, low52: 4682.11, name: 'S&P 500' },
  '^IXIC': { price: 19685.40, prevClose: 19540.12, high52: 19880.25, low52: 14477.57, name: 'NASDAQ' },
  '^DJI': { price: 44280.15, prevClose: 44195.80, high52: 45073.63, low52: 36010.85, name: 'DOW JONES' },
  '^SOX': { price: 5012.30, prevClose: 4965.80, high52: 5931.83, low52: 3820.15, name: 'PHLX Semiconductor' },
  '^VIX': { price: 14.82, prevClose: 15.35, high52: 65.73, low52: 10.62, name: 'CBOE Volatility Index' },
  'KRW=X': { price: 1428.50, prevClose: 1424.10, high52: 1445.00, low52: 1302.50, name: 'USD/KRW' },
  '^TNX': { price: 4.24, prevClose: 4.28, high52: 4.74, low52: 3.60, name: 'Treasury Yield 10 Years' },
  'CL=F': { price: 69.85, prevClose: 69.10, high52: 87.67, low52: 65.27, name: 'Crude Oil WTI' },
  'GC=F': { price: 2684.30, prevClose: 2669.80, high52: 2801.80, low52: 1987.20, name: 'Gold' },
  'BTC-USD': { price: 97420.00, prevClose: 96150.00, high52: 103900.00, low52: 38505.00, name: 'Bitcoin USD' },
  '005930.KS': { price: 56400, prevClose: 55800, high52: 88800, low52: 49900, name: '삼성전자 (Samsung Electronics)', currency: 'KRW' },
  '000660.KS': { price: 174500, prevClose: 171200, high52: 248500, low52: 128500, name: 'SK하이닉스', currency: 'KRW' },
  '005380.KS': { price: 214000, prevClose: 211500, high52: 299500, low52: 179000, name: '현대차', currency: 'KRW' },
  '035420.KS': { price: 204500, prevClose: 201000, high52: 235000, low52: 151100, name: 'NAVER', currency: 'KRW' },
  '035720.KS': { price: 42850, prevClose: 42200, high52: 61900, low52: 32550, name: '카카오', currency: 'KRW' },
  'AAPL': { price: 246.75, prevClose: 244.10, high52: 247.24, low52: 164.08, name: 'Apple Inc.', currency: 'USD' },
  'NVDA': { price: 138.60, prevClose: 136.25, high52: 152.89, low52: 47.32, name: 'NVIDIA Corporation', currency: 'USD' },
  'TSLA': { price: 389.22, prevClose: 381.50, high52: 400.00, low52: 138.80, name: 'Tesla, Inc.', currency: 'USD' },
  'MSFT': { price: 446.02, prevClose: 443.57, high52: 468.35, low52: 366.50, name: 'Microsoft Corporation', currency: 'USD' },
  'GOOGL': { price: 177.35, prevClose: 175.80, high52: 191.75, low52: 130.67, name: 'Alphabet Inc.', currency: 'USD' },
  'AMZN': { price: 226.10, prevClose: 223.40, high52: 230.08, low52: 144.05, name: 'Amazon.com, Inc.', currency: 'USD' },
  'SPY': { price: 603.85, prevClose: 601.20, high52: 609.07, low52: 466.40, name: 'SPDR S&P 500 ETF Trust', currency: 'USD' },
  'QQQ': { price: 522.40, prevClose: 518.90, high52: 526.80, low52: 392.10, name: 'Invesco QQQ Trust', currency: 'USD' },
  'SCHD': { price: 28.45, prevClose: 28.32, high52: 29.72, low52: 24.15, name: 'Schwab US Dividend Equity ETF', currency: 'USD' },
};

const cache = new Map();
const CACHE_TTL_MS = 12000;
// When Yahoo fails for a symbol, skip re-fetching it for a while instead of
// paying the full network timeout on every request / SSE tick.
const FAIL_TTL_MS = 60000;
const failCache = new Map();
const inflight = new Map();
const sseClients = new Set();

// Collapse concurrent identical requests into a single upstream call.
function dedupe(key, fn) {
  if (inflight.has(key)) return inflight.get(key);
  const p = Promise.resolve()
    .then(fn)
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

function fetchJson(targetUrl, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      targetUrl,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
        },
        timeout: timeoutMs,
      },
      (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
  });
}

function generateSeries(basePrice, prevClose, points = 30, seedStr = 'x') {
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) % 9973;
  const series = [];
  let val = prevClose * (0.975 + ((seed % 40) / 1000));
  const step = (basePrice - val) / points;
  for (let i = 0; i < points; i++) {
    const wave = Math.sin((i + seed) * 0.7) * basePrice * 0.006 + Math.cos((i + seed) * 1.3) * basePrice * 0.003;
    val += step;
    series.push(Number((i === points - 1 ? basePrice : val + wave).toFixed(2)));
  }
  return series;
}

const VALID_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y']);
function normalizeRange(range) {
  return VALID_RANGES.has(range) ? range : '1mo';
}
function intervalForRange(range) {
  return range === '1d' ? '15m' : range === '5d' ? '1h' : '1d';
}

function fetchYahooChart(symbol, range = '1mo', interval = '1d') {
  const cacheKey = `chart:${symbol}:${range}:${interval}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return Promise.resolve(cached.data);
  }
  return dedupe(cacheKey, () => fetchYahooChartUncached(symbol, range, interval, cacheKey));
}

// Previous trading day's close, for the daily change %.
// Yahoo often omits previousClose (e.g. ^KS11), and today's daily bar can be null, so
// "second-to-last close" would silently pick two days ago. Its own change % is reliable.
// chartPreviousClose is the close before the requested range start, so it is only valid for range=1d.
function pickPrevClose(meta, closes, interval, range, price) {
  const explicit = meta.regularMarketPreviousClose ?? meta.previousClose;
  if (typeof explicit === 'number' && !Number.isNaN(explicit)) return explicit;
  const pct = meta.regularMarketChangePercent;
  if (typeof pct === 'number' && Number.isFinite(pct) && pct > -100) return price / (1 + pct / 100);
  if (interval === '1d' && closes.length >= 2) return closes[closes.length - 2];
  if (range === '1d' && typeof meta.chartPreviousClose === 'number') return meta.chartPreviousClose;
  return price;
}

// Today's daily bar can arrive with a null close while meta already has the price; end the series on it.
function withTodayClose(result, closes, price, interval) {
  const raw = result.indicators?.quote?.[0]?.close || [];
  return interval === '1d' && raw.length && raw[raw.length - 1] == null ? [...closes, price] : closes;
}

async function fetchYahooChartUncached(symbol, range, interval, cacheKey) {
  try {
    const failedAt = failCache.get(symbol);
    if (failedAt && Date.now() - failedAt < FAIL_TTL_MS) throw new Error('Recently failed');

    const endpoint = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?range=${range}&interval=${interval}`;
    const json = await fetchJson(endpoint);
    const result = json?.chart?.result?.[0];
    if (!result || !result.meta) throw new Error('Invalid Yahoo response');

    const meta = result.meta;
    const closes = (result.indicators?.quote?.[0]?.close || []).filter((v) => typeof v === 'number' && !Number.isNaN(v));
    const timestamps = result.timestamp || [];
    const price = meta.regularMarketPrice ?? closes[closes.length - 1];
    if (typeof price !== 'number' || Number.isNaN(price)) throw new Error('No price in Yahoo response');
    const prevClose = pickPrevClose(meta, closes, interval, range, price);
    const change = price - prevClose;
    const changePercent = prevClose ? (change / prevClose) * 100 : 0;

    const payload = {
      symbol: meta.symbol || symbol,
      name: meta.shortName || meta.longName || symbol,
      currency: meta.currency || (symbol.endsWith('.KS') || symbol.endsWith('.KQ') ? 'KRW' : 'USD'),
      price: Number(price.toFixed(2)),
      prevClose: Number(prevClose.toFixed(2)),
      change: Number(change.toFixed(2)),
      changePercent: Number(changePercent.toFixed(2)),
      high52: meta.fiftyTwoWeekHigh ? Number(meta.fiftyTwoWeekHigh.toFixed(2)) : Number((price * 1.15).toFixed(2)),
      low52: meta.fiftyTwoWeekLow ? Number(meta.fiftyTwoWeekLow.toFixed(2)) : Number((price * 0.82).toFixed(2)),
      volume: meta.regularMarketVolume || 0,
      exchange: meta.exchangeName || '',
      history: withTodayClose(result, closes, price, interval).slice(-30).map((v) => Number(v.toFixed(2))),
      timestamps: timestamps.slice(-30),
      source: 'live',
      updatedAt: new Date().toISOString(),
    };
    cache.set(cacheKey, { ts: Date.now(), data: payload });
    failCache.delete(symbol);
    return payload;
  } catch (err) {
    if (err.message !== 'Recently failed') failCache.set(symbol, Date.now());
    const fb = FALLBACK_QUOTES[symbol];
    const basePrice = fb ? fb.price : 100 + (symbol.charCodeAt(0) % 150);
    const price = basePrice; // fixed reference value: a stale number must not look like it is moving
    const prevClose = fb ? fb.prevClose : Number((basePrice * 0.992).toFixed(2));
    const change = price - prevClose;
    const changePercent = prevClose ? (change / prevClose) * 100 : 0;
    const currency =
      fb?.currency || (symbol.endsWith('.KS') || symbol.endsWith('.KQ') ? 'KRW' : 'USD');

    return {
      symbol,
      name: fb?.name || symbol,
      currency,
      price,
      prevClose,
      change: Number(change.toFixed(2)),
      changePercent: Number(changePercent.toFixed(2)),
      high52: fb?.high52 || Number((price * 1.18).toFixed(2)),
      low52: fb?.low52 || Number((price * 0.78).toFixed(2)),
      volume: Math.floor(1500000 + Math.random() * 8000000),
      exchange: symbol.endsWith('.KS') ? 'KRX' : symbol.endsWith('.KQ') ? 'KOSDAQ' : 'NASDAQ/NYSE',
      history: generateSeries(price, prevClose, 30, symbol),
      timestamps: [],
      source: 'simulated',
      updatedAt: new Date().toISOString(),
    };
  }
}

// ---------- Naver (Korean prices) ----------
// Korean investors check numbers against Naver; Yahoo's KRX quotes can differ (e.g. stale intraday lows),
// so Korean indices, stocks and USD/KRW (Hana Bank posted rate) come from Naver, with Yahoo as fallback.
const NAVER_URLS = {
  index: (code) => `https://m.stock.naver.com/api/index/${code}/basic`,
  stock: (code) => `https://m.stock.naver.com/api/stock/${code}/basic`,
  fx: (code) => `https://api.stock.naver.com/marketindex/exchange/${code}`,
};
const NAVER_MARKET_CODES = { kospi: ['index', 'KOSPI'], kosdaq: ['index', 'KOSDAQ'], usdkrw: ['fx', 'FX_USDKRW'] };

function naverNum(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null;
}

function parseNaver(json) {
  const price = naverNum(json?.closePrice);
  const changePercent = naverNum(json?.fluctuationsRatio);
  const change = naverNum(json?.compareToPreviousClosePrice ?? json?.fluctuations);
  if (price === null || changePercent === null || change === null) return null;
  return { name: json.stockName || json.name, price, change, changePercent };
}

function applyNaverQuote(quote, naver) {
  if (!naver) return quote;
  const wasLive = quote.source === 'live';
  const history = wasLive ? [...(quote.history || []).slice(0, -1), naver.price] : [];
  return {
    ...quote,
    name: naver.name || quote.name,
    price: naver.price,
    change: naver.change,
    changePercent: naver.changePercent,
    prevClose: Number((naver.price - naver.change).toFixed(2)),
    history,
    source: 'live',
    provider: 'naver',
  };
}

function krxCode(symbol) {
  const m = /^(\d{6})\.(KS|KQ)$/.exec(symbol || '');
  return m ? m[1] : null;
}

// Returns parsed Naver quote or null; failures are cached briefly so a Naver outage doesn't add latency to every call.
function fetchNaverQuote(kind, code) {
  const cacheKey = `naver:${kind}:${code}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < (cached.data ? CACHE_TTL_MS : FAIL_TTL_MS)) return Promise.resolve(cached.data);
  return dedupe(cacheKey, async () => {
    let data = null;
    try {
      const json = await fetchJson(NAVER_URLS[kind](code), 3500);
      data = parseNaver(kind === 'fx' ? json?.exchangeInfo : json);
    } catch (_) {}
    cache.set(cacheKey, { ts: Date.now(), data });
    return data;
  });
}

async function fetchNaver52w(code) {
  try {
    const json = await fetchJson(`https://m.stock.naver.com/api/stock/${code}/integration`, 3500);
    const info = Object.fromEntries((json?.totalInfos || []).map((x) => [x.code, naverNum(x.value)]));
    if (info.highPriceOf52Weeks && info.lowPriceOf52Weeks) return { high52: info.highPriceOf52Weeks, low52: info.lowPriceOf52Weeks };
  } catch (_) {}
  return null;
}

async function withNaver(quote) {
  const code = krxCode(quote.symbol);
  return code ? applyNaverQuote(quote, await fetchNaverQuote('stock', code)) : quote;
}

async function getMarketSnapshot(range = '1mo') {
  const interval = intervalForRange(range);
  const results = await Promise.all(
    MARKET_SYMBOLS.map(async (item) => {
      const naverRef = NAVER_MARKET_CODES[item.key];
      const [yahoo, naver] = await Promise.all([
        fetchYahooChart(item.symbol, range, interval),
        naverRef ? fetchNaverQuote(...naverRef) : null,
      ]);
      const quote = applyNaverQuote(yahoo, naver);
      return {
        ...item,
        ...quote,
        displayName: item.name,
      };
    })
  );
  const liveCount = results.filter((r) => r.source === 'live').length;
  return {
    mode: liveCount > 0 ? 'live' : 'simulated',
    liveCount,
    totalCount: results.length,
    updatedAt: new Date().toISOString(),
    markets: results,
  };
}

// Naver main news: Korean headlines. datetime is "YYYYMMDDHHmmss" in KST.
function parseNaverNews(list) {
  return (Array.isArray(list) ? list : [])
    .map((n) => {
      const title = String(n.titleFull || n.title || '').trim();
      const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(n.datetime || ''));
      if (!title || !m || !/^\d{3}$/.test(n.officeId) || !/^\d{10}$/.test(n.articleId)) return null;
      return {
        title,
        publisher: String(n.officeName || ''),
        link: `https://n.news.naver.com/mnews/article/${n.officeId}/${n.articleId}`,
        publishedAt: new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+09:00`).toISOString(),
      };
    })
    .filter(Boolean);
}

async function fetchLiveNews() {
  const cacheKey = 'news:naver';
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 5 * 60000) return cached.data;
  try {
    const json = await fetchJson('https://m.stock.naver.com/front-api/news/category?category=mainnews&pageSize=8&page=1', 4000);
    const items = parseNaverNews(json?.result);
    if (items.length) {
      const data = { source: 'live', items };
      cache.set(cacheKey, { ts: Date.now(), data });
      return data;
    }
  } catch (_) {}
  // No invented headlines: the client shows an empty state instead.
  return { source: 'none', items: [] };
}

// Korean display names learned from lookups (symbol -> 한글 종목명).
const krNames = new Map();

async function resolveTicker(query) {
  const raw = (query || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  if (STOCK_ALIASES[lower]) return STOCK_ALIASES[lower];
  const aliasKey = lower.replace(/\s+/g, '');
  if (STOCK_ALIASES[aliasKey]) return STOCK_ALIASES[aliasKey];

  const cacheKey = `resolve:${lower}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached.data;

  const isKrCode = /^\d{6}$/.test(raw);
  const isTicker = /^[A-Za-z0-9.\-^=]{1,12}$/.test(raw);
  // Plain tickers (AAPL, 005930.KS) are used as-is; 6-digit KRX codes need a lookup
  // because they can be on KOSPI (.KS) or KOSDAQ (.KQ).
  if (isTicker && !isKrCode) return raw.toUpperCase();

  let resolved = isKrCode ? `${raw}.KS` : raw.toUpperCase();

  // Yahoo search rejects Hangul queries, so look Korean names up via Naver's stock autocomplete.
  if (/[가-힣]/.test(raw)) {
    try {
      const json = await fetchJson(
        `https://ac.stock.naver.com/ac?q=${encodeURIComponent(raw)}&target=stock`,
        3500
      );
      const items = (json?.items || []).filter(
        (it) => it.nationCode === 'KOR' && /^\d{6}$/.test(it.code) && (it.typeCode === 'KOSPI' || it.typeCode === 'KOSDAQ')
      );
      const pick = items.find((it) => it.name.replace(/\s+/g, '') === aliasKey) || items[0];
      if (pick) {
        resolved = `${pick.code}.${pick.typeCode === 'KOSDAQ' ? 'KQ' : 'KS'}`;
        krNames.set(resolved, pick.name);
        cache.set(cacheKey, { ts: Date.now(), data: resolved });
        return resolved;
      }
    } catch (_) {}
    return null;
  }

  try {
    const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(raw)}&quotesCount=5&newsCount=0`;
    const json = await fetchJson(searchUrl, 3500);
    const quotes = json?.quotes || [];
    const pick = isKrCode
      ? quotes.find((qt) => qt.symbol === `${raw}.KS` || qt.symbol === `${raw}.KQ`)
      : quotes.find((qt) => qt.symbol);
    if (pick?.symbol) {
      resolved = pick.symbol;
      cache.set(cacheKey, { ts: Date.now(), data: resolved });
    }
  } catch (_) {}
  return resolved;
}

function sseBroadcast(chunk) {
  for (const client of sseClients) {
    try {
      client.write(chunk);
    } catch (_) {
      sseClients.delete(client);
    }
  }
}

// Broadcast SSE updates every 6 seconds for genuinely live ticking UI
let tickRunning = false;
const tickTimer = setInterval(async () => {
  if (sseClients.size === 0 || tickRunning) return;
  tickRunning = true;
  try {
    const snapshot = await getMarketSnapshot('1mo');
    sseBroadcast(`data: ${JSON.stringify({ type: 'tick', ...snapshot })}\n\n`);
  } catch (_) {
  } finally {
    tickRunning = false;
  }
}, 6000);

// Comment heartbeat keeps proxies / idle connections from dropping the stream.
const heartbeatTimer = setInterval(() => sseBroadcast(': ping\n\n'), 25000);
heartbeatTimer.unref();

// Periodically drop expired cache entries so memory doesn't grow with every searched symbol.
const cacheSweepTimer = setInterval(() => {
  const now = Date.now();
  for (const [k, v] of cache) {
    if (now - v.ts > 10 * 60000) cache.delete(k);
  }
  for (const [k, ts] of failCache) {
    if (now - ts > FAIL_TTL_MS) failCache.delete(k);
  }
  for (const [ip, w] of rateWindows) {
    if (now - w.start >= 60000) rateWindows.delete(ip);
  }
}, 60000);

const RATE_LIMIT_PER_MIN = 60;
const SSE_MAX_PER_IP = 10; // shared IPs (mobile carriers, offices) are common in Korea
const RATE_TABLE_MAX = 50000;
const SSE_MAX_TOTAL = 200;
const rateWindows = new Map(); // ip -> { start, count }
const sseByIp = new Map(); // ip -> open stream count

// TRUST_PROXY = number of proxies in front of us. Each appends to X-Forwarded-For, so the real
// client is that many entries from the end; anything earlier was sent by the client and can be faked.
function clientIp(req) {
  const hops = Number(process.env.TRUST_PROXY) || 0;
  if (hops > 0) {
    const chain = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const ip = chain[chain.length - hops];
    if (ip) return ip;
  }
  return req.socket?.remoteAddress || 'unknown';
}

// Fixed one-minute window per IP.
function rateLimited(ip, now = Date.now()) {
  const w = rateWindows.get(ip);
  if (!w || now - w.start >= 60000) {
    if (rateWindows.size >= RATE_TABLE_MAX) rateWindows.clear(); // bound memory under an IP flood
    rateWindows.set(ip, { start: now, count: 1 });
    return false;
  }
  w.count += 1;
  return w.count > RATE_LIMIT_PER_MIN;
}

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function sendJson(res, status, obj) {
  if (res.headersSent) {
    res.end();
    return;
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

async function handleApi(req, res, parsedUrl) {
  if (parsedUrl.pathname === '/api/stream') {
    const ip = clientIp(req);
    const mine = sseByIp.get(ip) || 0;
    if (mine >= SSE_MAX_PER_IP || sseClients.size >= SSE_MAX_TOTAL) {
      sendJson(res, 429, { error: TOO_MANY });
      return true;
    }
    sseByIp.set(ip, mine + 1);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    res.write('retry: 5000\n');
    res.write(`data: ${JSON.stringify({ type: 'connected', ts: new Date().toISOString() })}\n\n`);
    sseClients.add(res);
    let dropped = false;
    const drop = () => {
      if (dropped) return;
      dropped = true;
      sseClients.delete(res);
      const n = (sseByIp.get(ip) || 1) - 1;
      if (n > 0) sseByIp.set(ip, n);
      else sseByIp.delete(ip);
    };
    req.on('close', drop);
    res.on('error', drop);
    return true;
  }

  const q = parsedUrl.searchParams;

  if (parsedUrl.pathname === '/api/market') {
    const snapshot = await getMarketSnapshot(normalizeRange(q.get('range')));
    sendJson(res, 200, snapshot);
    return true;
  }

  if (parsedUrl.pathname === '/api/news') {
    sendJson(res, 200, await fetchLiveNews());
    return true;
  }

  if (parsedUrl.pathname === '/api/stock') {
    const query = (q.get('q') || '').slice(0, 60);
    const range = normalizeRange(q.get('range'));
    if (!query.trim()) {
      sendJson(res, 400, { error: '종목명 또는 티커를 입력해주세요.' });
      return true;
    }
    const resolved = await resolveTicker(query);
    if (!resolved) {
      sendJson(res, 404, { error: `'${query}' 종목을 찾을 수 없습니다.` });
      return true;
    }
    const code = krxCode(resolved);
    const [yahoo, w52] = await Promise.all([
      fetchYahooChart(resolved, range, intervalForRange(range)),
      code ? fetchNaver52w(code) : null,
    ]);
    const quote = { ...(await withNaver(yahoo)), ...(w52 || {}) };
    // Don't present an invented price for a symbol we have no data for at all.
    if (quote.source !== 'live' && !FALLBACK_QUOTES[resolved]) {
      sendJson(res, 404, { error: `'${query}' 시세를 가져올 수 없습니다. 종목명/티커를 확인해주세요.` });
      return true;
    }
    const stock = krNames.has(resolved) && quote.provider !== 'naver' ? { ...quote, name: krNames.get(resolved) } : quote;
    sendJson(res, 200, { query, resolvedSymbol: resolved, stock });
    return true;
  }

  if (parsedUrl.pathname === '/api/batch') {
    const symbols = [
      ...new Set(
        (q.get('symbols') || '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^[A-Za-z0-9.\-^=]{1,15}$/.test(s))
      ),
    ].slice(0, 20);
    // Omit symbols with no real or fallback data; the client then shows the holding at its avg price.
    const quotes = (await Promise.all(symbols.map(async (s) => withNaver(await fetchYahooChart(s, '1mo', '1d'))))).filter(
      (qt) => qt.source === 'live' || FALLBACK_QUOTES[qt.symbol]
    );
    sendJson(res, 200, { updatedAt: new Date().toISOString(), quotes });
    return true;
  }

  return false;
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (_) {
    res.statusCode = 400;
    res.end('Bad Request');
    return;
  }
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, rel);
  // Require the resolved path to be strictly inside PUBLIC_DIR (blocks ../ traversal and sibling dirs like "public-x").
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end(req.method === 'HEAD' ? undefined : content);
  });
}

let ipDebugLeft = 10;
const TOO_MANY = '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.';

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  let parsedUrl;
  try {
    parsedUrl = new URL(req.url, 'http://localhost');
  } catch (_) {
    res.statusCode = 400;
    res.end('Bad Request');
    return;
  }

  if (!parsedUrl.pathname.startsWith('/api/')) {
    serveStatic(req, res, parsedUrl.pathname);
    return;
  }

  // TEMP diagnostic (remove after checking Render's proxy headers): log IP headers of the first 10 API calls.
  if (ipDebugLeft > 0) {
    ipDebugLeft -= 1;
    const h = req.headers;
    console.log('[ip-debug]', JSON.stringify({ xff: h['x-forwarded-for'], cf: h['cf-connecting-ip'], tci: h['true-client-ip'], xri: h['x-real-ip'], remote: req.socket?.remoteAddress, picked: clientIp(req) }));
  }
  if (rateLimited(clientIp(req))) {
    res.setHeader('Retry-After', '60');
    sendJson(res, 429, { error: TOO_MANY });
    return;
  }

  try {
    const handled = await handleApi(req, res, parsedUrl);
    if (!handled) sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error(`[${req.method} ${parsedUrl.pathname}]`, err);
    sendJson(res, 500, { error: '서버 내부 오류가 발생했습니다.' });
  }
});

// Timers must not keep a test process alive; the listening server does that in production.
for (const t of [tickTimer, cacheSweepTimer]) t.unref();

module.exports = { clientIp, rateLimited, pickPrevClose, parseNaver, applyNaverQuote, parseNaverNews, server };

if (require.main === module) {
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n포트 ${PORT}가 이미 사용 중입니다. 다른 포트로 실행하세요:`);
      console.error(`  PowerShell:  $env:PORT=4000; npm start`);
      console.error(`  bash:        PORT=4000 npm start\n`);
    } else {
      console.error('Server error:', err);
    }
    process.exit(1);
  });

  function shutdown() {
    clearInterval(tickTimer);
    clearInterval(heartbeatTimer);
    clearInterval(cacheSweepTimer);
    for (const client of sseClients) client.end();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.listen(PORT, HOST, () => {
    console.log(`Stock Outlook Dashboard listening on:`);
    console.log(`  - Local:   http://localhost:${PORT}`);
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          console.log(`  - Network: http://${net.address}:${PORT}`);
        }
      }
    }
  });
}
