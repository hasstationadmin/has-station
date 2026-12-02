import fs from 'node:fs';import vm from 'node:vm';import {parseHTML} from 'linkedom';import test from 'node:test';import assert from 'node:assert/strict';
test('Config dialog loads and posts independent arrival and departure aircraft types',async()=>{
 const {window,document}=parseHTML(fs.readFileSync(new URL('../migration-runtime/has/public/has-pbb.html',import.meta.url),'utf8'));
 const scope={station:'LAX',account:'MU'},body={revision:5,scopes:[scope],pairs:[{...scope,id:'aircraft-pair',inbound:{flightNo:'MU583',days:[1],time:'09:05',aircraftType:'B777-300ER'},outbound:{flightNo:'MU586',days:[1],time:'11:30',aircraftType:'A350-900'}}]};let posted;
 const dialog=document.getElementById('schedule-dialog');dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;};
 const button=document.getElementById('has-config-button');Object.assign(button.dataset,scope);
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const apiJson=async(path,options={})=>{if(options.method==='POST')posted=JSON.parse(options.body);return body;};
 vm.runInNewContext(fs.readFileSync(new URL('../migration-runtime/has/public/has-pbb-config.js',import.meta.url),'utf8'),{document,window,escapeHtml,apiJson,crypto:{randomUUID:()=>''},confirm:()=>true,URLSearchParams,localStorage:{setItem(){}},Event:window.Event});
 await button.onclick();assert.equal(document.querySelectorAll('[name=aircraftType]').length,2);assert.equal(document.querySelector('[data-leg=inbound] [name=aircraftType]').value,'B777-300ER');
 document.querySelector('[data-leg=outbound] [name=aircraftType]').value='B787-9';await document.getElementById('schedule-form').onsubmit({preventDefault(){}});
 assert.equal(posted.pairs[0].inbound.aircraftType,'B777-300ER');assert.equal(posted.pairs[0].outbound.aircraftType,'B787-9');assert.deepEqual(posted.pairs[0].inbound.days,[1]);
});
