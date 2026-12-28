import {answer} from './src/engine.mjs';
const data=await fetch('./data/finance.json').then(r=>{if(!r.ok)throw new Error('Data load failed');return r.json();});
const examples=['How much did Zomato pay us in October, and does it match our sales?','Which vendors haven’t we paid, and how much do we owe them?','Which outlet did best last month?','Compare Zomato payouts to sales for each outlet in October. Which gap is biggest?','Which vendors are overdue, and what happens to cash if we pay them all this week?','What about Swiggy?','Show data quality issues'];
const $=s=>document.querySelector(s), messages=$('#messages'), initial=messages.innerHTML;
let context={};
$('#workbook').href=data.meta.source_url;
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;}
function ask(q){
  if(!q.trim())return;
  messages.querySelector('.welcome')?.remove();
  messages.append(el('div',q,'user'));
  const a=answer(q,data,context);if(a.ok)context=a.context;
  const card=el('article',undefined,'answer');card.append(el('h2',a.headline));for(const line of a.lines||[])card.append(el('p',line));
  if(a.table?.length){const wrap=el('div',undefined,'table-wrap'),table=el('table'),body=el('tbody');for(const row of a.table){const tr=el('tr');for(const value of row)tr.append(el('td',value));body.append(tr);}table.append(body);wrap.append(table);card.append(wrap);}
  if(a.sources?.length){const det=el('details');det.append(el('summary','Evidence · '+a.sources.length+' worksheets'));for(const s of a.sources){det.append(el('p',s.sheet+': source rows '+(s.rows.join(', ')||'none')));}card.append(det);}
  messages.append(card);messages.scrollTop=messages.scrollHeight;
}
for(const q of examples){const b=el('button',q,'sample');b.addEventListener('click',()=>ask(q));$('#examples').append(b);}
$('#ask').addEventListener('submit',e=>{e.preventDefault();const input=$('#question');ask(input.value);input.value='';input.focus();});
$('#reset').addEventListener('click',()=>{context={};messages.innerHTML=initial;$('#question').focus();});
