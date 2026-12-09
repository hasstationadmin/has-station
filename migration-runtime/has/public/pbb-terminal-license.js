(function(root){
 // IAH, ATL, DFW and AUS issue no PBB ID or expiry: a confirmed training completion authorizes driving.
 // It is stored in the existing PBB fields as a fixed marker so validation and permissions stay unchanged.
 const TRAINING_STATIONS=['IAH','ATL','DFW','AUS'],TRAINING_ID='TRAINING-CONFIRMED',TRAINING_EXPIRY='9999-12-31',TRAINING_LABEL='Training completion confirmed.';
 const trainingStation=station=>TRAINING_STATIONS.includes(String(station||'').trim().toUpperCase());
 const trainingConfirmed=row=>trainingStation(row?.station)&&row.pbbId===TRAINING_ID&&row.pbbExpiry===TRAINING_EXPIRY;
 const terminal=(station,gate)=>{if(station!=='LAX')return '';const match=/^(\d+)[A-Z]?$/.exec(String(gate||'').trim().toUpperCase());if(!match)return null;const n=Number(match[1]);return n>=201&&n<=225?'MSC':'TBIT';};
 const valid=(license,date)=>Boolean(license.id&&license.expiry&&license.expiry>=date);
 function certificate(row,name){if(trainingStation(row.station)&&!name){const confirmed=trainingConfirmed(row);return {terminal:name,training:true,confirmed,id:confirmed?TRAINING_ID:'',expiry:confirmed?TRAINING_EXPIRY:''};}return {terminal:name,id:name==='MSC'?row.pbbMscId||'':row.pbbId||'',expiry:name==='MSC'?row.pbbMscExpiry||'':row.pbbExpiry||''};}
 const all=row=>row.station==='LAX'?['TBIT','MSC'].map(name=>certificate(row,name)):[certificate(row,'')];
 const forGate=(row,gate)=>{const name=terminal(row.station,gate);return name===null?{terminal:null,id:'',expiry:''}:certificate(row,name);};
 const api={terminal,valid,all,forGate,any:(row,date)=>all(row).some(c=>valid(c,date)),TRAINING_STATIONS,TRAINING_ID,TRAINING_EXPIRY,TRAINING_LABEL,trainingStation,trainingConfirmed};
 if(typeof module==='object')module.exports=api;else root.pbbTerminalLicense=api;
})(typeof window==='object'?window:globalThis);
