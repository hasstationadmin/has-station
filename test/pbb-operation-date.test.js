import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {operationDate,shiftDate}=require('../migration-runtime/has/server/pbbOperationDate');
const daily=[1,2,3,4,5,6,7];
const pairs=[
 {station:'LAX',account:'NH',inbound:{flightNo:'NH106',days:daily,standardTime:'17:50',daylightTime:'18:50'},outbound:{flightNo:'NH105',days:daily,standardTime:'00:10',daylightTime:'01:10'}},
 {station:'LAX',account:'CI',inbound:{flightNo:'CI008',days:daily,standardTime:'19:40',daylightTime:'20:40'},outbound:{flightNo:'CI007',days:daily,standardTime:'22:30',daylightTime:'23:30'}},
 {station:'LAX',account:'AM',inbound:{flightNo:'AM648',days:daily,standardTime:'21:54',daylightTime:'22:54'},outbound:{flightNo:'AM785',days:daily,standardTime:'09:55',daylightTime:'10:55'}},
 {station:'LAX',account:'YY',inbound:{flightNo:'YY1',days:daily,standardTime:'00:20',daylightTime:'01:20'},outbound:{flightNo:'YY2',days:daily,standardTime:'01:50',daylightTime:'02:50'}},
 {station:'LAX',account:'ZZ',inbound:{flightNo:'ZZ1',days:daily,standardTime:'20:00',daylightTime:'21:00'},outbound:{flightNo:'ZZ2',days:daily,standardTime:'02:30',daylightTime:'03:30'}},
 {station:'LAX',account:'XX',inbound:{flightNo:'XX1',days:[3],standardTime:'08:00',daylightTime:'09:00'},outbound:{flightNo:'XX2',days:[4],standardTime:'00:30',daylightTime:'01:30'}}
];
// PST: local = UTC-8.
const at=local=>new Date(Date.parse(local+':00Z')+8*3600000);
const date=(flightNo,movement,local,account='NH')=>operationDate({pairs,station:'LAX',account,flightNo,movement,now:at(local)});

test('a departure scheduled before 02:00 belongs to the previous day, whether it leaves before or after midnight',()=>{
 assert.equal(date('NH105','departure','2026-12-02T23:51'),'2026-12-02');
 assert.equal(date('NH105','departure','2026-12-02T22:30'),'2026-12-02');
 assert.equal(date('NH105','departure','2026-12-03T00:06'),'2026-12-02');
 assert.equal(date('NH105','departure','2026-12-03T00:25'),'2026-12-02');
 assert.equal(date('NH105','departure','2026-12-03T03:30'),'2026-12-02');
 assert.equal(date('NH105','tow-in','2026-12-03T00:06'),'2026-12-02');
 assert.equal(date('NH105','departure','2026-12-03T04:30'),'2026-12-03');
});
test('a next-morning departure after an overnight stay keeps its own date',()=>{
 assert.equal(date('AM785','departure','2026-12-03T09:00','AM'),'2026-12-03');
 assert.equal(date('AM648','arrival','2026-12-02T21:40','AM'),'2026-12-02');
});
test('the 02:00 cutoff uses the departure time only',()=>{
 // Departure 01:50 -> previous day even when its arrival is after midnight; arrivals keep their own date.
 assert.equal(date('YY2','departure','2026-12-03T01:40','YY'),'2026-12-02');
 assert.equal(date('YY1','arrival','2026-12-03T00:15','YY'),'2026-12-03');
 // Departure 02:30 is after the cutoff and belongs to its own day.
 assert.equal(date('ZZ2','departure','2026-12-03T02:20','ZZ'),'2026-12-03');
 // Handled the evening before, it is filed under its departure date.
 assert.equal(date('ZZ2','departure','2026-12-02T23:00','ZZ'),'2026-12-03');
});
test('during the day the local date is kept',()=>{
 assert.equal(date('NH105','departure','2026-12-02T19:00'),'2026-12-02');
 assert.equal(date('NH106','arrival','2026-12-02T17:20'),'2026-12-02');
 assert.equal(date('NH106','arrival','2026-12-02T23:59'),'2026-12-02');
 assert.equal(date('NH106','arrival','2026-12-03T00:30'),'2026-12-03');
});
test('a late evening flight can be finished shortly after midnight, then the new day takes over',()=>{
 assert.equal(date('CI007','departure','2026-12-03T00:30','CI'),'2026-12-02');
 assert.equal(date('CI007','departure','2026-12-03T02:29','CI'),'2026-12-02');
 assert.equal(date('CI007','departure','2026-12-03T02:31','CI'),'2026-12-03');
 assert.equal(date('CI007','departure','2026-12-03T10:00','CI'),'2026-12-03');
});
test('operating days are respected and unconfigured flights keep the local date',()=>{
 // XX2 (00:30, after its 08:00 arrival) operates on Thursdays only and leaves early Friday morning.
 assert.equal(date('XX2','departure','2026-12-04T00:20','XX'),'2026-12-03');
 assert.equal(date('XX2','departure','2026-12-03T23:50','XX'),'2026-12-03');
 assert.equal(date('XX2','departure','2026-12-03T00:20','XX'),'2026-12-03');
 assert.equal(date('XX1','departure','2026-12-02T23:50','XX'),'2026-12-02');
 assert.equal(date('ZZ9','departure','2026-12-02T23:50'),'2026-12-02');
 assert.equal(operationDate({pairs,station:'SFO',account:'NH',flightNo:'NH105',movement:'departure',now:at('2026-12-03T00:06')}),'2026-12-03');
});
test('daylight time uses the summer schedule',()=>{
 // PDT: local = UTC-7. NH105 departs 01:10 in summer.
 const now=new Date(Date.parse('2026-07-01T22:00:00Z')+7*3600000);
 assert.equal(operationDate({pairs,station:'LAX',account:'NH',flightNo:'NH105',movement:'departure',now}),'2026-07-01');
 const after=new Date(Date.parse('2026-07-02T01:15:00Z')+7*3600000);
 assert.equal(operationDate({pairs,station:'LAX',account:'NH',flightNo:'NH105',movement:'departure',now:after}),'2026-07-01');
 assert.equal(shiftDate('2026-12-31',1),'2027-01-01');assert.equal(shiftDate('2026-03-01',-1),'2026-02-28');
});
test('a cancelled night flight that leaves the next day belongs to the day it was added to',()=>{
 const late={station:'LAX',account:'QF',inbound:{flightNo:'',days:[]},outbound:{flightNo:'QF94',days:daily,standardTime:'22:50',daylightTime:'23:50',off:['2026-12-02']}};
 const extra=time=>({station:'LAX',account:'QF',inbound:{flightNo:'',days:[]},outbound:{flightNo:'QF94',days:[],dates:['2026-12-03'],standardTime:time,daylightTime:time}});
 const on=(pairs,local)=>operationDate({pairs,station:'LAX',account:'QF',flightNo:'QF94',movement:'departure',now:at(local)});
 assert.equal(on([{...late,outbound:{...late.outbound,off:[]}}],'2026-12-03T00:40'),'2026-12-02');
 assert.equal(on([late,extra('00:40')],'2026-12-03T00:40'),'2026-12-03');
 assert.equal(on([late,extra('00:40')],'2026-12-02T23:50'),'2026-12-03');
});
