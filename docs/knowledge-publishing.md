# Reviewed bilingual article publishing

Draft implementation, November 16, 2026. This extends the existing IHL website. No consumer articles, approvals or releases are included. Uploading this branch and opening a draft PR was explicitly approved by Javier on November 16. Merge, production deployment, form-to-CRM attribution and scheduled end-to-end publishing are not established by this PR.

## Cadence and owners

Thursday mornings Eastern: prepare up to two distinct EN/ES topic pairs for Javier's review, retaining seven full days before publication. Tuesday and Friday mornings: release at most one due approved pair. These weekdays are an initial operating choice, not a proven ranking advantage. Existing social schedules remain unchanged. Derivatives go through the existing social approval workflow.

Hosted preparation/publication tasks manage the workflow. This implementation adds no GitHub cron workflow, API key or new subscription. The publisher stays paused until the infrastructure is merged/deployed, one real pair is explicitly approved, and the live consultation journey is verified.

## Source contract

Create `content/knowledge/articles/<topic>.<language>.json` with the fields below. One EN and one ES record must share the topic ID, with unique localized slugs. This example is a schema illustration, not approved copy or authorship.

```json
{
  "id": "credit-inquiries",
  "lang": "en",
  "slug": "exploring-mortgage-options-and-credit",
  "title": "Reviewed title",
  "description": "Reviewed summary",
  "author": "Verified authorized author",
  "authorNmls": "210090",
  "disclosure": "Verified applicable disclosures",
  "sections": [{"heading": "Borrower question", "paragraphs": ["Source-checked answer"]}],
  "sources": [{"label": "Primary source", "url": "https://www.consumerfinance.gov/", "checkedOn": "2026-11-16"}]
}
```

Optional `relatedLinks` contains up to four `{label, href}` entries. Supported destinations are `/loan-solutions`, `/about`, `/ES`, and `/knowledge-center`; labels are localized and escaped. Links are part of the exact approval hash. These links support navigation and do not promise search rankings or AI recommendations.

All content is escaped plain text; raw HTML/scripts are not accepted. Use primary sources supporting the exact claim. Automated shape validation cannot determine relevance, truthfulness, disclosure sufficiency or reviewer authenticity. Human editorial review is required. Never store borrower data, credentials or private communications in this public repository.

`npm run knowledge:hash` computes the exact serialized EN/ES pair hash. JSON property order is part of that hash; editing or reordering reviewed content requires a fresh review/hash confirmation.

Only after exact-version approval, record `content/knowledge/approvals/<topic>.json`:

```json
{
  "id": "credit-inquiries",
  "contentSha256": "<actual pair SHA-256>",
  "reviewedBy": "<actual reviewer>",
  "approvalEvidence": "<non-sensitive approval reference>",
  "approvedAt": "2026-11-19T15:00:00Z",
  "publishAt": "2026-12-01T13:00:00Z"
}
```

Never invent evidence or put private chat contents in approvalEvidence. This record is not a cryptographic human signature. The task must recover the actual approval and exact content before creating it.

## Release procedure

1. Confirm infrastructure deployment, exact approval evidence, current facts and source/consultation links.
2. Use current main and run `npm run knowledge:test` and `npm run knowledge:release`. UTC timestamps are explicit. One earliest-due pair is released per Eastern calendar day, including retries. No approvals or drafts alone trigger release.
3. Review the diff: only `content/knowledge/releases.json` should change in a normal release. Use a current blob SHA or branch-head lease when committing; never force push or bypass protections. If branch policy requires a PR, follow it and report the wait.
4. The existing Vercel Git integration must build/deploy the commit. `npm run build` emits substantive static HTML, language indexes and sitemap entries. A commit does not prove deployment.
5. Verify production EN/ES URLs, full initial HTML, exact approved text, language/canonical/source links, sitemap inclusion and consultation destinations. Test form confirmation, CRM routing and source capture before accepting the first real pair. UTM links alone do not prove attribution persistence.
6. Report verified production URLs and deployment version to Javier and update the authoritative project record. If blocked, distinguish committed, deploying, failed and live. Do not claim publication after a failed request.

Paths: `/knowledge-center/articles/en/<slug>` and `/knowledge-center/articles/es/<slug>`, with corresponding language index pages. Normal anchors avoid React interception. Existing consultation/advisor routes remain protected by `npm run verify:links`.

## Verification and recovery

Run `npm run knowledge:test` and `npm run build`. Tests use artificial content in temporary directories, never real consumer pages. Deployment acceptance must additionally cover mobile rendering, trailing-slash routing, nonexistent article URLs, assets, form/CRM behavior and scheduled execution. Existing SPA catch-all handling of nonexistent article URLs still needs live verification. Search Console indexing remains a separate observation.

Published content is immutable in this first implementation: editing a released pair without coordinated reapproval fails the build. Prepare a separately reviewed revision path before changing published copy. For urgent removal, remove only the affected release receipt, retain its source/approval history, build and deploy; generated article output is recreated on each build. Search caches may persist after removal.

No consumer content or fabricated approvals are included. The first actual article pair remains subject to Javier's review. The empty language indexes provide a consultation link until reviewed articles are released.

## Launch integration — November 30, 2026

Javier authorized completing integration, deployment preparation, consultation verification and launch. This does not approve the wording or attribution of a consumer article. The branch now preserves both the individual-link guard and the newer Alma-link guard. The Knowledge Center shows the article-index link only after a release exists; empty indexes are noindex and excluded from the sitemap.

The production consultation page is independently hosted and preserved by Vercel project routing. Editing src/pages/FreeConsultation.tsx alone does not update that live destination. Verify the existing /free-consultation and /free-consultation/ES journey at the custom domain. Do not replace the independent page or its persistent routes as part of an article release.

Keep unreleased consumer drafts in private review storage. This repository is public: withholding them from the HTML build alone does not make committed source private. Add actual content JSON and approval evidence only after exact-version public release authorization. Never publish private reviewer notes or chat contents.

Preview acceptance found that the generic SPA fallback returned HTTP 200 for a nonexistent guide. The fallback now excludes the article namespace; the protected-route registry and guard were updated together, preserving all other registered routes. Verify an actual HTTP 404 in the next preview before deployment.

The sitemap now names the real /knowledge-center route instead of the obsolete /knowledge path. Static article pages reuse the existing HubSpot tracking script from the main site. GA4 property authentication alone does not establish collection: confirm the actual web-stream tag and successful-submission event separately. No GA4 measurement ID is guessed or new analytics account created.

## GA4 collection

Javier supplied and screenshot-confirmed web stream G-K85SCXC7Y6 on November 30. Main entry pages and generated guides load public/ihl-analytics.js, restricted to the two company hostnames and respecting Global Privacy Control. It initializes the existing property and sends generate_lead only after the consultation component confirms API success. No form values, credit, income, email, phone or notes enter the event payload. Initial page URLs retain only bounded campaign tags; referrer query strings are removed. Both advertising-personalization settings are disabled. The independent consultation host requires the same script and explicit success signal in its own retained source; the main-site component alone does not update it. QA campaign events are labeled ihl_test/debug_mode and excluded from business results. GA delivery and key-event configuration must be verified separately; installing a tag does not certify server-side CRM delivery.

## Static SEO, audited revisions & Soro draft import — December 4, 2026

### Structured data, social metadata & branding
- Every static article page emits both enriched `Article` JSON-LD (`publisher.url`, `publisher.logo`, `author.identifier` NMLS, `image`, `datePublished`, `dateModified`, `mainEntityOfPage`) and `BreadcrumbList` JSON-LD (`Home → Knowledge Center → Mortgage guides → Article`).
- Language index pages (`/knowledge-center/articles/en` and `/es`) emit `BreadcrumbList` JSON-LD, bidirectional `hreflang`, and Open Graph / Twitter metadata while keeping `noindex,follow` when empty.
- Static pages use lightweight inline CSS aligned with IHL's navy (`#0a192f`), gold (`#c5a059`), and alabaster (`#faf9f6`) palette, preserve `/ihl-analytics.js` (GA4) and HubSpot, omit Meta Pixel, and load zero Soro runtime JavaScript.

### Audited article revisions & exact-version reapproval
Editing a released article without reapproval still fails `npm run build` closed. To publish an approved correction or update:
1. Update the EN and ES JSON files in `content/knowledge/articles/` and compute the new pair hash with `npm run knowledge:hash`.
2. In `content/knowledge/approvals/<id>.json`, preserve the original `approvedAt`, `publishAt`, and `initialContentSha256` (the originally approved hash), update `contentSha256` to the new hash, and append a strictly monotonic entry to `revisions[]` containing `{ contentSha256, reviewedBy, approvalEvidence, reason, revisedAt }` where `revisedAt >= releasedAt`.
3. Run `npm run knowledge:revise -- <id>`. This validates the full approval-to-release hash chain, preserves the original `releasedAt` timestamp in `content/knowledge/releases.json`, archives the prior hash in `previousReleases[]`, and records `lastRevisedAt`.
4. Run `npm run knowledge:test && npm run build`. The rebuilt HTML displays the updated review date, guarantees `dateModified >= datePublished` across JSON-LD and `article:modified_time`, and refreshes `<lastmod>` in `dist/sitemap.xml`.

### Local featured images & consultation links
- Default social preview image (`/knowledge/knowledge-entry.jpg`, 1400×933 JPEG) and publisher logo (`/images/ihl-logo.png`, 1024×693 transparent RGBA PNG) are locally hosted in `public/` with zero third-party dependencies.
- Approved articles may optionally include `featuredImage: { src, alt }` pointing to a locally hosted image under `public/` (e.g., `/knowledge/...` or `/images/...`, `.jpg/.jpeg/.png/.webp`); external URLs and path traversal are rejected.
- Consultation CTAs route exclusively to IHL's protected first-party `/free-consultation` and `/free-consultation/ES` pages with UTM campaign attribution.

### Local Soro Markdown/HTML import CLI
Use Soro's official **Copy as Markdown**, **Copy as HTML**, or **Export all (Markdown)** exports with:

```bash
npm run knowledge:import -- --input /path/to/soro-export.md
```

- Outputs an EN/ES scaffold to `.local/knowledge-drafts/` (gitignored) by default and unconditionally rejects writing to any tracked repository path (no override flag exists; symlink escapes are also blocked) so unapproved drafts never enter the public repository.
- Strips executable markup (`<script>`, `<style>`, inline handlers, raw HTML tags), extracts candidate HTTPS sources (excluding `trysoro.com`), and rejects duplicate `id`, `slug`, or normalized `title` collisions against existing repository articles.
- Generated drafts intentionally leave `author`, `authorNmls`, `disclosure`, `checkedOn`, and the paired translation blank so `validatePair()` fails closed until human NMLS review and exact-hash approval are completed.

### Soro RSS feed evaluation
Probing Soro's official RSS URL (`https://app.trysoro.com/api/rss/<token>`) returned `HTTP 403` (`Feed is disabled`) with `access-control-allow-origin: *` and `cache-control: public`, using the same token as the public embed. Keep the RSS feed disabled: enabling it creates an unauthenticated public endpoint and would require publishing articles inside Soro before IHL's editorial approval gate. Use manual Markdown/HTML export into `scripts/import-soro-draft.mjs` instead.

### Release & rollback
1. Verify live production commit via `vercel inspect https://www.infinitehomelending.com` before merging.
2. Run `npm run verify:links`, `node --test tests/*.test.mjs`, `npx tsx --test tests/*.test.ts`, and `npm run build`.
3. Validate in an isolated preview project (desktop + mobile, `/knowledge-center/articles/en`, `/es`, and HTTP `404` on nonexistent article slugs) before merging to `main`.
4. For rollback of an infrastructure release, promote the prior `Ready` production deployment in Vercel. For urgent removal of a published article, remove only its receipt from `content/knowledge/releases.json`, rebuild, and deploy.

### Corporate editorial template — December 5, 2026
- IHL Knowledge Center guides use organizational authorship in visible publishing attribution and Article JSON-LD. Individual author/reviewer identities and exact approved content hashes remain in the review/release record; do not display personal bylines on corporate guides. This does not change the approval gate.
- Both languages inherit the same responsive navy/gold editorial hero, locally hosted featured photograph or fallback, article-specific summary, linked section contents, highlighted opening section, Smart Tools navigation, sources, disclosures and attributed consultation CTA. Use an appropriate reviewed featured image when available; future personal thought-leadership needs its own explicitly approved presentation.
- Content, approval and release ledger are unchanged by this renderer-only change. Do not treat design updates or daily cadence as evidence of search indexing, rankings, or leads.

Typography is aligned with the main IHL site's web-font loading and responsive root type scale: Cormorant Garamond headings (600) and Inter body/navigation. Corporate guide titles mirror the Knowledge Center title scale (2.35 / 3 / 3.25rem); section headings and 16 / 17px body copy mirror its contextual reading sections. The guide index keeps its established homepage hero scale.

Cornerstone standard: target 1,500–2,500 substantive words per localized edition (not a search-engine requirement). Preserve Soro's observed source draft, topic/keyword intent and recommended internal links, add verified substantive guidance and local examples, and require exact bilingual approval. Allow the actual registered destinations /solutions, /how-we-work and /smart-tools in addition to existing validated links. Verify Soro route suggestions before use; the article revision preserves the original URLs and publication receipt.
