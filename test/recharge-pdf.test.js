import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
let available=true;try{execFileSync('libreoffice',['--version'],{stdio:'ignore'});}catch{available=false;}
test('Excel print conversion preserves merged fields, full text and Letter paper', {skip:!available},async()=>{
 const Excel=require('exceljs'),{convert}=require('../migration-runtime/has/server/hasRechargePdf');
 const book=new Excel.Workbook();book.addWorksheet('Summary');const sheet=book.addWorksheet('2');
 sheet.mergeCells('A1:C1');sheet.getCell('A1').value='E-mail WEEKLY to: us.billing@hallmark-aviation.com';
 sheet.getCell('A1').font={name:'Arial',size:10};sheet.getColumn('A').width=25;sheet.getColumn('B').width=20;sheet.getColumn('C').width=20;
 sheet.mergeCells('A3:C5');sheet.getCell('A3').value='EARLY ARRIVAL';sheet.getCell('A3').alignment={horizontal:'center',vertical:'middle'};
 sheet.getCell('A2').value='MU586/MU583';sheet.getCell('A2').fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFF99'}};
 sheet.pageSetup.printArea='A1:C20';sheet.pageSetup.paperSize=9;
 const pdf=await convert(book,[sheet]);assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
 assert.deepEqual(book.worksheets.map(s=>s.name),['2']);assert.equal(sheet.pageSetup.paperSize,1);
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'recharge-pdf-test-'));
 try{const file=path.join(dir,'print.pdf');await fs.writeFile(file,pdf);
  assert.match(execFileSync('pdfinfo',[file],{encoding:'utf8'}),/612 x 792 pts \(letter\)/);
  const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
  assert.ok(text.includes('us.billing@hallmark-aviation.com'));assert.ok(text.includes('MU586/MU583'));assert.ok(text.includes('EARLY ARRIVAL'));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
