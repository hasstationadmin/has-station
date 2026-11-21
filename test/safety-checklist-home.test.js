import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
test('home includes a Checklist entry and mobile card only when the permission-controlled link is visible',()=>{
 const css=fs.readFileSync('migration-runtime/has/public/home.css','utf8');assert(!css.includes('.home-sidebar [data-checklist-access],'));const html=fs.readFileSync('migration-runtime/has/public/home.html','utf8');assert.match(html,/href="\/has-checklist" data-checklist-access hidden/);
 const {document}=parseHTML('<html><body class="home-page"><div class="app-frame"><a class="home-brand"></a><aside class="home-sidebar"><a href="/has-checklist" data-checklist-access hidden>Checklist</a></aside><main class="home-main"></main></div></body></html>');
 const events=new Map(),window={workspaceProfile:{user:{displayName:'Example'},profile:{}},addEventListener:(key,handler)=>events.set(key,handler),scrollTo(){}};
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/home-mobile.js','utf8'),{document,window,Intl,Date,location:{hash:''},history:{replaceState(){}},MutationObserver:class{observe(){}},getComputedStyle:()=>({display:'block'}),fetch:()=>{throw Error('No token')}});
 const card=document.querySelector('[data-mobile-module="checklist"]');assert(card.hidden);document.querySelector('[data-checklist-access]').hidden=false;events.get('has-report-context')();assert.equal(card.hidden,false);assert.equal(card.getAttribute('href'),'/has-checklist');
 document.querySelector('[data-checklist-access]').hidden=true;events.get('has-report-context')();assert.equal(card.hidden,true);
});
