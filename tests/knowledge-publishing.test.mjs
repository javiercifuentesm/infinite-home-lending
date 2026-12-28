import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {digest,validatePair,renderArticle,releaseDue,reviseRelease,buildGuides} from '../scripts/knowledge-publishing.mjs';
import {importSoroDraft} from '../scripts/import-soro-draft.mjs';
const pair=(id='credit-guide')=>['en','es'].map(lang=>({id,lang,slug:`${id}-${lang}`,title:`Credit <${lang}>`,description:'Useful guidance',author:'Test author',authorNmls:'123',disclosure:'Education only.',sections:[{heading:'Question',paragraphs:['A clear answer.']}],sources:[{label:'Primary source',url:'https://www.consumerfinance.gov/',checkedOn:'2026-11-16'}]}));
const approval=p=>({id:p[0].id,contentSha256:digest(p),reviewedBy:'Test reviewer',approvalEvidence:'Test fixture only',approvedAt:'2026-11-16T12:00:00Z',publishAt:'2026-11-20T13:00:00Z'});
function fixture(fn){const dir=mkdtempSync(path.join(tmpdir(),'ihl-queue-'));mkdirSync(path.join(dir,'content/knowledge/articles'),{recursive:true});mkdirSync(path.join(dir,'content/knowledge/approvals'));mkdirSync(path.join(dir,'dist'));const p=pair();p.forEach(a=>writeFileSync(path.join(dir,`content/knowledge/articles/${a.lang}.json`),JSON.stringify(a)));writeFileSync(path.join(dir,'content/knowledge/releases.json'),'[]\n');writeFileSync(path.join(dir,'dist/sitemap.xml'),'<urlset><url><loc>https://www.infinitehomelending.com/</loc></url></urlset>');try{fn(dir,p);}finally{rmSync(dir,{recursive:true,force:true});}}
const saveApproval=(dir,p)=>writeFileSync(path.join(dir,`content/knowledge/approvals/${p[0].id}.json`),JSON.stringify(approval(p)));
test('missing approval and incomplete translation pair fail closed',()=>{const p=pair();assert.throws(()=>validatePair(p,null));assert.throws(()=>validatePair(p.slice(0,1),approval(p)));});
test('editing a reviewed translation invalidates the pair',()=>{const p=pair(),a=approval(p);p[1].sections[0].paragraphs[0]='Changed';assert.throws(()=>validatePair(p,a),/hash changed/);});
test('related links render in both languages and changes require approval',()=>{const p=pair();for(const a of p)a.relatedLinks=[{label:'IHL <team>',href:'/about'}];const reviewed=approval(p);assert.equal(validatePair(p,reviewed),true);assert.match(renderArticle(p[0],p[1],reviewed),/<a href="\/about">IHL &lt;team&gt;<\/a>/);assert.match(renderArticle(p[1],p[0],reviewed),/Conoce IHL/);p[1].relatedLinks[0].href='/ES';assert.throws(()=>validatePair(p,reviewed),/hash changed/);});
test('related links reject external and unsupported destinations',()=>{for(const href of ['https://example.com','//example.com','javascript:alert(1)','/about/../unknown','/unknown']){const p=pair();p[0].relatedLinks=[{label:'Unsafe',href}];assert.throws(()=>validatePair(p,approval(p)),/Unsupported related link/);}});
test('unsafe paths and executable source links are rejected',()=>{const p=pair();p[0].slug='../escape';assert.throws(()=>validatePair(p,approval(p)),/Unsafe/);p[0].slug='valid';p[0].sources[0].url='javascript:alert(1)';assert.throws(()=>validatePair(p,approval(p)),/HTTPS/);});
test('unapproved and future content stay private; due release is idempotent',()=>fixture((dir,p)=>{assert.equal(releaseDue(dir,new Date('2026-11-21T00:00:00Z')).length,0);saveApproval(dir,p);assert.equal(releaseDue(dir,new Date('2026-11-20T12:59:59Z')).length,0);assert.equal(releaseDue(dir,new Date('2026-11-20T13:00:00Z')).length,1);const before=readFileSync(path.join(dir,'content/knowledge/releases.json'),'utf8');releaseDue(dir,new Date('2026-11-21T13:00:00Z'));assert.equal(readFileSync(path.join(dir,'content/knowledge/releases.json'),'utf8'),before);}));
test('a tampered approval cannot mutate the release ledger',()=>fixture((dir,p)=>{const a=approval(p);a.contentSha256='bad';writeFileSync(path.join(dir,'content/knowledge/approvals/credit-guide.json'),JSON.stringify(a));assert.throws(()=>releaseDue(dir,new Date('2026-11-21T00:00:00Z')));assert.equal(readFileSync(path.join(dir,'content/knowledge/releases.json'),'utf8'),'[]\n');}));
test('HTML includes full text, escaped copy, language links, canonical and localized CTA',()=>{const p=pair(),html=renderArticle(p[0],p[1],approval(p));for(const re of [/A clear answer/,/Credit &lt;en&gt;/,/rel="canonical"/,/hreflang="es"/,/\/free-consultation\?/])assert.match(html,re);assert.match(renderArticle(p[1],p[0],approval(p)),/\/free-consultation\/ES\?/);});
test('only released articles build; existing sitemap remains and repeated build is safe',()=>fixture((dir,p)=>{assert.equal(buildGuides(dir),0);assert.equal(existsSync(path.join(dir,'dist/knowledge-center/articles/en/credit-guide-en/index.html')),false);saveApproval(dir,p);releaseDue(dir,new Date('2026-11-20T13:00:00Z'));assert.equal(buildGuides(dir),1);const xml=readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8');assert.match(xml,/<loc>https:\/\/www.infinitehomelending.com\/<\/loc>/);assert.match(xml,/articles\/es\/credit-guide-es/);buildGuides(dir);assert.equal(readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8'),xml);}));
test('backlog releases one pair per Eastern date, including retries',()=>fixture((dir,p)=>{const q=pair('second-guide');q.forEach(a=>writeFileSync(path.join(dir,`content/knowledge/articles/second-${a.lang}.json`),JSON.stringify(a)));saveApproval(dir,p);saveApproval(dir,q);assert.equal(releaseDue(dir,new Date('2026-11-20T13:00:00Z')).length,1);assert.equal(releaseDue(dir,new Date('2026-11-20T20:00:00Z')).length,1);assert.equal(releaseDue(dir,new Date('2026-11-24T13:00:00Z')).length,2);}));

test('empty guide indexes are excluded from search discovery',()=>fixture((dir)=>{buildGuides(dir);assert.match(readFileSync(path.join(dir,'dist/knowledge-center/articles/en/index.html'),'utf8'),/noindex,follow/);assert.doesNotMatch(readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8'),/knowledge-center\/articles/);}));

test('SPA fallback excludes missing article paths while preserving application routes',()=>{const root=new URL('../',import.meta.url);const config=JSON.parse(readFileSync(new URL('vercel.json',root)));const source=config.rewrites.at(-1).source;const re=new RegExp('^'+source+'$');for(const p of ['/','/about','/knowledge-center','/alma-jaramillo/contact'])assert.equal(re.test(p),true);for(const p of ['/knowledge-center/articles','/knowledge-center/articles/en','/knowledge-center/articles/en/missing','/knowledge-center/articles/es/missing/'])assert.equal(re.test(p),false);});

test('article HTML emits BreadcrumbList, enriched Article JSON-LD, Open Graph, Twitter, GA4, and omits Meta Pixel & Soro',()=>{
  const p=pair();
  const rev=approval(p);
  const html=renderArticle(p[0],p[1],rev,{id:p[0].id,contentSha256:rev.contentSha256,releasedAt:'2026-11-20T14:00:00Z'});
  const scripts=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
  assert.equal(scripts.length,2);
  const articleLd=scripts.find(s=>s['@type']==='Article');
  const crumbLd=scripts.find(s=>s['@type']==='BreadcrumbList');
  assert.ok(articleLd,'Article JSON-LD present');
  assert.equal(articleLd.publisher.url,'https://www.infinitehomelending.com');
  assert.equal(articleLd.publisher.logo['@type'],'ImageObject');
  assert.equal(articleLd.publisher.logo.url,'https://www.infinitehomelending.com/images/ihl-logo.png');
  assert.equal(articleLd.author.identifier.propertyID,'NMLS');
  assert.equal(articleLd.author.identifier.value,'2831765');
  assert.equal(articleLd.author['@type'],'Organization');
  assert.equal(articleLd.author.name,'Infinite Home Lending, L.L.C.');
  assert.equal(articleLd.datePublished,'2026-11-20T14:00:00Z');
  assert.equal(articleLd.dateModified,'2026-11-20T14:00:00Z');
  assert.ok(Date.parse(articleLd.dateModified)>=Date.parse(articleLd.datePublished),'dateModified never precedes datePublished');
  assert.equal(articleLd.mainEntityOfPage['@id'],'https://www.infinitehomelending.com/knowledge-center/articles/en/credit-guide-en');
  assert.ok(crumbLd,'BreadcrumbList JSON-LD present');
  assert.equal(crumbLd.itemListElement.length,4);
  assert.equal(crumbLd.itemListElement[0].name,'Home');
  assert.equal(crumbLd.itemListElement[1].name,'Knowledge Center');
  assert.equal(crumbLd.itemListElement[2].name,'Mortgage guides');
  assert.equal(crumbLd.itemListElement[3].item,'https://www.infinitehomelending.com/knowledge-center/articles/en/credit-guide-en');
  for(const re of [
    /property="og:type" content="article"/,
    /property="og:locale" content="en_US"/,
    /property="og:locale:alternate" content="es_US"/,
    /property="og:url" content="https:\/\/www\.infinitehomelending\.com\/knowledge-center\/articles\/en\/credit-guide-en"/,
    /property="og:image" content="https:\/\/www\.infinitehomelending\.com\/knowledge\/mortgage-guides-couple\.webp"/,
    /property="article:published_time" content="2026-11-20T14:00:00Z"/,
    /name="twitter:card" content="summary_large_image"/,
    /src="\/ihl-analytics\.js"/,
    /src="\/ihl-metricool\.js"/,
    /js-na2\.hs-scripts\.com\/246447376\.js/,
  ])assert.match(html,re);
  assert.doesNotMatch(html,/fbevents\.js|fbq\(|1435031798475026/,'Meta Pixel stays omitted on static articles');
  assert.doesNotMatch(html,/trysoro\.com|soro-blog/i,'Soro stays absent on static articles');
});

test('language index pages emit BreadcrumbList, hreflang, and Open Graph metadata',()=>fixture((dir)=>{
  buildGuides(dir);
  for(const [lang,other,locale] of [['en','es','en_US'],['es','en','es_US']]){
    const html=readFileSync(path.join(dir,`dist/knowledge-center/articles/${lang}/index.html`),'utf8');
    const scripts=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
    assert.equal(scripts.length,1);
    assert.equal(scripts[0]['@type'],'BreadcrumbList');
    assert.equal(scripts[0].itemListElement.length,3);
    assert.match(html,new RegExp(`hreflang="${other}"`));
    assert.match(html,new RegExp(`property="og:locale" content="${locale}"`));
    assert.doesNotMatch(html,/fbevents\.js|trysoro\.com/i);
  }
}));

test('audited article revision requires exact-version reapproval, preserves original release date, and updates dateModified & sitemap',()=>fixture((dir,p)=>{
  saveApproval(dir,p);
  releaseDue(dir,new Date('2026-11-20T13:00:00Z'));
  const originalReleases=JSON.parse(readFileSync(path.join(dir,'content/knowledge/releases.json'),'utf8'));
  const originalHash=originalReleases[0].contentSha256;
  const originalReleasedAt=originalReleases[0].releasedAt;

  // Editing published article without reapproval fails build closed
  p[0].sections[0].paragraphs[0]='Updated guidance with clarified terms.';
  p[1].sections[0].paragraphs[0]='Orientación actualizada con términos aclarados.';
  p.forEach(a=>writeFileSync(path.join(dir,`content/knowledge/articles/${a.lang}.json`),JSON.stringify(a)));
  assert.throws(()=>buildGuides(dir),/hash changed/);

  // Updating approval without recording revision receipt still fails build closed
  const newHash=digest(p);
  const updatedApproval={
    ...approval(p),
    initialContentSha256:originalHash,
    contentSha256:newHash,
    revisions:[{
      contentSha256:newHash,
      reviewedBy:'Compliance Officer',
      approvalEvidence:'Revision ticket #42',
      reason:'Clarify credit inquiry window wording',
      revisedAt:'2026-11-25T15:00:00Z',
    }],
  };
  writeFileSync(path.join(dir,'content/knowledge/approvals/credit-guide.json'),JSON.stringify(updatedApproval));
  assert.throws(()=>buildGuides(dir),/Invalid release receipt/);

  // Revision predating actual release timestamp must be rejected
  const backdatedApproval={
    ...updatedApproval,
    revisions:[{...updatedApproval.revisions[0],revisedAt:'2026-11-20T12:59:59Z'}],
  };
  writeFileSync(path.join(dir,'content/knowledge/approvals/credit-guide.json'),JSON.stringify(backdatedApproval));
  assert.throws(()=>reviseRelease('credit-guide',dir,new Date('2026-11-25T16:00:00Z')),/cannot predate|must be chronologically/);

  // Restore valid post-release revision and record audited revision
  writeFileSync(path.join(dir,'content/knowledge/approvals/credit-guide.json'),JSON.stringify(updatedApproval));
  const receipt=reviseRelease('credit-guide',dir,new Date('2026-11-25T16:00:00Z'));
  assert.equal(receipt.releasedAt,originalReleasedAt);
  assert.equal(receipt.contentSha256,newHash);
  assert.equal(receipt.lastRevisedAt,'2026-11-25T16:00:00.000Z');
  assert.equal(receipt.previousReleases.length,1);
  assert.equal(receipt.previousReleases[0].contentSha256,originalHash);

  // Build succeeds and emits updated dateModified >= datePublished, visible Updated date, and updated sitemap lastmod
  assert.equal(buildGuides(dir),1);
  const html=readFileSync(path.join(dir,'dist/knowledge-center/articles/en/credit-guide-en/index.html'),'utf8');
  assert.match(html,/Updated guidance with clarified terms\./);
  assert.match(html,/Updated 2026-11-25/);
  assert.match(html,/article:modified_time" content="2026-11-25T15:00:00Z"/);
  const ld=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).find(x=>x['@type']==='Article');
  assert.ok(Date.parse(ld.dateModified)>=Date.parse(ld.datePublished));
  const xml=readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8');
  assert.match(xml,/<lastmod>2026-11-25<\/lastmod>/);

  // Repeating revise with no new hash fails cleanly
  assert.throws(()=>reviseRelease('credit-guide',dir,new Date('2026-11-25T17:00:00Z')),/No new approved revision/);
}));

test('revision validation rejects missing initialContentSha256, mismatched hash, non-monotonic timestamps, or pre-release revision',()=>{
  const p=pair();
  const base=approval(p);
  const otherHash='1'.repeat(64);
  assert.throws(()=>validatePair(p,{...base,revisions:[{contentSha256:base.contentSha256,reviewedBy:'Rev',approvalEvidence:'Ref',reason:'Fix',revisedAt:'2026-11-25T12:00:00Z'}]}),/initialContentSha256/);
  assert.throws(()=>validatePair(p,{...base,initialContentSha256:otherHash,revisions:[{contentSha256:'0'.repeat(64),reviewedBy:'Rev',approvalEvidence:'Ref',reason:'Fix',revisedAt:'2026-11-25T12:00:00Z'}]}),/Latest revision hash/);
  assert.throws(()=>validatePair(p,{...base,initialContentSha256:otherHash,revisions:[{contentSha256:base.contentSha256,reviewedBy:'Rev',approvalEvidence:'Ref',reason:'Fix',revisedAt:'2026-11-19T12:00:00Z'}]}),/chronologically increasing/);
  assert.throws(()=>validatePair(p,{...base,initialContentSha256:otherHash,revisions:[{contentSha256:'2'.repeat(64),reviewedBy:'Rev',approvalEvidence:'Ref',reason:'Fix1',revisedAt:'2026-11-25T12:00:00Z'},{contentSha256:base.contentSha256,reviewedBy:'Rev',approvalEvidence:'Ref',reason:'Fix2',revisedAt:'2026-11-25T12:00:00Z'}]}),/chronologically increasing/);
});

test('default Open Graph image, publisher logo, and Equal Housing assets exist with valid image bytes',()=>{
  const root=new URL('../',import.meta.url);
  const ogBytes=readFileSync(new URL('public/knowledge/knowledge-entry.jpg',root));
  assert.equal(ogBytes[0],0xff);assert.equal(ogBytes[1],0xd8);
  for(const rel of ['public/images/ihl-logo.png','public/equal-housing.png']){
    const png=readFileSync(new URL(rel,root));
    assert.equal(png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),true,`${rel} must be a valid PNG`);
  }
});

test('end-to-end synthetic bilingual article lifecycle: import, review, approval, release, render, revision, and removal',()=>{
  const dir=mkdtempSync(path.join(tmpdir(),'ihl-e2e-lifecycle-'));
  const privateStaging=mkdtempSync(path.join(tmpdir(),'ihl-e2e-private-'));
  try{
    mkdirSync(path.join(dir,'content/knowledge/articles'),{recursive:true});
    mkdirSync(path.join(dir,'content/knowledge/approvals'),{recursive:true});
    mkdirSync(path.join(dir,'dist'),{recursive:true});
    writeFileSync(path.join(dir,'content/knowledge/releases.json'),'[]\n');
    const baseSitemap='<urlset><url><loc>https://www.infinitehomelending.com/</loc></url></urlset>';
    writeFileSync(path.join(dir,'dist/sitemap.xml'),baseSitemap);

    // 1. Import synthetic Soro Markdown export into private staging outside repo
    const mdPath=path.join(privateStaging,'synthetic-soro-export.md');
    writeFileSync(mdPath,'---\ntitle: Understanding Debt-to-Income Ratios\ndescription: Learn how lenders review monthly obligations alongside gross income.\nslug: understanding-dti-ratios\n---\n\n# Understanding Debt-to-Income Ratios\n\n## What DTI Measures\n\nYour debt-to-income ratio compares monthly debt payments to gross monthly income. See [CFPB DTI Guide](https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/).\n');
    const [imported]=importSoroDraft({inputPath:mdPath,outDir:privateStaging,root:dir});
    assert.equal(imported.id,'understanding-dti-ratios');

    // 2. Verify unreviewed scaffolds fail closed
    const en=JSON.parse(readFileSync(path.join(privateStaging,'understanding-dti-ratios.en.json'),'utf8'));
    const es=JSON.parse(readFileSync(path.join(privateStaging,'understanding-dti-ratios.es.json'),'utf8'));
    assert.throws(()=>validatePair([en,es],null),/Missing/);

    // 3. Complete human EN/ES review, local featuredImage, NMLS attribution, and primary source verification
    en.author='Synthetic Reviewer';en.authorNmls='2831765';en.disclosure='Educational guidance only. Not a commitment to lend.';
    en.featuredImage={src:'/knowledge/knowledge-numbers.png',alt:'Mortgage planning overview'};
    en.sources=[{label:'CFPB DTI Guide',url:'https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/',checkedOn:'2026-12-04'}];
    es.slug='entender-relacion-deuda-ingresos';es.title='Cómo entender la relación deuda-ingresos';
    es.description='Conozca cómo los prestamistas evalúan sus pagos mensuales frente a sus ingresos brutos.';
    es.author='Synthetic Reviewer';es.authorNmls='2831765';es.disclosure='Información educativa únicamente. No es un compromiso de préstamo.';
    es.featuredImage={src:'/knowledge/knowledge-numbers.png',alt:'Resumen de planificación hipotecaria'};
    es.sections=[{heading:'Qué mide el DTI',paragraphs:['La relación deuda-ingresos compara sus pagos mensuales de deuda con sus ingresos brutos mensuales.']}];
    es.sources=[{label:'Guía DTI de CFPB',url:'https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/',checkedOn:'2026-12-04'}];

    writeFileSync(path.join(dir,'content/knowledge/articles/understanding-dti-ratios.en.json'),JSON.stringify(en,null,2));
    writeFileSync(path.join(dir,'content/knowledge/articles/understanding-dti-ratios.es.json'),JSON.stringify(es,null,2));

    // 4. Exact-hash approval & release
    const initialHash=digest([en,es]);
    const appr={id:'understanding-dti-ratios',contentSha256:initialHash,reviewedBy:'Javier Cifuentes',approvalEvidence:'Synthetic QA #1',approvedAt:'2026-12-04T15:00:00Z',publishAt:'2026-12-04T16:00:00Z'};
    writeFileSync(path.join(dir,'content/knowledge/approvals/understanding-dti-ratios.json'),JSON.stringify(appr,null,2));
    assert.equal(validatePair([en,es],appr),true);
    const rels=releaseDue(dir,new Date('2026-12-04T16:30:00Z'));
    assert.equal(rels.length,1);

    // 5. Build & verify static HTML, canonical, hreflang, sitemap, JSON-LD, OG/Twitter, local featuredImage, consultation CTA
    assert.equal(buildGuides(dir),1);
    const enHtml=readFileSync(path.join(dir,'dist/knowledge-center/articles/en/understanding-dti-ratios/index.html'),'utf8');
    const esHtml=readFileSync(path.join(dir,'dist/knowledge-center/articles/es/entender-relacion-deuda-ingresos/index.html'),'utf8');
    assert.match(enHtml,/rel="canonical" href="https:\/\/www\.infinitehomelending\.com\/knowledge-center\/articles\/en\/understanding-dti-ratios"/);
    assert.match(enHtml,/hreflang="es" href="https:\/\/www\.infinitehomelending\.com\/knowledge-center\/articles\/es\/entender-relacion-deuda-ingresos"/);
    assert.match(enHtml,/property="og:image" content="https:\/\/www\.infinitehomelending\.com\/knowledge\/knowledge-numbers\.png"/);
    assert.match(enHtml,/<figure class="featured-media"><img src="\/knowledge\/knowledge-numbers\.png"/);
    assert.match(esHtml,/\/free-consultation\/ES\?utm_source=knowledge-center&amp;utm_medium=owned-content&amp;utm_campaign=understanding-dti-ratios/);
    const sitemap1=readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8');
    assert.match(sitemap1,/articles\/en\/understanding-dti-ratios/);
    assert.match(sitemap1,/articles\/es\/entender-relacion-deuda-ingresos/);

    // 6. Audited revision
    en.sections[0].paragraphs.push('Lenders review both front-end housing ratio and total back-end DTI.');
    es.sections[0].paragraphs.push('Los prestamistas revisan tanto la relación de vivienda como el DTI total.');
    writeFileSync(path.join(dir,'content/knowledge/articles/understanding-dti-ratios.en.json'),JSON.stringify(en,null,2));
    writeFileSync(path.join(dir,'content/knowledge/articles/understanding-dti-ratios.es.json'),JSON.stringify(es,null,2));
    const revHash=digest([en,es]);
    writeFileSync(path.join(dir,'content/knowledge/approvals/understanding-dti-ratios.json'),JSON.stringify({
      ...appr,
      initialContentSha256:initialHash,
      contentSha256:revHash,
      revisions:[{contentSha256:revHash,reviewedBy:'Javier Cifuentes',approvalEvidence:'Synthetic QA Rev #2',reason:'Add front-end vs back-end DTI clarity',revisedAt:'2026-12-05T14:00:00Z'}],
    },null,2));
    reviseRelease('understanding-dti-ratios',dir,new Date('2026-12-05T14:05:00Z'));
    writeFileSync(path.join(dir,'dist/sitemap.xml'),baseSitemap);
    assert.equal(buildGuides(dir),1);
    const enRevised=readFileSync(path.join(dir,'dist/knowledge-center/articles/en/understanding-dti-ratios/index.html'),'utf8');
    assert.match(enRevised,/front-end housing ratio/);
    assert.match(enRevised,/Updated 2026-12-05/);
    assert.match(readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8'),/<lastmod>2026-12-05<\/lastmod>/);

    // 7. Urgent removal: remove receipt, rebuild, verify files removed & indexes revert to noindex
    writeFileSync(path.join(dir,'content/knowledge/releases.json'),'[]\n');
    writeFileSync(path.join(dir,'dist/sitemap.xml'),baseSitemap);
    assert.equal(buildGuides(dir),0);
    assert.equal(existsSync(path.join(dir,'dist/knowledge-center/articles/en/understanding-dti-ratios/index.html')),false);
    assert.equal(existsSync(path.join(dir,'dist/knowledge-center/articles/es/entender-relacion-deuda-ingresos/index.html')),false);
    assert.doesNotMatch(readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8'),/understanding-dti-ratios/);
    assert.match(readFileSync(path.join(dir,'dist/knowledge-center/articles/en/index.html'),'utf8'),/noindex,follow/);
  }finally{
    rmSync(dir,{recursive:true,force:true});
    rmSync(privateStaging,{recursive:true,force:true});
  }
});

test('corporate article template has branded responsive hero, fallback photo, linked contents and no personal byline in either language',()=>{
  const p=pair(), reviewed=approval(p);
  for(const a of p){
    const html=renderArticle(a,p.find(b=>b.lang!==a.lang),reviewed);
    const body=html.split('<body>')[1];
    assert.match(body, /class="editorial-hero"/);
    assert.match(body, /class="editorial-contents"/);
    assert.match(body, /href="#section-1"/);
    assert.match(body, /id="section-1"/);
    assert.match(body, /class="editorial-publisher"><a href="\/about">Infinite Home Lending/);
    assert.match(body, /src="\/knowledge\/mortgage-guides-couple.webp"/);
    assert.match(body, /href="\/smart-tools"/);
    assert.doesNotMatch(body, /class="byline"|Reviewed by|Revisado por/);
    assert.ok(!body.includes('NMLS #'+a.authorNmls));
    assert.match(body, /NMLS #2831765/);
  }
  assert.ok(existsSync(new URL('../public/knowledge/mortgage-guides-couple.webp',import.meta.url)));
});

test('static bilingual guides load the IHL website fonts and use the Knowledge Center type scale',()=>{
  const p=pair(), reviewed=approval(p);
  for(const a of p){
    const html=renderArticle(a,p.find(b=>b.lang!==a.lang),reviewed);
    assert.match(html,/rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Cormorant\+Garamond/);
    assert.match(html,/family=Inter:wght@300;400;500;600;700/);
    assert.match(html,/html\{font-size:clamp\(14px,1\.4vw,16px\)/);
    assert.match(html,/editorial-hero h1\{font-family:var\(--font-heading\);font-size:2\.35rem/);
    assert.match(html,/editorial-hero h1\{font-size:3\.25rem/);
    assert.match(html,/editorial-reading \.editorial-section p\{font-size:17px/);
  }
});

test('verified Soro internal-link destinations render on both language editions without weakening the link allowlist',()=>{
  const p=pair();
  for (const a of p) a.relatedLinks=['/solutions','/how-we-work','/smart-tools'].map(href=>({href,label:'IHL resource'}));
  const reviewed=approval(p);
  assert.equal(validatePair(p,reviewed),true);
  for (const a of p) {
    const html=renderArticle(a,p.find(b=>b.lang!==a.lang),reviewed);
    for (const href of ['/solutions','/how-we-work','/smart-tools']) assert.ok(html.includes('<a href="'+href+'">IHL resource</a>'));
  }
  p[0].relatedLinks.push({href:'/solutions/../admin',label:'Unsafe'});
  assert.throws(()=>validatePair(p,approval(p)),/Unsupported related link/);
});

test('specific Homebuying Power Map route is permitted and Spanish consultation uses tú',()=>{
  const p=pair(); for(const a of p) a.relatedLinks=[{label:'Calculator',href:'/tools/homebuying-power-map'}];
  const a=approval(p); assert.equal(validatePair(p,a),true);
  const html=renderArticle(p[1],p[0],a);
  assert.match(html,/href="\/tools\/homebuying-power-map"/);
  assert.match(html,/¿Tienes preguntas sobre cómo esto aplica a tu situación\?/);
  assert.doesNotMatch(html,/¿Tiene preguntas/);
  p[0].relatedLinks[0].href='/tools/unregistered'; assert.throws(()=>validatePair(p,approval(p)),/Unsupported related link/);
});

test('worksheet format keeps localized links, emphasis and tables without enabling raw markup', () => {
  const pair = ['en','es'].map((lang) => ({
    id:'test-worksheet', lang, slug:'test-worksheet', title:'Worksheet Test',description:'Hypothetical example',author:'IHL',authorNmls:'2831765',disclosure:'Educational only.',
    sections:[{heading:'Example',paragraphs:[`**Check** [Guide](/knowledge-center/articles/${lang}/other-guide) <script>no()</script>`, '| Item | Value |\n|---|---:|\n| Fee | $25 |']}],
    sources:[{label:'Example Source',url:'https://example.com/',checkedOn:'2026-12-14'}],
    editorial:{format:'worksheet-v1',callout:{heading:'Plan',text:'Review your figures.',link_label:'Tools',url:'/smart-tools'},cta:{label:'Discuss',text:'Review your options.',url:`/free-consultation${lang==='es'?'/ES':''}?utm_source=knowledge-center&utm_medium=owned-content&utm_campaign=test-worksheet`},sourceNote:'Verification date'},
  }));
  const approval={id:'test-worksheet',contentSha256:digest(pair),reviewedBy:'Test',approvalEvidence:'Fixture',approvedAt:'2026-12-14T22:31:52Z',publishAt:'2026-12-15T15:00:00Z'};
  validatePair(pair,approval);
  for (const [i, a] of pair.entries()) {
    const html=renderArticle(a,pair[1-i],approval);
    assert.ok(html.includes('<th scope="col">Item</th>'));
    assert.ok(html.includes('<td>$25</td>'));
    assert.ok(html.includes('<strong>Check</strong>'));
    assert.ok(html.includes(`href="/knowledge-center/articles/${a.lang}/other-guide"`));
    assert.ok(html.includes('&lt;script&gt;no()&lt;/script&gt;'));
  }
  // Existing approved Spanish links stay identical; newly reviewed lowercase links are rendered as approved.
  const legacyUrl=pair[1].editorial.cta.url;
  assert.ok(renderArticle(pair[1],pair[0],approval).includes('href="/free-consultation/ES?'));
  pair[1].editorial.cta.url=legacyUrl.replace('/ES?', '/es?');
  validatePair(pair,{...approval,contentSha256:digest(pair)});
  assert.ok(renderArticle(pair[1],pair[0],approval).includes('href="/free-consultation/es?'));
  pair[1].editorial.cta.url='https://example.com/';
  assert.throws(()=>validatePair(pair,{...approval,contentSha256:digest(pair)}),/Invalid worksheet format or destinations/);
  pair[1].editorial.cta.url=legacyUrl;
  pair[0].sections[0].paragraphs[0]='[unsafe](javascript:unsafe)';
  assert.throws(()=>validatePair(pair,{...approval,contentSha256:digest(pair)}),/Unregistered worksheet article link/);
  pair[0].sections[0].paragraphs[0]='| Bad | Table |\n|---|---|\n| missing |';
  assert.throws(()=>validatePair(pair,{...approval,contentSha256:digest(pair)}),/Malformed worksheet table/);
});
