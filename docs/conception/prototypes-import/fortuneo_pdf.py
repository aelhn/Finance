import re,subprocess,sys,json
def txt(p): return subprocess.run(['pdftotext','-layout',p,'-'],capture_output=True,text=True).stdout
num=lambda s: float(s.replace('\u202f','').replace(' ','').replace(',','.'))
def avis(p):
    t=txt(p); out=[]
    for blk in re.split(r'\n(?=.*\(([A-Z]{2}[A-Z0-9]{9}\d)\)\s*\n)', t):
        m=re.search(r'¢?\s*(?:TRACKER\s*:\s*)?(.+?)\s*\(([A-Z]{2}[A-Z0-9]{9}\d)\)',blk)
        if not m: continue
        g=lambda rx: (re.search(rx,blk) or [None,None])[1]
        out.append({'titre':m.group(1).strip(),'isin':m.group(2),'date':g(r'(\d\d-\d\d-\d{4})\s+Référence'),'heure':g(r'\n\s*(\d\d:\d\d:\d\d)\s+Sens'),
          'sens':g(r'Sens\s+(.+?)\n'),'quantite':g(r'Quantité\s+([\d\s]+?)\s+Cours'),'cours':g(r'Cours\s+([\d\s,]+) €'),
          'brut':g(r'Montant Brut\s+([\d\s,]+) €'),'frais':g(r'Courtage et Commission\s+([\d\s,]+) €'),'net':g(r'Montant NET\s+([\d\s,]+) €'),'ref':g(r'Référence\s+(\w+)')})
    return out
def releve(p):
    t=txt(p); return t
if sys.argv[1]=='avis':
    for p in sys.argv[2:]: print(p, json.dumps(avis(p),ensure_ascii=False))
else:
    t=txt(sys.argv[2]); print('\n'.join(l.rstrip() for l in t.split('\n') if l.strip())[:3500])
