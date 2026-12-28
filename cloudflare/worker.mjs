import data from '../data/finance.json';
import {prepareIndexes} from '../src/engine.mjs';
import {webhookRequest,ChatProcessor,telegramSend} from '../src/webhook.mjs';
prepareIndexes(data);
export class LedgerChat {
  constructor(state,env){
    this.processor=new ChatProcessor(state.storage,data,(id,text)=>telegramSend(env.TELEGRAM_BOT_TOKEN,id,text));
  }
  async fetch(request){
    try{return await this.processor.process(await request.json());}
    catch{return new Response('Temporarily unavailable',{status:503});}
  }
}
export default {fetch: webhookRequest};
