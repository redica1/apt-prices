// 날짜는 모두 한국 시간 기준 'YYYY-MM-DD' 문자열로 다룬다.
const DAY = 86400000;
const ms = (d) => Date.parse(d + 'T00:00:00Z');

export const todayKst = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
export const addDays = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

/** 오늘 이전에 끝난 가장 최근의 월요일~일요일. */
export function lastWeek(today) {
  const sinceMonday = (new Date(ms(today)).getUTCDay() + 6) % 7;
  const monday = addDays(today, -sinceMonday - 7);
  return { from: monday, to: addDays(monday, 6) };
}

export function monthsBetween(from, to) {
  const out = [];
  let [y, m] = from.split('-').map(Number);
  const [ey, em] = to.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}
