'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);
let converting=false;

async function convert(workbook,sheets){
 if(converting)throw Object.assign(Error('Another print sheet is being prepared. Please try again shortly.'),{status:503});
 converting=true;let directory;
 try{
  const selected=new Set(sheets.map(sheet=>sheet.id));
  for(const sheet of [...workbook.worksheets])if(!selected.has(sheet.id))workbook.removeWorksheet(sheet.id);
  for(const sheet of sheets){
   sheet.state='visible';
   sheet.pageSetup={...sheet.pageSetup,paperSize:1,fitToPage:true,fitToWidth:1,fitToHeight:1,scale:100,blackAndWhite:false,margins:{left:.25,right:.25,top:.25,bottom:.25,header:0,footer:0}};
   sheet.headerFooter={};
  }
  directory=await fs.mkdtemp(path.join(os.tmpdir(),'has-recharge-pdf-'));
  const source=path.join(directory,'recharge.xlsx');
  await fs.writeFile(source,await require('./hasReportLayout').exportWorkbook(workbook,sheets[0].name));
  await run('libreoffice',['-env:UserInstallation='+pathToFileURL(path.join(directory,'profile')).href,'--headless','--convert-to','pdf:calc_pdf_Export','--outdir',directory,source],{timeout:25000,maxBuffer:1024*1024});
  const pdf=await fs.readFile(path.join(directory,'recharge.pdf'));
  if(pdf.subarray(0,5).toString()!=='%PDF-')throw Error('The print document could not be generated.');
  return pdf;
 }finally{
  converting=false;
  if(directory)await fs.rm(directory,{recursive:true,force:true});
 }
}
module.exports={convert};
