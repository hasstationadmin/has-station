import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
const source=fs.readFileSync(new URL('../migration-runtime/has/public/has-pbb-client.js',import.meta.url),'utf8');
// Switching the PBB account takes effect at once: the old confirmation dialog was removed.
for(const dropdown of [false,true])test('PBB '+(dropdown?'dropdown':'account buttons')+' switch the account immediately without a confirmation dialog',()=>{
 const {document,window}=parseHTML('<html><body><div id="has-current-account-header" hidden></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this._value||'';},set(value){this._value=value;}});
 const options=['EK','MU'].map(account=>({station:'LAX',account})),calls=[];
 const sandbox={document,$:id=>document.getElementById(id),context:{employee:{id:'test',...options[0]},accounts:options,allAccountAccess:dropdown},switchingAccount:false,accountOptions:()=>options,scopeKey:s=>JSON.stringify([s?.station,s?.account]),esc:s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;'),switchAccount:scope=>calls.push(scope)};
 vm.createContext(sandbox);
 const at=name=>source.indexOf(' function '+name+'()'),cut=start=>source.slice(start,source.indexOf('\n',start));
 vm.runInContext(cut(at('accountButtons'))+'\n'+cut(at('renderAccountHeader'))+'\nrenderAccountHeader();',sandbox);
 const header=document.getElementById('has-current-account-header');assert.equal(header.hidden,false);
 if(dropdown){const select=header.querySelector('[data-account-select]');select.value=JSON.stringify(options[1]);select.onchange();}else header.querySelectorAll('[data-account-scope]')[1].onclick();
 assert.equal(calls.length,1);assert.equal(calls[0].account,'MU');
 assert.equal(document.querySelector('dialog'),null);assert.doesNotMatch(source,/Confirm account|data-confirm-account/);
});
