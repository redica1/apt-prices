import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lastWeek, monthsBetween, todayKst } from '../src/dates.mjs';
import { parseResponse } from '../src/molit.mjs';
import { merge } from '../src/store.mjs';
import { summarize } from '../src/stats.mjs';

const { complexes } = JSON.parse(readFileSync(new URL('../complexes.json', import.meta.url)));
const item = (o = {}) => {
  const f = { aptNm: '잠실엘스', umdNm: '잠실동', excluUseAr: '84.8', dealYear: '2026', dealMonth: '12', dealDay: '5',
    floor: '10', dealAmount: '115,000', cdealType: ' ', dealingGbn: '중개거래', ...o };
  return `<item>${Object.entries(f).map(([k, v]) => `<${k}>${v}</${k}>`).join('')}</item>`;
};
const xml = (...items) => `<response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header><body><items>${items.join('')}</items><totalCount>${items.length}</totalCount></body></response>`;
const rows = (...items) => parseResponse(xml(...items)).rows;
const run = (prev, r, today) => merge(prev, r, { complexes, months: ['2026-11', '2026-12'], today }).store;

test('지난주는 끝난 월~일이고 날짜는 한국 시간이다', () => {
  assert.deepEqual(lastWeek('2026-12-27'), { from: '2026-12-14', to: '2026-12-20' });
  assert.deepEqual(lastWeek('2026-12-28'), { from: '2026-12-21', to: '2026-12-27' });
  assert.equal(todayKst(new Date('2026-12-27T15:30:00Z')), '2026-12-28');
  assert.deepEqual(monthsBetween('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02']);
});

test('응답을 읽고, 오류 응답과 바뀐 형식은 거부한다', () => {
  const [r] = rows(item({ cdealType: 'O', dealingGbn: '직거래' }));
  assert.deepEqual(r, { apt: '잠실엘스', dong: '잠실동', area: 84.8, date: '2026-12-05', floor: 10, price: 115000, cancelled: true, direct: true });
  assert.throws(() => parseResponse('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>'), /NOT_REGISTERED.*30/);
  assert.throws(() => rows(item({ dealAmount: '' })), /형식/);
});

test('면적을 평형에 연결하고 다른 단지는 뺀다', () => {
  const s = run(null, rows(item(), item({ aptNm: '잠실주공5단지' }), item({ aptNm: '리센츠', excluUseAr: '27.68' })), '2026-12-10');
  assert.deepEqual(s.trades.map((t) => [t.complex, t.py]).sort(), [['jamsil-els', 33], ['ricenz', 12]]);
});

test('처음 수집분은 공개일을 모르고, 이후 새 거래만 공개일이 남는다', () => {
  const first = run(null, rows(item()), '2026-12-10');
  assert.equal(first.trades[0].seen, null);
  const second = run(first, rows(item(), item({ floor: '3' })), '2026-12-16');
  assert.deepEqual(second.trades.map((t) => [t.floor, t.seen]).sort((a, b) => a[0] - b[0]), [[3, '2026-12-16'], [10, null]]);
  const third = run(second, rows(item({ cdealType: 'O' }), item(), item({ floor: '3' })), '2026-12-20');
  const at10 = third.trades.filter((t) => t.floor === 10);
  assert.deepEqual(at10.map((t) => [t.cancelled, t.seen]), [[true, null], [false, '2026-12-20']]);
});

test('건수와 추세: 해제 제외, 직거래는 가격에서만 제외, 거래가 적으면 판단하지 않는다', () => {
  const t = (date, price, o = {}) => ({ date, price, cancelled: false, direct: false, seen: null, ...o });
  const list = [
    t('2026-09-10', 100), t('2026-09-20', 100), t('2026-10-01', 100),
    t('2026-11-10', 110), t('2026-11-20', 110), t('2026-12-01', 110),
    t('2026-12-15', 10, { direct: true, seen: '2026-12-16' }), t('2026-12-16', 999, { cancelled: true, seen: '2026-12-17' }),
  ];
  const s = summarize(list, { today: '2026-12-27', since: '2026-12-01' });
  assert.equal(s.total, 7);
  assert.equal(s.weekContracts, 1);
  assert.equal(s.weekPublished, 1);
  assert.equal(s.trend.direction, 'up');
  assert.equal(Math.round(s.trend.pct), 10);
  assert.equal(s.high.price, 110);
  assert.equal(summarize(list, { today: '2026-12-27', since: '2026-12-15' }).weekPublished, null);
  assert.equal(summarize(list.slice(1), { today: '2026-12-27' }).trend.direction, 'unknown');
  assert.equal(summarize([], { today: '2026-12-27' }).last, null);
});
