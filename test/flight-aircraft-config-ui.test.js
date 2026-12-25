import {createRequire} from 'node:module';const require=createRequire(import.meta.url);
import fs from 'node:fs';import vm from 'node:vm';import {parseHTML} from 'linkedom';import test from 'node:test';import assert from 'node:assert/strict';
test('Config dialog loads and posts independent arrival and departure aircraft types',async()=>{
 const {window,document}=parseHTML(fs.readFileSync(new URL('../migration-runtime/has/public/has-pbb.html',import.meta.url),'utf8'));
 const scope={station:'LAX',account:'MU'},body={aircraftTypes:require('../migration-runtime/has/server/flightAircraftTypes'),revision:5,scopes:[scope],pairs:[{...scope,id:'aircraft-pair',inbound:{flightNo:'MU583',days:[1],time:'09:05',aircraftType:'B777-300ER'},outbound:{flightNo:'MU586',days:[1],time:'11:30',aircraftType:'A350-900'}}]};let posted;
 const dialog=document.getElementById('schedule-dialog');dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;};
 const button=document.getElementById('has-config-button');Object.assign(button.dataset,scope);
 const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const apiJson=async(path,options={})=>{if(options.method==='POST')posted=JSON.parse(options.body);return body;};
 vm.runInNewContext(fs.readFileSync(new URL('../migration-runtime/has/public/has-pbb-config.js',import.meta.url),'utf8'),{document,window,escapeHtml,apiJson,crypto:{randomUUID:()=>''},confirm:()=>true,URLSearchParams,localStorage:{setItem(){}},Event:window.Event});
 await button.onclick();assert.equal(document.querySelectorAll('input[name=aircraftType]').length,2);assert(document.querySelectorAll('datalist option').length===24);assert.equal(document.querySelector('[data-leg=inbound] [name=aircraftType]').value,'B777-300ER');
 const input=document.querySelector('[data-leg=outbound] input[name=aircraftType]');assert(input.getAttribute('list'));let validity='';input.setCustomValidity=message=>{validity=message;};input.value='CRJ900';input.oninput();assert.equal(validity,'');input.value='B737-800';input.onchange();assert.equal(input.value,'B737-800');assert.equal(validity,'');input.value='b737-800';input.onchange();assert.equal(validity,'');assert.equal(input.value,'B737-800');assert.equal(document.querySelector('datalist option[value="CRJ900"]'),null);assert.equal(document.querySelector('datalist option[value="A330-200 / A330-300"]'),null);await document.getElementById('schedule-form').onsubmit({preventDefault(){}});
 assert.equal(posted.pairs[0].inbound.aircraftType,'B777-300ER');assert.equal(posted.pairs[0].outbound.aircraftType,'B737-800');assert.deepEqual(posted.pairs[0].inbound.days,[1]);
});
test('With Modify Flights but not flight configuration, Config opens on that page alone',async()=>{
 const {window,document}=parseHTML(fs.readFileSync(new URL('../migration-runtime/has/public/has-pbb.html',import.meta.url),'utf8')),scope={station:'LAX',account:'MU'},asked=[];
 const dialog=document.getElementById('schedule-dialog');dialog.showModal=()=>{dialog.open=true;};
 const button=document.getElementById('has-config-button');Object.assign(button.dataset,scope,{daysOnly:'1'});
 const apiJson=async path=>{asked.push(path);return {...scope,month:'2026-12',today:'2026-12-24',canMarkFlights:true,accountFlights:[],offFlights:[],extraFlights:[],dayAircraft:[]};};
 vm.runInNewContext(fs.readFileSync(new URL('../migration-runtime/has/public/has-pbb-config.js',import.meta.url),'utf8'),{document,window,escapeHtml:String,apiJson,pbbDayFlights:{flightsOn:()=>[]},crypto:{randomUUID:()=>''},confirm:()=>true,URLSearchParams,localStorage:{setItem(){}},Event:window.Event});
 await button.onclick();
 assert.equal(asked.length,1);assert.match(asked[0],/flight-days/);assert.equal(document.getElementById('config-days').hidden,false);assert.equal(document.getElementById('config-flights').hidden,true);
 assert.deepEqual([...document.querySelectorAll('[data-config-tab]')].filter(tab=>!tab.hidden).map(tab=>tab.dataset.configTab),['days']);
});
