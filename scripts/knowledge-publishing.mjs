import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://www.infinitehomelending.com';
const DEFAULT_OG_IMAGE = '/knowledge/knowledge-entry.jpg';
const EDITORIAL_IMAGE = '/knowledge/mortgage-guides-couple.webp';
const editorialImage = (a) => a.featuredImage?.src || a.ogImage || EDITORIAL_IMAGE;
const PUBLISHER_LOGO = '/images/ihl-logo.png';
const LOCAL_IMAGE_RE = /^\/[a-zA-Z0-9/_.-]+\.(?:jpg|jpeg|png|webp)$/i;
const RELATED_PATHS = new Set(['/loan-solutions', '/about', '/ES', '/knowledge-center', '/solutions', '/how-we-work', '/how-it-works', '/smart-tools', '/tools/homebuying-power-map']);
const SHA256_RE = /^[a-f0-9]{64}$/;

const safe = (s) => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const need = (v, k) => {
  if (typeof v !== 'string' || !v.trim()) throw Error(`Missing ${k}`);
};
const iso = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(s) &&
  Number.isFinite(Date.parse(s));
const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const day = (d) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);

export const digest = (pair) =>
  createHash('sha256')
    .update(JSON.stringify([...pair].sort((a, b) => a.lang.localeCompare(b.lang))))
    .digest('hex');

export const articlePath = (a) => `/knowledge-center/articles/${a.lang}/${a.slug}`;

export const latestModifiedAt = (approval, release = null) => {
  const publishedAt = release?.releasedAt || approval.publishAt;
  if (Array.isArray(approval?.revisions) && approval.revisions.length > 0) {
    const revisedAt = approval.revisions.at(-1).revisedAt;
    if (Date.parse(revisedAt) < Date.parse(publishedAt)) {
      throw Error('dateModified cannot precede datePublished');
    }
    return revisedAt;
  }
  return publishedAt;
};

const worksheetArticlePath = /^\/knowledge-center\/articles\/(en|es)\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const worksheetCTAPath = (a) =>
  (a.lang === 'es' ? '/free-consultation/ES' : '/free-consultation') +
  '?utm_source=knowledge-center&utm_medium=owned-content&utm_campaign=' + a.id;

function renderWorksheetInline(raw, lang) {
  const token = /\*\*([^*]+)\*\*|\[([^\]\n]+)\]\(([^\s)]+)\)/g;
  let markup = '', cursor = 0;
  for (const m of raw.matchAll(token)) {
    markup += esc(raw.slice(cursor, m.index));
    if (m[1]) markup += `<strong>${esc(m[1])}</strong>`;
    else {
      const onsite = m[3].startsWith(BASE + '/') ? m[3].slice(BASE.length) : m[3];
      const consultation = lang === 'es' ? '/free-consultation/ES/' : '/free-consultation/';
      if (worksheetArticlePath.exec(onsite)?.[1] !== lang && onsite !== '/how-it-works' && onsite !== consultation) {
        throw Error('Unregistered worksheet article link');
      }
      markup += `<a href="${esc(onsite)}">${esc(m[2])}</a>`;
    }
    cursor = m.index + m[0].length;
  }
  return markup + esc(raw.slice(cursor));
}
function renderWorksheetBlock(raw, lang) {
  if (raw.startsWith('- ')) {
    const lines = raw.split('\n');
    if (!lines.every((line) => line.startsWith('- '))) throw Error('Malformed worksheet list');
    return '<ul>' + lines.map((line) => '<li>' + renderWorksheetInline(line.slice(2), lang) + '</li>').join('') + '</ul>';
  }
  if (!raw.startsWith('|')) return `<p>${renderWorksheetInline(raw, lang)}</p>`;
  const [header, delimiter, ...body] = raw.trim().split('\n').map((row) => {
    if (!row.startsWith('|') || !row.endsWith('|')) throw Error('Malformed worksheet table row');
    return row.slice(1, -1).split('|').map((value) => value.trim());
  });
  if (header.length < 2 || !delimiter?.every((v) => /^:?-{3,}:?$/.test(v)) || !body.length ||
    [delimiter, ...body].some((row) => row.length !== header.length)) throw Error('Malformed worksheet table');
  return `<div class="worksheet-table" tabindex="0" role="region" aria-label="${lang === 'es' ? 'Tabla del ejemplo' : 'Example table'}"><table><thead><tr>${header.map((v) => `<th scope="col">${renderWorksheetInline(v,lang)}</th>`).join('')}</tr></thead><tbody>${body.map((row) => `<tr>${row.map((v) => `<td>${renderWorksheetInline(v,lang)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function validatePair(pair, approval) {
  if (
    pair.length !== 2 ||
    new Set(pair.map((a) => a.lang)).size !== 2 ||
    !pair.every((a) => ['en', 'es'].includes(a.lang)) ||
    pair[0].id !== pair[1].id
  ) {
    throw Error('One matching EN/ES pair required');
  }
  for (const a of pair) {
    if (!safe(a.id) || !safe(a.slug)) throw Error('Unsafe ID or slug');
    for (const k of ['title', 'description', 'author', 'authorNmls', 'disclosure']) need(a[k], k);
    if (!/^\d+$/.test(a.authorNmls)) throw Error('Invalid NMLS');
    if (!Array.isArray(a.sections) || !a.sections.length) throw Error('Missing sections');
    for (const s of a.sections) {
      need(s.heading, 'heading');
      if (!Array.isArray(s.paragraphs) || !s.paragraphs.length) throw Error('Empty section');
      s.paragraphs.forEach((p) => need(p, 'paragraph'));
    }
    if (a.editorial !== undefined) {
      const w = a.editorial;
      if (w?.format !== 'worksheet-v1' || w.callout?.url !== '/smart-tools' ||
        !(w.cta?.url === worksheetCTAPath(a) || (a.lang === 'es' && w.cta?.url === worksheetCTAPath(a).replace('/free-consultation/ES?', '/free-consultation/es?')))) throw Error('Invalid worksheet format or destinations');
      for (const v of [w.callout.heading, w.callout.text, w.callout.link_label, w.cta.text, w.cta.label, w.sourceNote]) {
        need(v, 'worksheet text');
      }
      for (const section of a.sections) section.paragraphs.forEach((p) => renderWorksheetBlock(p,a.lang));
    }
    if (!Array.isArray(a.sources) || !a.sources.length) throw Error('Missing sources');
    if (a.relatedLinks !== undefined) {
      if (!Array.isArray(a.relatedLinks) || a.relatedLinks.length > 4) throw Error('Invalid related links');
      for (const link of a.relatedLinks) {
        need(link.label, 'related link label');
        if (!RELATED_PATHS.has(link.href)) throw Error('Unsupported related link path');
      }
    }
    if (a.ogImage !== undefined) {
      if (typeof a.ogImage !== 'string' || !LOCAL_IMAGE_RE.test(a.ogImage) || a.ogImage.includes('..')) {
        throw Error('Unsupported ogImage path');
      }
    }
    if (a.featuredImage !== undefined) {
      if (
        !a.featuredImage ||
        typeof a.featuredImage.src !== 'string' ||
        !LOCAL_IMAGE_RE.test(a.featuredImage.src) ||
        a.featuredImage.src.includes('..')
      ) {
        throw Error('Unsupported featuredImage path');
      }
      need(a.featuredImage.alt, 'featuredImage alt');
    }
    for (const s of a.sources) {
      need(s.label, 'source label');
      const u = new URL(s.url);
      if (u.protocol !== 'https:' || u.username || u.password) throw Error('HTTPS source required');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.checkedOn)) throw Error('Missing source date');
    }
  }
  if (!approval || approval.id !== pair[0].id || approval.contentSha256 !== digest(pair)) {
    throw Error('Approval missing or exact content hash changed');
  }
  need(approval.reviewedBy, 'reviewer');
  need(approval.approvalEvidence, 'approval evidence');
  if (
    !iso(approval.approvedAt) ||
    !iso(approval.publishAt) ||
    Date.parse(approval.approvedAt) > Date.parse(approval.publishAt)
  ) {
    throw Error('Invalid approval/publication times');
  }
  if (approval.revisions !== undefined) {
    if (!Array.isArray(approval.revisions) || !approval.revisions.length) {
      throw Error('Invalid revisions history');
    }
    if (typeof approval.initialContentSha256 !== 'string' || !SHA256_RE.test(approval.initialContentSha256)) {
      throw Error('Missing or invalid initialContentSha256 for audited revision history');
    }
    let prevTs = Date.parse(approval.publishAt);
    let prevHash = approval.initialContentSha256;
    for (let i = 0; i < approval.revisions.length; i++) {
      const rev = approval.revisions[i];
      if (!rev || typeof rev.contentSha256 !== 'string' || !SHA256_RE.test(rev.contentSha256)) {
        throw Error('Invalid revision content hash');
      }
      if (rev.contentSha256 === prevHash) {
        throw Error('Revision content hash must differ from prior version');
      }
      need(rev.reviewedBy, 'revision reviewer');
      need(rev.approvalEvidence, 'revision approval evidence');
      need(rev.reason, 'revision reason');
      if (!iso(rev.revisedAt)) throw Error('Invalid revision timestamp');
      const ts = Date.parse(rev.revisedAt);
      if (i === 0 ? ts < prevTs : ts <= prevTs) {
        throw Error('Revision timestamps must be chronologically increasing and not precede publication');
      }
      prevTs = ts;
      prevHash = rev.contentSha256;
    }
    if (approval.revisions.at(-1).contentSha256 !== approval.contentSha256) {
      throw Error('Latest revision hash must match current approved contentSha256');
    }
  }
  return true;
}

export function loadQueue(root = ROOT) {
  const dir = path.join(root, 'content/knowledge');
  const articles = readdirSync(path.join(dir, 'articles'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => read(path.join(dir, 'articles', f)));
  const seen = new Set();
  for (const a of articles) {
    if (!safe(a.id) || !safe(a.slug) || !['en', 'es'].includes(a.lang)) throw Error('Unsafe article path');
    const key = articlePath(a);
    if (seen.has(key)) throw Error('Duplicate URL');
    seen.add(key);
  }
  return [...new Set(articles.map((a) => a.id))].map((id) => {
    const f = path.join(dir, 'approvals', `${id}.json`);
    return {
      id,
      pair: articles.filter((a) => a.id === id),
      approval: existsSync(f) ? read(f) : null,
    };
  });
}

function validateReleaseReceipt(r, item) {
  validatePair(item.pair, item.approval);
  if (
    r.contentSha256 !== item.approval.contentSha256 ||
    !iso(r.releasedAt) ||
    Date.parse(r.releasedAt) < Date.parse(item.approval.publishAt)
  ) {
    throw Error('Invalid release receipt');
  }
  const hasRevisions = Array.isArray(item.approval.revisions) && item.approval.revisions.length > 0;
  if (hasRevisions) {
    const releasedTs = Date.parse(r.releasedAt);
    const firstRevTs = Date.parse(item.approval.revisions[0].revisedAt);
    const latestRevTs = Date.parse(item.approval.revisions.at(-1).revisedAt);
    if (firstRevTs < releasedTs) {
      throw Error('Revision timestamp cannot predate actual release');
    }
    if (!iso(r.lastRevisedAt) || Date.parse(r.lastRevisedAt) < releasedTs || Date.parse(r.lastRevisedAt) < latestRevTs) {
      throw Error('Invalid revision release receipt timestamp');
    }
    const expectedPriorHashes = [
      item.approval.initialContentSha256,
      ...item.approval.revisions.slice(0, -1).map((rev) => rev.contentSha256),
    ];
    if (!Array.isArray(r.previousReleases) || r.previousReleases.length !== expectedPriorHashes.length) {
      throw Error('Release history does not match approval revision history');
    }
    let prevRecordedTs = releasedTs;
    const lastRevisedTs = Date.parse(r.lastRevisedAt);
    for (let i = 0; i < r.previousReleases.length; i++) {
      const prev = r.previousReleases[i];
      if (!prev || prev.contentSha256 !== expectedPriorHashes[i] || !iso(prev.recordedAt)) {
        throw Error('Invalid previousReleases entry');
      }
      const recTs = Date.parse(prev.recordedAt);
      if (recTs < prevRecordedTs || recTs > lastRevisedTs) {
        throw Error('previousReleases timestamps are out of chronological order');
      }
      prevRecordedTs = recTs;
    }
  } else if (r.lastRevisedAt !== undefined || r.previousReleases !== undefined) {
    throw Error('Release receipt contains revision history without matching approval revisions');
  }
}

function released(root, queue, { allowPendingRevisionId = null } = {}) {
  const releases = read(path.join(root, 'content/knowledge/releases.json'));
  if (!Array.isArray(releases)) throw Error('Invalid release ledger');
  const seen = new Set();
  for (const r of releases) {
    const item = queue.find((x) => x.id === r.id);
    if (!item || seen.has(r.id)) throw Error('Missing or duplicate release');
    seen.add(r.id);
    if (allowPendingRevisionId && r.id === allowPendingRevisionId) {
      validatePair(item.pair, item.approval);
      if (!iso(r.releasedAt) || Date.parse(r.releasedAt) < Date.parse(item.approval.publishAt)) {
        throw Error('Invalid release receipt');
      }
    } else {
      validateReleaseReceipt(r, item);
    }
  }
  return releases;
}

export function releaseDue(root = ROOT, now = new Date()) {
  const queue = loadQueue(root);
  for (const x of queue) if (x.approval) validatePair(x.pair, x.approval);
  const releases = released(root, queue);
  if (releases.some((r) => day(new Date(r.releasedAt)) === day(now))) return releases;
  const due = queue
    .filter(
      (x) =>
        x.approval &&
        Date.parse(x.approval.publishAt) <= now.getTime() &&
        !releases.some((r) => r.id === x.id)
    )
    .sort((a, b) => Date.parse(a.approval.publishAt) - Date.parse(b.approval.publishAt));
  if (due.length) {
    const x = due[0];
    releases.push({
      id: x.id,
      contentSha256: x.approval.contentSha256,
      releasedAt: now.toISOString(),
    });
    writeFileSync(path.join(root, 'content/knowledge/releases.json'), JSON.stringify(releases, null, 2) + '\n');
  }
  return releases;
}

export function reviseRelease(id, root = ROOT, now = new Date()) {
  if (!safe(id)) throw Error('Unsafe ID');
  const queue = loadQueue(root);
  const item = queue.find((x) => x.id === id);
  if (!item || !item.approval) throw Error(`Missing article or approval for ${id}`);
  const releases = released(root, queue, { allowPendingRevisionId: id });
  const receipt = releases.find((r) => r.id === id);
  if (!receipt) throw Error(`Article ${id} is not yet released`);
  if (!Array.isArray(item.approval.revisions) || !item.approval.revisions.length) {
    throw Error('Revision requires an audited revisions entry in approvals');
  }
  if (receipt.contentSha256 === item.approval.contentSha256) {
    throw Error('No new approved revision to record');
  }
  const releasedTs = Date.parse(receipt.releasedAt);
  const firstRevTs = Date.parse(item.approval.revisions[0].revisedAt);
  const latestRev = item.approval.revisions.at(-1);
  if (firstRevTs < releasedTs) {
    throw Error('Revision timestamp cannot predate actual release');
  }
  if (Date.parse(latestRev.revisedAt) > now.getTime()) {
    throw Error('Latest revision timestamp is in the future');
  }
  const expectedCurrentHash =
    item.approval.revisions.length === 1
      ? item.approval.initialContentSha256
      : item.approval.revisions.at(-2).contentSha256;
  if (receipt.contentSha256 !== expectedCurrentHash) {
    throw Error('Release ledger hash does not match prior approval history');
  }
  const previousReleases = Array.isArray(receipt.previousReleases) ? [...receipt.previousReleases] : [];
  previousReleases.push({
    contentSha256: receipt.contentSha256,
    recordedAt: receipt.lastRevisedAt || receipt.releasedAt,
  });
  receipt.previousReleases = previousReleases;
  receipt.contentSha256 = item.approval.contentSha256;
  receipt.lastRevisedAt = now.toISOString();
  validateReleaseReceipt(receipt, item);
  writeFileSync(path.join(root, 'content/knowledge/releases.json'), JSON.stringify(releases, null, 2) + '\n');
  return receipt;
}

function buildSocialMeta({ lang, title, desc, url, ogType, ogImage = DEFAULT_OG_IMAGE, publishedAt, modifiedAt }) {
  const fullTitle = `${title} | Infinite Home Lending`;
  const locale = lang === 'es' ? 'es_US' : 'en_US';
  const altLocale = lang === 'es' ? 'en_US' : 'es_US';
  const imageUrl = BASE + ogImage;
  const tags = [
    `<meta property="og:type" content="${esc(ogType)}">`,
    `<meta property="og:site_name" content="Infinite Home Lending">`,
    `<meta property="og:locale" content="${locale}">`,
    `<meta property="og:locale:alternate" content="${altLocale}">`,
    `<meta property="og:title" content="${esc(fullTitle)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${BASE}${url}">`,
    `<meta property="og:image" content="${esc(imageUrl)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(fullTitle)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(imageUrl)}">`,
  ];
  if (ogType === 'article' && publishedAt) {
    tags.push(`<meta property="article:published_time" content="${esc(publishedAt)}">`);
  }
  if (ogType === 'article' && modifiedAt) {
    tags.push(`<meta property="article:modified_time" content="${esc(modifiedAt)}">`);
  }
  return tags.join('');
}

function buildBreadcrumbSchema(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: BASE + item.path,
    })),
  };
}

// The static guide shell must load the same web fonts as the SPA rather than relying on system fallbacks.
const BRAND_FONT_LINKS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&amp;family=Inter:wght@300;400;500;600;700&amp;display=swap">';

const STATIC_STYLES = [
  '*{box-sizing:border-box}',
  'body{margin:0;background:#faf9f6;color:#0a192f;font:17px/1.72 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}',
  '.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:12px;background:#fff;color:#0a192f;padding:8px 14px;border:2px solid #c5a059;border-radius:6px;z-index:10}',
  'header.site-header{background:#fff;border-bottom:1px solid rgba(197,160,89,.35)}',
  '.header-inner{max-width:960px;margin:auto;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}',
  '.brand img{height:54px;width:auto;display:block;object-fit:contain}',
  '.site-nav{display:flex;align-items:center;gap:18px;flex-wrap:wrap;font-size:.9rem;font-weight:500}',
  '.site-nav a{color:#0a192f;text-decoration:none}.site-nav a:hover{color:#9a7b3b;text-decoration:underline;text-underline-offset:4px}',
  'main{max-width:820px;margin:0 auto;padding:32px 24px 56px}',
  '.crumb-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:24px;font-size:.875rem;color:#475569}',
  '.crumb-list{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
  '.crumb-list li+li::before{content:"/";margin-right:6px;color:#c5a059}',
  '.crumb-list a{color:#0a192f;text-decoration:none}.crumb-list a:hover{text-decoration:underline;text-underline-offset:3px}',
  '.lang-pill{display:inline-block;padding:4px 12px;border:1px solid #c5a059;border-radius:999px;font-size:.8rem;font-weight:600;color:#0a192f;text-decoration:none;background:#fff}',
  '.lang-pill:hover{background:#0a192f;color:#fff}',
  '.eyebrow{font-size:.75rem;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#9a7b3b;margin:0 0 10px}',
  'h1,h2{font-family:Georgia,"Times New Roman",serif;color:#0a192f;line-height:1.18;letter-spacing:-.015em}',
  'h1{font-size:clamp(1.9rem,4.5vw,2.75rem);margin:0 0 14px}',
  'h2{font-size:clamp(1.3rem,2.6vw,1.65rem);margin:2.1em 0 .6em;padding-top:.4em;border-top:1px solid rgba(10,25,47,.08)}',
  'p{margin:0 0 1.05em;color:#1e293b}',
  'a{color:#0a192f;text-underline-offset:4px}',
  '.byline{font-size:.875rem;color:#475569;padding:12px 0 18px;margin-bottom:24px;border-bottom:2px solid rgba(197,160,89,.45)}',
  '.featured-media{margin:0 0 28px}.featured-media img{width:100%;height:auto;display:block;border-radius:12px;border:1px solid rgba(10,25,47,.08)}',
  '.article-card{background:#fff;border:1px solid rgba(10,25,47,.08);border-radius:14px;padding:24px 26px;margin-bottom:20px;box-shadow:0 4px 18px rgba(10,25,47,.04)}',
  '.article-card h2{border-top:none;padding-top:0;margin-top:0}',
  '.disclosure{background:#f3efe6;border-left:3px solid #c5a059;padding:14px 18px;border-radius:0 8px 8px 0;font-size:.875rem;color:#334155;margin:28px 0}',
  '.sources{padding-left:20px;color:#334155;font-size:.92rem}.sources li{margin-bottom:8px}',
  '.cta-box{margin-top:32px;padding:24px;background:#0a192f;color:#fff;border-radius:12px}',
  '.cta-box p{color:rgba(255,255,255,.85);margin-bottom:14px}',
  '.cta{display:inline-block;background:#c5a059;color:#0a192f;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px}',
  '.cta:hover{background:#d4b36e}',
  'footer.site-footer{background:#0a192f;color:rgba(255,255,255,.82);font-size:.85rem;border-top:3px solid #c5a059}',
  '.footer-inner{max-width:960px;margin:auto;padding:28px 24px;display:flex;flex-direction:column;gap:10px}',
  '.footer-inner a{color:#e6c989;text-decoration:none}.footer-inner a:hover{text-decoration:underline}',
  '.footer-eq{display:flex;align-items:center;gap:8px}',
  '@media (max-width:600px){main{padding:24px 16px 40px}.header-inner{padding:14px 16px}.brand img{height:44px}.article-card{padding:18px}}',
 
  'body{background:#fff;font-family:Inter,system-ui,-apple-system,sans-serif;color:#0a192f}',
  '.header-inner{max-width:1240px;padding:20px 32px;min-height:108px}.brand img{height:72px}.site-nav{gap:24px;text-transform:uppercase;letter-spacing:.10em;font-size:.76rem}.site-nav a[aria-current=page]{color:#896b36}',
  'main{max-width:1120px;padding:40px 32px 80px}.crumb-bar{margin-bottom:24px}.lang-pill{padding:7px 15px}',
  'h1,h2,h3{font-family:"Cormorant Garamond",Georgia,serif;letter-spacing:-.035em;font-weight:600}h1{font-size:clamp(2.5rem,5vw,4.4rem);line-height:1.03}',
  '.library-hero{display:grid;grid-template-columns:1.08fr .92fr;min-height:390px;overflow:hidden;border:1px solid #e8e4dc;border-radius:24px;background:#faf9f6;box-shadow:0 16px 50px #0a192f0c;margin-bottom:48px}',
  '.library-hero-copy{padding:clamp(26px,5vw,64px);align-self:center}.library-hero-copy p:not(.eyebrow){font-size:1.05rem;color:#475569;max-width:39ch}.library-hero img{width:100%;height:100%;object-fit:cover;min-height:220px}.eyebrow{color:#896b36}',
  '.library-label{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 20px}.library-label h2{margin:0;padding:0;border:0;font-size:2.3rem}.library-count{font-size:.8rem;color:#475569;border:1px solid #e6e2d8;border-radius:50px;padding:4px 13px}',
  '.guide-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}.article-card{padding:0;overflow:hidden;margin:0;display:flex;flex-direction:column;border-radius:18px;box-shadow:0 6px 24px #0a192f09}.article-card img{width:100%;aspect-ratio:16/10;object-fit:cover}.card-copy{padding:24px;display:flex;flex-direction:column;flex:1}.card-copy h2{font-size:1.75rem;line-height:1.15;margin:8px 0 12px}.card-copy h2 a{text-decoration:none}.card-copy p{font-size:.94rem;color:#475569;line-height:1.6}.read-link{margin-top:auto;font-weight:700;font-size:.88rem;color:#0b2a4a}.article-card:hover{border-color:#c5a059;box-shadow:0 12px 30px #0a192f14}',
  '.empty-library{padding:42px;border:1px dashed #d9c9a9;border-radius:18px;text-align:center;background:#faf9f6}.empty-library h2{margin:0 0 10px;border:none;padding:0;font-size:2rem}.empty-library p{color:#475569;margin:0 auto;max-width:55ch}',
  'main>article:not(.article-card){max-width:820px;margin:0 auto}main>article:not(.article-card)>h1{font-size:clamp(2.4rem,5vw,3.8rem)}.byline{padding-bottom:22px}.featured-media img{border-radius:20px}.cta-box{padding:clamp(24px,4vw,42px);margin-top:42px;border-radius:20px}.cta-box p{font-size:1.14rem}.cta{border-radius:10px}.footer-inner{max-width:1240px;padding:38px 32px}',
  'a:focus-visible{outline:3px solid #c5a059;outline-offset:4px} @media(max-width:850px){.guide-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.library-hero{grid-template-columns:1fr}.library-hero img{max-height:280px}.header-inner{min-height:auto;padding:16px 24px}.site-nav{gap:12px}} @media(max-width:600px){main{padding:24px 16px 48px}.guide-grid{grid-template-columns:1fr}.library-hero{min-height:0;border-radius:18px}.header-inner{padding:14px 16px}.brand img{height:52px}.site-nav{font-size:.68rem}.empty-library{padding:24px}.library-label h2{font-size:2rem}.footer-inner{padding:24px 16px}}',
  '.flagship-hero{grid-template-columns:1fr 1fr;background:#0a192f;color:white;border:0;border-radius:20px;min-height:500px;margin:0 0 56px;box-shadow:0 22px 60px #0a192f19}.flagship-hero .library-hero-copy{padding:clamp(32px,5vw,64px);position:relative;z-index:1}.flagship-hero .eyebrow{color:#e2c27b;letter-spacing:.16em;font-size:.72rem;margin-bottom:22px}.flagship-hero h1{color:#fff;font-size:clamp(2.5rem,4.4vw,4.35rem);line-height:1.02;font-weight:600;max-width:14ch;margin-bottom:24px}.flagship-hero .library-hero-copy p:not(.eyebrow){color:#dce3ed;line-height:1.65;font-size:1rem;max-width:42ch;margin-bottom:28px}.hero-photo{position:relative;min-width:0;min-height:440px;overflow:hidden}.hero-photo img{position:absolute;inset:0;width:100%;height:100%;max-height:none;object-fit:cover;object-position:85% center}.hero-photo:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0a192f35,transparent 25%);pointer-events:none}.hero-actions{display:flex;align-items:center;gap:18px;flex-wrap:wrap}.hero-actions .cta{background:#d6b56c;border:1px solid #e2c27b;display:inline-flex;gap:12px;align-items:center}.hero-secondary{font-size:.85rem;color:white;text-decoration:none;border-bottom:1px solid #ffffff70;padding-bottom:3px}.hero-trust{display:flex;gap:18px;flex-wrap:wrap;border-top:1px solid #ffffff28;margin-top:32px;padding-top:18px;font-size:.73rem;letter-spacing:.08em;text-transform:uppercase;color:#c8d3e2}.hero-trust span+span{color:#e2c27b}@media(max-width:850px){.flagship-hero{grid-template-columns:1fr;min-height:0}.hero-photo{min-height:320px}.hero-photo img{max-height:none;object-position:75% 45%}.hero-photo:after{background:none}.flagship-hero h1{max-width:18ch}}@media(max-width:600px){.flagship-hero{border-radius:16px;margin-bottom:36px}.flagship-hero .library-hero-copy{padding:30px 24px}.hero-photo{min-height:250px}.hero-trust{margin-top:25px}.hero-actions{gap:14px}.flagship-hero h1{font-size:2.55rem}}',
  '.flagship-hero{--home-hero-unit:clamp(14px,1.4vw,16px);font-family:"Inter",ui-sans-serif,system-ui,sans-serif}.flagship-hero h1{font-family:"Cormorant Garamond",Georgia,serif;font-weight:600;letter-spacing:-.02em;line-height:1.08;font-size:calc(var(--home-hero-unit)*2.5);max-width:20ch}.flagship-hero .library-hero-copy p:not(.eyebrow){font-size:calc(var(--home-hero-unit)*1.125);line-height:1.7}.flagship-hero .hero-actions a{font-family:"Inter",ui-sans-serif,system-ui,sans-serif;font-size:calc(var(--home-hero-unit)*.75);font-weight:700;letter-spacing:.14em;text-transform:uppercase}.flagship-hero .hero-trust{font-size:calc(var(--home-hero-unit)*.8125);line-height:1.5}@media(min-width:640px){.flagship-hero h1{font-size:calc(var(--home-hero-unit)*3)}.flagship-hero .library-hero-copy p:not(.eyebrow){font-size:calc(var(--home-hero-unit)*1.25)}}@media(min-width:768px){.flagship-hero h1{font-size:calc(var(--home-hero-unit)*3.25)}}@media(min-width:1024px){.flagship-hero h1{font-size:calc(var(--home-hero-unit)*3.75)}}@media(min-width:1280px){.flagship-hero h1{font-size:calc(var(--home-hero-unit)*4)}}',
  '.editorial-article{--navy:#0b2a4a;--gold:#c5a059;--ivory:#faf7f0}main>article.editorial-article{max-width:none}.editorial-hero{display:grid;grid-template-columns:1.15fr .85fr;min-height:360px;background:var(--navy);border-radius:22px;overflow:hidden;margin-bottom:40px;box-shadow:0 12px 34px #0b2a4a12}.editorial-hero-copy{padding:clamp(28px,4.2vw,54px);align-self:center;min-width:0}.editorial-hero .eyebrow{color:#e8c982;letter-spacing:.14em;font-size:.7rem;margin-bottom:20px}.editorial-hero h1{color:#fff;font-size:clamp(2rem,3.7vw,3.35rem);font-weight:600;line-height:1.08;overflow-wrap:break-word}.editorial-deck{color:#e2e9f1;font-size:1.05rem;line-height:1.55;margin:20px 0 26px}.editorial-publisher{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;border-top:1px solid #ffffff35;padding-top:16px;color:#e2e9f1;font-size:.78rem}.editorial-publisher a{color:#f0d59e;text-decoration:none;font-weight:700}.editorial-hero .featured-media{margin:0;min-width:0;position:relative;min-height:360px}.editorial-hero .featured-media img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;border:0;border-radius:0}.editorial-hero .featured-media img[src="/knowledge/mortgage-guides-couple.webp"]{object-position:88% center}.editorial-layout{display:grid;grid-template-columns:minmax(200px,245px) minmax(0,1fr);gap:clamp(24px,4vw,54px);align-items:start}.editorial-sidebar{position:sticky;top:20px;min-width:0}.editorial-contents,.editorial-resources{border:1px solid #e7ddca;border-radius:14px;padding:22px;background:var(--ivory);margin-bottom:20px}.editorial-kicker{font:700 .72rem/1.4 Inter,system-ui,sans-serif;letter-spacing:.12em;color:#896b36;margin:0 0 14px}.editorial-contents ol{padding-left:20px;margin:0;color:#896b36;font-size:.87rem;line-height:1.5}.editorial-contents li{padding:5px 0 7px 3px}.editorial-contents a{color:var(--navy);text-decoration:none}.editorial-contents a:hover{text-decoration:underline}.editorial-resources{background:#fff}.editorial-resources p:not(.editorial-kicker){font-size:.9rem;line-height:1.6}.editorial-resources a{font-size:.88rem;font-weight:700;color:var(--navy)}.editorial-reading{min-width:0;max-width:760px}.editorial-reading .editorial-section{scroll-margin-top:24px;padding:0 0 22px;margin:0 0 24px;border-bottom:1px solid #ece7dd}.editorial-reading .editorial-section h2{border:0;margin:0 0 13px;padding:0;font-size:clamp(1.65rem,2.65vw,2.1rem);line-height:1.15;color:var(--navy)}.editorial-reading .editorial-section p{font-size:1.04rem;line-height:1.78;margin:0 0 1em}.editorial-reading .editorial-section:first-child{background:#faf7f0;border:0;border-left:4px solid var(--gold);border-radius:0 12px 12px 0;padding:clamp(20px,3vw,30px);margin-bottom:34px}.editorial-reading .editorial-section:first-child p:last-child{margin-bottom:0}.editorial-reading .sources a{overflow-wrap:anywhere}.editorial-reading .cta-box{margin-bottom:0}@media(max-width:850px){.editorial-hero{grid-template-columns:1fr;min-height:0}.editorial-hero .featured-media{min-height:240px;aspect-ratio:16/9}.editorial-layout{grid-template-columns:1fr;gap:26px}.editorial-sidebar{position:static}.editorial-contents ol{columns:2;column-gap:24px}.editorial-resources{padding:16px 22px;margin-bottom:0}.editorial-resources p:not(.editorial-kicker){display:inline;margin-right:9px}.editorial-reading{max-width:none}}@media(max-width:500px){.editorial-hero{border-radius:16px;margin-bottom:24px}.editorial-hero-copy{padding:28px 22px}.editorial-hero h1{font-size:2.15rem}.editorial-hero .featured-media{min-height:190px}.editorial-contents ol{columns:1}.editorial-publisher{font-size:.76rem}.editorial-reading .editorial-section p{font-size:1rem}.editorial-layout{gap:16px}}',
  // Typography mirrors src/index.css and src/pages/KnowledgeCenter.tsx.
  'html{font-size:clamp(14px,1.4vw,16px);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility}',
  ':root{--font-sans:"Inter",ui-sans-serif,system-ui,sans-serif;--font-heading:"Cormorant Garamond",serif}body{font-family:var(--font-sans);font-size:1rem;line-height:1.65;font-weight:400}h1,h2,h3,.flagship-hero h1{font-family:var(--font-heading);font-weight:600}',
  '.site-nav{font-family:var(--font-sans);font-size:11px;font-weight:600;letter-spacing:.14em}.crumb-bar{font-size:13px}.editorial-hero .eyebrow,.editorial-kicker{font-family:var(--font-sans);font-size:11px;font-weight:600;letter-spacing:.14em}',
  // Article display follows the Knowledge Center page title, intro, and section/context typography.
  '.editorial-hero h1{font-family:var(--font-heading);font-size:2.35rem;font-weight:600;line-height:1.06;letter-spacing:-.035em}.editorial-deck{font-family:var(--font-sans);font-size:1.125rem;font-weight:300;line-height:1.625}.editorial-reading h2,.editorial-reading .editorial-section h2{font-family:var(--font-heading);font-size:1.875rem;font-weight:600;line-height:1.1;letter-spacing:-.03em}.editorial-reading .editorial-section p{font-family:var(--font-sans);font-size:16px;line-height:1.65;font-weight:400}.editorial-publisher,.editorial-contents ol{font-size:13px}.editorial-resources p:not(.editorial-kicker),.editorial-resources a{font-size:14px}.editorial-reading .sources{font-size:14px}.editorial-reading .disclosure{font-size:13px;line-height:1.65}',
  '.worksheet-table{max-width:100%;overflow-x:auto;margin:1.2em 0;background:white;border:1px solid #dfd8c9;border-radius:8px}.worksheet-table table{border-collapse:collapse;width:100%;font:inherit;font-size:.88rem}.worksheet-table th,.worksheet-table td{padding:10px 12px;text-align:left;border-bottom:1px solid #e7e2d8;vertical-align:top}.worksheet-table th{background:#0b2a4a;color:#fff}.worksheet-table tbody tr:nth-child(even){background:#faf7f0}.worksheet-table td:not(:first-child){white-space:nowrap}.worksheet-table:focus-visible{outline:2px solid #0b2a4a}.source-note{font-size:.85rem;color:#526071}',
  '@media(min-width:640px){.editorial-hero h1{font-size:3rem}.editorial-deck{font-size:1.25rem}.editorial-reading h2,.editorial-reading .editorial-section h2{font-size:2.25rem}.editorial-reading .editorial-section p{font-size:17px}}@media(min-width:1024px){.editorial-hero h1{font-size:3.25rem}}',
].join('');

function shell(lang, title, desc, url, body, extra = '', social = {}) {
  const es = lang === 'es';
  const socialMeta = buildSocialMeta({
    lang,
    title,
    desc,
    url,
    ogType: social.ogType || 'website',
    ogImage: social.ogImage || DEFAULT_OG_IMAGE,
    publishedAt: social.publishedAt,
    modifiedAt: social.modifiedAt,
  });
  return `<!doctype html><html lang="${lang}"><head><script defer src="/ihl-analytics.js"></script><script defer src="/ihl-metricool.js"></script><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Infinite Home Lending</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${BASE}${url}">${socialMeta}${extra}${BRAND_FONT_LINKS}<style>${STATIC_STYLES}</style></head><body><a class="skip" href="#main">${es ? 'Ir al contenido' : 'Skip to content'}</a><header class="site-header"><div class="header-inner"><a class="brand" href="/${es ? 'ES' : ''}"><img src="${PUBLISHER_LOGO}" alt="Infinite Home Lending"></a><nav class="site-nav" aria-label="${es ? 'Navegación principal' : 'Primary navigation'}"><a href="/${es ? 'ES' : ''}">${es ? 'Inicio' : 'Home'}</a><a href="/knowledge-center">${es ? 'Centro de Conocimiento' : 'Knowledge Center'}</a><a href="/solutions">${es ? 'Soluciones hipotecarias' : 'Loan Solutions'}</a><a href="/how-it-works">${es ? 'Cómo trabajamos' : 'How We Work'}</a><a href="/smart-tools">${es ? 'Herramientas' : 'Smart Tools'}</a><a href="/contact">${es ? 'Contáctenos' : 'Contact Us'}</a></nav></div></header><main id="main">${body}</main><footer class="site-footer"><div class="footer-inner"><div><strong>Infinite Home Lending, L.L.C.</strong> · NMLS #2831765 · ${es ? 'Maryland, D.C. y Virginia' : 'Maryland, DC &amp; Virginia'}</div><div class="footer-eq"><img src="/equal-housing.png" width="22" height="22" alt="${es ? 'Igualdad de oportunidades de vivienda' : 'Equal Housing Opportunity'}"><span>${es ? 'Préstamos a su medida. Posibilidades infinitas.' : 'Tailored Lending. Infinite Possibilities.'}</span></div><div><a href="/privacy-policy">${es ? 'Política de privacidad' : 'Privacy Policy'}</a> · <a href="/terms-of-use">${es ? 'Términos de uso' : 'Terms of Use'}</a> · <a href="/licensing">${es ? 'Información de licencias' : 'Licensing Information'}</a> · <a href="/knowledge-center">${es ? 'Centro de Conocimiento' : 'Knowledge Center'}</a></div></div></footer><script id="hs-script-loader" async defer src="https://js-na2.hs-scripts.com/246447376.js"></script></body></html>`;
}

export function renderArticle(a, other, approval, release = null) {
  const es = a.lang === 'es';
  const url = articlePath(a);
  const alt = articlePath(other);
  const ogImage = editorialImage(a);
  const publishedAt = release?.releasedAt || approval.publishAt;
  const modifiedAt = latestModifiedAt(approval, release);
  const hasRevision = Array.isArray(approval.revisions) && approval.revisions.length > 0;
  // The verified individual remains in the approval ledger; public guides are corporate editorial content.

  const breadcrumbs = [
    { name: es ? 'Inicio' : 'Home', path: es ? '/ES' : '/' },
    { name: es ? 'Centro de Conocimiento' : 'Knowledge Center', path: '/knowledge-center' },
    { name: es ? 'Guías hipotecarias' : 'Mortgage guides', path: `/knowledge-center/articles/${a.lang}` },
    { name: a.title, path: url },
  ];

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: a.title,
    description: a.description,
    inLanguage: a.lang,
    image: BASE + ogImage,
    datePublished: publishedAt,
    dateModified: modifiedAt,
    author: {
      '@type': 'Organization',
      name: 'Infinite Home Lending, L.L.C.',
      url: BASE + '/about',
      identifier: {
        '@type': 'PropertyValue',
        propertyID: 'NMLS',
        value: '2831765',
      },
    },
    publisher: {
      '@type': 'Organization',
      name: 'Infinite Home Lending, L.L.C.',
      url: BASE,
      logo: {
        '@type': 'ImageObject',
        url: BASE + PUBLISHER_LOGO,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': BASE + url,
    },
  };

  const breadcrumbSchema = buildBreadcrumbSchema(breadcrumbs);
  const extra =
    `<link rel="alternate" hreflang="${a.lang}" href="${BASE}${url}">` +
    `<link rel="alternate" hreflang="${other.lang}" href="${BASE}${alt}">` +
    jsonLd(articleSchema) +
    jsonLd(breadcrumbSchema);

  const related = a.relatedLinks?.length
    ? `<section><h2>${es ? 'Conoce IHL' : 'Explore IHL'}</h2><ul>${a.relatedLinks
        .map((link) => `<li><a href="${esc(link.href)}">${esc(link.label)}</a></li>`)
        .join('')}</ul></section>`
    : '';

  const publishedDate = day(new Date(publishedAt));
  const updatedDate = hasRevision
    ? ` · ${es ? 'Actualizado' : 'Updated'} ${esc(modifiedAt.slice(0, 10))}`
    : '';
  const publisherLine = `<a href="/about">Infinite Home Lending</a><span>${es ? 'Publicado' : 'Published'} <time datetime="${esc(publishedAt)}">${esc(publishedDate)}</time>${updatedDate}</span>`;

  const crumbNav = `<div class="crumb-bar"><nav aria-label="Breadcrumb"><ol class="crumb-list">${breadcrumbs
    .map((c, idx) =>
      idx === breadcrumbs.length - 1
        ? `<li aria-current="page">${esc(c.name)}</li>`
        : `<li><a href="${esc(c.path)}">${esc(c.name)}</a></li>`
    )
    .join('')}</ol></nav><a class="lang-pill" href="${alt}" lang="${other.lang}">${es ? 'English' : 'Español'}</a></div>`;

  const imageAlt = a.featuredImage?.alt || (ogImage === EDITORIAL_IMAGE
    ? (es ? 'Pareja revisando información de financiamiento en su computadora portátil' : 'Couple reviewing home financing information on a laptop')
    : '');
  const featuredMedia = `<figure class="featured-media"><img src="${esc(ogImage)}" alt="${esc(imageAlt)}" loading="eager" fetchpriority="high"></figure>`;
  const contents = `<nav class="editorial-contents" aria-label="${es ? 'Contenido de la guía' : 'Guide contents'}"><p class="editorial-kicker">${es ? 'EN ESTA GUÍA' : 'IN THIS GUIDE'}</p><ol>${a.sections.map((s, i) => `<li><a href="#section-${i + 1}">${esc(s.heading)}</a></li>`).join('')}</ol></nav>`;
  const worksheet = a.editorial?.format === 'worksheet-v1' ? a.editorial : null;
  const toolsPanel = worksheet ? `<aside class="editorial-resources"><p class="editorial-kicker">${esc(worksheet.callout.heading)}</p><p>${esc(worksheet.callout.text)}</p><a href="/smart-tools">${esc(worksheet.callout.link_label)} &rarr;</a></aside>` : `<aside class="editorial-resources"><p class="editorial-kicker">${es ? 'PLANIFIQUE CON CONFIANZA' : 'PLAN WITH CONFIDENCE'}</p><p>${es ? 'Explore nuestras herramientas hipotecarias gratuitas y conozca sus opciones.' : 'Explore our free mortgage tools and understand your options.'}</p><a href="/smart-tools">${es ? 'Explorar herramientas' : 'Explore Smart Tools'} &rarr;</a></aside>`;

  const body = `${crumbNav}<article class="editorial-article"><header class="editorial-hero"><div class="editorial-hero-copy"><p class="eyebrow">${es ? 'LA BIBLIOTECA EDITORIAL DE IHL' : 'THE IHL EDITORIAL LIBRARY'}</p><h1>${esc(a.title)}</h1><p class="editorial-deck">${esc(a.description)}</p><div class="editorial-publisher">${publisherLine}</div></div>${featuredMedia}</header><div class="editorial-layout"><div class="editorial-sidebar">${contents}${toolsPanel}</div><div class="editorial-reading">${a.sections
    .map(
      (s, i) =>
        `<section id="section-${i + 1}" class="editorial-section"><h2>${esc(s.heading)}</h2>${s.paragraphs.map((p) => worksheet ? renderWorksheetBlock(p, a.lang) : `<p>${esc(p)}</p>`).join('')}</section>`
    )
    .join('')}${related}<section><h2>${es ? 'Fuentes' : 'Sources'}</h2>${worksheet ? `<p class="source-note">${esc(worksheet.sourceNote)}</p>` : ''}<ul class="sources">${a.sources
    .map((s) => `<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.label)}</a> (${esc(s.checkedOn)})</li>`)
    .join('')}</ul></section><aside class="disclosure">${esc(a.disclosure)}</aside><div class="cta-box"><p>${worksheet ? esc(worksheet.cta.text) : es ? '¿Tienes preguntas sobre cómo esto aplica a tu situación? Conversemos sin compromiso.' : 'Have questions about how this applies to your situation? Let’s talk through your options — no obligation.'}</p><a class="cta" href="${esc(worksheet ? worksheet.cta.url : worksheetCTAPath(a))}">${worksheet ? esc(worksheet.cta.label) : es ? 'Conversemos sobre tus opciones' : 'Discuss your mortgage options'}</a></div></div></div></article>`;

  return shell(a.lang, a.title, a.description, url, body, extra, {
    ogType: 'article',
    ogImage,
    publishedAt,
    modifiedAt,
  });
}

export function buildGuides(root = ROOT) {
  const queue = loadQueue(root);
  const receipts = released(root, queue);
  const items = receipts.map((r) => ({ item: queue.find((x) => x.id === r.id), receipt: r }));
  const output = path.join(root, 'dist/knowledge-center/articles');
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  const urls = [];

  for (const { item, receipt } of items) {
    for (const a of item.pair) {
      const dir = path.join(root, 'dist', articlePath(a));
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        path.join(dir, 'index.html'),
        renderArticle(a, item.pair.find((b) => b.lang !== a.lang), item.approval, receipt)
      );
      urls.push({ url: BASE + articlePath(a), date: latestModifiedAt(item.approval, receipt).slice(0, 10) });
    }
  }

  for (const lang of ['en', 'es']) {
    const es = lang === 'es';
    const otherLang = es ? 'en' : 'es';
    const title = es ? 'Guías hipotecarias' : 'Mortgage Guides';
    const desc = es
      ? 'Guías hipotecarias revisadas por Infinite Home Lending para ayudarle a tomar decisiones informadas.'
      : 'Reviewed mortgage guides from Infinite Home Lending to help you make informed home financing decisions.';
    const list = items.flatMap(({ item }) => item.pair).filter((a) => a.lang === lang);
    const url = `/knowledge-center/articles/${lang}`;
    const altUrl = `/knowledge-center/articles/${otherLang}`;
    const breadcrumbs = [
      { name: es ? 'Inicio' : 'Home', path: es ? '/ES' : '/' },
      { name: es ? 'Centro de Conocimiento' : 'Knowledge Center', path: '/knowledge-center' },
      { name: title, path: url },
    ];
    const extra =
      (list.length ? '' : '<meta name="robots" content="noindex,follow">') +
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&amp;family=Inter:wght@400;500;600;700&amp;display=swap">' +
      `<link rel="alternate" hreflang="${lang}" href="${BASE}${url}">` +
      `<link rel="alternate" hreflang="${otherLang}" href="${BASE}${altUrl}">` +
      jsonLd(buildBreadcrumbSchema(breadcrumbs));

    const crumbNav = `<div class="crumb-bar"><nav aria-label="Breadcrumb"><ol class="crumb-list">${breadcrumbs
      .map((c, idx) =>
        idx === breadcrumbs.length - 1
          ? `<li aria-current="page">${esc(c.name)}</li>`
          : `<li><a href="${esc(c.path)}">${esc(c.name)}</a></li>`
      )
      .join('')}</ol></nav><a class="lang-pill" href="${altUrl}" lang="${otherLang}">${es ? 'English' : 'Español'}</a></div>`;

    const body = `${crumbNav}<section class="library-hero flagship-hero"><div class="library-hero-copy"><p class="eyebrow">${es ? 'CENTRO DE CONOCIMIENTO · GUÍAS HIPOTECARIAS' : 'KNOWLEDGE CENTER · MORTGAGE GUIDES'}</p><h1>${es ? 'Conocimiento que le acerca a su hogar.' : 'Knowledge that brings you closer to home.'}</h1><p>${es ? 'Comprenda sus opciones, descubra nuevas posibilidades y avance con confianza. Guías revisadas por profesionales hipotecarios.' : 'Understand your options, discover new possibilities, and move forward with confidence. Guides reviewed by mortgage professionals.'}</p><div class="hero-actions"><a class="cta" href="#library-heading">${es ? 'Explorar las guías' : 'Explore the guides'} <span aria-hidden="true">↗</span></a><a class="hero-secondary" href="/knowledge-center">${es ? 'Centro de Conocimiento' : 'Knowledge Center'} <span aria-hidden="true">→</span></a></div><div class="hero-trust"><span>${es ? 'Educación sin presión' : 'Education without pressure'}</span><span>MD · VA · DC</span></div></div><div class="hero-photo"><img src="/knowledge/mortgage-guides-inclusive-couple.webp" alt="${es ? 'Pareja sonriente consultando información en su computadora portátil' : 'Smiling couple exploring information on their laptop'}" loading="eager" fetchpriority="high"></div></section><section aria-labelledby="library-heading"><div class="library-label"><h2 id="library-heading">${es ? 'Últimas guías' : 'Latest guides'}</h2><span class="library-count">${list.length} ${es ? (list.length === 1 ? 'guía' : 'guías') : (list.length === 1 ? 'guide' : 'guides')}</span></div>${list.length ? `<div class="guide-grid">${[...list].reverse().map(a => `<article class="article-card"><img src="${esc(editorialImage(a))}" alt="${esc(a.featuredImage?.alt || '')}" loading="lazy"><div class="card-copy"><span class="eyebrow">${es ? 'Guía revisada' : 'Reviewed guide'}</span><h2><a href="${articlePath(a)}">${esc(a.title)}</a></h2><p>${esc(a.description)}</p><a class="read-link" href="${articlePath(a)}" aria-label="${esc(a.title)}">${es ? 'Leer guía' : 'Read guide'} &rarr;</a></div></article>`).join('')}</div>` : `<div class="empty-library"><h2>${es ? 'Próximamente: nuevas guías' : 'New guides are on the way'}</h2><p>${es ? 'Estamos preparando artículos revisados. Mientras tanto, explore nuestras herramientas y recursos educativos.' : 'We are preparing reviewed articles. In the meantime, explore our educational tools and resources.'}</p></div>`}</section><div class="cta-box"><p>${es ? '¿Prefiere hablar directamente con un asesor?' : 'Prefer to talk directly with an advisor?'}</p><a class="cta" href="${es ? '/free-consultation/ES' : '/free-consultation'}">${es ? 'Conversemos' : 'Start a conversation'}</a></div>`;

    const dir = path.join(output, lang);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'index.html'), shell(lang, title, desc, url, body, extra, { ogType: 'website' }));
    if (list.length) urls.push({ url: BASE + url });
  }

  const sitemap = path.join(root, 'dist/sitemap.xml');
  let xml = readFileSync(sitemap, 'utf8');
  if (!xml.includes('</urlset>')) throw Error('Missing sitemap urlset');
  for (const u of urls) {
    if (!xml.includes(`<loc>${esc(u.url)}</loc>`)) {
      xml = xml.replace(
        '</urlset>',
        `<url><loc>${esc(u.url)}</loc>${u.date ? `<lastmod>${u.date}</lastmod>` : ''}</url>\n</urlset>`
      );
    }
  }
  writeFileSync(sitemap, xml);
  return items.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  switch (process.argv[2]) {
    case 'release':
      console.log(`Release records: ${releaseDue().length}`);
      break;
    case 'revise': {
      const id = process.argv[3];
      if (!id) throw Error('Usage: node scripts/knowledge-publishing.mjs revise <article-id>');
      const r = reviseRelease(id);
      console.log(`Revised ${r.id} -> ${r.contentSha256} (${r.lastRevisedAt})`);
      break;
    }
    case 'build':
      console.log(`Built ${buildGuides()} bilingual topics`);
      break;
    case 'hash':
      for (const x of loadQueue()) console.log(x.id, digest(x.pair));
      break;
    default:
      throw Error('Use build, release, revise <id>, or hash');
  }
}
