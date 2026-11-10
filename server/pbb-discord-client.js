import {REST,Routes} from 'discord.js';
const channelId='1559561919826890852';
export function createPbbDiscordClient({token=process.env.PBB_DISCORD_TOKEN,rest=token?new REST({version:'10'}).setToken(token):null}={}){
 return {channels:{async fetch(id){
  if(id!==channelId)throw Error('PBB notifications must use the configured LAX/MU channel.');
  if(!rest)throw Error('PBB Discord delivery is not configured.');
  const channel=await rest.get(Routes.channel(channelId));
  return {isTextBased:()=>[0,5,10,11,12].includes(channel.type),async send(message){
   if(!message||typeof message.content!=='string'||!Array.isArray(message.files)||message.files.length!==1||!Buffer.isBuffer(message.files[0].attachment))throw Error('A completed PBB PDF is required.');
   return rest.post(Routes.channelMessages(channelId),{body:{content:message.content,allowed_mentions:{parse:[]},nonce:message.nonce,enforce_nonce:true},files:[{data:message.files[0].attachment,name:message.files[0].name,contentType:'application/pdf'}]});
  }};
 }}};
}
