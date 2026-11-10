(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DepartureChecklistModel=api;})(typeof globalThis==='object'?globalThis:this,function(){
 const definitions={
  avih:{name:'AVIH',title:'Live Animal Ground Handling Checklist',subtitle:'Live Animal Ground Handling Checklist',source:'AVIH reference supplied 2026-11-02',items:[
   ['Confirm the flight cargo compartment is oxygenated.','Confirm the flight cargo compartment is oxygenated.'],
   ['Confirm the temperature meets transport standards.','Confirm the temperature meets transport standards.'],
   ['Confirm the animal meets destination customs requirements.','Confirm the animal meets destination customs requirements.'],
   ['Check the animal transport application and inspection/quarantine certificates; photograph and retain.','Check the animal transport application and inspection/quarantine certificates; photograph and retain.'],
   ['Confirm the animal is not a snub-nosed dog or cat, fighting dog, or Samoyed.','Confirm the animal is not a snub-nosed dog or cat, fighting dog, or Samoyed.'],
   ['Check that the dedicated air transport kennel, materials and ventilation meet requirements.','Check that the dedicated air transport kennel, materials and ventilation meet requirements.'],
   ['Check kennel dimensions allow the animal to stand or sit freely, turn around and lie down normally.','Check kennel dimensions allow the animal to stand or sit freely, turn around and lie down normally.'],
   ['For routes over 6 hours, check that an animal drinking device is provided.','For routes over 6 hours, check that an animal drinking device is provided.'],
   ['Check the locking device and reinforce with self-locking nylon cable ties.','Check the locking device and reinforce with self-locking nylon cable ties.'],
   ['Check the outer nylon protective net has cord diameter above 2 mm.','Check the outer nylon protective net has cord diameter above 2 mm.'],
   ['Check that the kennel is secured with the required crisscross strapping.','Check that the kennel is secured with the required crisscross strapping.'],
   ['Confirm each packed animal and kennel, including food and water, weighs no more than 32 kg.','Confirm each packed animal and kennel, including food and water, weighs no more than 32 kg.'],
   ['Complete the special baggage captain notification and hand over to baggage transport staff.','Complete the special baggage captain notification and hand over to baggage transport staff.'],
   ['Send the live animal telegram ____ minutes after departure.','Send the live animal telegram ____ minutes after departure.'],
   ['Photograph and retain the fully packed animal, protective net, kennel and crisscross strapping.','Photograph and retain the fully packed animal, protective net, kennel and crisscross strapping.']
  ]},
  'service-dog':{name:'SERVICE DOG',title:'Service Dog Acceptance and Transport Checklist',subtitle:'Los Angeles Station Service Dog (Guide Dogs and Hearing Dogs Only) Acceptance and Transport Checklist',source:'Service Dog Checklist 20260412.pdf',sourceUrl:'https://drive.google.com/file/d/1ApV6-SKNtVYacc2dQHvq7VAvdnhSiVPx/view',items:[
   ['Original copy: Valid work certificate for the service dog (Animal Training Qualification Certificate, Animal Work Certificate or Animal ID Card).','Original copy: Valid work certificate for the service dog (Animal Training Qualification Certificate, Animal Work Certificate or Animal ID Card).'],
   ['Original copy: Animal Quarantine Qualification Certificate issued by relevant government authorities.','Original copy: Animal Quarantine Qualification Certificate issued by relevant government authorities.'],
   ['Original copy: International rabies vaccination certificate.','Original copy: International rabies vaccination certificate.'],
   ['The pet must be implanted with a microchip that complies with international standards ISO 11784 and 11785.','The pet must be implanted with a microchip that complies with international standards ISO 11784 and 11785.'],
   ['Passenger shall provide corresponding user certification (visual or hearing impairment certificate issued by a medical institution, or certificate proving the need to use a service dog). If such certification cannot be provided, a rabies antibody test report issued by a designated accredited laboratory required by China Customs for ordinary pet entry shall be provided (antibody titer or immune antibody level shall be above 0.5 IU/ml).','Passenger shall provide corresponding user certification (visual or hearing impairment certificate issued by a medical institution, or certificate proving the need to use a service dog). If such certification cannot be provided, a rabies antibody test report issued by a designated accredited laboratory required by China Customs for ordinary pet entry shall be provided (antibody titer or immune antibody level shall be above 0.5 IU/ml).'],
   ['Service Animal Transport Application Form.','Service Animal Transport Application Form.'],
   ['U.S. Department of Transportation Service Dog Transport Application Form.','U.S. Department of Transportation Service Dog Transport Application Form.'],
   ['U.S. Department of Transportation Service Dog Controllable Elimination Behavior Certificate.','U.S. Department of Transportation Service Dog Controllable Elimination Behavior Certificate.'],
   ['When a passenger travels with their service dog on the same flight, they shall be arranged in the first row of the corresponding cabin or other suitable seats (emergency exit seats are prohibited). If no first-row seat is available, reserve one extra seat as much as possible.','When a passenger travels with their service dog on the same flight, they shall be arranged in the first row of the corresponding cabin or other suitable seats (emergency exit seats are prohibited). If no first-row seat is available, reserve one extra seat as much as possible.'],
   ['Check the muzzle and leash at the counter. The service dog shall be muzzled and leashed before boarding, with a second check at the boarding gate.','Check the muzzle and leash at the counter. The service dog shall be muzzled and leashed before boarding, with a second check at the boarding gate.'],
   ['Fill in the Special Baggage Captain Notification Form.','Fill in the Special Baggage Captain Notification Form.'],
   ['Send PETC telegram after flight departure.','Send PETC telegram after flight departure.']
  ]},
  vip:{name:'VIP',title:'VIP Ground Handling Checklist',subtitle:'VIP Ground Handling Checklist',source:'VIP ground handling procedures',items:[
   ['Reserve seats in the departure control system 48 hours in advance according to the VIP’s needs. Where possible, leave seats next to a VVIP unassigned.','Reserve seats in the departure control system 48 hours in advance according to the VIP’s needs. Where possible, leave seats next to a VVIP unassigned.'],
   ['Check in VIP baggage and attach VIP and priority tags.','Check in VIP baggage and attach VIP and priority tags.'],
   ['Place the AKE in the outermost position and load VIP baggage on its top layer. Notify Load Control to note this in the CPM.','Place the AKE in the outermost position and load VIP baggage on its top layer. Notify Load Control to note this in the CPM.'],
   ['Complete four copies of the Special Service Handover Form and assist the passenger or accompanying personnel through all required joint inspections.','Complete four copies of the Special Service Handover Form and assist the passenger or accompanying personnel through all required joint inspections.'],
   ['Escort the VIP to the lounge and provide assistance through boarding. Confirm the preferred boarding time and ask whether they wish to board early or last.','Escort the VIP to the lounge and provide assistance through boarding. Confirm the preferred boarding time and ask whether they wish to board early or last.'],
   ['Hand over VIP information to the cabin crew and sign the Handover Form.','Hand over VIP information to the cabin crew and sign the Handover Form.'],
   ['After takeoff, send a message to the transit and destination stations with the VIP count, baggage loading position, and any special assistance required.','After takeoff, send a message to the transit and destination stations with the VIP count, baggage loading position, and any special assistance required.']
  ]}
 };
 for(const [type,def] of Object.entries(definitions)){def.type=type;def.revision=0;def.items=def.items.map(([zh,en],i)=>({id:type+'-'+(i+1),zh,en}));}
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const headerFields=def=>def.fields??['Flight','Date','Route','Passenger','Seat',def.type==='avih'||def.type==='service-dog'?'Animal':'Reference'];
 function printHtml(def){
  const fields=headerFields(def),pages=[];let offset=0;
  // Keep the supplied service-dog template on two sheets; long or expanded
  // templates may flow onto additional pages without splitting an item.
  const size=def.type==='service-dog'?7:15;for(let i=0;i<def.items.length;i+=size)pages.push(def.items.slice(i,i+size));
  return pages.map((items,index)=>{const start=offset;offset+=items.length;return '<article class="cl-paper '+(def.type==='avih'?'cl-avih':'cl-service')+'"><header><p class="cl-print-eyebrow">CHINA EASTERN · LAX / MU · '+esc(def.name)+'</p><h1>'+esc(def.subtitle||def.title)+'</h1></header>'+(fields.length?'<div class="cl-print-fields">'+fields.map(label=>'<div><b>'+esc(label)+'</b><span></span></div>').join('')+'</div>':'')+'<table><colgroup><col style="width:6%"><col style="width:87%"><col style="width:7%"></colgroup><thead><tr><th>No.</th><th>Checklist</th><th>Done</th></tr></thead><tbody>'+items.map(({id,zh,en},i)=>{const no=start+i;return '<tr'+(id==='service-dog-10'?' class="cl-important"':'')+'><td>'+(no+1)+'</td><td>'+esc(en)+'</td><td class="cl-print-tick">☐</td></tr>';}).join('')+'</tbody></table>'+(index===pages.length-1?'<div class="cl-print-notes"><b>Notes</b><p></p></div><footer><span>Agent: </span><span>Supervisor: </span></footer>':'')+'<p class="cl-page-number">Template v'+def.revision+' · Sheet '+(index+1)+' / '+pages.length+'</p></article>';}).join('');
 }
 return {definitions,esc,headerFields,printHtml};
});
