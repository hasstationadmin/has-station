import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{render,display}=require('../migration-runtime/has/server/hasRechargePrint');

function worksheet(){
 const master={address:'A1',value:'MU586/MU583',font:{name:'Arial',size:10},alignment:{horizontal:'center',vertical:'middle'},fill:{pattern:'solid',fgColor:{argb:'FFFFFF00'}},border:{top:{style:'thin'}}};
 return {columnCount:2,rowCount:2,properties:{defaultRowHeight:15},pageSetup:{printArea:'A1:B2',paperSize:1,orientation:'portrait',fitToPage:true,margins:{top:.25,right:.25,bottom:.25,left:.25}},model:{merges:['A1:B1']},getColumn:()=>({width:10}),getRow:()=>({height:15}),getCell(r,c){if(r===1)return c===1?master:{address:'B1',isMerged:true,master,border:{right:{style:'thin'}}};return {address:(c===1?'A':'B')+'2',value:c===1?{formula:'SUM(A3:A4)',result:3.75}:'SIGNATURE: <test>',numFmt:'0.00',font:{size:8},alignment:{},border:{bottom:{style:'thin'}}};}};
}
test('print retains merged flight field geometry, yellow fill and cached totals from Excel',()=>{
 const html=render([worksheet()]);
 assert.match(html,/data-address="A1" style="left:0px;top:0px;width:768px;height:102\.4px;background:#FFFF00/);
 assert.ok(!html.includes('data-address="B1"'));
 assert.match(html,/>MU586\/MU583</);assert.match(html,/>3\.75</);
 assert.match(html,/@page\{size:Letter portrait;margin:0.25in 0.25in 0.25in 0.25in/);
 assert.ok(html.includes('SIGNATURE: &lt;test&gt;'));
 assert.ok(!html.includes('recharge-details'));
});
test('dates and formula caches print without ISO strings or object placeholders',()=>{
 assert.equal(display({value:new Date('2026-11-02T00:00:00Z')}),'11/02/2026');
 assert.equal(display({value:{sharedFormula:'A1',result:0},numFmt:'0.00'}),'0.00');
 assert.equal(display({value:{richText:[{text:'TOTAL '},{text:'Hours'}]}}),'TOTAL Hours');
 assert.equal(display({value:null}),'');
});
test('continuation sheets remain separate pages with Excel landscape settings',()=>{
 const sheet=worksheet();sheet.pageSetup.orientation='landscape';
 const html=render([sheet,sheet]);assert.equal((html.match(/<section class="page"/g)||[]).length,2);
 assert.match(html,/@page\{size:Letter landscape/);assert.ok(html.includes('break-after:page'));
});
test('signature labels extend across blank cells as they do in Excel',()=>{
 const sheet=worksheet(),getCell=sheet.getCell;
 sheet.getCell=(r,c)=>r===2?{address:(c===1?'A':'B')+'2',value:c===1?'HAS BUSINESS MNGR - NAME:':null,font:{size:10},alignment:{horizontal:'left'},border:{}}:getCell(r,c);
 const html=render([sheet]);
 assert.match(html,/data-address="A2"[^>]+><div class="text"[^>]+style="width:768px;/);
});

test('A4 template and legacy scale produce Letter without a second browser shrink',()=>{
 const sheet=worksheet();sheet.pageSetup.paperSize=9;sheet.pageSetup.fitToPage=false;sheet.pageSetup.scale=60;
 const html=render([sheet]);assert.match(html,/@page\{size:Letter portrait/);assert.ok(!html.includes('transform:scale'));assert.match(html,/class="worksheet" style="left:0px;width:768px;/);
});
