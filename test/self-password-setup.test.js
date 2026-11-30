import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {parseHTML} from 'linkedom';
const require=createRequire(import.meta.url);

test('welcome email has one Verify email button, a separate password setup text link and no temporary password',()=>{
 const {renderAccountWelcome}=require('../migration-runtime/has/server/accountWelcome');
 const {html,text}=renderAccountWelcome({name:'Employee',to:'employee@example.test',station:'LAX',account:'MU',verificationLink:'https://example.test/verify',passwordSetupLink:'https://example.test/setup?code=one&continue=login',password:'must-never-appear'});
 const {document}=parseHTML(html),links=[...document.querySelectorAll('a')];
 assert.equal(links.length,3);assert.equal(links.filter(link=>link.getAttribute('style')?.includes('inline-block')).length,1);
 assert.equal(links.find(link=>link.textContent.includes('Verify email')).href,'https://example.test/verify');
 assert.equal(links.find(link=>link.textContent==='Set your password').href,'https://example.test/setup?code=one&continue=login');
 assert.equal(links.find(link=>link.textContent==="Can't Login ?").href,'https://has-station.com/cant-login');assert(!text.includes('reply to this email with a screenshot'));
 assert(!html.includes('must-never-appear'));assert(!text.includes('Default password'));assert(text.includes('https://example.test/setup?code=one&continue=login'));
});

test('Processing initializes without a default password field or password control dependencies',()=>{
 const {window,document}=parseHTML('<html><body><button id="hr-pending-link">Processing</button></body></html>');
 window.createSearchableSelect=()=>({sync(){}});
 vm.runInNewContext(fs.readFileSync(new URL('../migration-runtime/has/public/employee-pending.js',import.meta.url),'utf8'),{window,document,URLSearchParams,location:{search:''}});
 assert(document.getElementById('pending-form'));assert.equal(document.getElementById('processing-password'),null);
 assert.equal(document.querySelector('input[type=password]'),null);assert.match(document.querySelector('dialog').textContent,/set their own password/);
});
