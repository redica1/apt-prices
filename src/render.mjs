import { TREND_FLAT, TREND_MIN } from './stats.mjs';
import { priceChart } from './chart.mjs';
import { dot, esc, md, num, pct, signedWon, won, ym, ymd } from './format.mjs';

const SOURCE = 'https://www.data.go.kr/data/15126468/openapi.do';
const WORD = { up: '오름', down: '내림', flat: '보합', unknown: '판단 보류' };
const MARK = { up: '▲ ', down: '▼ ', flat: '', unknown: '' };
const areaText = (t) => `전용 ${t.areas.map((a) => a).join('·')}㎡`;
const areaShort = (t) => `전용 ${Math.floor(t.areas[0])}㎡`;
const range = (w) => `${md(w.from)}~${md(w.to)}`;

const trendTag = ({ direction, pct: p }) =>
  `<span class="${direction}">${MARK[direction]}${WORD[direction]}${p === null || direction === 'flat' ? '' : ` ${pct(p)}`}</span>`;

function trendSentence({ direction, pct: p, now, then, recent, before }) {
  if (direction === 'unknown') {
    return `최근 8주 거래가 ${recent}건, 그 전 8주가 ${before}건입니다. 두 기간 모두 ${TREND_MIN}건 이상일 때만 오름과 내림을 말합니다.`;
  }
  const verb = { up: '올랐습니다', down: '내렸습니다', flat: '거의 같습니다' }[direction];
  return `최근 8주 거래 ${recent}건의 중간 가격은 ${won(now)}원입니다. 그 전 8주 ${before}건의 ${won(then)}원` +
    (direction === 'flat' ? `과 ${verb}.` : `보다 ${Math.abs(p).toFixed(1)}% ${verb}.`);
}

function layout(site, page) {
  const { url, base, area, updated, sample, verification } = site;
  const canonical = url + page.path;
  const crumbs = [{ name: area.name, path: '' }, ...page.crumbs];
  const ld = [{
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: url + c.path })),
  }];
  if (!page.path) ld.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, url, inLanguage: 'ko' });
  const metas = Object.entries(verification).filter(([, v]) => v).map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`).join('\n');
  const body = `${sample ? '<div class="sample"><div class="in">예시 화면입니다. 금액과 건수는 모두 지어낸 숫자이며 실제 거래가 아닙니다.</div></div>' : ''}
<header class="sign"><div class="in">
<nav class="path" aria-label="현재 위치"><ol>${crumbs.map((c, i) => i === crumbs.length - 1
    ? `<li aria-current="page">${esc(c.name)}</li>` : `<li><a href="${base}${c.path}">${esc(c.name)}</a></li>`).join('')}</ol></nav>
<h1>${esc(page.h1)}</h1>
<p>${page.lead}</p>
${page.picker ?? ''}
</div></header>
<main class="in">${page.main}</main>
<footer><div class="in"><p>자료: <a href="${SOURCE}">국토교통부 아파트 매매 실거래가</a>. ${ymd(updated)} 수집 기준입니다.</p>
<p>신고된 거래를 정리한 참고 자료입니다. 매물 호가나 감정가가 아닙니다.</p></div></footer>`;
  return { path: page.path, title: page.title, body, html: `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
${sample ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${canonical}">
<meta name="theme-color" content="#ffd400">
${metas}
<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;600;700&display=swap">
<link rel="stylesheet" href="${base}style.css">
<script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>
</head>
<body>
${body}
${page.script ? `<script src="${base}client.js" defer></script>` : ''}
</body>
</html>
` };
}

function typeTable(site, c) {
  return `<table><thead><tr><th scope="col">평형</th><th scope="col">최근 거래</th><th scope="col">추세</th><th scope="col">지난주<br>계약</th><th scope="col" class="wide-only">총 거래</th></tr></thead><tbody>
${c.types.map((t) => `<tr><th scope="row" class="type"><a href="${site.base}${c.slug}/${t.py}/">${t.py}평</a><br><small>${areaShort(t)}</small></th>
<td>${t.stats.last ? `${won(t.stats.last.price)}<br><small>${dot(t.stats.last.date)}</small>` : '거래 없음'}</td>
<td>${trendTag(t.stats.trend)}</td><td>${num(t.stats.weekContracts)}건</td><td class="wide-only">${num(t.stats.total)}건</td></tr>`).join('\n')}
</tbody></table>`;
}
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const complexLinks = (site, current) => `<ul class="pick-row">${site.complexes.map((c) =>
  `<li><a href="${site.base}${c.slug}/"${c.slug === current ? ' aria-current="true"' : ''}>${esc(c.name)}</a></li>`).join('')}</ul>`;
const typeLinks = (site, c, current) => `<ul class="pick-row">${c.types.map((t) =>
  `<li><a href="${site.base}${c.slug}/${t.py}/"${t.py === current ? ' aria-current="page"' : ''}>${t.py}평</a></li>`).join('')}</ul>`;
const trendNote = '<p class="note">추세는 최근 8주와 그 전 8주의 중간 가격을 비교한 결과입니다. 거래가 적으면 판단을 보류합니다.</p>';

function areaPage(site) {
  const all = site.complexes.flatMap((c) => c.types);
  const names = site.complexes.map((c) => c.name).join(', ');
  const week = all[0].stats.week;
  return layout(site, {
    path: '', crumbs: [], h1: `${site.area.name} 아파트 실거래가`,
    title: `${site.area.name} 아파트 실거래가와 평형별 가격 추세`,
    description: `${names}의 평형별 실거래가입니다. 총 거래 건수, 지난주 계약 건수, 가격이 오르는지 내리는지를 국토교통부 자료로 정리했습니다.`,
    lead: `지난주(${range(week)}) ${site.complexes.length}개 단지의 계약은 지금까지 ${num(sum(all, (t) => t.stats.weekContracts))}건 신고됐습니다. 단지와 평형을 고르면 가격 변동을 볼 수 있습니다.`,
    picker: `<nav class="picker" aria-label="단지 고르기">${complexLinks(site)}</nav>`,
    main: site.complexes.map((c) => `<section><h2><a href="${site.base}${c.slug}/">${esc(c.name)}</a></h2>${typeTable(site, c)}</section>`).join('\n') + trendNote,
  });
}

function complexPage(site, c) {
  const total = sum(c.types, (t) => t.stats.total);
  const week = c.types[0].stats.week;
  const weekly = sum(c.types, (t) => t.stats.weekContracts);
  const pys = c.types.map((t) => `${t.py}평`).join(', ');
  return layout(site, {
    path: `${c.slug}/`, crumbs: [{ name: c.name, path: `${c.slug}/` }], h1: `${c.name} 실거래가`,
    title: `${c.name} 실거래가: ${pys} 가격 추세`,
    description: `${c.name} ${pys}의 매매 실거래가입니다. ${ym(site.start)}부터 총 ${num(total)}건, 지난주(${range(week)}) 계약 ${num(weekly)}건입니다.`,
    lead: `${esc(c.address)}. ${num(c.households)}세대, ${ym(c.movedIn)} 입주. ${ym(site.start)}부터 총 ${num(total)}건이 거래됐고, 지난주 계약은 ${num(weekly)}건입니다.`,
    picker: `<nav class="picker" aria-label="단지와 평형 고르기">${complexLinks(site, c.slug)}${typeLinks(site, c)}</nav>`,
    main: `<section><h2>평형별 가격</h2>${typeTable(site, c)}${trendNote}</section>`,
  });
}

function tradeRows(list) {
  return list.map((t) => `<tr${t.cancelled ? ' class="off"' : ''}><td>${dot(t.date)}</td><td><span class="amt">${won(t.price)}</span>${t.cancelled ? ' <small>해제</small>' : t.direct ? ' <small>직거래</small>' : ''}</td><td>${t.floor}층</td><td>${t.area}㎡</td></tr>`).join('');
}
const tradeTable = (list) => `<table><thead><tr><th scope="col">계약일</th><th scope="col">금액</th><th scope="col">층</th><th scope="col">전용면적</th></tr></thead><tbody>${tradeRows(list)}</tbody></table>`;

function typePage(site, c, t) {
  const s = t.stats;
  const name = `${c.name} ${t.py}평`;
  const newest = [...t.trades].reverse();
  const change = s.last && s.previous ? s.last.price - s.previous.price : null;
  const facts = [
    ['총 거래', `${num(s.total)}건`, `${ym(site.start)}부터${s.cancelled ? `. 해제된 ${num(s.cancelled)}건은 뺐습니다` : ''}`],
    ['지난주 계약', `${num(s.weekContracts)}건`, `${range(s.week)}. 신고가 들어오면 늘어날 수 있습니다`],
    ['지난주 새로 공개', s.weekPublished === null ? '집계 준비 중' : `${num(s.weekPublished)}건`, '계약일과 상관없이 지난주에 처음 나온 거래'],
    s.last && ['최근 거래', `${won(s.last.price)}`, `${ymd(s.last.date)}, ${s.last.floor}층${change === null ? '' : `. 바로 전 거래보다 ${signedWon(change)}`}`.replace('보다 변동 없음', '와 같은 금액')],
    s.high && ['기간 중 최고가', `${won(s.high.price)}`, `${ymd(s.high.date)}, ${s.high.floor}층`],
  ].filter(Boolean);
  const weeks = s.weeks.map((w) => `<tr><td>${dot(w.from).slice(3)}~${dot(w.to).slice(3)}</td><td>${num(w.count)}건</td><td>${w.median ? won(w.median) : '-'}</td></tr>`).join('');
  const chart = priceChart(s, { from: site.start, to: site.updated, label: `${esc(name)} 실거래가 그래프. 같은 값이 아래 거래 표에 있습니다.` });

  return layout(site, {
    path: `${c.slug}/${t.py}/`, script: Boolean(chart),
    crumbs: [{ name: c.name, path: `${c.slug}/` }, { name: `${t.py}평`, path: `${c.slug}/${t.py}/` }],
    h1: `${name} 실거래가`,
    title: `${name} 실거래가와 가격 추세 (${areaShort(t)})`,
    description: `${name}(${areaShort(t)}) 매매 실거래가. ${s.last ? `최근 거래 ${won(s.last.price)}원(${dot(s.last.date)}), ` : ''}총 ${num(s.total)}건, 지난주 계약 ${num(s.weekContracts)}건. 최근 8주 추세: ${WORD[s.trend.direction]}${s.trend.pct === null ? '' : ` ${pct(s.trend.pct)}`}.`,
    lead: `${areaText(t)}. ${ym(site.start)}부터 총 ${num(s.total)}건이 거래됐고, 지난주(${range(s.week)}) 계약은 ${num(s.weekContracts)}건입니다.`,
    picker: `<nav class="picker" aria-label="단지와 평형 고르기">${complexLinks(site, c.slug)}${typeLinks(site, c, t.py)}</nav>`,
    main: `<div class="top"><section class="verdict"><h2>최근 8주 가격 추세</h2><strong class="${s.trend.direction}">${MARK[s.trend.direction]}${WORD[s.trend.direction]}${s.trend.pct === null ? '' : ` ${pct(s.trend.pct)}`}</strong><p>${trendSentence(s.trend)}</p></section>
<section class="numbers"><dl class="facts">${facts.map(([k, v, note]) => `<div><dt>${k}</dt><dd>${v}</dd><dd class="sub">${note}</dd></div>`).join('')}</dl></section>
${chart && `<section class="history"><h2>${ym(site.start)} 이후 가격</h2><p class="key"><span class="k-dot">거래 한 건</span><span class="k-line">월별 중간 가격</span></p>${chart}</section>`}</div>
<div class="two"><section><h2>주별 변동</h2><table><thead><tr><th scope="col">계약한 주</th><th scope="col">건수</th><th scope="col">중간 가격</th></tr></thead><tbody>${weeks}</tbody></table></section>
<section><h2>거래 내역</h2>${newest.length ? tradeTable(newest.slice(0, 8)) : '<p>아직 신고된 거래가 없습니다.</p>'}${newest.length > 8 ? `<details><summary>이전 거래 ${num(newest.length - 8)}건 더 보기</summary>${tradeTable(newest.slice(8))}</details>` : ''}</section></div>
<section><h2>숫자를 세는 방법</h2><ul class="rules">
<li>매매 계약은 30일 안에 신고하면 되므로 최근 몇 주의 건수는 나중에 늘어날 수 있습니다.</li>
<li>추세는 최근 8주와 그 전 8주의 중간 가격을 비교합니다. 차이가 ${TREND_FLAT}% 이내면 보합입니다.</li>
<li>해제된 거래는 모든 계산에서 뺍니다. 직거래는 건수에만 넣고 가격 비교에서는 뺍니다.</li>
<li>같은 평형도 층, 동, 향에 따라 가격이 다릅니다. 이 차이는 보정하지 않았습니다.</li></ul></section>`,
  });
}

export const renderAll = (site) => [
  areaPage(site),
  ...site.complexes.flatMap((c) => [complexPage(site, c), ...c.types.map((t) => typePage(site, c, t))]),
];
