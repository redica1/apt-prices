// 단지를 추가할 때 쓸 이름과 전용면적을 찾는다. 예: npm run find -- 파크리오
import { readFile } from 'node:fs/promises';
import { fetchMonth } from '../src/molit.mjs';
import { addDays, monthsBetween, todayKst } from '../src/dates.mjs';

const query = process.argv[2];
const key = process.env.DATA_GO_KR_KEY?.trim();
if (!query || !key) throw new Error('사용법: DATA_GO_KR_KEY=... npm run find -- 단지이름');

const { area } = JSON.parse(await readFile(new URL('../complexes.json', import.meta.url), 'utf8'));
const today = todayKst();
const found = new Map();
for (const month of monthsBetween(addDays(today, -365).slice(0, 7), today.slice(0, 7))) {
  for (const r of await fetchMonth({ key, lawdCd: area.lawdCd, month })) {
    if (!r.apt.replace(/\s/g, '').includes(query)) continue;
    const name = `${r.dong} ${r.apt}`;
    found.set(name, (found.get(name) ?? new Set()).add(r.area));
  }
}
if (!found.size) console.log(`최근 1년 ${area.gu} 거래에서 "${query}"을(를) 찾지 못했습니다.`);
for (const [name, areas] of found) console.log(`${name}: 전용 ${[...areas].sort((a, b) => a - b).join(', ')}㎡`);
