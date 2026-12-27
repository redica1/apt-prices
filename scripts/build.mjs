// 사용법: SITE_URL=https://example.com/ npm run build
//         npm run build -- --sample   (예시 자료로 화면만 확인)
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { renderAll } from '../src/render.mjs';
import { summarize } from '../src/stats.mjs';

const root = new URL('../', import.meta.url);
const json = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const useSample = process.argv.includes('--sample');

const siteUrl = process.env.SITE_URL || (useSample ? 'http://localhost:8000/' : '');
if (!siteUrl) throw new Error('SITE_URL에 사이트 주소를 넣어 주세요. 예: https://example.com/');
const url = new URL(siteUrl.replace(/\/*$/, '/')).href;

const config = await json('complexes.json');
const store = await json(useSample ? 'sample/trades.json' : 'data/trades.json');
if (store.sample && !useSample) throw new Error('예시 자료로는 공개용 사이트를 만들 수 없습니다.');

const site = {
  name: `${config.area.name} 아파트 실거래가`, url, base: new URL(url).pathname,
  area: config.area, updated: store.updated, start: `${config.startMonth}-01`, sample: Boolean(store.sample),
  verification: {
    'google-site-verification': process.env.GOOGLE_SITE_VERIFICATION,
    'naver-site-verification': process.env.NAVER_SITE_VERIFICATION,
  },
  complexes: config.complexes.map((c) => ({
    ...c,
    types: c.types.map((t) => {
      const trades = store.trades.filter((x) => x.complex === c.slug && x.py === t.py);
      return { ...t, trades, stats: summarize(trades, { today: store.updated, since: store.since[c.slug] }) };
    }),
  })),
};

const out = new URL('dist/', root);
await rm(out, { recursive: true, force: true });
const pages = renderAll(site);
for (const p of pages) {
  await mkdir(new URL(p.path, out), { recursive: true });
  await writeFile(new URL(`${p.path}index.html`, out), p.html);
}
for (const f of ['style.css', 'client.js', 'icon.svg']) await copyFile(new URL(`src/${f}`, root), new URL(f, out));
await writeFile(new URL('404.html', out), `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>없는 페이지입니다</title><link rel="stylesheet" href="${site.base}style.css"><div class="sign"><div class="in"><h1>없는 페이지입니다</h1><p><a href="${site.base}">${site.area.name} 단지 목록에서 다시 고르기</a></p></div></div></html>`);
await writeFile(new URL('robots.txt', out), site.sample ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${url}sitemap.xml\n`);
if (!site.sample) {
  await writeFile(new URL('sitemap.xml', out), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>${url}${p.path}</loc><lastmod>${store.updated}</lastmod></url>`).join('\n')}\n</urlset>\n`);
}
console.log(`페이지 ${pages.length}개 생성${site.sample ? ' (예시 자료)' : ''}`);
