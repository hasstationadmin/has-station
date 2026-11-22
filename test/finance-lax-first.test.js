import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';

test('Report Center shows LAX first, retains other station order and selected station',async()=>{
 for(const selected of ['', '?station=JFK']){
  const {window,document}=parseHTML(fs.readFileSync('migration-runtime/has/public/finance-report-center.html','utf8'));
  window.FinanceReportDefaults={selection:()=>({month:'2026-11',week:3})};
  window.financeRequest=async()=>{throw Error('No reports in test');};
  const context=vm.createContext({window,document,location:{search:selected},history:{replaceState(){}},URLSearchParams,Date,AbortController,setTimeout,clearTimeout,console});
  vm.runInContext(fs.readFileSync('migration-runtime/has/public/finance-live-center.js','utf8'),context);
  const stations=['DFW','JFK','LAX','SFO'].map(code=>({code,accounts:[]}));
  window.dispatchEvent(new window.CustomEvent('finance-access',{detail:{canAccess:true,catalog:{stations}}}));
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.deepEqual([...document.querySelectorAll('.finance-station')].map(b=>b.textContent),['LAX','DFW','JFK','SFO']);
  assert.equal(document.querySelector('.finance-station.is-active').textContent,selected?'JFK':'LAX');
  assert.deepEqual(stations.map(s=>s.code),['DFW','JFK','LAX','SFO']);
  window.dispatchEvent(new window.Event('pagehide'));
 }
});
