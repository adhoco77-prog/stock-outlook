// Compares what the running site serves with the original sources.
// Usage: node scripts/check-prices.js [http://localhost:3456]   (exit code 1 on any mismatch)
const BASE = process.argv[2] || `http://localhost:${process.env.PORT || 3456}`;
const UA = { 'User-Agent': 'Mozilla/5.0' };
const num = (v) => Number(String(v).replace(/,/g, ''));

async function json(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function naver(kind, code) {
  if (kind === 'fx') {
    const e = (await json(`https://api.stock.naver.com/marketindex/exchange/${code}`)).exchangeInfo;
    return { price: num(e.closePrice), pct: num(e.fluctuationsRatio) };
  }
  const j = await json(`https://m.stock.naver.com/api/${kind}/${code}/basic`);
  return { price: num(j.closePrice), pct: num(j.fluctuationsRatio) };
}

async function yahoo(symbol) {
  const m = (await json(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`)).chart.result[0].meta;
  return { price: m.regularMarketPrice, pct: m.regularMarketChangePercent };
}

(async () => {
  const market = await json(`${BASE}/api/market?range=1mo`);
  const site = Object.fromEntries(market.markets.map((m) => [m.key, m]));
  const rows = [
    ['KOSPI', site.kospi, () => naver('index', 'KOSPI')],
    ['KOSDAQ', site.kosdaq, () => naver('index', 'KOSDAQ')],
    ['USD/KRW', site.usdkrw, () => naver('fx', 'FX_USDKRW')],
    ['S&P 500', site.sp500, () => yahoo('^GSPC')],
    ['NASDAQ', site.nasdaq, () => yahoo('^IXIC')],
    ['SOX', site.sox, () => yahoo('^SOX')],
    ['VIX', site.vix, () => yahoo('^VIX')],
  ];
  for (const [q, code] of [['삼성전자', '005930'], ['SK하이닉스', '000660'], ['현대차', '005380']]) {
    const { stock } = await json(`${BASE}/api/stock?q=${encodeURIComponent(q)}`);
    rows.push([q, stock, () => naver('stock', code)]);
  }
  rows.push(['NVDA', (await json(`${BASE}/api/stock?q=NVDA`)).stock, () => yahoo('NVDA')]);

  let bad = 0;
  for (const [label, s, ref] of rows) {
    const r = await ref();
    // Live quotes can move between the two requests; allow 0.05% on price and 0.02%p on change.
    const ok = Math.abs(s.price - r.price) <= Math.abs(r.price) * 0.0005 && Math.abs(s.changePercent - r.pct) <= 0.02;
    if (!ok) bad++;
    console.log(`${ok ? 'OK  ' : 'DIFF'} ${label.padEnd(10)} site ${s.price} (${s.changePercent}%)  source ${r.price} (${Number(r.pct).toFixed(2)}%)`);
  }
  console.log(bad ? `\n${bad} mismatch(es)` : '\nAll numbers match their sources.');
  process.exit(bad ? 1 : 0);
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
