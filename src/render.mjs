import { TREND_FLAT, TREND_MIN } from './stats.mjs';
import { priceChart } from './chart.mjs';
import { buildCards } from './cards.mjs';
import { buildIssues, buildReport, duePeriods } from './reports.mjs';
import { dot, esc, md, num, pct, signedWon, won, ym, ymd } from './format.mjs';

const SOURCE = 'https://www.data.go.kr/data/15126468/openapi.do';
const WORD = { up: '오름', down: '내림', flat: '보합', unknown: '판단 보류' };
const MARK = { up: '▲ ', down: '▼ ', flat: '', unknown: '' };
const areaText = (t) => `전용 ${t.areas.map((a) => a).join('·')}㎡`;
const areaShort = (t) => `전용 ${Math.floor(t.areas[0])}㎡`;
const range = (w) => `${md(w.from)}~${md(w.to)}`;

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
  if (page.ld) ld.push(...page.ld);
  const metas = Object.entries(verification).filter(([, v]) => v).map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`).join('\n');
  const body = `${site.preview ? '<div class="sample"><div class="in">공개 전 미리보기입니다. 숫자는 실제 거래 자료입니다.</div></div>' : ''}${sample ? '<div class="sample"><div class="in">예시 화면입니다. 금액과 건수는 모두 지어낸 숫자이며 실제 거래가 아닙니다.</div></div>' : ''}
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
${sample || site.preview ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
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

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const complexLinks = (site, current) => `<ul class="pick-row">${site.complexes.map((c) =>
  `<li><a href="${site.base}${c.slug}/"${c.slug === current ? ' aria-current="true"' : ''}>${esc(c.name)}</a></li>`).join('')}</ul>`;
const typeLinks = (site, c, current) => `<ul class="pick-row">${c.types.map((t) =>
  `<li><a href="${site.base}${c.slug}/${t.py}/"${t.py === current ? ' aria-current="page"' : ''}>${t.py}평</a></li>`).join('')}</ul>`;
const deal = (py, t, year) => `<div class="deal"><dt>${py}평 ${t.floor}층, ${t.date.startsWith(year) ? md(t.date) : ymd(t.date)}</dt><dd>${won(t.price)}</dd></div>`;
const CARD = {
  cover: ({ notable: n }, c, site) => ({
    title: n.kind === 'pair' ? `${n.py}평 두 거래, ${won(Math.abs(n.diff))} 차이` : `${n.py}평이 ${won(n.after.price)}에 거래됐습니다`,
    body: `<dl>${[n.before, n.after].filter(Boolean).map((t) => deal(n.py, t, site.updated.slice(0, 4))).join('')}</dl>`,
    top: c.name,
    foot: '층과 동에 따라 가격이 다를 수 있습니다',
  }),
  trend: ({ py, trend: t }) => ({
    tone: t.direction,
    title: `${py}평은 ${{ up: '올랐습니다', down: '내렸습니다', flat: '거의 그대로입니다' }[t.direction]}`,
    body: `<p class="huge">${MARK[t.direction]}${pct(t.pct)}</p><dl><div class="deal"><dt>그 전 8주, ${t.before}건</dt><dd>${won(t.then)}</dd></div><div class="deal"><dt>최근 8주, ${t.recent}건</dt><dd>${won(t.now)}</dd></div></dl>`,
    foot: '거래된 가격의 중간값끼리 비교했습니다',
  }),
  held: ({ types, min }) => ({
    tone: 'held',
    title: `${types.map((t) => `${t.py}평`).join(', ')}은 판단 보류`,
    body: `<ul class="lines">${types.map((t) => `<li><span>${t.py}평</span><span>그 전 8주 ${t.before}건, 최근 8주 ${t.recent}건</span></li>`).join('')}</ul>`,
    foot: `두 기간 모두 ${min}건은 있어야 오름과 내림을 말합니다`,
  }),
  week: ({ week, count, month }) => ({
    tone: 'ink',
    title: `지난주 계약은 ${count ? `${num(count)}건` : '아직 0건'}`,
    body: `<p class="huge">${num(count)}건</p><p>${range(week)} 계약 가운데 지금까지 신고된 거래입니다. 신고 기한이 30일이라 더 늘어날 수 있습니다.</p>`,
    foot: `최근 30일로 보면 ${num(month)}건입니다`,
  }),
  counts: ({ types }, c, site) => {
    const max = Math.max(...types.map((t) => t.total), 1);
    const top = types.reduce((a, b) => (b.total > a.total ? b : a));
    return {
      tone: 'plain',
      title: `가장 많이 거래된 평형은 ${top.py}평`,
      body: `<ul class="bars">${types.map((t) => `<li><span>${t.py}평</span><i style="width:${((t.total / max) * 100).toFixed(1)}%"></i><b>${num(t.total)}건</b></li>`).join('')}</ul>`,
      foot: `${ym(site.start)}부터 신고된 거래`,
    };
  },
  summary: ({ types }, c, site) => ({
    title: `${c.name} 한눈에`,
    body: `<ul class="lines">${types.map((t) => `<li><span>${t.py}평</span><strong>${MARK[t.direction]}${WORD[t.direction]}${t.pct === null || t.direction === 'flat' ? '' : ` ${pct(t.pct)}`}</strong></li>`).join('')}</ul>`,
    foot: `국토교통부 실거래가, ${ymd(site.updated)} 기준`,
  }),
};
function cardHtml(card, c, site, level = 'h3') {
  const { tone = 'sign-tone', title, body, foot = '', top = '' } = CARD[card.kind](card, c, site);
  return `<article class="card ${tone}${card.types?.length > 3 ? ' many' : ''}">${top && `<p class="who">${esc(top)}</p>`}<${level}>${title}</${level}><div class="fill">${body}</div>${foot && `<p class="foot">${foot}</p>`}</article>`;
}
const card = (tone, title, body, { top = '', foot = '', extra = '' } = {}) =>
  `<article class="card ${tone}${extra}">${top && `<p class="who">${top}</p>`}<h3>${title}</h3><div class="fill">${body}</div>${foot && `<p class="foot">${foot}</p>`}</article>`;
const bars = (rows) => {
  const max = Math.max(...rows.map((r) => r.count), 1);
  return `<ul class="bars wide-name">${rows.map((r) => `<li><span>${r.name}</span><i style="width:${((r.count / max) * 100).toFixed(1)}%"></i><b>${num(r.count)}건</b></li>`).join('')}</ul>`;
};
const sourceLink = (n) => `<a href="${esc(n.source.url)}" rel="noopener">원문 보기: ${esc(n.source.name)}</a>`;
const newsCard = (n) => card('news', esc(n.title),
  `<p>${esc(n.fact)}</p>${n.compare ? bars(n.compare.map((c) => ({ name: c.label, count: c.count }))) : ''}`,
  { top: `<span class="state">${n.status}</span> ${md(n.date)}`, foot: sourceLink(n) });
const soonCard = (n) => card('ink news', `${md(n.effective)}부터: ${esc(n.title)}`, `<p>${esc(n.fact)}</p>`, { top: '곧 시행', foot: sourceLink(n) });
// 뉴스처럼 제목부터 읽는 목록. 기사 제목이 아니라 우리가 쓴 제목과 사실이고, 기사는 원문 링크로만 간다.
const headlines = (issue, level) => `<ol class="headlines">${[...issue.items].reverse().map((n) => [n, `<span class="state">${n.status}</span> ${md(n.date)}`])
  .concat(issue.soon.map((n) => [n, `<span class="state">곧 시행</span> ${md(n.effective)}부터`]))
  .map(([n, when]) => `<li><p class="when">${when}</p><h${level}>${esc(n.title)}</h${level}><p>${esc(n.fact)}</p>${n.compare ? `<p class="counts">${n.compare.map((c) => `${c.label} <b>${num(c.count)}건</b>`).join(', ')}</p>` : ''}<p>${sourceLink(n)}</p></li>`).join('')}</ol>`;
const issuePath = (i) => `news/${i.id}/`;
const reportPath = (r) => `news/${r.id.toLowerCase()}/`;
const issueTitle = (i) => `${md(i.from)}~${md(i.to)} 소식`;

function reportCards(r) {
  const diff = r.count - r.prevCount;
  return [
    card('sign-tone', `${r.name} 계약은 ${num(r.count)}건`, `<p class="huge">${num(r.count)}건</p><p>${r.prevName} ${num(r.prevCount)}건${diff ? `보다 ${num(Math.abs(diff))}건 ${diff > 0 ? '늘었습니다' : '줄었습니다'}` : '과 같습니다'}.</p>`,
      { top: '잠실 4개 단지', foot: r.final ? '' : `${md(r.ready)} 신고 마감 전 숫자라 더 늘 수 있습니다` }),
    card('plain', r.kind === 'month' ? '여섯 달 동안의 계약' : '분기별 계약', bars(r.history), { foot: '해제된 거래는 뺐습니다' }),
    card('held', '단지별 계약', bars(r.byComplex)),
    r.prices.length ? card('ink', `${r.prevName}${r.kind === 'month' ? '과' : '와'} 비교한 가격`, `<ul class="lines">${r.prices.map((p) => `<li><span>${p.name}</span><strong>${MARK[p.pct > 0.05 ? 'up' : p.pct < -0.05 ? 'down' : 'flat']}${pct(p.pct)}</strong></li>`).join('')}</ul>`,
      { foot: '두 기간 모두 3건 이상 거래된 평형만, 중간 가격 비교', extra: r.prices.length > 4 ? ' many' : '' }) : '',
    r.top ? card('sign-tone', `가장 비싼 거래는 ${won(r.top.price)}`, `<dl><div class="deal"><dt>${md(r.top.date)}, ${r.top.floor}층</dt><dd>${r.top.name} ${r.top.py}평</dd></div></dl>`, { foot: '중개 없이 한 직거래는 뺐습니다' }) : '',
  ].filter(Boolean);
}

const newsLinks = (site) => `<ul class="pick-row">${[
  ...site.issues.slice(0, 1).map((i) => [issuePath(i), `2주 소식 (${md(i.from)}~${md(i.to)})`]),
  ...site.months.slice(0, 1).map((r) => [reportPath(r), `월간 (${r.name})`]),
  ...site.quarters.slice(0, 1).map((r) => [reportPath(r), `분기 (${r.name})`]),
].map(([href, label]) => `<li><a href="${site.base}${href}">${label}</a></li>`).join('')}</ul>`;
const hasNews = (site) => site.issues.length + site.months.length + site.quarters.length > 0;
const newsCrumb = { name: '소식', path: 'news/' };
const newsRule = '<p class="note">기사 내용을 옮기지 않고, 확인한 사실 한두 줄과 원문 링크만 싣습니다. 건수는 국토교통부 실거래 자료로 직접 셌습니다. 어떤 일 때문에 거래가 달라졌다고 단정하지 않습니다.</p>';

function newsIndex(site) {
  const list = (title, rows) => rows.length ? `<section><h2>${title}</h2><ul class="index">${rows.map(([href, name, note]) => `<li><a href="${site.base}${href}">${name}</a><span>${note}</span></li>`).join('')}</ul></section>` : '';
  return layout(site, {
    path: 'news/', crumbs: [newsCrumb], h1: '집값에 영향 준 일',
    title: `${site.area.name} 부동산 소식: 집값에 영향 준 일`,
    description: `${site.area.name} 아파트 거래에 영향을 줄 수 있는 정책, 재건축, 개발 소식을 원문 링크와 실제 거래 건수로 정리했습니다. 2주 소식과 월간, 분기 정리가 있습니다.`,
    lead: '정책, 재건축, 개발 소식을 2주마다 모으고, 달과 분기가 끝나면 거래를 정리합니다.',
    main: (site.issues.length ? `<section><h2>최근 소식 (${md(site.issues[0].from)}~${md(site.issues[0].to)})</h2>${headlines(site.issues[0], 3)}</section>` : '')
      + list('2주 소식 카드로 보기', site.issues.map((i) => [issuePath(i), issueTitle(i), [...i.items, ...i.soon].map((n) => esc(n.title)).join(', ')]))
      + list('월간 정리', site.months.map((r) => [reportPath(r), r.name, `계약 ${num(r.count)}건`]))
      + list('분기 정리', site.quarters.map((r) => [reportPath(r), r.name, `계약 ${num(r.count)}건`])) + newsRule,
  });
}
function issuePage(site, i) {
  const all = [...i.items, ...i.soon];
  return layout(site, {
    path: issuePath(i), script: true, crumbs: [newsCrumb, { name: issueTitle(i), path: issuePath(i) }], h1: issueTitle(i),
    title: `${site.area.name} 부동산 소식 (${ymd(i.from)}~${md(i.to)})`,
    description: `${all.map((n) => n.title).join('. ')}. 원문 링크와 함께 정리했습니다.`,
    lead: `${site.area.name} 아파트 거래에 영향을 줄 수 있는 일 ${all.length}가지입니다.`,
    picker: `<nav class="picker" aria-label="소식 고르기">${newsLinks(site)}</nav>`,
    main: `<section>${slider('소식', [...i.items.map(newsCard), ...i.soon.map(soonCard)])}</section>${newsRule}`,
  });
}
function reportPage(site, r) {
  return layout(site, {
    path: reportPath(r), script: true, crumbs: [newsCrumb, { name: r.name, path: reportPath(r) }], h1: `${r.name} 정리`,
    title: `${site.area.name} 아파트 ${r.name} 실거래 정리`,
    description: `${r.name} ${site.complexes.map((c) => c.name).join(', ')} 계약은 ${num(r.count)}건으로 ${r.prevName} ${num(r.prevCount)}건과 비교했습니다. 단지별 건수와 가격 변화를 정리했습니다.`,
    lead: `${md(r.from)}부터 ${md(r.to)}까지 계약한 거래입니다.`,
    picker: `<nav class="picker" aria-label="소식 고르기">${newsLinks(site)}</nav>`,
    main: `<section><h2>거래</h2>${slider('거래 정리', reportCards(r))}</section>${r.items.length ? `<section><h2>${r.kind === 'month' ? '그달에' : '그 분기에'} 있었던 일</h2>${slider('소식', r.items.map(newsCard))}</section>` : ''}${newsRule}`,
  });
}

const slider = (name, items) => `<div class="slider"><ul class="track" tabindex="0" aria-label="${name}">${items.map((x) => `<li>${x}</li>`).join('')}</ul>
<p class="move"><button type="button" data-move="-1" aria-label="이전">‹</button><button type="button" data-move="1" aria-label="다음">›</button></p></div>`;

const shortHtml = (s) => `<a class="short" href="https://www.youtube.com/shorts/${s.youtube}" data-youtube="${s.youtube}"><img src="https://i.ytimg.com/vi/${s.youtube}/hqdefault.jpg" alt="" loading="lazy"><span>${esc(s.title)}</span></a>`;
const videoLd = (s) => ({
  '@context': 'https://schema.org', '@type': 'VideoObject', name: s.title, description: s.title, uploadDate: s.date,
  thumbnailUrl: `https://i.ytimg.com/vi/${s.youtube}/hqdefault.jpg`, embedUrl: `https://www.youtube.com/embed/${s.youtube}`,
});

const VERB = { up: '상승', down: '하락', flat: '제자리' };
/** 8주 추세를 판단할 수 있는 평형을 변동이 큰 순서로 뉴스 제목처럼 쓴다. */
function priceNews(site) {
  const list = site.complexes.flatMap((c) => c.types.map((t) => ({ c, t, trend: t.stats.trend })))
    .filter((x) => x.trend.direction !== 'unknown').sort((a, b) => Math.abs(b.trend.pct) - Math.abs(a.trend.pct));
  const all = sum(site.complexes, (c) => c.types.length);
  const held = all - list.length;
  return `${list.length ? `<ol class="headlines">${list.map(({ c, t, trend }) => {
    const move = trend.direction === 'flat' ? VERB.flat : `${Math.abs(trend.pct).toFixed(1)}% ${VERB[trend.direction]}`;
    return `<li><h3><span class="${trend.direction}">${MARK[trend.direction]}</span>${c.name} ${t.py}평, 8주 새 ${move}</h3><p>중간 가격이 ${won(trend.then)}에서 ${won(trend.now)}으로 ${trend.direction === 'flat' ? `${TREND_FLAT}% 안에서 움직였습니다` : '바뀌었습니다'}. 최근 8주 ${num(trend.recent)}건, 그 전 8주 ${num(trend.before)}건을 비교했습니다.</p><p><a href="${site.base}${c.slug}/${t.py}/">거래 내역 보기</a></p></li>`;
  }).join('')}</ol>` : ''}${held ? `<p class="note">${list.length ? '나머지 ' : ''}${num(held)}개 평형은 최근 거래가 적어 오름과 내림을 말하지 않습니다.</p>` : ''}`;
}

function areaPage(site) {
  const names = site.complexes.map((c) => c.name).join(', ');
  const shorts = site.complexes.flatMap((c) => c.shorts).sort((a, b) => b.date.localeCompare(a.date));
  const [issue] = site.issues;
  return layout(site, {
    path: '', crumbs: [], h1: `${site.area.name} 아파트값 뉴스`, script: shorts.length > 0,
    title: `${site.area.name} 아파트값 뉴스: ${names} 실거래가`,
    description: `${names}의 가격이 올랐는지 내렸는지, 그 무렵 어떤 일이 있었는지 국토교통부 실거래 자료와 원문 링크로 전합니다.`,
    lead: `가격이 어떻게 바뀌었고, 그 무렵 무슨 일이 있었는지 전합니다. ${ymd(site.updated)} 기준입니다.`,
    picker: `<nav class="picker" aria-label="단지 고르기">${complexLinks(site)}</nav>`,
    ld: shorts.map(videoLd),
    main: `${shorts.length || site.preview ? `<section><h2>영상 뉴스</h2>${shorts.length ? slider('영상 뉴스', shorts.map(shortHtml)) : '<p class="slot strip">유튜브 뉴스 영상이 놓일 자리입니다. 영상이 올라오기 전에는 이 칸이 공개 사이트에 나오지 않습니다.</p>'}</section>` : ''}
<div class="desk"><section><h2>가격 변동</h2>${priceNews(site)}</section>
${issue ? `<section><h2>집값에 영향 준 일</h2>${headlines(issue, 3)}</section>` : ''}</div>
${hasNews(site) ? `<section class="more"><h2><a href="${site.base}news/">지난 소식과 정리</a></h2>${newsLinks(site)}</section>` : ''}
<section><h2>단지별 카드뉴스</h2><ul class="covers">${site.complexes.filter((c) => c.cards.length).map((c) =>
      `<li><a href="${site.base}${c.slug}/">${cardHtml(c.cards[0], c, site)}<span class="open">${c.shorts.length ? '쇼츠와 ' : ''}카드 ${c.cards.length}장 보기</span></a></li>`).join('')}</ul></section>`,
  });
}

function complexPage(site, c) {
  const week = c.types[0].stats.week;
  const weekly = sum(c.types, (t) => t.stats.weekContracts);
  const judged = c.types.filter((t) => t.stats.trend.direction !== 'unknown')
    .map((t) => `${t.py}평 ${WORD[t.stats.trend.direction]}${t.stats.trend.direction === 'flat' ? '' : ` ${pct(t.stats.trend.pct)}`}`);
  const shorts = c.shorts.length || site.preview;
  return layout(site, {
    path: `${c.slug}/`, crumbs: [{ name: c.name, path: `${c.slug}/` }], h1: c.name, script: true,
    title: `${c.name} 실거래가 ${c.shorts.length ? '쇼츠와 ' : ''}카드뉴스 (${ymd(site.updated)})`,
    description: `${c.name} 최근 실거래 요약. ${judged.length ? `최근 8주 추세는 ${judged.join(', ')}. ` : '최근 거래가 적어 오름과 내림은 판단을 보류합니다. '}지난주(${range(week)}) 계약 ${num(weekly)}건.`,
    lead: `${esc(c.address)}. ${num(c.households)}세대, ${ym(c.movedIn)} 입주.`,
    picker: `<nav class="picker" aria-label="단지 고르기">${complexLinks(site, c.slug)}</nav>`,
    ld: c.shorts.map(videoLd),
    main: `${shorts ? `<section><h2>쇼츠</h2>${c.shorts.length ? slider('쇼츠', c.shorts.map(shortHtml)) : '<p class="slot">영상 자리입니다. 쇼츠가 올라오기 전에는 이 칸이 공개 사이트에 나오지 않습니다.</p>'}</section>` : ''}
<section><h2>카드뉴스</h2>${c.cards.length ? slider('카드뉴스', c.cards.map((x) => cardHtml(x, c, site))) : '<p>아직 신고된 거래가 없습니다.</p>'}</section>
${hasNews(site) ? `<section class="more"><h2><a href="${site.base}news/">집값에 영향 준 일</a></h2>${newsLinks(site)}</section>` : ''}
<section class="more"><h2>근거가 된 거래 내역</h2>${typeLinks(site, c)}</section>`,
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

/** 단지마다 카드와 쇼츠를 붙인 뒤 모든 페이지를 만든다. */
export function renderAll(input) {
  const { news, trades, updated, preview } = input;
  // 확인하지 않은 소식은 미리보기에만 나온다.
  const items = news.items.filter((n) => n.approved || preview).sort((a, b) => a.date.localeCompare(b.date));
  const reports = (kind, first) => duePeriods(kind, first, updated, preview)
    .map((p) => buildReport(p, { complexes: input.complexes, trades, items })).reverse();
  const site = {
    ...input,
    complexes: input.complexes.map((c) => ({ ...c, cards: buildCards(c, updated) })),
    issues: buildIssues({ start: news.start, items, trades, today: updated, early: preview }),
    months: reports('month', news.firstMonth),
    quarters: reports('quarter', news.firstQuarter),
  };
  return [
    areaPage(site),
    ...site.complexes.flatMap((c) => [complexPage(site, c), ...c.types.map((t) => typePage(site, c, t))]),
    ...(hasNews(site) ? [newsIndex(site)] : []),
    ...site.issues.map((i) => issuePage(site, i)),
    ...[...site.months, ...site.quarters].map((r) => reportPage(site, r)),
  ];
}
