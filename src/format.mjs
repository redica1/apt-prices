export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const num = (n) => n.toLocaleString('ko-KR');

/** 만원 단위 금액을 '27억 5,000만'처럼 쓴다. 줄이 바뀔 때 금액이 갈라지지 않게 붙임 공백을 쓴다. */
export function won(man) {
  const eok = Math.floor(man / 10000);
  const rest = man % 10000;
  return [eok && `${num(eok)}억`, rest && `${num(rest)}만`].filter(Boolean).join('\u00a0');
}
export const signedWon = (man) => (man === 0 ? '변동 없음' : `${man > 0 ? '+' : '−'}${won(Math.abs(man))}`);
export const pct = (p) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)}%`;

const parts = (d) => d.split('-').map(Number);
export const ymd = (d) => { const [y, m, dd] = parts(d); return `${y}년 ${m}월 ${dd}일`; };
export const ym = (d) => { const [y, m] = parts(d); return `${y}년 ${m}월`; };
export const md = (d) => { const [, m, dd] = parts(d); return `${m}월 ${dd}일`; };
export const dot = (d) => d.slice(2).replaceAll('-', '.');
