// People & Access: "Station/Account" button opens the Organization add-account dialog (hr.js owns save + permissions).
(()=>{'use strict';
 const $=id=>document.getElementById(id);
 function init(){
  const button=$('account-station-account'),add=$('add-hr-account'),dialog=$('hr-account-dialog'),result=$('hr-account-status');
  if(!button||!add||!dialog)return;
  const sync=()=>{button.hidden=add.hidden;};sync();
  new MutationObserver(sync).observe(add,{attributes:true,attributeFilter:['hidden']});
  const form=$('hr-account-form'),stationInput=form?.elements.station;
  if(stationInput&&!$('station-account-stations')){const list=document.createElement('datalist');list.id='station-account-stations';dialog.append(list);stationInput.setAttribute('list',list.id);}
  const fillStations=()=>{const list=$('station-account-stations'),scope=$('account-scope');if(!list||!scope)return;list.replaceChildren(...[...scope.options].map(o=>o.value).filter(Boolean).map(value=>new Option(value,value)));};
  button.addEventListener('click',()=>{if(add.hidden)return;fillStations();add.click();setTimeout(()=>stationInput?.focus(),0);});
  if(result)new MutationObserver(()=>{const text=result.textContent.trim();const panel=$('admin-account-panel'),status=$('account-status');if(/ added\.$/.test(text)&&panel&&!panel.hidden&&status)status.textContent=text+' It is now available in Create account. It appears in the list on the left once an employee is assigned to it.';}).observe(result,{childList:true,characterData:true,subtree:true});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
