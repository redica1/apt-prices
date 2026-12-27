import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCards, pickNotable } from '../src/cards.mjs';
import { summarize } from '../src/stats.mjs';

const today = '2026-12-27';
const t = (date, price, o = {}) => ({ date, price, floor: 5, cancelled: false, direct: false, seen: null, ...o });
const type = (py, trades) => ({ py, trades, stats: summarize(trades, { today }) });

test('표지는 최근 8주 안에서 직전 거래와 가장 크게 달라진 평형이다', () => {
  const n = pickNotable([type(25, [t('2026-12-01', 100), t('2026-12-10', 105)]), type(33, [t('2026-12-01', 200), t('2026-12-12', 170)])], today);
  assert.deepEqual([n.kind, n.py, n.diff], ['pair', 33, -30]);
});
test('차이가 작거나 직전 거래가 오래됐으면 가장 최근 거래를 쓴다', () => {
  const n = pickNotable([type(25, [t('2026-12-01', 100), t('2026-12-10', 101)]), type(33, [t('2026-06-01', 100), t('2026-12-12', 200)])], today);
  assert.deepEqual([n.kind, n.py], ['latest', 33]);
});
test('거래가 적은 평형은 추세 카드 대신 보류 카드 한 장에 모인다', () => {
  const many = [100, 100, 100].map((p, i) => t(`2026-10-0${i + 1}`, p)).concat([110, 110, 110].map((p, i) => t(`2026-12-0${i + 1}`, p)));
  const cards = buildCards({ types: [type(25, many), type(45, [t('2026-12-08', 400, {})]), type(50, [])] }, today);
  assert.deepEqual(cards.map((c) => c.kind), ['cover', 'trend', 'held', 'week', 'counts', 'summary']);
  assert.deepEqual(cards[2].types.map((x) => x.py), [45, 50]);
  assert.equal(cards[3].month, 4);
  assert.deepEqual(buildCards({ types: [type(25, [])] }, today), []);
});
