import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';

test('drag station first, then assign distinct accounts; preserve existing slots and block read-only or busy edits',()=>{
 const {window,document}=parseHTML('<dialog><form><label>Main<select name="scope"><option value="LAX|MU" selected>MU</option></select></label><label>Second<select name="secondScope"><option value="" selected>None</option></select></label><label>Third<select name="thirdScope"><option value="" selected>None</option></select></label></form></dialog>');
 Object.defineProperty(window.HTMLElement.prototype,'elements',{get(){return Object.fromEntries([...this.querySelectorAll('[name]')].map(el=>[el.getAttribute('name'),el]));}});
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.getAttribute('value')||'';},set(value){for(const option of this.querySelectorAll('option')){if(option.getAttribute('value')===value)option.setAttribute('selected','');else option.removeAttribute('selected');}}});
 const dialog=document.querySelector('dialog'),form=document.querySelector('form');let changes=0,message='';
 vm.runInNewContext(fs.readFileSync('migration-runtime/has/public/employee-assignment-panel.js','utf8'),{window,document});
 const panel=window.createEmployeeAssignmentPanel({dialog,form,onChange:()=>changes++,status:value=>message=value});
 const catalog=[{station:'LAX',account:'MU'},{station:'LAX',account:'CZ'},{station:'SFO',account:'MU'}];
 panel.load({station:'LAX'},catalog,true);
 const drop=(el,value)=>{const e=new window.Event('drop',{bubbles:true,cancelable:true});e.dataTransfer={getData:()=>JSON.stringify(value)};el.dispatchEvent(e);};
 const second=form.elements.secondScope.closest('label'),third=form.elements.thirdScope.closest('label'),zone=document.querySelector('.hr-station-drop');
 drop(second,{kind:'account',station:'SFO',account:'MU'});assert.match(message,/first/);assert.equal(form.elements.secondScope.value,'');
 drop(zone,{kind:'station',station:'SFO'});assert.deepEqual([...panel.stations()],['LAX','SFO']);assert.equal(form.elements.scope.value,'LAX|MU');
 drop(second,{kind:'account',station:'SFO',account:'MU'});assert.equal(form.elements.secondScope.value,'SFO|MU');
 drop(third,{kind:'account',station:'SFO',account:'MU'});assert.match(message,/already assigned/);assert.equal(form.elements.thirdScope.value,'');
 drop(third,{kind:'account',station:'LAX',account:'CZ'});assert.equal(form.elements.thirdScope.value,'LAX|CZ');assert.equal(form.elements.secondScope.value,'SFO|MU');
 const before=changes;panel.setBusy(true);drop(zone,{kind:'station',station:'LAX'});assert.equal(changes,before);panel.setBusy(false);
 panel.load({station:'LAX'},catalog,false);drop(zone,{kind:'station',station:'SFO'});assert.deepEqual([...panel.stations()],['LAX']);assert.equal(changes,before);
});
