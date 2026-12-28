import {respondToQuestion,chunks} from './channel.mjs';
const plain=(text,status=200)=>new Response(text,{status,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
const sameSecret=(a,b)=>{
  if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length||b.length<32)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
};
export async function webhookRequest(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/health'&&request.method==='GET')return env.TELEGRAM_WEBHOOK_SECRET&&env.TELEGRAM_BOT_TOKEN?plain('LedgerTalk Telegram webhook · ready'):plain('LedgerTalk Telegram webhook · awaiting secrets',503);
  if(path!=='/telegram')return plain('Not found',404);
  if(request.method!=='POST')return plain('Method not allowed',405);
  if(!env.TELEGRAM_WEBHOOK_SECRET||!env.TELEGRAM_BOT_TOKEN)return plain('Not configured',503);
  if(!sameSecret(request.headers.get('X-Telegram-Bot-Api-Secret-Token'),env.TELEGRAM_WEBHOOK_SECRET))return plain('Unauthorized',401);
  let update;
  try{const body=await request.text();if(body.length>64000)return plain('Payload too large',413);update=JSON.parse(body);}catch{return plain('Invalid JSON',400);}
  const msg=update?.message;
  if(!msg||msg.chat?.type!=='private')return plain('Ignored');
  if(!Number.isSafeInteger(update.update_id)||!Number.isSafeInteger(msg.chat.id))return plain('Invalid update',400);
  const chatId=String(msg.chat.id);
  const allowed=(env.TELEGRAM_ALLOWED_CHAT_IDS||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(allowed.length&&!allowed.includes(chatId))return plain('Ignored');
  try{
    const stub=env.CHATS.get(env.CHATS.idFromName(chatId));
    return await stub.fetch('https://ledger-chat.internal/update',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({updateId:update.update_id,chatId,text:msg.text??''})});
  }catch{return plain('Temporarily unavailable',503);}
}
// A Durable Object instance serializes each chat and persists its state.
export class ChatProcessor {
  constructor(storage,data,send){this.storage=storage;this.data=data;this.send=send;this.tail=Promise.resolve();}
  process(update){
    const current=this.tail.then(()=>this.run(update));
    this.tail=current.catch(()=>{});
    return current;
  }
  async run({updateId,chatId,text}){
    const stored=await this.storage.get('chat')??{session:{},processed:[]};
    if(stored.processed.includes(updateId))return plain('Already delivered');
    let pending=stored.pending;
    if(pending&&pending.updateId!==updateId)return plain('Prior update pending',503);
    if(!pending){
      const response=respondToQuestion(this.data,text,stored.session);
      pending={updateId,parts:chunks(response.text),cursor:0,session:response.session};
      await this.storage.put('chat',{...stored,pending});
    }
    try{
      for(;pending.cursor<pending.parts.length;){
        await this.send(chatId,pending.parts[pending.cursor]);pending.cursor++;
        await this.storage.put('chat',{...stored,pending});
      }
      await this.storage.put('chat',{session:pending.session,processed:[...stored.processed,updateId].slice(-64)});
      return plain('OK');
    }catch{return plain('Delivery failed; retry',503);}
  }
}
export async function telegramSend(token,chatId,text,fetcher=fetch){
  if(!token)throw new Error('Telegram token missing');
  const r=await fetcher('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:chatId,text,disable_web_page_preview:true}),signal:AbortSignal.timeout(15000)});
  const j=await r.json();
  if(!r.ok||!j.ok)throw new Error('Telegram send failed');
}
