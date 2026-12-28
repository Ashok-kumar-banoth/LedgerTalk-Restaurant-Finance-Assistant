// Run on the user's computer. Credentials are read from environment, never printed.
const token=process.env.TELEGRAM_BOT_TOKEN;
const [action,origin]=process.argv.slice(2);
if(!token||!/^\d+:[A-Za-z0-9_-]{30,}$/.test(token)){console.error('Set TELEGRAM_BOT_TOKEN privately first.');process.exit(1);}
async function telegram(method,params={}){
  const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(30000)});
  const j=await r.json();if(!r.ok||!j.ok)throw new Error(method+' failed (HTTP '+r.status+')');return j.result;
}
try{
  if(action==='register'){
    const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
    if(!secret||! /^[A-Za-z0-9_-]{32,256}$/.test(secret))throw new Error('Set TELEGRAM_WEBHOOK_SECRET (32–256 allowed characters).');
    const url=new URL(origin);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('Use the exact HTTPS Worker URL.');
    url.pathname='/telegram';
    await telegram('setWebhook',{url:url.href,secret_token:secret,allowed_updates:['message'],max_connections:1,drop_pending_updates:false});
    console.log('Webhook registered.');
  }else if(action==='remove'){
    await telegram('deleteWebhook',{drop_pending_updates:false});
    console.log('Webhook removed; local polling may resume.');
  }else if(action!=='status')throw new Error('Use register <worker-url>, status, or remove.');
  const info=await telegram('getWebhookInfo');
  console.log(JSON.stringify({webhook_url:info.url,pending_updates:info.pending_update_count,last_error:info.last_error_message??null},null,2));
}catch(e){console.error(e.message);process.exit(1);}
