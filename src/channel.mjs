import {answer,formatAnswer} from './engine.mjs';
export const examples=['How much did Zomato pay us in October, and does it match our sales?','Which vendors haven’t we paid, and how much do we owe them?','Which outlet did best last month?','Compare Zomato payouts to sales for each outlet in October. Which gap is biggest?','Which vendors are overdue, and what happens to cash if we pay them all this week?'];
const rowRanges=rows=>{
  if(!rows.length)return 'no matching rows';
  const groups=[];let start=rows[0],end=start;
  for(const row of rows.slice(1)){if(row===end+1)end=row;else{groups.push(start===end?String(start):start+'–'+end);start=end=row;}}
  groups.push(start===end?String(start):start+'–'+end);
  return groups.join(', ');
};
export function respondToQuestion(data,text,session={}){
  if(text==='/reset')return {text:'Context cleared. Ask another finance question.',session:{}};
  if(text==='/start'||text==='/help')return {text:'LedgerTalk finance assistant (dummy workbook, Sep–Nov 2026). Ask a finance question. /evidence shows exact source rows for the latest successful answer; /reset clears context.\n\n'+examples.join('\n\n'),session};
  if(text==='/evidence'){
    const rows=session.sources;
    return {text:rows?.length?'Evidence for the previous answer:\n'+rows.map(s=>s.sheet+': '+rowRanges(s.rows)).join('\n')+'\nWorkbook: '+data.meta.source_url:'Ask a finance question first, then use /evidence.',session};
  }
  if(typeof text!=='string'||!text.trim())return {text:'Please ask a text question.',session};
  if(text.length>1500)return {text:'Please shorten the question to 1,500 characters.',session};
  const a=answer(text,data,session.context);
  const next=a.ok?{context:a.context,sources:a.sources.map(({sheet,rows})=>({sheet,rows}))}:session;
  return {text:formatAnswer(a,100)+(a.ok?'\nWorkbook: '+data.meta.source_url+'\n/evidence — exact source row numbers.':''),session:next};
}
export function createChat(data){
  const memory=new Map();
  return (id,text)=>{
    const next=respondToQuestion(data,text,memory.get(id));
    memory.set(id,next.session);if(memory.size>1000)memory.delete(memory.keys().next().value);
    return next.text;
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
