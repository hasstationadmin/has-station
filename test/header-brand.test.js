import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';

test('signed-in navigation preserves the header Logo while removing Flights entries',()=>{
 const {window,document}=parseHTML('<html><head></head><body><header><a class="home-brand" href="/profile"><img src="/assets/home-hallmark-transparent-v1.png"></a><div id="flight-account"></div></header><nav><a href="/flights.html">Flights</a><a href="/briefing">Briefing</a></nav></body></html>');
 window.fetch=async()=>({status:200});
 const context={window,document,location:{origin:'https://has-station.com',pathname:'/has-report'},URL,MutationObserver:class{observe(){}},ResizeObserver:class{observe(){}disconnect(){}},requestAnimationFrame:callback=>setTimeout(callback,0),cancelAnimationFrame:clearTimeout};
 let account=fs.readFileSync('migration-runtime/has/public/flight-account.js','utf8');
 account=account.slice(0,account.indexOf('  const loginOriginKey'))+'})();';
 vm.runInNewContext(account,context);
 window.dispatchEvent(new window.CustomEvent('workspace-profile',{detail:{profile:{canOpenFlights:true},user:{email:'staff@example.com'}}}));
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/station-runtime.js','utf8'),context);
 document.dispatchEvent(new window.Event('DOMContentLoaded'));
 const logo=document.querySelector('header .home-brand');
 assert.ok(logo);assert.equal(logo.getAttribute('href'),'/home');assert.equal(logo.hidden,false);
 assert.equal(logo.querySelector('img').getAttribute('src'),'/assets/home-hallmark-transparent-v1.png');
 assert.equal(document.querySelector('nav a[href="/flights.html"]'),null);
 assert.equal(document.querySelector('nav a[href="/briefing"]'),null);
});
