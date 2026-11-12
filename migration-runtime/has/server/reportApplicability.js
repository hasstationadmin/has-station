const {scope}=require('../public/employee-account-groups');
const noDailyActivity=new Set(['OPS','CBS']);
function dailyActivityApplies(account){
 const selected=scope(account||{});
 return selected.station!=='LAX'||!noDailyActivity.has(selected.account);
}
module.exports={dailyActivityApplies};
