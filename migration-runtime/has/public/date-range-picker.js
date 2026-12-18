// Two-month date range picker that drives an existing pair of <input type="date"> fields.
// The original inputs stay in the form (hidden), so every existing reader of their values keeps working.
(function(root){
 const pad=n=>String(n).padStart(2,'0');
 const iso=d=>d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());
 const parse=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?new Date(v+'T00:00:00Z'):null;
 const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 const label=v=>{const d=parse(v);return d?months[d.getUTCMonth()]+' '+d.getUTCDate()+', '+d.getUTCFullYear():'';};
 const todayIso=()=>{const n=new Date();return n.getFullYear()+'-'+pad(n.getMonth()+1)+'-'+pad(n.getDate());};
 const addDays=(v,n)=>{const d=parse(v);d.setUTCDate(d.getUTCDate()+n);return iso(d);};
 function watch(input,refresh){
  const proto=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
  Object.defineProperty(input,'value',{configurable:true,get(){return proto.get.call(this);},set(v){proto.set.call(this,v);refresh();}});
 }
 function attach(start,end,onConfirm){
  if(!start||!end||start.dataset.rangePicker)return;start.dataset.rangePicker='1';
  const startLabel=start.closest('label'),endLabel=end.closest('label');
  const wrap=document.createElement('div');wrap.className='drp';
  wrap.innerHTML='<span class="drp-caption">Date range</span><button type="button" class="drp-trigger" aria-haspopup="dialog" aria-expanded="false"><span class="drp-text"></span><span class="drp-icon" aria-hidden="true"></span></button><div class="drp-pop" role="dialog" aria-label="Choose date range" hidden></div>';
  startLabel.before(wrap);startLabel.classList.add('drp-hidden');endLabel.classList.add('drp-hidden');
  const trigger=wrap.querySelector('.drp-trigger'),text=wrap.querySelector('.drp-text'),pop=wrap.querySelector('.drp-pop');
  let a='',b='',hover='',view=null;
  const refresh=()=>{text.textContent=start.value&&end.value?label(start.value)+'  –  '+label(end.value):'Select dates';};
  watch(start,refresh);watch(end,refresh);refresh();
  function monthGrid(y,m){
   const first=new Date(Date.UTC(y,m,1)),days=new Date(Date.UTC(y,m+1,0)).getUTCDate(),lead=(first.getUTCDay()+6)%7,today=todayIso();
   let cells='';for(let i=0;i<lead;i++)cells+='<span class="drp-blank"></span>';
   for(let d=1;d<=days;d++){const v=y+'-'+pad(m+1)+'-'+pad(d),col=(lead+d-1)%7,cls=['drp-day'];
    if(col===0||d===1)cls.push('line-start');if(col===6||d===days)cls.push('line-end');if(v===today)cls.push('today');
    cells+='<button type="button" class="'+cls.join(' ')+'" data-day="'+v+'">'+d+'</button>';}
   return '<div class="drp-month"><div class="drp-weekdays"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div><div class="drp-days">'+cells+'</div></div>';
  }
  function render(){
   const y=view.getUTCFullYear(),m=view.getUTCMonth(),n=new Date(Date.UTC(y,m+1,1));
   pop.innerHTML='<div class="drp-head"><button type="button" class="drp-nav" data-nav="-1" aria-label="Previous month">‹</button><strong>'+y+' / '+months[m]+'</strong><strong>'+n.getUTCFullYear()+' / '+months[n.getUTCMonth()]+'</strong><button type="button" class="drp-nav" data-nav="1" aria-label="Next month">›</button></div>'
    +'<div class="drp-body">'+monthGrid(y,m)+monthGrid(n.getUTCFullYear(),n.getUTCMonth())+'</div>'
    +'<div class="drp-foot"><div class="drp-quick"><button type="button" data-quick="today">Today</button><button type="button" data-quick="week">Last 7 days</button><button type="button" data-quick="month">This month</button></div><div class="drp-actions"><button type="button" class="drp-cancel">Cancel</button><button type="button" class="drp-ok"'+(a&&b?'':' disabled')+'>Confirm</button></div></div>';paint();
  }
  function paint(){
   const lo=b?(a<b?a:b):(hover&&a?(a<hover?a:hover):a),hi=b?(a<b?b:a):(hover&&a?(a<hover?hover:a):a);
   pop.querySelectorAll('[data-day]').forEach(el=>{const v=el.dataset.day,inside=!!(lo&&hi&&v>=lo&&v<=hi);el.classList.toggle('in',inside);el.classList.toggle('row-start',inside&&(v===lo||el.classList.contains('line-start')));el.classList.toggle('row-end',inside&&(v===hi||el.classList.contains('line-end')));el.classList.toggle('edge',v===a||v===b);});
   const ok=pop.querySelector('.drp-ok');if(ok)ok.disabled=!(a&&b);
  }
  function open(){a=start.value;b=end.value;hover='';const s=parse(a)||parse(todayIso());view=new Date(Date.UTC(s.getUTCFullYear(),s.getUTCMonth(),1));render();pop.hidden=false;trigger.setAttribute('aria-expanded','true');}
  function close(){pop.hidden=true;trigger.setAttribute('aria-expanded','false');}
  function confirm(){if(!a||!b)return;const lo=a<b?a:b,hi=a<b?b:a;start.value=lo;end.value=hi;close();onConfirm&&onConfirm(lo,hi);}
  trigger.addEventListener('click',()=>pop.hidden?open():close());
  pop.addEventListener('mouseover',e=>{const d=e.target.closest('[data-day]');if(d&&a&&!b&&hover!==d.dataset.day){hover=d.dataset.day;paint();}});
  pop.addEventListener('click',e=>{
   const day=e.target.closest('[data-day]'),nav=e.target.closest('[data-nav]'),quick=e.target.closest('[data-quick]');
   if(day){const v=day.dataset.day;if(!a||b){a=v;b='';}else{b=v;if(b<a)[a,b]=[b,a];}hover='';paint();return;}
   if(nav){view.setUTCMonth(view.getUTCMonth()+Number(nav.dataset.nav));render();return;}
   if(quick){const t=todayIso();if(quick.dataset.quick==='today'){a=t;b=t;}else if(quick.dataset.quick==='week'){a=addDays(t,-6);b=t;}else{a=t.slice(0,8)+'01';b=t;}confirm();return;}
   if(e.target.closest('.drp-cancel'))close();else if(e.target.closest('.drp-ok'))confirm();
  });
  document.addEventListener('click',e=>{if(!pop.hidden&&!wrap.contains(e.target))close();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){close();trigger.focus();}});
 }
 root.hasDateRange={attach};
})(globalThis);
