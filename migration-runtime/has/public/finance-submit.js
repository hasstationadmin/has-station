(() => {
 const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const encode=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Could not read '+file.name));reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file);});
 function open(options){return new Promise(resolve=>{
  const dialog=el('dialog');dialog.className='finance-dialog';dialog.style.cssText='width:min(540px,90vw);max-height:85vh;overflow:auto;border:1px solid white;border-radius:20px;padding:24px;background:#f4f5fd;color:#4c587e';
  const form=el('form'),heading=el('h2','Submit to Finance'),explain=el('p','Submit the saved '+({wwh:'WWH',da:'DA',rechargeable:'Rechargeable Hours'}[options.kind])+' report for '+options.month+'. This preserves a new version for review. Later edits will not change this submission.');explain.style.lineHeight='1.6';
  const label=(text,input)=>{const l=el('label',text);l.style.cssText='display:block;margin:16px 0';input.style.cssText='display:block;margin-top:8px;max-width:100%';l.append(input);return l};
  const original=el('input');original.type='file';original.accept='.xlsx';const supporting=el('input');supporting.type='file';supporting.multiple=true;supporting.accept='.pdf,.png,.jpg,.jpeg,.xlsx,.csv,.txt';
  const message=el('p');message.setAttribute('role','alert');const submit=el('button','Submit report');submit.type='submit';submit.className='finance-primary';const cancel=el('button','Cancel');cancel.type='button';cancel.onclick=()=>dialog.close();cancel.style.marginLeft='12px';
  form.append(heading,explain,label('Original XLSX (optional; attach the matching report)',original),label('Supporting attachments (optional; 6 MB combined limit)',supporting),el('p','Without an original upload, Download provides a labelled system-generated submission copy.'),message,submit,cancel);
  let uploading=false;dialog.addEventListener('cancel',e=>{if(uploading)e.preventDefault()});
  form.onsubmit=async event=>{event.preventDefault();if(uploading)return;uploading=true;submit.disabled=cancel.disabled=true;message.textContent='Preparing submission…';try{
   const selected=[...(original.files||[])].map(file=>({file,category:'original'})).concat([...(supporting.files||[])].map(file=>({file,category:'attachment'})));if(selected.length>10||selected.reduce((n,x)=>n+x.file.size,0)>6*1024*1024)throw Error('Choose up to 10 files totalling 6 MB or less.');
   const files=await Promise.all(selected.map(async({file,category})=>({name:file.name,category,content:await encode(file)})));const body={revision:options.revision,files,...options.scope,kind:options.kind,month:options.month};
   const result=await window.financeRequest('/submissions',{method:'POST',body});
   const status=document.getElementById('report-status')||document.getElementById('finance-demo-status');if(status)status.textContent='Submitted to Finance · v'+result.number;uploading=false;dialog.close();try{await options.onSubmitted?.(result)}catch{if(status)status.textContent='Submitted as v'+result.number+'. Refresh to load the saved version.'}
  }catch(error){message.textContent=error.message;}finally{uploading=false;submit.disabled=cancel.disabled=false;}};
  dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();resolve()},{once:true});dialog.showModal();
 });}
 window.hasFinanceSubmission={open};
})();
