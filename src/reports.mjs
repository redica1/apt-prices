// 2주 소식, 월간, 분기 정리에 들어갈 내용을 정한다. 모양은 render.mjs가 맡는다.
import { addDays, daysBetween } from './dates.mjs';
import { median, TREND_MIN } from './stats.mjs';

export const REPORT_DELAY = 30; // 거래 신고 기한. 기간이 끝나고 이만큼 지나야 건수가 거의 채워진다.
const STATUSES = ['확정', '추진 중', '통계'];
const DATE = /^\d{4}-\d\d-\d\d$/;

export function checkNews(news) {
  for (const n of news.items) {
    const where = `news.json: ${n.title ?? n.date}`;
    if (!DATE.test(n.date) || !n.title || !n.fact) throw new Error(`${where}에 date, title, fact가 필요합니다.`);
    if (!STATUSES.includes(n.status)) throw new Error(`${where}의 status는 ${STATUSES.join(', ')} 중 하나여야 합니다.`);
    if (!n.source?.name || !/^https:\/\//.test(n.source.url)) throw new Error(`${where}에 원문 이름과 https 주소가 필요합니다.`);
    if (typeof n.approved !== 'boolean') throw new Error(`${where}에 approved(true 또는 false)가 필요합니다.`);
  }
}

const inRange = (from, to) => (t) => t.date >= from && t.date <= to;
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
const two = (n) => String(n).padStart(2, '0');

export const monthPeriod = (id) => {
  const [y, m] = id.split('-').map(Number);
  return { kind: 'month', id, from: `${id}-01`, to: lastDay(y, m), name: `${y}년 ${m}월`, prevName: `${m === 1 ? 12 : m - 1}월`, prev: m === 1 ? `${y - 1}-12` : `${y}-${two(m - 1)}` };
};
export const quarterPeriod = (id) => {
  const [y, q] = id.split('-Q').map(Number);
  return { kind: 'quarter', id, from: `${y}-${two(q * 3 - 2)}-01`, to: lastDay(y, q * 3), name: `${y}년 ${q}분기`, prevName: q === 1 ? '지난해 4분기' : `${q - 1}분기`, prev: q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}` };
};
const nextId = { month: (p) => addDays(p.to, 1).slice(0, 7), quarter: (p) => { const d = addDays(p.to, 1); return `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}`; } };

/** 끝난 기간 가운데 신고 기한까지 지난 것. early면 신고 기한 전이라도 끝난 기간을 모두 넣는다. */
export function duePeriods(kind, first, today, early = false) {
  const make = kind === 'month' ? monthPeriod : quarterPeriod;
  const out = [];
  for (let p = make(first); p.to < today; p = make(nextId[kind](p))) {
    const ready = addDays(p.to, REPORT_DELAY);
    if (ready <= today || early) out.push({ ...p, ready, final: ready <= today });
  }
  return out;
}

export function buildReport(period, { complexes, trades, items }) {
  const make = period.kind === 'month' ? monthPeriod : quarterPeriod;
  const valid = trades.filter((t) => !t.cancelled);
  const prev = make(period.prev);
  const now = valid.filter(inRange(period.from, period.to));
  const before = valid.filter(inRange(prev.from, prev.to));
  const prices = [];
  for (const c of complexes) for (const { py } of c.types) {
    const pick = (list) => list.filter((t) => t.complex === c.slug && t.py === py && !t.direct).map((t) => t.price);
    const [a, b] = [pick(before), pick(now)];
    if (a.length >= TREND_MIN && b.length >= TREND_MIN) {
      prices.push({ name: `${c.name} ${py}평`, then: median(a), now: median(b), pct: (median(b) / median(a) - 1) * 100 });
    }
  }
  const history = [];
  for (let p = period; history.length < 6 && p.from >= trades[0].date.slice(0, 7); p = make(p.prev)) {
    history.unshift({ name: p.kind === 'month' ? `${+p.id.slice(5)}월` : `${p.id.slice(2, 4)}년 ${p.id.at(-1)}분기`, count: valid.filter(inRange(p.from, p.to)).length });
  }
  const top = now.filter((t) => !t.direct).reduce((m, t) => (!m || t.price > m.price ? t : m), null);
  return {
    ...period, count: now.length, prevCount: before.length, prices, history,
    byComplex: complexes.map((c) => ({ name: c.name, count: now.filter((t) => t.complex === c.slug).length })),
    top: top && { ...top, name: complexes.find((c) => c.slug === top.complex).name },
    items: items.filter(inRange(period.from, period.to)),
  };
}

/** 2주 묶음. 소식이 없는 2주는 건너뛴다. early면 아직 끝나지 않은 2주도 넣는다. */
export function buildIssues({ start, items, trades, today, early = false }) {
  const valid = trades.filter((t) => !t.cancelled);
  const issues = [];
  for (let i = 0, n = Math.floor(daysBetween(start, today) / 14); i <= n; i++) {
    const from = addDays(start, i * 14);
    const to = addDays(from, 13);
    if (to > today && !early) break; // 마지막 날부터 나온다
    const list = items.filter(inRange(from, to)).map((n) => ({
      ...n, compare: n.compare?.map((c) => ({ ...c, count: valid.filter(inRange(c.from, c.to)).length })),
    }));
    const soon = items.filter((n) => n.effective > to && n.effective <= addDays(to, 14) && n.date < from);
    if (list.length + soon.length) issues.push({ from, to, id: addDays(to, 1), items: list, soon });
  }
  return issues.reverse();
}
