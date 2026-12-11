const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { clientIp, rateLimited, server } = require('../server.js');

function request(port, method, path) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path }, (res) => {
      res.resume();
      res.on('end', () => resolve(res));
    });
    req.on('error', reject);
    req.end();
  });
}

test('rateLimited allows 60 requests per minute per IP, then blocks until the window resets', () => {
  const t = 1_000_000;
  for (let i = 0; i < 60; i++) assert.strictEqual(rateLimited('1.1.1.1', t), false);
  assert.strictEqual(rateLimited('1.1.1.1', t), true);
  assert.strictEqual(rateLimited('2.2.2.2', t), false);
  assert.strictEqual(rateLimited('1.1.1.1', t + 60_001), false);
});

test('clientIp takes the proxy-appended X-Forwarded-For entry, so a client-sent value cannot spoof it', () => {
  const req = { headers: { 'x-forwarded-for': '6.6.6.6, 9.9.9.9' }, socket: { remoteAddress: '10.0.0.1' } };
  process.env.TRUST_PROXY = '1';
  assert.strictEqual(clientIp(req), '9.9.9.9');
  process.env.TRUST_PROXY = '2';
  assert.strictEqual(clientIp(req), '6.6.6.6');
  delete process.env.TRUST_PROXY;
  assert.strictEqual(clientIp(req), '10.0.0.1');
});

test('responses carry security headers, no open CORS, and the AI chat endpoint is gone', async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const page = await request(port, 'GET', '/');
    assert.match(page.headers['content-security-policy'], /script-src 'self'/);
    assert.strictEqual(page.headers['x-content-type-options'], 'nosniff');
    assert.strictEqual(page.headers['x-frame-options'], 'DENY');

    const nope = await request(port, 'GET', '/api/nope');
    assert.strictEqual(nope.statusCode, 404);
    assert.strictEqual(nope.headers['access-control-allow-origin'], undefined);
    assert.strictEqual(nope.headers['x-frame-options'], 'DENY');

    const chat = await request(port, 'POST', '/api/ai-chat');
    assert.strictEqual(chat.statusCode, 404);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('pickPrevClose uses Yahoo change percent when previousClose is missing (KOSPI 2026-12-11: 5,064.32, -5.36%)', () => {
  const { pickPrevClose } = require('../server.js');
  const meta = { regularMarketPrice: 5064.32, regularMarketChangePercent: -5.359, chartPreviousClose: 5241.55 };
  // Today's daily bar is null and gets filtered out, so the last two closes are Dec 9 and Dec 10.
  const closes = [5223.94, 5328.41, 5260.88, 5351.09];
  const prev = pickPrevClose(meta, closes, '1d', '1mo', 5064.32);
  assert.ok(Math.abs(prev - 5351.09) < 0.5, `prevClose ${prev}`);
  assert.strictEqual(Number((((5064.32 - prev) / prev) * 100).toFixed(2)), -5.36);
});

test('pickPrevClose prefers an explicit previous close', () => {
  const { pickPrevClose } = require('../server.js');
  assert.strictEqual(pickPrevClose({ regularMarketPreviousClose: 100, regularMarketChangePercent: 50 }, [], '1d', '1mo', 110), 100);
});

test('parseNaver reads stock, index and FX payloads', () => {
  const { parseNaver } = require('../server.js');
  const stock = parseNaver({ stockName: '삼성전자', closePrice: '179,500', compareToPreviousClosePrice: '-7,400', fluctuationsRatio: '-3.96' });
  assert.deepStrictEqual(stock, { name: '삼성전자', price: 179500, change: -7400, changePercent: -3.96 });
  const fx = parseNaver({ name: '미국 USD', closePrice: '1,325.70', fluctuations: '-6.80', fluctuationsRatio: '-0.51' });
  assert.deepStrictEqual(fx, { name: '미국 USD', price: 1325.7, change: -6.8, changePercent: -0.51 });
  assert.strictEqual(parseNaver({ closePrice: 'N/A' }), null);
});

test('applyNaverQuote overrides price, change and name, and ends the history on the Naver price', () => {
  const { applyNaverQuote } = require('../server.js');
  const yahoo = { symbol: '005930.KS', name: 'SamsungElec', price: 175900, prevClose: 186900, change: -11000, changePercent: -5.89, history: [186900, 175900], source: 'live' };
  const merged = applyNaverQuote(yahoo, { name: '삼성전자', price: 179500, change: -7400, changePercent: -3.96 });
  assert.strictEqual(merged.price, 179500);
  assert.strictEqual(merged.prevClose, 186900);
  assert.strictEqual(merged.changePercent, -3.96);
  assert.strictEqual(merged.name, '삼성전자');
  assert.deepStrictEqual(merged.history, [186900, 179500]);
  assert.strictEqual(merged.provider, 'naver');
  assert.strictEqual(applyNaverQuote(yahoo, null), yahoo);

  // Yahoo failed (simulated) but Naver answered: the price is real, the synthetic history is dropped.
  const sim = applyNaverQuote({ ...yahoo, source: 'simulated' }, { name: '삼성전자', price: 179500, change: -7400, changePercent: -3.96 });
  assert.strictEqual(sim.source, 'live');
  assert.deepStrictEqual(sim.history, []);
});

test('parseNaverNews maps Naver main news to headline items with KST time and article links', () => {
  const { parseNaverNews } = require('../server.js');
  const items = parseNaverNews([
    { articleId: '0005454329', officeId: '008', datetime: '20261212033000', officeName: '머니투데이', titleFull: '"제발 본전만 와라" 내년 투자 전략은' },
    { articleId: '../x', officeId: '008', datetime: '20261212033000', officeName: 'X', titleFull: '잘못된 id는 버린다' },
    { articleId: '0000000001', officeId: '011', datetime: 'bad', officeName: '서울경제', titleFull: '' },
  ]);
  assert.deepStrictEqual(items, [
    {
      title: '"제발 본전만 와라" 내년 투자 전략은',
      publisher: '머니투데이',
      link: 'https://n.news.naver.com/mnews/article/008/0005454329',
      publishedAt: '2026-12-11T18:30:00.000Z',
    },
  ]);
});

test('clientIp with TRUST_PROXY=3 picks the visitor on Render (visitor, Cloudflare, Render internal), ignoring spoofed entries', () => {
  const { clientIp } = require('../server.js');
  process.env.TRUST_PROXY = '3';
  const req = (xff) => ({ headers: { 'x-forwarded-for': xff }, socket: { remoteAddress: '127.0.0.1' } });
  assert.strictEqual(clientIp(req('203.0.113.7, 162.159.98.174, 10.192.97.13')), '203.0.113.7');
  assert.strictEqual(clientIp(req('6.6.6.6,203.0.113.7, 162.158.193.94, 10.193.32.5')), '203.0.113.7');
  delete process.env.TRUST_PROXY;
});
