import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {operationDate,shiftDate}=require('../migration-runtime/has/server/pbbOperationDate');
const daily=[1,2,3,4,5,6,7];
const pairs=[
 {station:'LAX',account:'NH',inbound:{flightNo:'NH106',days:daily,standardTime:'17:50',daylightTime:'18:50'},outbound:{flightNo:'NH105',days:daily,standardTime:'00:10',daylightTime:'01:10'}},
 {station:'LAX',account:'CI',inbound:{flightNo:'CI008',days:daily,standardTime:'19:40',daylightTime:'20:40'},outbound:{flightNo:'CI007',days:daily,standardTime:'22:30',daylightTime:'23:30'}},
 {station:'LAX',account:'XX',inbound:{flightNo:'XX1',days:[3],standardTime:'08:00',daylightTime:'09:00'},outbound:{flightNo:'XX2',days:[4],standardTime:'00:30',daylightTime:'01:30'}}
];
// PST: local = UTC-8.
const at=local=>new Date(Date.parse(local+':00Z')+8*3600000);
const date=(flightNo,movement,local,account='NH')=>operationDate({pairs,station:'LAX',account,flightNo,movement,now:at(local)});

test('00:10 departure handled before midnight is filed under the departure date',()=>{
 assert.equal(date('NH105','departure','2026-12-02T23:51'),'2026-12-03');
 assert.equal(date('NH105','departure','2026-12-02T20:30'),'2026-12-03');
 assert.equal(date('NH105','tow-in','2026-12-02T23:51'),'2026-12-03');
});
test('after midnight and during the day the local date is kept',()=>{
 assert.equal(date('NH105','departure','2026-12-03T00:06'),'2026-12-03');
 assert.equal(date('NH105','departure','2026-12-03T01:30'),'2026-12-03');
 assert.equal(date('NH105','departure','2026-12-02T19:00'),'2026-12-02');
 assert.equal(date('NH106','arrival','2026-12-02T17:20'),'2026-12-02');
 assert.equal(date('NH106','arrival','2026-12-02T23:59'),'2026-12-02');
});
test('a late evening flight can be finished shortly after midnight, then the new day takes over',()=>{
 assert.equal(date('CI007','departure','2026-12-03T00:30','CI'),'2026-12-02');
 assert.equal(date('CI007','departure','2026-12-03T02:29','CI'),'2026-12-02');
 assert.equal(date('CI007','departure','2026-12-03T02:31','CI'),'2026-12-03');
 assert.equal(date('CI007','departure','2026-12-03T10:00','CI'),'2026-12-03');
});
test('operating days are respected and unconfigured flights keep the local date',()=>{
 // XX2 operates Thursdays only: Wednesday 2026-12-02 23:50 -> Thursday; Tuesday 23:50 -> Tuesday (Wednesday not operating).
 assert.equal(date('XX2','departure','2026-12-02T23:50','XX'),'2026-12-03');
 assert.equal(date('XX2','departure','2026-12-01T23:50','XX'),'2026-12-01');
 assert.equal(date('XX1','departure','2026-12-02T23:50','XX'),'2026-12-02');
 assert.equal(date('ZZ9','departure','2026-12-02T23:50'),'2026-12-02');
 assert.equal(operationDate({pairs,station:'SFO',account:'NH',flightNo:'NH105',movement:'departure',now:at('2026-12-02T23:51')}),'2026-12-02');
});
test('daylight time uses the summer schedule',()=>{
 // PDT: local = UTC-7. NH105 departs 01:10 in summer.
 const now=new Date(Date.parse('2026-07-01T22:00:00Z')+7*3600000);
 assert.equal(operationDate({pairs,station:'LAX',account:'NH',flightNo:'NH105',movement:'departure',now}),'2026-07-02');
 assert.equal(shiftDate('2026-12-31',1),'2027-01-01');assert.equal(shiftDate('2026-03-01',-1),'2026-02-28');
});
