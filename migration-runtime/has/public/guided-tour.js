(function(root){
 let current=null;const memory=new Map();
 const read=key=>{try{return localStorage.getItem('has-guided-tour:'+key)||memory.get(key);}catch{return memory.get(key);}};
 const write=(key,value)=>{memory.set(key,value);try{localStorage.setItem('has-guided-tour:'+key,value);}catch{}};
 function start(options){
  if(current)return false;
  let index=0,target=null,clicked=false,frame=0,lastMount=null;
  const card=document.createElement('section'),spot=document.createElement('div');card.className='guided-tour-card';card.setAttribute('role','region');card.setAttribute('aria-label','Quick start tutorial');spot.className='guided-tour-spotlight';for(const node of [card,spot])node.setAttribute('popover','manual');
  card.innerHTML='<p class="guided-tour-progress"></p><h2></h2><p class="guided-tour-copy"></p><p class="guided-tour-wait" role="status"></p><footer><button type="button" data-skip>Skip tutorial</button><button type="button" data-next>Next</button></footer>';
  const q=s=>card.querySelector(s),step=()=>options.steps[index],visible=el=>el&&el.isConnected&&el.getClientRects().length>0;
  function mount(parent){if(lastMount===parent)return;for(const node of [spot,card]){try{node.hidePopover?.();}catch{}parent.append(node);try{node.showPopover?.();}catch{}}lastMount=parent;}
  function done(){try{return !!step().done?.();}catch{return false;}}
  function update(){frame=0;if(!current)return;const info=step();target=typeof info.target==='function'?info.target():document.querySelector(info.target);if(!visible(target))target=null;mount(target?.closest('dialog[open]')||document.body);const preview=document.body.hasAttribute('data-role-preview-active'),ready=Boolean(preview||info.allowNext?.()||target&&!target.disabled);
   q('.guided-tour-progress').textContent='Step '+(index+1)+' of '+options.steps.length;q('h2').textContent=info.title;q('.guided-tour-copy').textContent=typeof info.text==='function'?info.text():info.text;q('.guided-tour-wait').textContent=preview?'Read-only employee preview. Use Next to view the tutorial steps.':!ready?'Waiting for this control to finish loading…':info.done&&!done()&&!info.allowNext?.()?'Complete the highlighted action to continue.':'';
   q('[data-next]').textContent=index===options.steps.length-1?'Finish':'Next';q('[data-next]').disabled=!ready||!preview&&!!info.done&&!done()&&!info.allowNext?.();
   if(clicked&&info.auto!==false&&done()){next();return;}
   if(target){const rect=target.getBoundingClientRect();Object.assign(spot.style,{left:Math.max(3,rect.left-4)+'px',top:Math.max(3,rect.top-4)+'px',width:Math.min(innerWidth-6,rect.width+8)+'px',height:Math.min(innerHeight-6,rect.height+8)+'px'});spot.hidden=false;}else spot.hidden=true;
   const vv=root.visualViewport,bottom=(vv?.offsetTop||0)+(vv?.height||innerHeight),width=Math.min(340,innerWidth-24),height=card.getBoundingClientRect().height||210,rect=target?.getBoundingClientRect(),spaceBelow=rect?bottom-rect.bottom:0;
   let top=rect&&spaceBelow>=height+16?rect.bottom+12:rect&&rect.top>=height+16?rect.top-height-12:Math.max(12,bottom-height-12);top=Math.max((vv?.offsetTop||0)+8,Math.min(top,bottom-height-8));Object.assign(card.style,{width:width+'px',left:Math.max(12,Math.min(rect?.left||12,innerWidth-width-12))+'px',top:top+'px'});
  }
  function queue(){if(!frame)frame=requestAnimationFrame(update);}
  function show(){clicked=false;const info=step();target=typeof info.target==='function'?info.target():document.querySelector(info.target);target?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});update();}
  function next(){if(index===options.steps.length-1)return stop('completed');index++;show();}
  function stop(reason='skipped'){if(!current)return;const saved=current;current=null;root.removeEventListener('click',controls,true);observer.disconnect();cancelAnimationFrame(frame);document.removeEventListener('click',click,true);document.removeEventListener('input',input,true);document.removeEventListener('change',input,true);document.removeEventListener('submit',submit,true);document.removeEventListener('keydown',key,true);document.removeEventListener('focusin',focus,true);document.removeEventListener('scroll',queue,true);root.removeEventListener('resize',queue);root.visualViewport?.removeEventListener('resize',queue);root.removeEventListener('pagehide',hide);for(const node of [spot,card]){try{node.hidePopover?.();}catch{}node.remove();}if(reason!=='interrupted')write(options.key,reason);options.onEnd?.(reason);root.dispatchEvent(new CustomEvent('guided-tour-end',{detail:{kind:saved.kind,key:options.key,reason}}));}
  function allowed(node){return options.kind==='recharge'&&node.closest?.('[data-recharge-close]')||card.contains(node)||target&&(target===node||target.contains(node))&&step().interactive!==false;}
  function controls(event){const path=event.composedPath?.()||[event.target],button=path.find(node=>node?.matches?.('[data-skip],[data-next]')&&card.contains(node));if(!button)return;event.preventDefault();event.stopImmediatePropagation();if(button.hasAttribute('data-skip'))stop();else if(!button.disabled)next();}
  function click(event){if(card.contains(event.target))return;if(!allowed(event.target)){event.preventDefault();event.stopImmediatePropagation();return;}clicked=true;queue();}
  function input(event){if(!allowed(event.target)){event.preventDefault();event.stopImmediatePropagation();return;}clicked=true;queue();}
  function submit(event){event.preventDefault();event.stopImmediatePropagation();}
  function key(event){if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();stop();}}
  function focus(event){if(!allowed(event.target))q('[data-skip]').focus({preventScroll:true});}
  function hide(){stop('interrupted');}
  const observer=new MutationObserver(records=>{if(records.some(record=>!card.contains(record.target)&&record.target!==spot))queue();});observer.observe(document.body,{childList:true,subtree:true});
  q('[data-skip]').onclick=()=>stop();q('[data-next]').onclick=()=>{if(!q('[data-next]').disabled)next();};
  current={kind:options.kind,key:options.key,stop};root.addEventListener('click',controls,true);document.addEventListener('click',click,true);document.addEventListener('input',input,true);document.addEventListener('change',input,true);document.addEventListener('submit',submit,true);document.addEventListener('keydown',key,true);document.addEventListener('focusin',focus,true);document.addEventListener('scroll',queue,true);root.addEventListener('resize',queue);root.visualViewport?.addEventListener('resize',queue);root.addEventListener('pagehide',hide);options.onStart?.();if(!current)return false;show();return true;
 }
 root.hasGuidedTour={start,seen:key=>!!read(key),active:kind=>!!current&&(!kind||current.kind===kind),stop:reason=>current?.stop(reason)};
})(window);
