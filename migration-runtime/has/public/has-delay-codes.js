// IATA delay codes (AHM730) that count as HAS delays: Passenger & Baggage 11–19 and 31 (aircraft documentation).
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.hasDelayCodes=api;})(globalThis,()=>{
 const ALPHA={PD:'11',PL:'12',PE:'13',PO:'14',PH:'15',PS:'16',PC:'17',PB:'18',PW:'19',GD:'31'};
 const HAS=new Set(['11','12','13','14','15','16','17','18','19','31']);
 // A numeric code may carry an AHM732 sub-code letter (e.g. 31A); the two digits decide the category.
 const numeric=code=>{const value=String(code||'').trim().toUpperCase();if(ALPHA[value])return ALPHA[value];const match=value.match(/^(\d{2})[A-Z]?$/);return match?match[1]:null;};
 const isHas=code=>HAS.has(numeric(code));
 // Codes written in a DA "Delay Time / Code / Reason" cell. The MVT import writes "DELAY 15 ON 11 …, 20 MINS ON 31 …";
 // staff may also type "0:15 / 11 / reason", "11 (PD)", "CODE 31" or "DL11/0015".
 function codesInText(text){
  const value=String(text??'').toUpperCase();if(!value.trim())return [];
  const found=[];const add=code=>{const n=numeric(code);if(n&&!found.includes(n))found.push(n);};
  for(const m of value.matchAll(/\bON\s+(\d{2}[A-Z]?)\b/g))add(m[1]);
  for(const m of value.matchAll(/\b(?:CODE|DLY|DL)\s*:?\s*((?:\d{2}[A-Z]?(?![\dA-Z])|[A-Z]{2}(?![A-Z]))(?:\s*\/\s*(?:\d{2}[A-Z]?(?![\dA-Z])|[A-Z]{2}(?![A-Z])))*)/g))for(const part of m[1].split('/'))add(part.trim());
  for(const m of value.matchAll(/\b(\d{2})\s*\(\s*([A-Z]{2})\s*\)/g))add(m[1]);
  for(const m of value.matchAll(/\(\s*([A-Z]{2})\s*\)/g))if(ALPHA[m[1]])add(m[1]);
  if(found.length)return found;
  // Fallback for free text: two-digit numbers that are not times, minutes or hours.
  for(const m of value.matchAll(/(^|[^\d:.])(\d{2})(?![\d:.])(?!\s*(?:MIN|MINS|MINUTES|M\b|H\b|HR|HRS|HOUR))/g)){const before=value.slice(0,m.index+m[1].length);if(/DELAY(?:ED)?\s*$/.test(before))continue;add(m[2]);}
  return found;
 }
 const hasDelayIn=text=>codesInText(text).some(isHas);
 return {ALPHA,HAS,numeric,isHas,codesInText,hasDelayIn};
});
