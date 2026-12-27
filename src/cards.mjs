// 단지 하나의 거래 자료로 카드뉴스 내용을 정한다. 글과 숫자만 정하고 모양은 render.mjs가 맡는다.
import { addDays } from './dates.mjs';
import { TREND_DAYS, TREND_MIN } from './stats.mjs';

const NOTABLE_PCT = 3; // 직전 거래와 이만큼 넘게 차이 나야 표지에 올린다.

/** 표지에 올릴 거래. 최근 8주 안의 같은 평형 두 건이 크게 다르면 그 둘, 아니면 가장 최근 거래. */
export function pickNotable(types, today) {
  const from = addDays(today, -TREND_DAYS + 1);
  const pairs = types
    .map((t) => ({ py: t.py, before: t.stats.previous, after: t.stats.last }))
    .filter((p) => p.before && p.before.date >= from)
    .map((p) => ({ ...p, diff: p.after.price - p.before.price }))
    .filter((p) => Math.abs(p.diff) / p.before.price * 100 >= NOTABLE_PCT)
    .sort((a, b) => Math.abs(b.diff) / b.before.price - Math.abs(a.diff) / a.before.price);
  if (pairs.length) return { kind: 'pair', ...pairs[0] };
  const latest = types.filter((t) => t.stats.last).sort((a, b) => b.stats.last.date.localeCompare(a.stats.last.date))[0];
  return latest ? { kind: 'latest', py: latest.py, before: latest.stats.previous, after: latest.stats.last } : null;
}

export function buildCards(complex, today) {
  const { types } = complex;
  const notable = pickNotable(types, today);
  if (!notable) return [];
  const from30 = addDays(today, -29);
  const judged = types.filter((t) => t.stats.trend.direction !== 'unknown');
  const held = types.filter((t) => t.stats.trend.direction === 'unknown');
  return [
    { kind: 'cover', notable },
    ...judged.map((t) => ({ kind: 'trend', py: t.py, trend: t.stats.trend })),
    held.length && { kind: 'held', min: TREND_MIN, types: held.map((t) => ({ py: t.py, recent: t.stats.trend.recent, before: t.stats.trend.before })) },
    {
      kind: 'week', week: types[0].stats.week,
      count: types.reduce((n, t) => n + t.stats.weekContracts, 0),
      month: types.reduce((n, t) => n + t.trades.filter((x) => !x.cancelled && x.date >= from30).length, 0),
    },
    { kind: 'counts', types: types.map((t) => ({ py: t.py, total: t.stats.total })) },
    { kind: 'summary', types: types.map((t) => ({ py: t.py, direction: t.stats.trend.direction, pct: t.stats.trend.pct })) },
  ].filter(Boolean);
}
