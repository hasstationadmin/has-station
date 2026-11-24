(function(root){
 function status(expiry,today,months=1){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(expiry||''))return '';
  if(expiry<today)return 'expired';
  const [year,month,day]=today.split('-').map(Number);
  const target=new Date(Date.UTC(year,month-1+months,1)),lastDay=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
  const cutoff=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth(),Math.min(day,lastDay))).toISOString().slice(0,10);
  return expiry<cutoff?'warning':'';
 }
 if(typeof module==='object')module.exports=status;else root.pbbQualificationStatus=status;
})(typeof window==='object'?window:globalThis);
