import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = path.join(ROOT, '.local', 'knowledge-drafts');

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

export function decodeEntities(str) {
  return String(str).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, code) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      const n = Number.parseInt(code.slice(2), 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    if (code.startsWith('#')) {
      const n = Number.parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return NAMED_ENTITIES[code] ?? m;
  });
}

export function slugify(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const normalizeTitle = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function collectSafeHttpsSource(url, label, sources, seenUrls) {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:' || u.username || u.password) return;
    if (/(^|\.)trysoro\.com$/i.test(u.hostname)) return;
    const clean = u.href;
    if (seenUrls.has(clean)) return;
    seenUrls.add(clean);
    sources.push({
      label: (label || u.hostname).trim().slice(0, 140),
      url: clean,
      checkedOn: '',
    });
  } catch {
    // Ignore malformed or non-URL links
  }
}

function cleanInlineMarkdown(line, sources, seenUrls) {
  let out = line;
  // Remove markdown images
  out = out.replace(/!\[([^\]]*)\]\([^)]*\)/g, '');
  // Convert markdown links [label](url) to plain text while recording candidate HTTPS sources
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, label, url) => {
    collectSafeHttpsSource(url, label, sources, seenUrls);
    return label;
  });
  // Strip inline code, bold, italic, strikethrough, residual HTML tags
  out = out.replace(/`([^`]+)`/g, '$1');
  out = out.replace(/(\*\*|__)(.*?)\1/g, '$2');
  out = out.replace(/(\*|_)(.*?)\1/g, '$2');
  out = out.replace(/~~(.*?)~~/g, '$1');
  out = out.replace(/<[^>]+>/g, '');
  return decodeEntities(out).replace(/\s+/g, ' ').trim();
}

export function parseMarkdownDraft(raw, fallbackSlug = '') {
  let body = String(raw || '').replace(/\r\n/g, '\n');
  const meta = {};
  const fmMatch = body.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fmMatch) {
    for (const line of fmMatch[1].split('\n')) {
      const m = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
      if (m) {
        meta[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, '');
      }
    }
    body = body.slice(fmMatch[0].length);
  }

  // Strip fenced code blocks (not supported in plain-text article schema)
  body = body.replace(/```[\s\S]*?```/g, '\n');

  const sources = [];
  const seenUrls = new Set();
  let title = meta.title || '';
  const description = meta.description || meta.meta_description || meta.excerpt || '';
  const sections = [];
  let currentHeading = '';
  let currentParas = [];
  let paraBuffer = [];

  const flushPara = () => {
    if (!paraBuffer.length) return;
    const text = cleanInlineMarkdown(paraBuffer.join(' '), sources, seenUrls);
    paraBuffer = [];
    if (text) currentParas.push(text);
  };

  const flushSection = () => {
    flushPara();
    if (currentParas.length) {
      sections.push({
        heading: currentHeading || 'Overview',
        paragraphs: currentParas,
      });
    }
    currentParas = [];
  };

  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      flushPara();
      continue;
    }
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1) {
      if (!title) title = cleanInlineMarkdown(h1[1], sources, seenUrls);
      continue;
    }
    const h = line.match(/^#{2,4}\s+(.+)$/);
    if (h) {
      flushSection();
      currentHeading = cleanInlineMarkdown(h[1], sources, seenUrls);
      continue;
    }
    const listItem = line.match(/^(?:[-*+]|\d+\.)\s+(.+)$/);
    if (listItem) {
      flushPara();
      const text = cleanInlineMarkdown(listItem[1], sources, seenUrls);
      if (text) currentParas.push(text);
      continue;
    }
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      paraBuffer.push(quote[1]);
      continue;
    }
    paraBuffer.push(line);
  }
  flushSection();

  const finalTitle = title || fallbackSlug.replace(/-/g, ' ');
  const firstPara = sections[0]?.paragraphs[0] || '';
  const finalDesc = (description || firstPara).slice(0, 160).trim();
  const slug = slugify(meta.slug || finalTitle || fallbackSlug);

  return {
    title: finalTitle,
    description: finalDesc,
    slug,
    sections,
    sources,
  };
}

export function parseHtmlDraft(raw, fallbackSlug = '') {
  let html = String(raw || '');
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaDescMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);

  // Strip executable and non-content elements completely
  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

  const sources = [];
  const seenUrls = new Set();

  // Extract candidate HTTPS sources before stripping anchor tags
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = decodeEntities(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    collectSafeHttpsSource(m[1], label, sources, seenUrls);
  }

  let title = titleMatch ? decodeEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';
  const description = metaDescMatch ? decodeEntities(metaDescMatch[1]).replace(/\s+/g, ' ').trim() : '';

  const blockRe = /<(h1|h2|h3|h4|p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  const sections = [];
  let currentHeading = '';
  let currentParas = [];

  const flushSection = () => {
    if (currentParas.length) {
      sections.push({ heading: currentHeading || 'Overview', paragraphs: currentParas });
    }
    currentParas = [];
  };

  for (const m of html.matchAll(blockRe)) {
    const tag = m[1].toLowerCase();
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (tag === 'h1') {
      if (!title) title = text;
      continue;
    }
    if (tag === 'h2' || tag === 'h3' || tag === 'h4') {
      flushSection();
      currentHeading = text;
      continue;
    }
    currentParas.push(text);
  }
  flushSection();

  const finalTitle = title || fallbackSlug.replace(/-/g, ' ');
  const firstPara = sections[0]?.paragraphs[0] || '';
  const finalDesc = (description || firstPara).slice(0, 160).trim();
  const slug = slugify(fallbackSlug || finalTitle);

  return {
    title: finalTitle,
    description: finalDesc,
    slug,
    sections,
    sources,
  };
}

function loadExistingInventory(root) {
  const articlesDir = path.join(root, 'content', 'knowledge', 'articles');
  const ids = new Set();
  const slugs = new Set();
  const titles = new Set();
  if (!existsSync(articlesDir)) return { ids, slugs, titles };
  for (const file of readdirSync(articlesDir).filter((f) => f.endsWith('.json'))) {
    const a = JSON.parse(readFileSync(path.join(articlesDir, file), 'utf8'));
    if (a.id) ids.add(a.id);
    if (a.slug) slugs.add(`${a.lang}:${a.slug}`);
    if (a.title) titles.add(`${a.lang}:${normalizeTitle(a.title)}`);
  }
  return { ids, slugs, titles };
}

function resolveRealish(targetPath) {
  const abs = path.resolve(targetPath);
  const tail = [];
  let cur = abs;
  while (!existsSync(cur)) {
    const parent = path.dirname(cur);
    if (parent === cur) break;
    tail.unshift(path.basename(cur));
    cur = parent;
  }
  const base = existsSync(cur) ? realpathSync(cur) : cur;
  return tail.length ? path.join(base, ...tail) : base;
}

export function assertPrivateStagingPath(outDir, root = ROOT) {
  const realRoot = resolveRealish(root);
  const realOut = resolveRealish(outDir);
  const rel = path.relative(realRoot, realOut);
  const outsideRepo = rel.startsWith('..') || path.isAbsolute(rel);
  const insidePrivateLocal = rel === '.local' || rel.startsWith(`.local${path.sep}`);
  if (!outsideRepo && !insidePrivateLocal) {
    throw Error(
      'Refusing to write unapproved drafts into tracked repository paths. Output must be inside gitignored .local/ or outside the repository.'
    );
  }
  return realOut;
}

export function importSoroDraft({
  inputPath,
  outDir = DEFAULT_OUT,
  root = ROOT,
  lang = 'en',
  id: forcedId = '',
  slug: forcedSlug = '',
  overwrite = false,
}) {
  if (!['en', 'es'].includes(lang)) throw Error('Language must be "en" or "es"');
  const resolvedOut = assertPrivateStagingPath(outDir, root);

  const resolvedInput = path.resolve(inputPath);
  if (!existsSync(resolvedInput)) throw Error(`Input not found: ${resolvedInput}`);

  const stat = statSync(resolvedInput);
  const files = stat.isDirectory()
    ? readdirSync(resolvedInput)
        .filter((f) => /\.(md|markdown|html|htm)$/i.test(f))
        .sort()
        .map((f) => path.join(resolvedInput, f))
    : [resolvedInput];

  if (!files.length) throw Error('No .md or .html files found to import');
  if (files.length > 1 && (forcedId || forcedSlug)) {
    throw Error('--id and --slug can only be used with a single input file');
  }

  const inventory = loadExistingInventory(root);
  mkdirSync(resolvedOut, { recursive: true });
  const results = [];

  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    const baseName = path.basename(file, ext);
    const raw = readFileSync(file, 'utf8');
    const parsed =
      ext === '.html' || ext === '.htm' ? parseHtmlDraft(raw, baseName) : parseMarkdownDraft(raw, baseName);

    if (!parsed.sections.length) {
      throw Error(`No readable sections extracted from ${file}`);
    }

    const id = slugify(forcedId || parsed.slug || baseName);
    const slug = slugify(forcedSlug || parsed.slug || id);
    if (!id || !slug) throw Error(`Could not derive safe id/slug for ${file}`);

    if (inventory.ids.has(id)) throw Error(`Duplicate article id already in repository: ${id}`);
    if (inventory.slugs.has(`${lang}:${slug}`)) throw Error(`Duplicate article slug already in repository: ${lang}/${slug}`);
    if (inventory.titles.has(`${lang}:${normalizeTitle(parsed.title)}`)) {
      throw Error(`Duplicate article title already in repository: "${parsed.title}"`);
    }

    const otherLang = lang === 'en' ? 'es' : 'en';
    const primaryFile = path.join(resolvedOut, `${id}.${lang}.json`);
    const pairFile = path.join(resolvedOut, `${id}.${otherLang}.json`);
    if (!overwrite && (existsSync(primaryFile) || existsSync(pairFile))) {
      throw Error(`Draft already exists in ${resolvedOut} for id "${id}" (pass --overwrite to replace)`);
    }

    // Primary draft (fail-closed: author, authorNmls, disclosure, and source checkedOn require human review)
    const primaryDraft = {
      id,
      lang,
      slug,
      title: parsed.title,
      description: parsed.description,
      author: '',
      authorNmls: '',
      disclosure: '',
      sections: parsed.sections,
      sources: parsed.sources,
    };

    // Paired language scaffold (fail-closed until human translation & review)
    const pairScaffold = {
      id,
      lang: otherLang,
      slug: `${slug}-${otherLang}`,
      title: '',
      description: '',
      author: '',
      authorNmls: '',
      disclosure: '',
      sections: parsed.sections.map((s) => ({
        heading: '',
        paragraphs: s.paragraphs.map(() => ''),
      })),
      sources: parsed.sources,
    };

    writeFileSync(primaryFile, JSON.stringify(primaryDraft, null, 2) + '\n');
    writeFileSync(pairFile, JSON.stringify(pairScaffold, null, 2) + '\n');

    inventory.ids.add(id);
    inventory.slugs.add(`${lang}:${slug}`);
    inventory.titles.add(`${lang}:${normalizeTitle(parsed.title)}`);

    results.push({
      id,
      slug,
      lang,
      sections: parsed.sections.length,
      candidateSources: parsed.sources.length,
      files: [primaryFile, pairFile],
    });
  }

  return results;
}

function parseCliArgs(argv) {
  const opts = { inputPath: '', outDir: DEFAULT_OUT, lang: 'en', id: '', slug: '', overwrite: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--input' || arg === '-i') opts.inputPath = argv[++i] || '';
    else if (arg === '--out' || arg === '-o') opts.outDir = argv[++i] || DEFAULT_OUT;
    else if (arg === '--lang') opts.lang = argv[++i] || 'en';
    else if (arg === '--id') opts.id = argv[++i] || '';
    else if (arg === '--slug') opts.slug = argv[++i] || '';
    else if (arg === '--overwrite') opts.overwrite = true;
    else if (arg.startsWith('-')) throw Error(`Unsupported option: ${arg}`);
    else if (!opts.inputPath) opts.inputPath = arg;
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (!opts.inputPath) {
    console.error(
      'Usage: node scripts/import-soro-draft.mjs --input <file-or-dir> [--out <private-dir>] [--lang en|es] [--id <id>] [--slug <slug>] [--overwrite]'
    );
    process.exit(1);
  }
  const imported = importSoroDraft(opts);
  for (const item of imported) {
    console.log(
      `Imported draft "${item.id}" (${item.sections} sections, ${item.candidateSources} candidate HTTPS sources) -> ${item.files.join(', ')}`
    );
  }
  console.log('Drafts are incomplete by design and will fail validation until NMLS attribution, Spanish translation, verified primary sources, disclosure, and exact-hash approval are completed.');
}
