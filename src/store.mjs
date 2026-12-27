// 받은 거래를 단지·평형에 연결하고, 처음 공개된 날(seen)을 이어서 기록한다.
const AREA_TOLERANCE = 0.3; // ㎡

export function assign(row, complexes) {
  const complex = complexes.find((c) => c.dong === row.dong && row.apt.replace(/\s/g, '').includes(c.match));
  if (!complex) return null;
  const type = complex.types.find((t) => t.areas.some((a) => Math.abs(a - row.area) <= AREA_TOLERANCE));
  return { complex: complex.slug, py: type?.py ?? null };
}

const keyOf = (t) => [t.complex, t.area, t.date, t.floor, t.price].join('|');

/**
 * API에는 거래 고유번호도 공개일도 없다. 같은 단지·면적·계약일·층·금액이면 같은 거래로 보고
 * 처음 나타난 날을 남긴다. 단지를 처음 수집한 날의 거래는 언제 공개됐는지 알 수 없어 null이다.
 */
export function merge(prev, rows, { complexes, months, today }) {
  const since = { ...prev?.since };
  const known = new Map();
  for (const t of prev?.trades ?? []) {
    known.set(keyOf(t), [...(known.get(keyOf(t)) ?? []), t.seen]);
  }
  const isBaseline = (t) => !prev?.since?.[t.complex] || t.date.slice(0, 7) < prev.months[0];

  const unmatched = new Map();
  const trades = [];
  for (const row of rows) {
    const hit = assign(row, complexes);
    if (!hit) continue;
    if (hit.py === null) {
      const label = `${hit.complex} ${row.area}㎡`;
      unmatched.set(label, (unmatched.get(label) ?? 0) + 1);
      continue;
    }
    const { apt, dong, ...rest } = row;
    trades.push({ ...hit, ...rest });
  }
  // 해제 후 같은 조건으로 다시 신고된 경우, 먼저 있던 기록이 해제된 거래에 붙도록 해제 건을 앞에 둔다.
  trades.sort((a, b) => a.date.localeCompare(b.date) || keyOf(a).localeCompare(keyOf(b)) || b.cancelled - a.cancelled);
  for (const t of trades) {
    const seen = known.get(keyOf(t));
    t.seen = seen?.length ? seen.shift() : isBaseline(t) ? null : today;
  }
  for (const c of complexes) since[c.slug] ??= today;
  return { store: { updated: today, months: [months[0], months.at(-1)], since, trades }, unmatched };
}
