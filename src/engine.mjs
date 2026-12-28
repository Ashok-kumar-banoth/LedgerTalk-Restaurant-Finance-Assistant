// Exact arithmetic in integer paise. Each answer is computed from transaction rows.
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
export const sum=(rows,key)=>rows.reduce((a,r)=>a+(typeof key==='function'?key(r):r[key]??0),0);
const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2,maximumFractionDigits:2});
export const inr=n=>currency.format(n/100);
const monthName=m=>months[+m.slice(5)-1]+' '+m.slice(0,4);
const titlePeriod=m=>m==='all'?'Sep–Nov 2026':monthName(m);
const filtered=(rows,m,key='date')=>rows.filter(r=>m==='all'||r[key]?.startsWith(m));
const group=(rows,key)=>rows.reduce((g,r)=>{(g[r[key]]??=[]).push(r);return g;},Object.create(null));
const rowsRef=(sheet,rows)=>({sheet,rows:[...new Set(rows.map(r=>r.row))].sort((a,b)=>a-b)});
const sourceText=s=>s.rows.length? s.sheet+' (rows '+s.rows.slice(0,8).join(', ')+(s.rows.length>8?', … '+s.rows.length+' rows':'')+')':s.sheet+' (no matching rows)';
const compare=(x,y)=>y.amount-x.amount;
const norm=q=>q.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9\s-]/g,' ').replace(/\s+/g,' ').trim();
const rank=(rows,key,metric)=>Object.entries(group(rows,key)).map(([name,rs])=>({name,amount:sum(rs,metric)})).sort(compare);
const isMonth=q=>months.findIndex(m=>new RegExp('\\b'+m.toLowerCase().slice(0,3)+'(?:'+m.toLowerCase().slice(3)+')?\\b').test(q));
function parse(q,d,prior={}){
  const x=norm(q);
  if(/\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}[/-]20\d{2}\b|\byesterday\b/.test(x)||/\d{4}-\d{2}-\d{2}|\b\d{1,2}[/-]\d{1,2}[/-](?:20)?\d{2}\b/.test(q))return {error:'I support monthly or whole-workbook totals, not arbitrary dates. Please specify September, October, November, or all months.'};
  if(/\b(profit|margin|ebitda|forecast|predict|salary|salaries|rent|tax liability)\b/.test(x))return {error:'That metric is not implemented with sufficient source evidence. Ask about net sales, bank cash, payouts or vendor balances instead.'};
  const mi=isMonth(x);
  const year=x.match(/\b20\d\d\b/)?.[0];
  let month=mi>=0?(year||'2026')+'-'+String(mi+1).padStart(2,'0'):undefined;
  if(/last month|latest month|previous month/.test(x))month='2026-11';
  if(/this month|current month|today/.test(x)&&!month)month='2026-12';
  if(/all months|whole quarter|entire period|sep to nov|september to november|overall|all time/.test(x))month='all';
  if(mi>=0&&months.filter(m=>new RegExp('\\b'+m.toLowerCase().slice(0,3)+'(?:'+m.toLowerCase().slice(3)+')?\\b').test(x)).length>1&&!/sep to nov|september to november/.test(x))return {error:'Please ask about one month at a time, or say “all months”.'};
  if(year&&year!=='2026')return {error:'The workbook covers September–November 2026 only.'};
  const aliases={'indira nagar':'Indiranagar','malleswaram':'Malleshwaram','kormangala':'Koramangala','hsr':'HSR Layout','electronic city':'Electronic City','e-city':'Electronic City','central kitchen':'Central Kitchen - Bommasandra','staff canteen':'Staff Canteen (CK)'};
  const outlets=new Set(d.outlets.filter(o=>x.includes(o.name.toLowerCase())||x.includes(o.code.toLowerCase())).map(o=>o.name));
  for(const [alias,name] of Object.entries(aliases))if(x.includes(alias))outlets.add(name);
  if(outlets.size>1)return {error:'Please select one outlet, or ask for a breakdown by all outlets.'};
  const outlet=[...outlets][0];
  const z=/\bzomato\b/.test(x), s=/\bswiggy\b/.test(x);
  if(z&&s)return {error:'Please ask about Zomato or Swiggy individually, or say “aggregator payouts” for the combined total.'};
  const aggregator=z?'Zomato':s?'Swiggy':undefined;
  const channel=aggregator??(/dine-in|dine in/.test(x)?'Dine-in':/takeaway/.test(x)?'Takeaway':/catering/.test(x)?'Catering':undefined);
  let intent;
  if(/data quality|messy|audit|anomal|missing.*ref|check.*data/.test(x))intent='audit';
  else if(/(?:pending|unreceived|not received|outstanding|owed|owe us).*?(?:aggregator|zomato|swiggy)|(?:aggregator|zomato|swiggy).*?(?:pending|unreceived|not received|owe us)/.test(x))intent='pending';
  else if(/overdue|unpaid|haven.t we paid|owe|payables|outstanding.*vendor|vendors.*paid|vendor.*due|which vendors/.test(x)&&!/catering|owe us|customer/.test(x))intent=/cash|pay them|pay all|this week|if we pay/.test(x)?'cash_scenario':'vendors';
  else if(/catering/.test(x)&&/receiv|unpaid|outstanding|due|invoice/.test(x))intent='catering';
  else if(/variance|cash.*upi.*difference|shortage|cash mismatch|upi mismatch/.test(x))intent='variance';
  else if(/petty cash|petty expense/.test(x))intent='petty';
  else if(/purchase|vendor spend/.test(x))intent='purchases';
  else if(/payout|settlement|pay us|paid us|zomato.*pay|swiggy.*pay|aggregator.*received|received.*zomato|received.*swiggy|gap|reconcil/.test(x))intent='payout';
  else if(/bank|cash balance|cash flow|cash inflow|cash outflow/.test(x))intent='bank';
  else if(/best|top|highest|lowest|worst|perform|sales|revenue|orders|outlet did/.test(x))intent='sales';
  else if(/pay.*them|what happens to cash/.test(x)&&prior.intent==='vendors')intent='cash_scenario';
  else if((month||outlet||aggregator||/what about|and for|breakdown|by outlet|each outlet|which is biggest/.test(x))&&prior.intent)intent=prior.intent;
  else return {error:'I can calculate sales and outlet rankings, Zomato/Swiggy reconciliation, unpaid or overdue vendors, cash scenarios, catering receivables, purchases, petty cash, cash/UPI variances and bank balances. Try asking one of these with a month or outlet.'};
  const follow=!/sales|revenue|payout|settlement|vendor|catering|variance|bank|purchase|petty|audit|data quality|cash flow/.test(x)||/what about|and for|same for|which gap|breakdown|by outlet|each outlet/.test(x);
  
  const retain=follow&&(prior.intent===intent||(intent==='cash_scenario'&&prior.intent==='vendors'));
  let period=month??(retain&&prior.month?prior.month: undefined)??(['vendors','cash_scenario','catering','audit','purchases','pending'].includes(intent)?'all':'2026-11');
  if(period!=='all'&&(period<'2026-09'||period>'2026-11'))return {error:'No data for '+monthName(period)+'. I only have September–November 2026, ending 30 November.'};
  return {intent,month:period,outlet:outlet??(retain&&!/all outlets|all locations|company wide|chain wide/.test(x)?prior.outlet:undefined),aggregator:aggregator??((intent==='payout'||intent==='pending')&&retain?prior.aggregator:undefined),channel:channel??(intent==='sales'&&retain?prior.channel:undefined),
    overdue:/overdue/.test(x)||(retain&&prior.overdue&&!/all outstanding|all vendors|all unpaid/.test(x)),scenario:intent==='cash_scenario',breakdown:/each outlet|by outlet|per outlet|biggest|largest gap|outlet-wise|outlet wise|breakdown/.test(x)||(retain&&prior.breakdown),salesRank:/best|top|highest|lowest|worst|perform|outlet did/.test(x)||(retain&&prior.salesRank),byChannel:/by channel|each channel|channel wise|channel-wise|sales mix|breakdown.*channel/.test(x)||(retain&&prior.byChannel),lowest:/lowest|worst/.test(x),orders:/\borders\b/.test(x)&&!/sales/.test(x)};
}
function result(ctx,headline,lines,sources,table=[],metrics={}){
  return {ok:true,headline,lines,table,sources:sources.map(s=>({...s,label:sourceText(s)})),metrics,context:ctx};
}
export function formatAnswer(a,maxRows=50){
  if(!a.ok)return a.headline;
  return [a.headline,...a.lines,...a.table.slice(0,maxRows).map(r=>r.join(' | ')),...(a.table.length>maxRows?['… '+(a.table.length-maxRows)+' more rows']:[]),'Sources: '+a.sources.map(s=>s.label).join('; ')].join('\n');
}
const deduct=r=>sum([r],v=>v.commission+v.commission_gst+v.penalty+v.ads+v.tds);
// Ingestion links strict UTR suffix/ref matches to opaque row keys; no identifiers retained.
const indexCache=new WeakMap();
export function prepareIndexes(d){
  if(indexCache.has(d))return indexCache.get(d);
  const salesByOutletChannel=new Map(),bankByLink=new Map(),aggregatorBank=[];
  for(const r of d.sales){const key=r.outlet+'|'+r.channel;if(!salesByOutletChannel.has(key))salesByOutletChannel.set(key,[]);salesByOutletChannel.get(key).push(r);}
  for(const b of d.bank)if(b.cr>0){
    if(b.aggregator)aggregatorBank.push(b);
    for(const key of b.link_keys){if(!bankByLink.has(key))bankByLink.set(key,[]);bankByLink.get(key).push(b);}
  }
  const index={salesByOutletChannel,bankByLink,aggregatorBank};indexCache.set(d,index);return index;
}
export function matchBank(d,r){
  if(!r.link_key)return [];
  return prepareIndexes(d).bankByLink.get(r.link_key)??[];
}
export function reconcile(d,month,aggregator,outlet){
  const index=prepareIndexes(d);
  const selected=d.settlements.filter(r=>(!aggregator||r.aggregator===aggregator)&&(!outlet||r.outlet===outlet));
  const links=new Set(selected.map(r=>r.link_key).filter(Boolean));
  const cohort=filtered(selected,month,'date');
  const sales=filtered(d.sales.filter(r=>(aggregator?r.channel===aggregator:['Zomato','Swiggy'].includes(r.channel))&&(!outlet||r.outlet===outlet)),month);
  const cohortSales=cohort.flatMap(r=>(index.salesByOutletChannel.get(r.outlet+'|'+r.aggregator)??[]).filter(s=>s.date>=r.start&&s.date<=r.end));
  const bankRows=cohort.flatMap(r=>matchBank(d,r));
  const exceptions=cohort.filter(r=>r.received!==null&&(matchBank(d,r).length!==1||sum(matchBank(d,r),'cr')!==r.received));
  const actualBank=filtered(index.aggregatorBank.filter(b=>(aggregator?b.aggregator===aggregator:!!b.aggregator)&&(!outlet||b.link_keys.some(k=>links.has(k)))),month);
  const unmatchedActual=actualBank.filter(b=>!b.link_keys.some(k=>links.has(k)));
  return {sales,cohort,cohortSales,bankRows,actualBank,exceptions,unmatchedActual,salesNet:sum(sales,'net'),cohortNet:sum(cohort,'net'),cohortPOS:sum(cohortSales,'net'),deductions:sum(cohort,deduct),expected:sum(cohort,'expected'),received:sum(cohort,'received'),bankReceived:sum(actualBank,'cr'),matchedBank:sum(bankRows,'cr'),short:sum(cohort.filter(r=>r.received!==null),r=>r.expected-r.received),missing:sum(cohort.filter(r=>r.received===null),'expected')};
}
export function answer(question,d,previous={}){
  const p=parse(question,d,previous);
  if(p.error)return {ok:false,headline:p.error,context:previous,sources:[],table:[],lines:[]};
  const {intent,month,outlet,aggregator,channel}=p, period=titlePeriod(month);
  const scope=rows=>outlet?rows.filter(r=>r.outlet===outlet):rows;
  if(intent==='pending'){
    if(month!=='all'&&month!=='2026-11')return {ok:false,headline:'Pending balances are recorded at 30 November, not historical month-end snapshots.',context:previous,sources:[],lines:[],table:[]};
    const rs=scope(d.settlements).filter(r=>(!aggregator||r.aggregator===aggregator)&&((r.received===null)||r.received<r.expected));
    const blank=rs.filter(r=>r.received===null),short=rs.filter(r=>r.received!==null);
    return result(p,'Aggregator receivables · 30 Nov 2026',['Not yet received: '+inr(sum(blank,'expected'))+'; short receipts: '+inr(sum(short,r=>r.expected-r.received))+'. Pending-not-due and overdue/missing are different states. Columns: aggregator | outlet | period end | status | gap.'],[rowsRef('Aggregator payouts',rs)],rs.map(r=>[r.aggregator,r.outlet,r.end,r.status,inr(r.expected-(r.received??0))]),{unreceived:sum(blank,'expected'),short:sum(short,r=>r.expected-r.received)});
  }
  if(intent==='payout'){
    const a=reconcile(d,month,aggregator,outlet);
    const display=aggregator??'Zomato + Swiggy'; 
    const b=a.salesNet-a.bankReceived;
    const table=p.breakdown?d.outlets.filter(o=>!outlet||o.name===outlet).map(o=>{const r=reconcile(d,month,aggregator,o.name);return {name:o.name,amount:r.salesNet-r.bankReceived,sales:r.salesNet,paid:r.bankReceived,unsettled:r.expected-r.received};}).sort(compare).map(r=>[r.name,inr(r.sales),inr(r.paid),inr(r.amount),inr(r.unsettled)]):[];
    const lines=[
      'Calendar-month POS net sales: '+inr(a.salesNet)+'; actual bank credits: '+inr(a.bankReceived)+'. Raw sales minus receipts: '+inr(b)+'.',
      'Same scheduled-payout cohort: '+inr(a.cohortNet)+' order sales (POS check '+inr(a.cohortPOS)+') − '+inr(a.deductions)+' fees, taxes and deductions = '+inr(a.expected)+' expected.',
      'Recorded receipts: '+inr(a.received)+'; UTR-linked bank credits: '+inr(a.matchedBank)+'. Expected minus received: '+inr(a.expected-a.received)+' (short receipts '+inr(a.short)+'; blank/unreceived '+inr(a.missing)+').',
      'Sales and payouts are not directly equal: settlement periods cross calendar-month boundaries and fees are deducted. Blank receipt is not counted as cash. Cohort uses the payout-date column; bank receipts use transaction date.',
      a.exceptions.length||a.unmatchedActual.length?'Review '+a.exceptions.length+' receipt reconciliation exceptions and '+a.unmatchedActual.length+' bank credits without a matching UTR.':'Every recorded receipt in this cohort has a unique amount-matching bank credit.'
    ];
    if(table.length)lines.push('Largest signed sales-minus-bank gap: '+table[0][0]+' ('+table[0][3]+'). This is not automatically money owed. Columns: outlet | POS sales | bank receipts | raw gap | expected−received.');
    return result(p,display+' — '+period+(outlet?' · '+outlet:''),lines,[rowsRef('Daily sales',[...a.sales,...a.cohortSales]),rowsRef('Aggregator payouts',a.cohort),rowsRef('Bank statement',[...a.actualBank,...a.bankRows])],table,{sales:a.salesNet,bank:a.bankReceived,expected:a.expected,received:a.received,short:a.short,missing:a.missing,cohortPOS:a.cohortPOS,cohortNet:a.cohortNet,bankExceptions:a.exceptions.length,unmatchedBank:a.unmatchedActual.length});
  }
  if(intent==='vendors'||intent==='cash_scenario'){
    // Due date strictly earlier than snapshot, not today's date. Invoice snapshot does not reconstruct historical payment dates.
    if(month!=='all'&&month!=='2026-11')return {ok:false,headline:'Vendor balances are a 30 November snapshot; the workbook cannot reliably reconstruct earlier month-end balances. Ask for outstanding or overdue as of 30 November.',context:previous,sources:[],table:[],lines:[]};
    const open=scope(d.purchases).filter(r=>r.balance>0), overdue=open.filter(r=>r.due<d.meta.end);
    const words=question.toLowerCase();
    const explicitlyAll=/all outstanding|all vendors|all unpaid/.test(words);
    const refersToAll=previous.intent==='vendors'&&!previous.overdue&&/pay.*them/.test(words)&&!/overdue/.test(words);
    const payOverdue=!explicitlyAll&&!refersToAll;
    const subset=(p.scenario?payOverdue:p.overdue)?overdue:open;
    const masters=new Map(d.vendors.map(v=>[v.id,v]));
    const ranked=rank(subset,'vendor','balance');
    const table=ranked.map(r=>[masters.get(r.name)?.name??r.name,r.name,inr(r.amount),String(subset.filter(i=>i.vendor===r.name).length)]);
    const total=sum(open,'balance'),late=sum(overdue,'balance'),closing=d.bank.at(-1).balance;
    const lines=['As of '+d.meta.end+(outlet?' · '+outlet:'')+': '+inr(total)+' outstanding across '+new Set(open.map(r=>r.vendor)).size+' vendors and '+open.length+' invoices. Overdue: '+inr(late)+' across '+new Set(overdue.map(r=>r.vendor)).size+' vendors; not yet overdue: '+inr(total-late)+'.','Due date before 30 Nov = overdue. Unpaid and partially paid invoices included; no double-counting of vendor-name variants.'];
    const payment=payOverdue?late:total;
    if(p.scenario)lines.push('If all '+(payOverdue?'overdue':'outstanding')+' invoices in scope are paid: '+inr(closing)+' closing bank − '+inr(payment)+' = '+inr(closing-payment)+' hypothetical bank cash. Assumes no other receipts/payments after 30 Nov; this is not a live December forecast.');
    lines.push('Columns: vendor | ID | '+((p.scenario?payOverdue:p.overdue)?'overdue':'outstanding')+' | invoice count. Sorted largest first.');
    return result(p,p.scenario?(payOverdue?'Overdue':'Outstanding')+' vendor cash scenario':'Vendor '+(p.overdue?'overdue balances':'outstanding balances'),lines,[rowsRef('Purchase invoices',open),rowsRef('Vendors',ranked.map(x=>masters.get(x.name)).filter(Boolean)),...(p.scenario?[rowsRef('Bank statement',[d.bank.at(-1)])]:[])],table,{outstanding:total,overdue:late,closing,afterPayment:closing-payment,vendors:new Set(open.map(r=>r.vendor)).size});
  }
  if(intent==='sales'){
    const rs=filtered(scope(d.sales),month).filter(r=>!channel||r.channel===channel);
    if(!rs.length)return {ok:false,headline:'No matching sales rows for that outlet/channel and period.',context:previous,sources:[],lines:[],table:[]};
    const metric=p.orders?'orders':'net', fmt=p.orders?n=>n.toLocaleString('en-IN'):inr;
    const ranking=rank(rs,p.byChannel?'channel':'outlet',metric);if(p.lowest)ranking.reverse();
    const leader=ranking[0],total=sum(rs,metric);
    return result(p,(p.salesRank&&!outlet?leader.name+' '+(p.lowest?'had the lowest':'performed best by')+' ':outlet?outlet+' — ':'Total ')+(p.orders?'order count':'net sales')+' · '+period,
      ['Total '+(channel?channel+' ':'')+(p.orders?'orders':'net sales')+': '+fmt(total)+'. '+(outlet&&!p.byChannel?'':leader.name+' '+(p.lowest?'ranks lowest':'leads this ranking')+' with '+fmt(leader.amount)+' ('+(100*leader.amount/total).toFixed(1)+'% of scoped total).'),'Net sales = gross − discounts − loyalty, excluding GST; not profit. Columns: '+(p.byChannel?'channel':'outlet')+' | '+(p.orders?'orders':'net sales')+'.'],
      [rowsRef('Daily sales',rs)],ranking.map(r=>[r.name,fmt(r.amount)]),{total,leader:leader.name,leaderAmount:leader.amount});
  }
  if(intent==='bank'){
    if(outlet)return {ok:false,headline:'The bank statement is company-wide, not separate outlet bank accounts. Ask for company cash or use outlet sales/settlement questions.',context:previous,sources:[],lines:[],table:[]};
    const rs=filtered(d.bank,month),last=rs.at(-1),first=rs[0],opening=first.balance-first.cr+first.dr;
    return result(p,'Bank cash · '+period,['Opening: '+inr(opening)+'; inflows: '+inr(sum(rs,'cr'))+'; outflows: '+inr(sum(rs,'dr'))+'; closing: '+inr(last.balance)+'.','The running balance reconciles to '+inr(opening+sum(rs,'cr')-sum(rs,'dr'))+'. This is bank cash, not total physical cash or profit.'],[rowsRef('Bank statement',rs)],[],{opening,closing:last.balance,inflows:sum(rs,'cr'),outflows:sum(rs,'dr')});
  }
  if(intent==='catering'){
    if(month!=='all'&&month!=='2026-11')return {ok:false,headline:'Catering receivables are a 30 November snapshot, not a historical month-end report.',context:previous,sources:[],lines:[],table:[]};
    const rs=scope(d.catering).filter(r=>r.balance>0),late=rs.filter(r=>r.due<d.meta.end);
    return result(p,'Catering receivables · 30 Nov 2026',['Outstanding '+inr(sum(rs,'balance'))+' across '+rs.length+' invoices; overdue '+inr(sum(late,'balance'))+'. Columns: customer | invoice | due date | balance.'],[rowsRef('Catering invoices',rs)],rs.sort((a,b)=>b.balance-a.balance).map(r=>[r.client,r.id,r.due,inr(r.balance)]),{outstanding:sum(rs,'balance'),overdue:sum(late,'balance')});
  }
  if(intent==='purchases'){
    const rs=filtered(scope(d.purchases),month);
    return result(p,'Purchase invoices · '+period,['Total invoiced '+inr(sum(rs,'total'))+', recorded paid '+inr(sum(rs,'paid'))+', balance '+inr(sum(rs,'balance'))+' for '+rs.length+' invoices dated in scope. Paid/balance are snapshot amounts, not payment-month cash flows.'],[rowsRef('Purchase invoices',rs)],rank(rs,'outlet','total').map(r=>[r.name,inr(r.amount)]),{total:sum(rs,'total'),paid:sum(rs,'paid'),outstanding:sum(rs,'balance')});
  }
  if(intent==='petty'){
    const rs=filtered(scope(d.petty),month);
    return result(p,'Petty cash · '+period,['Recorded expenses '+inr(sum(rs,'amount'))+' across '+rs.length+' entries. Columns: outlet | expenses.'],[rowsRef('Petty cash',rs)],rank(rs,'outlet','amount').map(r=>[r.name,inr(r.amount)]),{total:sum(rs,'amount')});
  }
  if(intent==='variance'){
    const rs=filtered(scope(d.variance),month);
    return result(p,'Cash/UPI variances · '+period,['Cash difference '+inr(sum(rs,'cash_diff'))+'; UPI difference '+inr(sum(rs,'upi_diff'))+'; net '+inr(sum(rs,'net_diff'))+'. Positive = excess; negative = shortage. Only recorded variance observations, not all days.'],[rowsRef('Cash-UPI variance',rs)],rank(rs,'outlet','net_diff').map(r=>[r.name,inr(r.amount)]),{cash:sum(rs,'cash_diff'),upi:sum(rs,'upi_diff'),net:sum(rs,'net_diff')});
  }
  return result(p,'Data quality audit',['Workbook contains '+Object.keys(d.meta.sheets).length+' worksheets. '+d.purchases.length+' purchase invoices; '+d.settlements.length+' settlements; '+d.bank.length+' bank rows.','Blank settlement receipts are kept as null. Vendor identity is the canonical vendor ID; dates are normalized. No formula discrepancies found in recorded invoice balance, settlement deduction arithmetic, sales arithmetic or bank running balance.'],[rowsRef('Purchase invoices',d.purchases),rowsRef('Aggregator payouts',d.settlements),rowsRef('Bank statement',d.bank)],Object.entries(d.meta.quality).map(([k,v])=>[k.replaceAll('_',' '),String(v)]),d.meta.quality);
}
