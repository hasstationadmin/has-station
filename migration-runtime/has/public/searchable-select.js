(function(root){
 let sequence=0;
 root.createSearchableSelect=function(select,{placeholder='Search title or name',noMatches='No matching managers',emptyPlaceholder=false,matchTokens=false}={}){
  if(select.searchablePicker){select.searchablePicker.sync();return select.searchablePicker;}
  const wrapper=document.createElement('div');wrapper.className='searchable-select';select.before(wrapper);wrapper.append(select);select.hidden=true;select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  const input=document.createElement('input'),list=document.createElement('div');input.type='text';input.autocomplete='off';input.placeholder=placeholder;input.id=(select.id||'reporting-manager')+'-searchable-'+(++sequence);input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',input.id+'-options');list.id=input.id+'-options';list.className='searchable-select-options';list.setAttribute('role','listbox');list.hidden=true;wrapper.append(input,list);const label=wrapper.closest('label');if(label)label.htmlFor=input.id;
  if(label)input.setAttribute('aria-label',select.getAttribute('aria-label')||[...label.childNodes].filter(node=>node.nodeType===3).map(node=>node.textContent).join(' ').trim()||'Reports to');
  let opened=false,query='',active=-1,visible=[];
  const options=()=>[...select.options].filter(option=>!option.disabled&&(!emptyPlaceholder||option.value)).map(option=>({value:option.value,label:option.textContent}));
  const selectedLabel=()=>emptyPlaceholder&&!select.value?'':[...select.options].find(option=>option.value===select.value)?.textContent||'';
  function close(){opened=false;query='';active=-1;list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');input.value=selectedLabel();}
  function choose(option){if(select.disabled)return;const changed=select.value!==option.value;select.value=option.value;close();if(changed)select.dispatchEvent(new Event('change',{bubbles:true}));input.focus();}
  function render(){const needle=query.trim().toLowerCase(),terms=matchTokens?needle.split(/\s+/).filter(Boolean):[needle];visible=options().filter(option=>terms.every(term=>option.label.toLowerCase().includes(term)));active=Math.min(active,visible.length-1);list.replaceChildren();if(!visible.length){const empty=document.createElement('p');empty.textContent=noMatches;list.append(empty);}for(const [index,option] of visible.entries()){const row=document.createElement('button');row.type='button';row.tabIndex=-1;row.id=list.id+'-'+index;row.setAttribute('role','option');row.setAttribute('aria-selected',String(option.value===select.value));row.classList.toggle('is-active',index===active);row.textContent=option.label;row.onmousedown=event=>event.preventDefault();row.onclick=()=>choose(option);list.append(row);}if(active>=0){input.setAttribute('aria-activedescendant',list.id+'-'+active);list.children[active]?.scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');}
  function position(){const rect=input.getBoundingClientRect(),bounds=select.closest('dialog')?.getBoundingClientRect(),bottom=Math.min(root.innerHeight,bounds?.bottom??root.innerHeight),top=Math.max(0,bounds?.top||0);wrapper.classList.toggle('opens-up',bottom-rect.bottom<Math.min(220,list.scrollHeight)&&rect.top-top>bottom-rect.bottom);}
  function open(){if(select.disabled)return;opened=true;query='';active=-1;list.hidden=false;input.setAttribute('aria-expanded','true');render();position();}
  input.onclick=()=>{if(!opened){open();input.select();}};input.oninput=()=>{if(select.disabled)return;query=input.value;opened=true;active=-1;list.hidden=false;input.setAttribute('aria-expanded','true');render();position();};
  input.onkeydown=event=>{if(event.key==='Escape'){if(opened){event.preventDefault();event.stopPropagation();close();}return;}if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(!opened)open();active=event.key==='ArrowDown'?Math.min(active+1,visible.length-1):Math.max(active-1,0);render();}else if(event.key==='Enter'&&opened){event.preventDefault();if(active>=0)choose(visible[active]);else if(visible.length===1)choose(visible[0]);}else if(event.key==='Tab')close();};
  wrapper.addEventListener('focusout',event=>{if(!wrapper.contains(event.relatedTarget))close();});
  document.addEventListener('pointerdown',event=>{if(opened&&!wrapper.contains(event.target))close();});
  select.addEventListener('change',close);
  function sync(){input.disabled=select.disabled;if(select.disabled||!opened)close();else render();}
  new MutationObserver(sync).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected']});
  const dialog=select.closest('dialog');dialog?.addEventListener('close',close);select.form?.addEventListener('reset',()=>setTimeout(sync));
  select.searchablePicker={sync,input,close};sync();return select.searchablePicker;
 };
})(window);
