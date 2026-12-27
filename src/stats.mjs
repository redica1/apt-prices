import { addDays, lastWeek } from './dates.mjs';

export const TREND_DAYS = 56;   // 8주
export const TREND_MIN = 3;     // 비교할 두 기간에 각각 필요한 거래 수
export const TREND_FLAT = 1;    // ±1% 이내는 보합

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}
const between = (from, to) => (t) => t.date >= from && t.date <= to;
const prices = (list) => list.map((t) => t.price);

/** 건수는 해제 건만 빼고, 가격 비교는 해제 건과 직거래를 뺀다. */
export function summarize(trades, { today, since }) {
  const valid = trades.filter((t) => !t.cancelled);
  const market = valid.filter((t) => !t.direct);
  const week = lastWeek(today);

  const recent = market.filter(between(addDays(today, -TREND_DAYS + 1), today));
  const before = market.filter(between(addDays(today, -TREND_DAYS * 2 + 1), addDays(today, -TREND_DAYS)));
  const now = median(prices(recent));
  const then = median(prices(before));
  const enough = recent.length >= TREND_MIN && before.length >= TREND_MIN;
  const pct = enough ? ((now - then) / then) * 100 : null;
  const direction = !enough ? 'unknown' : pct > TREND_FLAT ? 'up' : pct < -TREND_FLAT ? 'down' : 'flat';

  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = addDays(week.from, -7 * i);
    const to = addDays(from, 6);
    return {
      from, to,
      count: valid.filter(between(from, to)).length,
      median: median(prices(market.filter(between(from, to)))),
    };
  });

  const byMonth = Map.groupBy(market, (t) => t.date.slice(0, 7));
  return {
    total: valid.length,
    cancelled: trades.length - valid.length,
    week,
    weekContracts: weeks[0].count,
    // 수집을 시작한 다음 주부터만 셀 수 있다.
    weekPublished: since && since < week.from
      ? valid.filter((t) => t.seen && t.seen >= week.from && t.seen <= week.to).length : null,
    last: market.at(-1) ?? null,
    previous: market.at(-2) ?? null,
    high: market.reduce((m, t) => (!m || t.price > m.price ? t : m), null),
    trend: { direction, pct, now, then, recent: recent.length, before: before.length },
    weeks,
    months: [...byMonth].map(([month, list]) => ({ month, median: median(prices(list)), count: list.length })),
    market,
  };
}
