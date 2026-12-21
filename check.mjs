// Checks the built site in dist/. Run after build.mjs: node check.mjs
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = process.env.OUT_DIR || 'dist';
const site = JSON.parse(readFileSync(process.env.SITE_CONFIG || 'site.json', 'utf8'));
const base = new URL(site.mode === 'live' ? site.liveUrl : site.previewUrl);
const problems = [];
const seen = { title: new Map(), description: new Map(), h1: new Map() };
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(dist).filter((f) => f.endsWith('.html'));
const all = (s, re) => [...s.matchAll(re)].map((m) => m[1]);

for (const file of files) {
  const html = readFileSync(file, 'utf8');
  const rel = relative(dist, file);
  const is404 = rel === '404.html';
  const bad = (m) => problems.push(`${rel}: ${m}`);
  const pageUrl = new URL(is404 ? '404.html' : rel.replace(/index\.html$/, ''), base);

  const h1 = all(html, /<h1[^>]*>([\s\S]*?)<\/h1>/g);
  if (h1.length !== 1) bad(`${h1.length} H1 headings`);
  const title = all(html, /<title>(.*?)<\/title>/g)[0];
  const description = all(html, /<meta name="description" content="(.*?)">/g)[0];
  for (const [k, v] of Object.entries({ title, description, h1: h1[0] })) {
    if (!v) bad(`no ${k}`);
    else if (seen[k].has(v)) bad(`same ${k} as ${seen[k].get(v)}`);
    else seen[k].set(v, rel);
  }
  if (description?.length > 170) bad(`description is ${description.length} characters`);
  const canonical = all(html, /<link rel="canonical" href="(.*?)">/g);
  if (!is404 && (canonical.length !== 1 || canonical[0] !== pageUrl.href)) bad(`canonical is ${canonical}`);
  const noindex = html.includes('<meta name="robots" content="noindex">');
  if (noindex !== (site.mode === 'preview' || is404)) bad(`noindex is ${noindex} in ${site.mode} mode`);
  for (const t of ['og:title', 'og:description', 'og:image', 'og:url']) if (!html.includes(`property="${t}"`)) bad(`no ${t}`);
  if (!/property="og:title" content="[^"]*Julep Aviation/.test(html)) bad('share title lacks the business name');
  if (!html.includes(`href="tel:${site.phoneLink}"`)) bad('no phone link');
  if (!html.includes('Check hangar availability')) bad('no "Check hangar availability" call to action');

  const ld = JSON.parse(all(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)[0]);
  if (!ld['@graph'].some((n) => n['@type'] === 'LocalBusiness')) bad('no LocalBusiness data');
  if (/Residence|aggregateRating|"review"/.test(JSON.stringify(ld))) bad('unwanted structured data');

  for (const img of html.match(/<img[^>]*>/g) || []) {
    if (!/alt="[^"]{15,}"/.test(img) || !/width="\d+" height="\d+"/.test(img)) bad(`image without alt or size: ${img.slice(0, 80)}`);
  }
  const refs = [...all(html, /(?:href|src)="([^"]+)"/g), ...all(html, /srcset="([^"]+)"/g).flatMap((s) => s.split(', ').map((x) => x.split(' ')[0]))];
  for (const ref of refs) {
    const u = new URL(ref.replace(/&amp;/g, '&'), pageUrl);
    if (u.origin !== base.origin || !/^https?:$/.test(u.protocol)) continue;
    if (!u.pathname.startsWith(base.pathname)) { bad(`link leaves the site path: ${ref}`); continue; }
    let target = join(dist, decodeURIComponent(u.pathname.slice(base.pathname.length)));
    if (u.pathname.endsWith('/')) target = join(target, 'index.html');
    if (!existsSync(target)) bad(`broken link: ${ref}`);
    else if (u.hash && !readFileSync(target, 'utf8').includes(`id="${u.hash.slice(1)}"`)) bad(`missing anchor: ${ref}`);
  }
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Checked ${files.length} pages in ${site.mode} mode: no problems`);
