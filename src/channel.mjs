import {answer,formatAnswer} from './engine.mjs';
export const examples=['How much did Zomato pay us in October, and does it match our sales?','Which vendors haven’t we paid, and how much do we owe them?','Which outlet did best last month?','Compare Zomato payouts to sales for each outlet in October. Which gap is biggest?','Which vendors are overdue, and what happens to cash if we pay them all this week?'];
export function createChat(data){
  const memory=new Map();
  return (id,text)=>{
    if(text==='/reset'){memory.delete(id);return 'Context cleared. Ask another finance question.';}
    if(text==='/start'||text==='/help')return 'Namma Oota finance assistant (dummy workbook, Sep–Nov 2026). Ask me a text question. /reset clears context.\n\n'+examples.join('\n\n');
    if(typeof text!=='string'||!text.trim())return 'Please ask a text question.';
    if(text.length>1500)return 'Please shorten the question to 1,500 characters.';
    const a=answer(text,data,memory.get(id));
    if(a.ok){memory.set(id,a.context);if(memory.size>1000)memory.delete(memory.keys().next().value);}
    return formatAnswer(a,100)+(a.ok?'\nWorkbook: '+data.meta.source_url:'');
  };
}
export function chunks(text,limit=3800){
  const out=[];let current='';
  for(const line of text.split('\n')){
    if(current.length+line.length+1>limit){if(current)out.push(current);current='';}
    if(line.length>limit){for(let i=0;i<line.length;i+=limit)out.push(line.slice(i,i+limit));}
    else current+=(current?'\n':'')+line;
  }
  if(current)out.push(current);return out;
}
export async function handleUpdate(update,chat,send,allowed=[]){
  const msg=update.message;
  if(!msg||msg.chat.type!=='private')return;
  const id=String(msg.chat.id);
  if(allowed.length&&!allowed.includes(id))return;
  const response=chat(id,msg.text||'');
  for(const part of chunks(response))await send(msg.chat.id,part);
}
