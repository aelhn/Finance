import re,subprocess,sys,glob,os
AM=r'(\d{1,3}(?:[  ]\d{3})*,\d\d)'
num=lambda s: round(float(s.replace(' ','').replace(' ','').replace(',','.')),2)
def parse(p):
    t=subprocess.run(['pdftotext','-layout',p,'-'],capture_output=True,text=True).stdout
    ops=[];deb_col=cre_col=None;tot=None;cur=None
    for page in t.split('\f'):
        for line in page.split('\n'):
            if 'Débit' in line and 'Crédit' in line:
                deb_col=line.index('Débit')+5; cre_col=line.index('Crédit')+6; continue
            m=re.match(r'^\s*(\d\d\.\d\d)\s+(\d\d\.\d\d)\s+(\S+)\s+(.*?)\s{2,}'+AM+r'\s*(?:¨|þ)?\s*$',line)
            if m and deb_col:
                end=line.rstrip(' ¨þ').rstrip().__len__()
                side='C' if abs(end-cre_col)<abs(end-deb_col) else 'D'
                cur={'date':m.group(1),'valeur':m.group(2),'type':m.group(3),'lib':m.group(4).strip(),'amt':num(m.group(5)),'side':side,'more':[]};ops.append(cur);continue
            mt=re.search(r'Total des opérations\s+'+AM+r'\s+'+AM,line)
            if mt: tot=(num(mt.group(1)),num(mt.group(2)));cur=None;continue
            if cur and re.match(r'^\s{12,}\S',line) and not re.search(r'Solde au|Page \d|RELEVE|Total',line) and len(cur['more'])<4:
                cur['more'].append(line.strip())
    d=round(sum(o['amt'] for o in ops if o['side']=='D'),2); c=round(sum(o['amt'] for o in ops if o['side']=='C'),2)
    def sol(rx):
        m=re.search(rx+r'\s+(créditeur|débiteur) au [\d.]+\s+'+AM,t)
        return None if not m else (num(m.group(2)) if m.group(1)=='créditeur' else -num(m.group(2)))
    a=sol(r'Ancien solde'); n=sol(r'Nouveau solde')
    return ops,(d,c),(a,n)
ok=ko=0
for p in sorted(glob.glob(sys.argv[1])):
    ops,s,tot=parse(p)
    a,n=tot
    good= a is not None and n is not None and abs(a+s[1]-s[0]-n)<0.01
    ok+=good; ko+= not good
    if not good: print('KO',os.path.basename(p)[:40],len(ops),s,tot)
print('OK',ok,'KO',ko)
