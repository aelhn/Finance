import csv,io,re,sys,collections,os
raw=open(sys.argv[1],'rb').read().decode('cp1252')
rows=list(csv.reader(io.StringIO(raw),delimiter=';'))
sections=[];cur=None
for r in rows:
    line=';'.join(r).strip()
    m=re.match(r'^(.*?) carte n° (\d+)',line)
    if m and 'Porteur' not in line: cur={'kind':'account','name':m.group(1).strip(),'num':'···'+m.group(2)[-3:],'ops':[]};sections.append(cur);continue
    m=re.match(r'^Encours débité le (.+?);(-?[\d.,]+) €',line)
    if m: cur={'kind':'card','name':'Carte · débit du '+m.group(1),'ops':[]};sections.append(cur);continue
    if not r or not re.match(r'\d\d/\d\d/\d{4}$',r[0] if r else ''): continue
    if cur['kind']=='account': d,dv,lib,deb,cre=(r+['']*5)[:5]
    else: d,lib,deb,cre=(r+['']*4)[:4]; dv=d
    cur['ops'].append((d,lib.strip(),deb,cre))
for s in sections:
    print(s['kind'],s['name'],s.get('num',''),len(s['ops']))
main=sections[0]['ops']
types=collections.Counter(o[1].split('\n')[0].strip() for o in main)
print('\nTypes (1re ligne du libellé), compte chèque:')
for k,v in types.most_common(30): print(f'{v:4} {k}')
lines=collections.Counter(len(o[1].split('\n')) for o in main); print('nb lignes libellé',dict(lines))
amts=[o[2] or o[3] for o in main]; print('ex montants',amts[:5], 'débit+crédit même ligne:',sum(1 for o in main if o[2] and o[3]))
print()
for t in ['Virement émis','Virement en votre faveur','Prélèvement','Prélèvement carte','Cotisation']:
    c=collections.Counter()
    for o in main:
        L=[x.strip() for x in o[1].split('\n')]
        if L[0]==t: c[' '.join((L[1] if len(L)>1 else '').split()[:3])]+=1
    print(t, c.most_common(8))
lv=sections[-2]['ops']; print('Livret types', collections.Counter(o[1].split('\n')[0] for o in lv))
print('Livret 2nd lines', collections.Counter(' '.join(o[1].split('\n')[1].split()[:4]) for o in lv if '\n' in o[1]).most_common(5))
print('ex prelevement carte', [o[1].replace('\n',' | ')[:90] for o in main if o[1].startswith('Prélèvement carte')][:2])
c=collections.Counter()
for o in main:
    L=[x.strip() for x in o[1].split('\n')]
    if len(L)>1 and L[1].startswith('VIR INST'): c[('soi' if os.environ.get('TITULAIRE','NOM').upper() in L[1].upper() else 'autre', L[0])]+=1
print('VIR INST', c)
