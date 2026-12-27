import { readFile, writeFile } from 'node:fs/promises';
import { fetchMonth } from '../src/molit.mjs';
import { merge } from '../src/store.mjs';
import { monthsBetween, todayKst } from '../src/dates.mjs';

const key = process.env.DATA_GO_KR_KEY?.trim();
if (!key) throw new Error('DATA_GO_KR_KEY 환경 변수에 국토부 API 서비스키를 넣어 주세요.');

const FILE = new URL('../data/trades.json', import.meta.url);
const config = JSON.parse(await readFile(new URL('../complexes.json', import.meta.url), 'utf8'));
const prev = await readFile(FILE, 'utf8').then(JSON.parse, (e) => {
  if (e.code === 'ENOENT') return null;
  throw e;
});

const today = todayKst();
const months = monthsBetween(config.startMonth, today.slice(0, 7));
const rows = [];
for (const month of months) rows.push(...await fetchMonth({ key, lawdCd: config.area.lawdCd, month }));

const { store, unmatched } = merge(prev, rows, { complexes: config.complexes, months, today });

// 이상한 응답이 멀쩡한 자료를 덮어쓰지 않게 한다.
for (const c of config.complexes) {
  const count = (s) => s?.trades.filter((t) => t.complex === c.slug).length ?? 0;
  if (!count(store)) throw new Error(`${c.name}: 거래가 한 건도 없습니다. complexes.json의 dong과 match를 확인하세요.`);
  if (count(store) < count(prev) * 0.8) throw new Error(`${c.name}: 거래가 ${count(prev)}건에서 ${count(store)}건으로 줄어 저장하지 않았습니다.`);
}
for (const [label, n] of unmatched) console.warn(`평형에 연결되지 않은 면적: ${label} (${n}건)`);

const { trades, ...head } = store;
await writeFile(FILE, `${JSON.stringify(head).slice(0, -1)},"trades":[\n${trades.map((t) => JSON.stringify(t)).join(',\n')}\n]}\n`);
console.log(`${months[0]}~${months.at(-1)} 거래 ${trades.length}건 저장`);
