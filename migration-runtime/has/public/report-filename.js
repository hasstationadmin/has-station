(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.hasReportFilename=factory();})(typeof globalThis==='object'?globalThis:this,function(){
 return function(scope,kind,month){const type={da:'DA',wwh:'WWH',rechargeable:'RECHARGE',recharge:'RECHARGE'}[String(kind).toLowerCase()];if(!type)return null;const clean=value=>String(value||'').trim().toUpperCase().replace(/[^A-Z0-9-]/g,'');return [clean(scope.station),clean(scope.account),type,month].join(' ')+'.xlsx';};
});
