// Builds the site into dist/. No packages needed: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(root, f), 'utf8');
const site = JSON.parse(process.env.SITE_CONFIG ? readFileSync(process.env.SITE_CONFIG, 'utf8') : read('site.json'));
const photos = JSON.parse(read('photos.json'));
const out = join(root, process.env.OUT_DIR || 'dist');

if (!['preview', 'live'].includes(site.mode)) throw new Error('site.json: "mode" must be "preview" or "live"');
const live = site.mode === 'live';
const baseUrl = live ? site.liveUrl : site.previewUrl;
const basePath = new URL(baseUrl).pathname;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CTA = 'Check hangar availability';

const NAV = [
  ['hangar-availability', 'Availability'],
  ['jet-turboprop-hangar', 'Jets and turboprops'],
  ['helicopter-hangar', 'Helicopters'],
  ['location', 'Location'],
  ['contact', 'Contact'],
];
// Airport data: AirNav KHYI page, FAA information effective 26 November 2026
const RUNWAYS = [
  { ends: ['8', '26'], length: 6330 },
  { ends: ['13', '31'], length: 5601 },
  { ends: ['17', '35'], length: 5214 },
];

const pages = readdirSync(join(root, 'pages')).filter((f) => f.endsWith('.html')).map((file) => {
  const m = read(`pages/${file}`).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`pages/${file}: missing the settings block at the top`);
  return { file, body: m[2], ...JSON.parse(m[1]) };
});

function photo(name, sizes, { cls = '', eager = false } = {}) {
  const p = photos[name];
  if (!p) throw new Error(`Unknown photo: ${name}`);
  const src = (w) => `{{root}}img/${name}-${w}.webp`;
  return `<img src="${src(1200)}" srcset="${[480, 800, 1200, 1600].map((w) => `${src(w)} ${w}w`).join(', ')}" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}"${cls ? ` class="${cls}"` : ''}${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>`;
}

const runways = () => `<ul class="runways">${RUNWAYS.map(({ ends, length }) => `
  <li>
    <p><strong>Runway ${ends.join('/')}</strong> <span>${length.toLocaleString('en-US')} x 100 ft</span></p>
    <div class="runway" style="--len:${(length / RUNWAYS[0].length * 100).toFixed(1)}%" aria-hidden="true"><i>${ends[0]}</i><i>${ends[1]}</i></div>
  </li>`).join('')}
</ul>`;

// Rows appear only once the matching value is filled in in site.json
function leasingFacts() {
  const labels = { openSpots: 'Open spots', largestAircraft: 'Largest aircraft', doorClearHeight: 'Door clear height', leaseRange: 'Lease range', moveIn: 'Move-in', fuelPolicy: 'Fuel' };
  const rows = Object.entries(labels).filter(([k]) => site.facts[k]);
  if (!rows.length) return '';
  return `<section class="wrap block" id="current-availability"><h2>What's open now</h2><dl class="rows">${rows.map(([k, l]) => `<div><dt>${l}</dt><dd>${esc(site.facts[k])}</dd></div>`).join('')}</dl></section>`;
}

function contactExtras() {
  let h = '';
  if (site.email) h += `<div><dt>Email</dt><dd><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></dd></div>`;
  if (site.hours) h += `<div><dt>Hours</dt><dd>${esc(site.hours)}</dd></div>`;
  return h;
}

function contactForm() {
  if (!site.formEndpoint) return '';
  const field = (id, label, type, auto, req = true) => `<p><label for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}"${auto ? ` autocomplete="${auto}"` : ''}${req ? ' required' : ''}></p>`;
  return `<section class="wrap block" id="inquiry"><h2>Send an inquiry</h2><form class="form" method="post" action="${esc(site.formEndpoint)}">
${field('name', 'Name', 'text', 'name')}${field('email', 'Email', 'email', 'email')}${field('phone', 'Phone', 'tel', 'tel')}${field('aircraft', 'Aircraft make and model', 'text', '')}
<p class="full"><label for="message">Message</label><textarea id="message" name="message" rows="5"></textarea></p>
<p class="full"><button class="btn" type="submit">Send inquiry</button></p></form></section>`;
}

function jsonLd(page) {
  const abs = (p) => new URL(p, baseUrl).href;
  const business = {
    '@type': 'LocalBusiness',
    '@id': `${baseUrl}#business`,
    name: 'Julep Aviation',
    description: 'Private aircraft hangar at San Marcos Regional Airport (KHYI), between Austin and San Antonio, with long-term leases for airplanes, turboprops, jets and helicopters.',
    url: baseUrl,
    telephone: site.phoneLink,
    ...(site.email && { email: site.email }),
    ...(site.hoursForGoogle && { openingHours: site.hoursForGoogle }),
    image: ['hangar-open-at-dusk', 'hangar-entrance', 'hangar-interior'].map((n) => abs(`img/${n}-1600.webp`)),
    address: { '@type': 'PostalAddress', streetAddress: '1511 Airport Drive', addressLocality: 'San Marcos', addressRegion: 'TX', postalCode: '78666', addressCountry: 'US' },
    geo: { '@type': 'GeoCoordinates', latitude: 29.893952, longitude: -97.878885 },
    areaServed: ['Austin', 'San Marcos', 'San Antonio'].map((c) => ({ '@type': 'City', name: `${c}, TX` })),
    amenityFeature: ['Dual 100-foot hangar doors', '28-foot clear ceilings', 'Dedicated helicopter bay', 'Private lounge', 'Kitchen', 'Washer and dryer', 'Interior and exterior security cameras', 'Access control', 'Alarm', 'Sprinkler system', 'Wi-Fi with Starlink backup'].map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
  };
  const graph = [business];
  if (page.slug === '') graph.push({ '@type': 'WebSite', '@id': `${baseUrl}#website`, url: baseUrl, name: 'Julep Aviation', publisher: { '@id': business['@id'] } });
  else if (!page.notFound) graph.push({ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
    { '@type': 'ListItem', position: 2, name: page.crumb, item: abs(`${page.slug}/`) },
  ] });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

function analytics() {
  if (!live || !site.googleAnalyticsId) return '';
  const id = esc(site.googleAnalyticsId);
  return `\n<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>\n<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${id}');</script>`;
}

function render(page) {
  const onAvailability = page.slug === 'hangar-availability';
  const canonical = new URL(page.slug ? `${page.slug}/` : '', baseUrl).href;
  const share = new URL('img/julep-aviation-share.jpg', baseUrl).href;
  const link = (slug, label, cls = '') => `<a href="{{url:${slug}}}"${cls ? ` class="${cls}"` : ''}${slug === page.slug ? ' aria-current="page"' : ''}>${label}</a>`;
  const nav = NAV.map(([s, l]) => link(s, l)).join('\n      ');
  const call = `<a class="btn" href="tel:{{phoneLink}}">Call {{phone}}</a>`;
  const noindex = !live || page.notFound;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
${noindex ? '<meta name="robots" content="noindex">\n' : ''}${page.notFound ? '' : `<link rel="canonical" href="${canonical}">\n`}<meta property="og:type" content="website">
<meta property="og:site_name" content="Julep Aviation">
<meta property="og:title" content="${esc(page.shareTitle)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${share}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(photos['hangar-open-at-dusk'].alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(page.shareTitle)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="twitter:image" content="${share}">
<meta name="twitter:image:alt" content="${esc(photos['hangar-open-at-dusk'].alt)}">
<meta name="theme-color" content="#1d222b">
<link rel="icon" href="{{root}}favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600&amp;family=Barlow:wght@400;500;600&amp;display=swap">
<link rel="stylesheet" href="{{root}}styles.css">
<script type="application/ld+json">${jsonLd(page)}</script>${analytics()}
</head>
<body${page.bodyClass ? ` class="${page.bodyClass}"` : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap bar">
    <a class="wordmark" href="{{url:}}"${page.slug === '' ? ' aria-current="page"' : ''}>Julep Aviation</a>
    <nav class="nav-wide" aria-label="Main">
      ${nav}
    </nav>
    <a class="tel" href="tel:{{phoneLink}}">{{phone}}</a>
    ${link('hangar-availability', CTA, 'btn btn-small')}
    <details class="nav-small">
      <summary>Menu</summary>
      <nav aria-label="Main">
      ${nav}
      </nav>
    </details>
  </div>
</header>
<main id="main">
${page.body.trim()}
</main>
<section class="cta">
  <div class="wrap">
    <h2>${onAvailability ? 'Call about hangar availability' : 'Looking for <span class="nowrap">long-term</span> hangar space?'}</h2>
    <p>${page.cta}</p>
    <p class="actions">${call}${onAvailability ? '' : link('hangar-availability', CTA, 'btn btn-line')}</p>
  </div>
</section>
<footer class="site-footer">
  <div class="wrap foot">
    <address>
      <strong>Julep Aviation</strong><br>
      1511 Airport Drive<br>San Marcos, TX 78666<br>
      <a href="tel:{{phoneLink}}">{{phone}}</a>
    </address>
    <nav aria-label="Footer">
      ${link('', 'Home')}
      ${nav}
    </nav>
    <p>San Marcos Regional Airport (KHYI),<br>between Austin and San Antonio, Texas</p>
  </div>
</footer>
<div class="callbar"><a href="tel:{{phoneLink}}">Call</a>${onAvailability ? '' : link('hangar-availability', CTA)}</div>
</body>
</html>
`;
  // Normal pages use relative links, so they work under /<repo>/ and at a domain root.
  // GitHub serves 404.html at any depth, so that page needs the full path.
  const rootPrefix = page.notFound ? basePath : page.slug ? '../' : './';
  let result = html
    .replace(/\{\{photo ([\w-]+) \| ([^|}]+?)(?: \| ([^|}]*?))?\}\}/g, (_, n, s, o = '') => photo(n, s, { cls: o.replace('eager', '').trim(), eager: o.includes('eager') }))
    .replace('{{runways}}', runways)
    .replace('{{leasing}}', leasingFacts)
    .replace('{{contactExtras}}', contactExtras)
    .replace('{{contactForm}}', contactForm)
    .replace(/\{\{phone\}\}/g, site.phoneDisplay)
    .replace(/\{\{phoneLink\}\}/g, site.phoneLink)
    .replace(/\{\{url:([\w-]*)\}\}/g, (_, slug) => {
      if (slug && !pages.some((p) => p.slug === slug)) throw new Error(`${page.file}: link to unknown page "${slug}"`);
      return rootPrefix + (slug ? `${slug}/` : '');
    })
    .replace(/\{\{root\}\}/g, rootPrefix);
  const left = result.match(/\{\{[^}]*\}\}/);
  if (left) throw new Error(`${page.file}: unknown placeholder ${left[0]}`);
  return result;
}

rmSync(out, { recursive: true, force: true });
cpSync(join(root, 'static'), out, { recursive: true });
for (const page of pages) {
  const target = page.notFound ? join(out, '404.html') : join(out, page.slug, 'index.html');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, render(page));
}
const urls = pages.filter((p) => !p.notFound).sort((a, b) => a.slug.localeCompare(b.slug)).map((p) => new URL(p.slug ? `${p.slug}/` : '', baseUrl).href);
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', baseUrl).href}\n`);
console.log(`Built ${pages.length} pages in ${site.mode} mode for ${baseUrl}`);
