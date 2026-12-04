import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMarkdownDraft, parseHtmlDraft, importSoroDraft, assertPrivateStagingPath } from '../scripts/import-soro-draft.mjs';
import { validatePair } from '../scripts/knowledge-publishing.mjs';

const CLI_PATH = fileURLToPath(new URL('../scripts/import-soro-draft.mjs', import.meta.url));

function withTempWorkspace(fn) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ihl-soro-import-'));
  const externalOut = mkdtempSync(path.join(tmpdir(), 'ihl-soro-external-'));
  mkdirSync(path.join(dir, 'content/knowledge/articles'), { recursive: true });
  mkdirSync(path.join(dir, 'public'), { recursive: true });
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  mkdirSync(path.join(dir, 'input'), { recursive: true });
  mkdirSync(path.join(dir, '.local/knowledge-drafts'), { recursive: true });
  try {
    fn(dir, externalOut);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(externalOut, { recursive: true, force: true });
  }
}

test('Markdown import extracts title, description, sections, plain text, and safe HTTPS sources', () => {
  const md = `---
title: Understanding FHA vs Conventional Loans in Maryland
description: Compare down payment and mortgage insurance rules for Maryland homebuyers.
slug: fha-vs-conventional-maryland
---

# Understanding FHA vs Conventional Loans in Maryland

## Down Payment Basics

An **FHA loan** can start at 3.5% down, while a *conventional* option may start at 3% for eligible buyers. See [CFPB Loan Options](https://www.consumerfinance.gov/owning-a-home/loan-options/) for details.

- Credit score affects private mortgage insurance.
- Ignore [Soro internal](https://app.trysoro.com/internal) and [insecure](http://example.com/a) links.

## Next Steps

Talk with a licensed loan officer before choosing a program.
`;
  const parsed = parseMarkdownDraft(md);
  assert.equal(parsed.title, 'Understanding FHA vs Conventional Loans in Maryland');
  assert.equal(parsed.slug, 'fha-vs-conventional-maryland');
  assert.equal(parsed.sections.length, 2);
  assert.equal(parsed.sections[0].heading, 'Down Payment Basics');
  assert.match(parsed.sections[0].paragraphs[0], /An FHA loan can start at 3\.5% down/);
  assert.doesNotMatch(parsed.sections[0].paragraphs[0], /\*\*|\*|\[/);
  assert.equal(parsed.sources.length, 1);
  assert.equal(parsed.sources[0].url, 'https://www.consumerfinance.gov/owning-a-home/loan-options/');
  assert.equal(parsed.sources[0].checkedOn, '');
});

test('HTML import strips scripts, styles, and raw tags while keeping clean structured sections', () => {
  const html = `<!doctype html><html><head><title>Ignored Title</title><meta name="description" content="Plain summary."><style>body{color:red}</style></head><body>
    <script>alert("xss")</script>
    <h1>VA Loan Eligibility in Virginia</h1>
    <h2>Certificate of Eligibility</h2>
    <p onclick="evil()">Eligible service members can request a <a href="https://www.va.gov/housing-assistance/home-loans/">VA COE</a> &amp; review entitlement.</p>
    <p><a href="javascript:alert(1)">Bad link</a></p>
  </body></html>`;
  const parsed = parseHtmlDraft(html);
  assert.equal(parsed.title, 'Ignored Title');
  assert.equal(parsed.description, 'Plain summary.');
  assert.equal(parsed.sections.length, 1);
  assert.equal(parsed.sections[0].heading, 'Certificate of Eligibility');
  assert.doesNotMatch(JSON.stringify(parsed), /<script|alert|onclick|javascript:/);
  assert.equal(parsed.sources.length, 1);
  assert.equal(parsed.sources[0].url, 'https://www.va.gov/housing-assistance/home-loans/');
});

test('importSoroDraft restricts output to gitignored .local/ or outside the repository and rejects --allow-repo-path', () =>
  withTempWorkspace((dir, externalOut) => {
    const mdFile = path.join(dir, 'input/sample.md');
    writeFileSync(mdFile, '# Sample Guide\n\n## Intro\n\nHelpful educational paragraph.\n');
    for (const tracked of [
      dir,
      path.join(dir, 'content/knowledge/articles'),
      path.join(dir, 'public'),
      path.join(dir, 'src'),
    ]) {
      assert.throws(
        () => importSoroDraft({ inputPath: mdFile, outDir: tracked, root: dir }),
        /tracked repository paths/
      );
    }
    // Symlink inside .local pointing to tracked content/knowledge/articles must also be rejected
    const escapeLink = path.join(dir, '.local/escape-link');
    symlinkSync(path.join(dir, 'content/knowledge/articles'), escapeLink);
    assert.throws(() => assertPrivateStagingPath(escapeLink, dir), /tracked repository paths/);

    // CLI must reject --allow-repo-path completely
    assert.throws(
      () => execFileSync(process.execPath, [CLI_PATH, '--input', mdFile, '--allow-repo-path'], { stdio: 'pipe' }),
      /Unsupported option: --allow-repo-path/
    );

    // Approved private paths succeed: inside .local/ and outside repo root
    const inLocal = importSoroDraft({ inputPath: mdFile, outDir: path.join(dir, '.local/knowledge-drafts'), root: dir });
    assert.equal(inLocal.length, 1);
    const inExternal = importSoroDraft({ inputPath: mdFile, outDir: externalOut, root: dir });
    assert.equal(inExternal.length, 1);
  }));

test('importSoroDraft rejects duplicate id, slug, or title already in the repository', () =>
  withTempWorkspace((dir, externalOut) => {
    writeFileSync(
      path.join(dir, 'content/knowledge/articles/existing.en.json'),
      JSON.stringify({
        id: 'existing-topic',
        lang: 'en',
        slug: 'existing-slug',
        title: 'Existing Mortgage Topic',
      })
    );
    const mdFile = path.join(dir, 'input/dup.md');
    writeFileSync(mdFile, '---\nslug: existing-slug\n---\n# Brand New Title\n\n## Section\n\nBody.\n');
    assert.throws(
      () => importSoroDraft({ inputPath: mdFile, outDir: externalOut, root: dir }),
      /Duplicate article slug/
    );

    const dupTitle = path.join(dir, 'input/dup-title.md');
    writeFileSync(dupTitle, '# Existing Mortgage Topic!\n\n## Section\n\nBody.\n');
    assert.throws(
      () => importSoroDraft({ inputPath: dupTitle, outDir: externalOut, root: dir }),
      /Duplicate article title/
    );
  }));

test('imported EN/ES draft pair fails closed in validatePair until human review and approval are completed', () =>
  withTempWorkspace((dir, externalOut) => {
    const mdFile = path.join(dir, 'input/credit-tips.md');
    writeFileSync(mdFile, '# Preparing Your Credit for a Mortgage\n\n## Key Factors\n\nPayment history matters.\n');
    const [imported] = importSoroDraft({ inputPath: mdFile, outDir: externalOut, root: dir });
    assert.equal(imported.id, 'preparing-your-credit-for-a-mortgage');
    const en = JSON.parse(readFileSync(path.join(externalOut, `${imported.id}.en.json`), 'utf8'));
    const es = JSON.parse(readFileSync(path.join(externalOut, `${imported.id}.es.json`), 'utf8'));
    assert.equal(en.author, '');
    assert.equal(es.title, '');
    assert.throws(() => validatePair([en, es], null), /Missing/);
  }));
