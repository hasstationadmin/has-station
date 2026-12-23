const fs=require('node:fs/promises'),path=require('node:path');
const {PDFDocument,StandardFonts,rgb,pushGraphicsState,popGraphicsState,setCharacterSqueeze}=require('../../vendor/pdf-lib/pdf-lib');
const fontkit=require('../../vendor/fontkit/fontkit.umd.min.js');
const model=require('../public/emergency-notification-model');
const fonts=path.join(__dirname,'../../vendor/fonts'),logoFile=path.join(__dirname,'../resources/has-checklists/emergency-logo.png');
// One Letter page that follows the SAF-ENP-001 Word form. Positions are in points from the top-left corner.
const LEFT=36.4,RIGHT=575.4,WIDTH=RIGHT-LEFT,CENTER=306;
// Baselines of each call's title, name and phone lines, then its rule.
const layout={1:[274.3,null,274.3,281.8],2:[307.3,319.8,339.8,344.8],3:[370.3,389.3,409.2,414.2],4:[439.7,460.2,480.7,485.2],5:[511.2,529.7,548.7,552.7],6:[578.2,596.7,616.1,619.6],7:[646.1,667.6,686.6,690.6]};
async function exportPdf(values={}){
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const embed=file=>fs.readFile(path.join(fonts,file)).then(bytes=>pdf.embedFont(bytes,{subset:true}));
 // Libre Franklin is wider than the form's Franklin Gothic Book, so it is condensed to the same line lengths.
 const book={font:await embed('LibreFranklin-Regular.woff'),squeeze:.906,fallback:await pdf.embedFont(StandardFonts.Helvetica)};
 const bold={font:await embed('LibreFranklin-SemiBold.woff'),squeeze:.88,fallback:await pdf.embedFont(StandardFonts.HelveticaBold)};
 const calibri={font:await embed('Carlito-Regular.woff'),squeeze:1};
 const times={font:await pdf.embedFont(StandardFonts.TimesRoman),squeeze:1},timesBold={font:await pdf.embedFont(StandardFonts.TimesRomanBold),squeeze:1};
 const logo=await pdf.embedPng(await fs.readFile(logoFile)),black=rgb(0,0,0),grey=rgb(.25,.25,.25);
 const page=pdf.addPage([612,792]);
 const clean=value=>String(value??'').replace(/[\r\n]+/g,' ').replace(/[\u2010-\u2015]/g,'-').trim();
 const supports=(face,text)=>{const set=face.characters??=new Set(face.font.getCharacterSet());return [...text].every(char=>set.has(char.codePointAt(0)));};
 const faceFor=(face,text)=>face.fallback&&!supports(face,text)?{font:face.fallback,squeeze:face.squeeze}:face;
 const measure=(text,face,size)=>{const used=faceFor(face,text);return used.font.widthOfTextAtSize(text,size)*used.squeeze;};
 function draw(text,x,top,face,size=11,color=black){
  if(!text)return x;const used=faceFor(face,text);
  page.pushOperators(pushGraphicsState(),setCharacterSqueeze(used.squeeze*100));page.drawText(text,{x,y:792-top,size,font:used.font,color});page.pushOperators(popGraphicsState());
  return x+measure(text,face,size);
 }
 const rule=(x1,x2,top,thickness)=>page.drawLine({start:{x:x1,y:792-top},end:{x:x2,y:792-top},thickness,color:black});
 const centered=(text,top,face,size)=>{const width=measure(text,face,size);draw(text,CENTER-width/2,top,face,size);return width;};
 // Saved contacts can be long; keep each on its own line instead of running past the margin.
 const fitted=(text,x,top,face)=>draw(text,x,top,face,Math.min(11,11*(RIGHT-x)/Math.max(1,measure(text,face,11))));
 function justified(text,top){const words=text.split(' '),gap=(WIDTH-words.reduce((sum,word)=>sum+measure(word,calibri,11),0))/(words.length-1);let x=LEFT;for(const word of words)x=draw(word,x,top,calibri)+gap;}
 function ordinal(number,suffix,x,top,size=6.5,raise=3.5){x=draw(number,x,top,bold);return draw(suffix,x,top-raise,bold,size);}

 for(const [text,top] of [['SAF-ENP-001',15.5],['Effective 1/2/2025',24],['Author: Safety Manager',32.5]])draw(text,RIGHT-measure(text,calibri,7),top,calibri,7,grey);
 page.drawImage(logo,{x:250.8,y:792-36.1-78.6,width:106.4,height:78.6});
 const titleWidth=centered('Emergency Notification Procedure',140.8,times,16);rule(CENTER-titleWidth/2,CENTER+titleWidth/2,142.6,.8);
 page.drawRectangle({x:32.2,y:792-216,width:547.4,height:60.3,borderWidth:.5,borderColor:black});
 justified('In the event of an emergency where the following entities are involved: fire, police activity, injury to passengers, serious',168);
 justified('injury to employees, and any other catastrophe impacting the operations, the following departments need to be',182.5);
 draw('notified.',LEFT,197,calibri);
 draw('Note: All BMs must update all information as a part of HAS audit',draw('immediately. ',LEFT,211.5,calibri),211.5,bold);
 centered('For Duty Manager/Supervisor/Customer Agents on duty',236.3,timesBold,12);

 const contacts=model.normalize(values);
 for(const call of model.calls){
  const [titleTop,nameTop,phoneTop,ruleTop]=layout[call.number],number=(call.number<7?'*':'')+call.number,suffix=call.ordinal.replace(/\d/g,'');
  let x=[3,4].includes(call.number)?draw(number+suffix,LEFT,titleTop,bold):call.number===1?ordinal(number,suffix,LEFT,titleTop,8,4):ordinal(number,suffix,LEFT,titleTop);
  x=draw(' CALL',x,titleTop,bold);x=draw(': ',x,titleTop,call.number>5?bold:book);
  draw(clean(model.titleFor(call,contacts)),x,titleTop,call.number>4?bold:book);
  if(call.name)fitted(clean(contacts[call.name]),draw('Name: ',LEFT,nameTop,bold),nameTop,book);
  fitted(clean(contacts[call.phone]),draw('Phone: ',call.name?LEFT:349.4,phoneTop,bold),phoneTop,bold);
  rule(LEFT,RIGHT,ruleTop,1.5);
 }
 let x=draw(' Debrief all employees involved that they are ',ordinal('8','th',LEFT,716.1),716.1,book);const start=x;
 x=draw('NOT',x,716.1,bold);rule(start,x,717.6,.8);
 draw(' to talk to any media, press, newspapers, or radio',x,716.1,book);draw('representatives.',LEFT,728.6,book);
 draw(' \u201cHallmark Incident / Occurrence Report\u201d must be completed BEFORE leaving the station.',ordinal('9','th',LEFT,753.6),753.6,book);
 pdf.setTitle('Emergency Notification Procedure');pdf.setAuthor('Hallmark Aviation Services');return Buffer.from(await pdf.save());
}
module.exports={exportPdf};
