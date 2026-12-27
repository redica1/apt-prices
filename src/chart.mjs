import { daysBetween } from './dates.mjs';
import { won } from './format.mjs';

const STEPS = [1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];

/** 거래 하나하나는 점, 월별 중간 가격은 선. 휴대폰용과 넓은 화면용을 따로 그린다. */
export function priceChart(s, { from, to, label }) {
  if (s.market.length < 2) return '';
  return `<div class="chart">${draw(s, from, to, label, 580, 330, 'wide')}${draw(s, from, to, label, 350, 270, 'narrow')}<p class="tip" hidden></p></div>`;
}

function draw(s, from, to, label, w, h, cls) {
  const values = s.market.map((t) => t.price);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = STEPS.find((x) => (hi - lo) / x <= 4) ?? 200000;
  let min = Math.floor(lo / step) * step;
  let max = Math.ceil(hi / step) * step;
  if (min === max) { min = Math.max(0, min - step); max += step; }

  const L = 58, R = 14, T = 14, B = 30;
  const days = Math.max(1, daysBetween(from, to));
  const x = (d) => +(L + (daysBetween(from, d) / days) * (w - L - R)).toFixed(1);
  const y = (v) => +(T + (1 - (v - min) / (max - min)) * (h - T - B)).toFixed(1);

  let grid = '';
  for (let v = min; v <= max; v += step) {
    const text = v === 0 ? '0' : `${+(v / 10000).toFixed(2)}억`;
    grid += `<path class="grid" d="M${L} ${y(v)}H${w - R}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${text}</text>`;
  }
  const [y0, y1] = [from, to].map((d) => +d.slice(0, 4));
  for (let year = y0; year <= y1; year++) {
    const start = `${year}-01-01` < from ? from : `${year}-01-01`;
    if (daysBetween(start, to) < days * 0.1) continue;
    grid += `<path class="grid" d="M${x(start)} ${h - B}v5"/><text x="${x(start)}" y="${h - 8}">${year}년</text>`;
  }
  const dots = s.market.map((t) => `M${x(t.date)} ${y(t.price)}h0`).join('');
  // 마지막 달은 달 중간이 아직 오지 않았을 수 있어 오늘을 넘지 않게 한다.
  const mid = (m) => { const d = `${m}-15`; return d > to ? to : d < from ? from : d; };
  const line = s.months.map((m, i) => `${i ? 'L' : 'M'}${x(mid(m.month))} ${y(m.median)}`).join('');
  const points = JSON.stringify(s.market.map((t) => [x(t.date), y(t.price), `${t.date.replaceAll('-', '.')} ${won(t.price)}, ${t.floor}층`]));
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" data-points='${points}'>${grid}<path class="dots" d="${dots}"/><path class="line" d="${line}"/><circle class="pick" r="6" hidden/></svg>`;
}
