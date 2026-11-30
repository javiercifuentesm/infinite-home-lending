import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/ihl-analytics.js',import.meta.url),'utf8');
function fixture(host='www.infinitehomelending.com',privacy=false){
 const events={},scripts=[];
 const context={URL,URLSearchParams,Date,navigator:{globalPrivacyControl:privacy},window:{location:new URL(`https://${host}/free-consultation?utm_source=knowledge-center&utm_campaign=credit-inquiries&email=private%40example.com`)},document:{referrer:'https://example.com/ref?email=private',createElement:()=>({}),head:{appendChild:s=>scripts.push(s)},addEventListener:(name,fn)=>events[name]=fn}};
 vm.createContext(context);vm.runInContext(source,context);return {context,events,scripts};
}
test('preview hosts and browser privacy opt-out do not initialize analytics',()=>{for(const args of [['preview.vercel.app',false],['www.infinitehomelending.com',true]]){const f=fixture(...args);assert.equal(f.scripts.length,0);assert.equal(f.context.window.dataLayer,undefined);}});
test('one tag initializes and URLs exclude contact query values',()=>{const f=fixture();vm.runInContext(source,f.context);assert.equal(f.scripts.length,1);const config=f.context.window.dataLayer.find(a=>a[0]==='config')[2];assert.match(config.page_location,/utm_campaign=credit-inquiries/);assert.doesNotMatch(config.page_location,/email|private/);assert.equal(config.page_referrer,'https://example.com/ref');});
test('lead event requires explicit success and contains only allowed metadata',()=>{const f=fixture();assert.equal(f.context.window.dataLayer.filter(a=>a[0]==='event').length,0);f.events['ihl:consultation-success']({detail:{language:'es',email:'private@example.com',creditScore:700}});f.events['ihl:consultation-success']({detail:{language:'en'}});const rows=f.context.window.dataLayer.filter(a=>a[0]==='event');assert.equal(rows.length,1);assert.equal(rows[0][1],'generate_lead');assert.equal(rows[0][2].content_language,'es');assert.doesNotMatch(JSON.stringify(rows),/private|creditScore|700/);});
