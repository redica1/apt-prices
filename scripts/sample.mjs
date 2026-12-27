// 화면 확인용 예시 자료. 실제 시세로 오해하지 않도록 금액을 실제보다 훨씬 낮게 만든다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { addDays, daysBetween, monthsBetween, todayKst } from '../src/dates.mjs';

const { complexes, startMonth } = JSON.parse(await readFile(new URL('../complexes.json', import.meta.url), 'utf8'));
let seed = 7;
const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const today = todayKst();
const start = `${startMonth}-01`;
const span = daysBetween(start, today);
const trades = [];
for (const [ci, c] of complexes.entries()) {
  for (const [ti, t] of c.types.entries()) {
    const perYear = [14, 60, 9, 5, 4][ti];
    const slope = [0.22, 0.02, -0.16, 0.3][(ci + ti) % 4];
    for (let i = 0; i < (perYear * span) / 365; i++) {
      const day = Math.floor(rand() * span);
      const area = t.areas[Math.floor(rand() * t.areas.length)];
      const drift = 1 + slope * Math.max(0, day / span - 0.6) * 2.5 + (rand() - 0.5) * 0.07;
      const date = addDays(start, day);
      trades.push({
        complex: c.slug, py: t.py, area, date, floor: 1 + Math.floor(rand() * 30),
        price: Math.round((area * 1000 * drift) / 500) * 500,
        cancelled: rand() < 0.03, direct: rand() < 0.03,
        seen: addDays(date, 3 + Math.floor(rand() * 25)),
      });
    }
  }
}
const visible = trades.filter((t) => t.seen <= today).sort((a, b) => a.date.localeCompare(b.date));
await mkdir(new URL('../sample/', import.meta.url), { recursive: true });
await writeFile(new URL('../sample/trades.json', import.meta.url), JSON.stringify({
  sample: true, updated: today, months: [startMonth, monthsBetween(startMonth, today.slice(0, 7)).at(-1)],
  since: Object.fromEntries(complexes.map((c) => [c.slug, start])), trades: visible,
}));
console.log(`예시 거래 ${visible.length}건`);
