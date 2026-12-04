import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {digest,validatePair,renderArticle,releaseDue,reviseRelease,buildGuides} from '../scripts/knowledge-publishing.mjs';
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
  assert.equal(articleLd.author.identifier.propertyID,'NMLS');
  assert.equal(articleLd.author.identifier.value,'123');
  assert.equal(articleLd.datePublished,'2026-11-20T14:00:00Z');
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
    /property="og:image" content="https:\/\/www\.infinitehomelending\.com\/knowledge\/knowledge-entry\.jpg"/,
    /property="article:published_time" content="2026-11-20T14:00:00Z"/,
    /name="twitter:card" content="summary_large_image"/,
    /src="\/ihl-analytics\.js"/,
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

  // Recording the audited revision updates releases.json while preserving original releasedAt
  const receipt=reviseRelease('credit-guide',dir,new Date('2026-11-25T16:00:00Z'));
  assert.equal(receipt.releasedAt,originalReleasedAt);
  assert.equal(receipt.contentSha256,newHash);
  assert.equal(receipt.lastRevisedAt,'2026-11-25T16:00:00.000Z');
  assert.equal(receipt.previousReleases.length,1);
  assert.equal(receipt.previousReleases[0].contentSha256,originalHash);

  // Build succeeds and emits updated dateModified, visible Updated date, and updated sitemap lastmod
  assert.equal(buildGuides(dir),1);
  const html=readFileSync(path.join(dir,'dist/knowledge-center/articles/en/credit-guide-en/index.html'),'utf8');
  assert.match(html,/Updated guidance with clarified terms\./);
  assert.match(html,/Updated 2026-11-25/);
  assert.match(html,/article:modified_time" content="2026-11-25T15:00:00Z"/);
  const xml=readFileSync(path.join(dir,'dist/sitemap.xml'),'utf8');
  assert.match(xml,/<lastmod>2026-11-25<\/lastmod>/);

  // Repeating revise with no new hash fails cleanly
  assert.throws(()=>reviseRelease('credit-guide',dir,new Date('2026-11-25T17:00:00Z')),/No new approved revision/);
}));

test('revision validation rejects mismatched hash or backdated revision timestamp',()=>{
  const p=pair();
  const base=approval(p);
  assert.throws(()=>validatePair(p,{...base,revisions:[{contentSha256:'0'.repeat(64),reviewedBy:'Rev',approvalEvidence:'Ref',reason:'Fix',revisedAt:'2026-11-25T12:00:00Z'}]}),/Latest revision hash/);
  assert.throws(()=>validatePair(p,{...base,revisions:[{contentSha256:base.contentSha256,reviewedBy:'Rev',approvalEvidence:'Ref',reason:'Fix',revisedAt:'2026-11-19T12:00:00Z'}]}),/must not precede publication/);
});
