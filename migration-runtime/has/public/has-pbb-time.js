(function(root){
 const format=value=>{const digits=String(value||'').replace(/\D/g,'').slice(0,4);return digits.length>2?digits.slice(0,2)+':'+digits.slice(2):digits;};
 const valid=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
 const api={format,valid};if(typeof module==='object'&&module.exports)module.exports=api;else root.hasPbbTime=api;
})(typeof window==='object'?window:globalThis);
