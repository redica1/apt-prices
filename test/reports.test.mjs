import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIssues, buildReport, checkNews, duePeriods, monthPeriod, quarterPeriod } from '../src/reports.mjs';

const t = (date, price, o = {}) => ({ date, price, complex: 'a', py: 33, floor: 1, cancelled: false, direct: false, ...o });
const complexes = [{ slug: 'a', name: '가', types: [{ py: 33 }] }];
const news = (date, o = {}) => ({ date, title: '제목', fact: '사실', status: '확정', approved: true, source: { name: '서울시', url: 'https://seoul.go.kr' }, ...o });

test('월간과 분기는 신고 기한 30일이 지난 뒤에 나온다', () => {
  assert.deepEqual(duePeriods('month', '2026-11', '2026-12-29').map((p) => p.id), []);
  assert.deepEqual(duePeriods('month', '2026-11', '2026-12-30').map((p) => p.id), ['2026-11']);
  assert.deepEqual(duePeriods('month', '2026-11', '2027-01-30').map((p) => p.id), ['2026-11', '2026-12']);
  assert.deepEqual(duePeriods('quarter', '2026-Q3', '2027-01-30').map((p) => p.id), ['2026-Q3', '2026-Q4']);
  assert.deepEqual([quarterPeriod('2027-Q1').prev, monthPeriod('2027-01').prev, monthPeriod('2028-02').to], ['2026-Q4', '2026-12', '2028-02-29']);
});

test('정리는 해제 거래를 빼고, 양쪽 모두 3건 이상인 평형만 가격을 비교한다', () => {
  const trades = [t('2026-10-01', 100), t('2026-10-02', 100), t('2026-10-03', 100), t('2026-11-01', 110), t('2026-11-02', 110), t('2026-11-03', 110), t('2026-11-04', 999, { cancelled: true })];
  const r = buildReport(monthPeriod('2026-11'), { complexes, trades, items: [news('2026-11-30'), news('2026-12-01')] });
  assert.deepEqual([r.count, r.prevCount, r.top.price, r.items.length], [3, 3, 110, 1]);
  assert.equal(Math.round(r.prices[0].pct), 10);
  assert.equal(buildReport(monthPeriod('2026-11'), { complexes, trades: trades.slice(1), items: [] }).prices.length, 0);
});

test('2주가 끝난 묶음만 나오고, 빈 2주는 건너뛰며, 곧 시행되는 일을 알린다', () => {
  const items = [news('2026-08-13', { effective: '2027-01-01' }), news('2026-12-18'), news('2027-01-12')];
  const run = (today, early) => buildIssues({ start: '2026-12-14', items, trades: [], today, early });
  assert.deepEqual(run('2026-12-27'), []);
  const [first] = run('2026-12-28');
  assert.deepEqual([first.id, first.items.length, first.soon.length], ['2026-12-28', 1, 1]);
  assert.deepEqual(run('2027-01-25').map((i) => i.id), ['2027-01-25', '2026-12-28']);
});

test('원문 링크나 확인 표시가 없는 소식은 거부한다', () => {
  assert.throws(() => checkNews({ items: [news('2026-12-18', { source: { name: '서울시', url: '' } })] }), /원문/);
  assert.throws(() => checkNews({ items: [news('2026-12-18', { approved: undefined })] }), /approved/);
});
