import fs from 'node:fs';
import {createChat,handleUpdate} from './src/channel.mjs';
const token=process.env.TELEGRAM_BOT_TOKEN;
if(!token){console.error('Set TELEGRAM_BOT_TOKEN from BotFather. Never commit it.');process.exit(1);}
const allowed=(process.env.TELEGRAM_ALLOWED_CHAT_IDS||'').split(',').map(s=>s.trim()).filter(Boolean);
const chat=createChat(JSON.parse(fs.readFileSync(new URL('./data/finance.json',import.meta.url))));
async function api(method,body){
  const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});
  const result=await response.json();if(!result.ok)throw new Error('Telegram '+method+' failed ('+result.error_code+')');return result.result;
}
let offset=0;
console.log('Telegram polling started. Private chats only. Demo dummy data.');
for(;;){
  try{
    const updates=await api('getUpdates',{offset,timeout:30,allowed_updates:['message']});
    for(const u of updates){
      await handleUpdate(u,chat,(id,text)=>api('sendMessage',{chat_id:id,text,disable_web_page_preview:true}),allowed);
      offset=u.update_id+1;
    }
  }catch(e){console.error('Polling failed; retrying. Check connection/token and webhook configuration.');await new Promise(r=>setTimeout(r,3000));}
}
