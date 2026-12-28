"""Normalize original workbook, preserve sheet + row provenance, no inferred money."""
from pathlib import Path
from decimal import Decimal, ROUND_HALF_UP
from datetime import datetime,date
from collections import Counter
import argparse, json, hashlib
import openpyxl

def money(x):
    if x is None or x == '': return None
    return int((Decimal(str(x).replace(',','').strip())*100).quantize(Decimal('1'),rounding=ROUND_HALF_UP))
def day(x):
    if x is None or x == '': return None
    if isinstance(x,(date,datetime)): return x.strftime('%Y-%m-%d')
    for f in ('%d-%m-%Y','%d-%b-%Y','%Y-%m-%d','%d/%m/%Y','%d/%m/%y','%d-%b-%y','%d-%m-%y','%d %b %Y','%d %B %Y'):
        try:return datetime.strptime(str(x),f).strftime('%Y-%m-%d')
        except ValueError: pass
    raise ValueError(f'Unrecognized date: {x!r}')
def text(x): return str(x).strip() if x is not None else None
def read(w,name,header=1):
    return [(i,r) for i,r in enumerate(w[name].values,1) if i>header and any(x is not None for x in r)]
def build(path):
    w=openpyxl.load_workbook(path,data_only=True,read_only=True)
    counts={s.title:sum(any(x is not None for x in r) for r in s.values) for s in w}
    assert len(w.sheetnames)==13, f'Expected all 13 sheets, found {w.sheetnames}'
    quality=Counter(); alias={}
    out=[]
    for i,r in read(w,'Outlets'):
        code,name=map(text,r[:2]); alias[code.lower()]=name; alias[name.lower()]=name
        if code.startswith('BLR'):out.append(dict(row=i,code=code,name=name,swiggy=text(r[5]),zomato=text(r[6]),upi=text(r[7]),card=text(r[8])))
    alias.update({'indira nagar':'Indiranagar','malleswaram':'Malleshwaram','kormangala':'Koramangala'})
    def loc(x):
        name=text(x); mapped=alias.get(name.lower(),name)
        if mapped!=name: quality['outlet_alias_normalizations']+=1
        return mapped
    sale=[]
    for i,r in read(w,'Daily sales'):
        row=dict(row=i,date=day(r[0]),outlet=loc(r[3]),channel=text(r[5]),orders=int(r[6]))
        for k,v in zip(('gross','discount','loyalty','net','gst','billed','cash','upi','card','credit','commission','commission_gst','penalty'),r[7:20]):row[k]=money(v)
        if row['gross']-row['discount']-row['loyalty']!=row['net']:quality['sales_net_mismatch']+=1
        if row['net']+row['gst']!=row['billed']:quality['sales_billed_mismatch']+=1
        if sum(row[k] for k in ('cash','upi','card','credit'))!=row['billed']:quality['sales_collection_mismatch']+=1
        sale.append(row)
    vendor=[dict(row=i,id=text(r[0]),name=text(r[1]),category=text(r[2]),status=text(r[3]),terms=int(r[6])) for i,r in read(w,'Vendors')]
    master={r['id']:r for r in vendor}
    purchase=[]
    for i,r in read(w,'Purchase invoices'):
        if not isinstance(r[1],(date,datetime)):quality['mixed_invoice_dates']+=1
        if text(r[3])!=master[text(r[2])]['name']:quality['vendor_name_variants']+=1
        if not r[18] and money(r[15])>0:quality['paid_invoices_missing_payment_ref']+=1
        row=dict(row=i,id=text(r[0]),date=day(r[1]),vendor=text(r[2]),bill_name=text(r[3]),outlet=loc(r[5]),category=text(r[6]),total=money(r[13]),due=day(r[14]),paid=money(r[15]),balance=money(r[16]),status=text(r[17]),payment_ref=text(r[18]))
        if row['total']-row['paid']!=row['balance']:quality['invoice_balance_mismatch']+=1
        purchase.append(row)
    settlement=[]
    mapping={(a,o[a.lower()]):o['name'] for o in out for a in ('Swiggy','Zomato')}
    for i,r in read(w,'Aggregator payouts'):
        row=dict(row=i,id=text(r[0]),aggregator=text(r[1]),outlet=mapping[(text(r[1]),text(r[2]))],start=day(r[3]),end=day(r[4]),orders=int(r[5]),net=money(r[6]),commission=money(r[7]),commission_gst=money(r[8]),penalty=money(r[9]),ads=money(r[10]),tds=money(r[11]),expected=money(r[12]),date=day(r[13]),received=money(r[14]),utr=text(r[15]),difference=money(r[16]),status=text(r[17]))
        if row['received'] is None: quality['settlements_blank_receipt']+=1
        if row['net']-sum(row[k] for k in ('commission','commission_gst','penalty','ads','tds'))!=row['expected']:quality['settlement_formula_mismatch']+=1
        settlement.append(row)
    bank=[]
    for i,r in read(w,'Bank statement'):
        row=dict(row=i,date=day(r[0]),value_date=day(r[1]),narration=text(r[2]),ref=text(r[3]),dr=money(r[4]) or 0,cr=money(r[5]) or 0,balance=money(r[6]))
        if bank and bank[-1]['balance']+row['cr']-row['dr']!=row['balance']:quality['bank_running_balance_mismatch']+=1
        bank.append(row)
    catering=[dict(row=i,id=text(r[0]),date=day(r[1]),event=day(r[2]),client=text(r[3]),outlet=loc(r[4]),total=money(r[11]),due=day(r[13]),received=money(r[14]) or 0,received_on=day(r[15]),balance=money(r[16]),status=text(r[17])) for i,r in read(w,'Catering invoices')]
    petty=[dict(row=i,date=day(r[0]),outlet=loc(r[1]),item=text(r[2]),amount=money(r[4]),bill=text(r[5])) for i,r in read(w,'Petty cash')]
    variance=[dict(row=i,date=day(r[0]),outlet=loc(r[1]),cash_pos=money(r[3]),upi_pos=money(r[4]),cash_count=money(r[5]),upi_count=money(r[6]),cash_diff=money(r[7]),upi_diff=money(r[8]),net_diff=money(r[9]),remarks=text(r[10])) for i,r in read(w,'Cash-UPI variance')]
    # Cross-check references (not used to generate primary estimates).
    payable=[dict(row=i,id=text(r[0]),invoiced=money(r[5]),paid=money(r[6]),outstanding=money(r[7]),not_due=money(r[8]),overdue=sum(money(x) or 0 for x in r[9:13])) for i,r in read(w,'Vendor payables',3) if text(r[0])!='Total']
    summary={str(i):[text(r[0]),*[money(x) if isinstance(x,(float,int)) else x for x in r[1:]]] for i,r in read(w,'Summary') if i in list(range(5,14))+list(range(17,23))+list(range(26,37))+list(range(40,45))}
    # Remove payment/account identifiers from the distributable projection.
    # Exact UTR linkage happens here, against the original source; only opaque
    # settlement-row keys and aggregator labels are retained for the answer engine.
    for r in settlement:
        raw=r.pop('utr')
        r['link_key']='settlement-row-'+str(r['row']) if raw else None
        if raw:
            for b in bank:
                if b['cr']>0 and (b['ref']==raw or (b['narration'] or '').endswith('-'+raw)):
                    b.setdefault('link_keys',[]).append(r['link_key'])
    for b in bank:
        narration=(b.pop('narration') or '').upper()
        b.pop('ref')
        b['aggregator']='Zomato' if 'ZOMATO' in narration else 'Swiggy' if 'SWIGGY' in narration else None
        b.setdefault('link_keys',[])
    for o in out:
        for field in ('swiggy','zomato','upi','card'):o.pop(field,None)
    for r in purchase:
        r['payment_ref_present']=bool(r.pop('payment_ref'))
        r.pop('bill_name',None)
        r.pop('id',None) # source row and vendor ID suffice for audit
        r['id']='invoice-row-'+str(r['row'])
    for r in settlement:
        r.pop('id',None)
    for r in petty:r.pop('bill',None)
    return dict(meta=dict(title='Namma Oota Kitchens — dummy data',start='2026-09-01',end='2026-11-30',currency='INR',source_url='https://docs.google.com/spreadsheets/d/17kQmGAKML2g-cF11Wo2IU6lMLb4tf30anKvZeFzTJ9I/edit',source_sha256=hashlib.sha256(Path(path).read_bytes()).hexdigest(),sheets=counts,quality=dict(quality)),outlets=out,sales=sale,vendors=vendor,purchases=purchase,settlements=settlement,bank=bank,catering=catering,petty=petty,variance=variance,payable_checks=payable,summary_checks=summary,account_opening=money(next(r[7] for i,r in read(w,'Bank accounts') if i==2)))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('workbook');p.add_argument('output',nargs='?',default='data/finance.json');a=p.parse_args()
    d=build(a.workbook);Path(a.output).parent.mkdir(parents=True,exist_ok=True);Path(a.output).write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(json.dumps(d['meta'],indent=2)); print({k:len(v) for k,v in d.items() if isinstance(v,list)})
