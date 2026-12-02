// Paramètres (maquette Parametres, ECRANS.md 10) : une page qui défile, cartes sur deux colonnes, enregistrement immédiat.
// Gauche : catégories, règles de reconnaissance, intermédiaires, noms utilisés à l'import. Droite : données, saisie et
// automatismes, micro-entreprise, investissement, indices. Pas de thème (sombre uniquement).
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, MoreVertical, Plus, X } from 'lucide-react'
import { useStore } from '../data/store'
import { fetchQuotes } from '../data/quotes'
import { isoDay } from '../data/demo'
import { uid, type Category, type Data } from '../data/schema'
import { ContextMenu, Info, Select } from '../ui'

type Settings = Data['settings']
const PALETTE = ['#E6C36E', '#F0A08A', '#F2B279', '#7FCB9A', '#5FC4B8', '#6FA3D9', '#C9A0DC', '#E89AC0']
const GROUPS = [{ value: 'essential', label: 'Essentiel' }, { value: 'wants', label: 'Envies' }, { value: 'savings', label: 'Épargne' }, { value: 'income', label: 'Revenu' }] as const
type GroupValue = (typeof GROUPS)[number]['value']
const pct = (r: number) => (Math.round(r * 1000) / 10).toLocaleString('fr-FR')
const parseNum = (t: string) => { const n = Number(t.replace(/\s/g, '').replace(',', '.')); return t.trim() && Number.isFinite(n) ? n : null }
const today = () => isoDay(new Date())
/** Règle en vigueur aujourd'hui dans une liste datée (taux, périodicité). */
const current = <T extends { from: string }>(list: T[]) => list.filter((x) => x.from <= today()).sort((a, b) => a.from.localeCompare(b.from)).at(-1) ?? list[0]

export default function Settings() {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const set = (patch: Partial<Settings>) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }))
  const s = data.settings

  return (
    <>
      <div className="head"><h1>Paramètres</h1></div>
      <div className="scroll" style={{ scrollbarWidth: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 18, alignItems: 'start', paddingBottom: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
            <Categories data={data} set={set} />
            <Rules data={data} />
            <Card title="Intermédiaires de paiement" note="retirés des libellés à l’import">
              <Chips values={s.intermediaries} placeholder="+ Intermédiaire" onChange={(intermediaries) => set({ intermediaries })} />
            </Card>
            <Card title="Noms utilisés à l’import" info="Restent sur ce PC, dans le fichier de données : jamais dans le code.">
              <Line label="Titulaire des comptes" info="Tel qu’il apparaît sur les relevés (« M. NOM PRÉNOM ») : reconnaît les virements entre vos propres comptes.">
                <TextField value={s.holderName} placeholder="Nom sur les relevés" onChange={(holderName) => set({ holderName })} />
              </Line>
              <Line label="Mon nom dans Tricount" info="Colonne de votre part dans les exports Tricount.">
                <TextField value={s.tricountName} placeholder="Nom dans Tricount" onChange={(tricountName) => set({ tricountName })} />
              </Line>
            </Card>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
            <DataCard />
            <Card title="Saisie et automatismes">
              <Line label="Nouveau mois : ajouter les paiements récurrents"><Toggle on={s.entry.recurringOnNewMonth} onChange={(v) => set({ entry: { ...s.entry, recurringOnNewMonth: v } })} /></Line>
              <Line label="Proposer les libellés du mois (Tab pour valider)"><Toggle on={s.entry.autocomplete} onChange={(v) => set({ entry: { ...s.entry, autocomplete: v } })} /></Line>
              <Line label="Signaler les opérations en double" info="À la saisie : même compte, même jour, même montant."><Toggle on={s.entry.duplicateCheck} onChange={(v) => set({ entry: { ...s.entry, duplicateCheck: v } })} /></Line>
              <Line label="Mettre à jour cours et indices au lancement"><Toggle on={s.entry.pricesOnLaunch} onChange={(v) => set({ entry: { ...s.entry, pricesOnLaunch: v } })} /></Line>
              <Line label="Partage Tricount par défaut">
                <NumField value={s.entry.defaultSharePct} unit="%" digits={0} min={1} max={99} onChange={(defaultSharePct) => set({ entry: { ...s.entry, defaultSharePct } })} />
              </Line>
            </Card>
            <BusinessCard data={data} set={set} />
            <InvestCard data={data} set={set} />
            <IndicesCard data={data} set={set} />
          </div>
        </div>
      </div>
    </>
  )
}

// ---------- Briques ----------
function Card({ title, note, info, action, children }: { title: string; note?: string; info?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>{title}</h2>
        {info && <Info text={info} />}
        <span className="grow" />
        {note && <span style={{ fontSize: 13, color: 'var(--muted)' }}>{note}</span>}
        {action}
      </div>
      {children}
    </section>
  )
}
function Line({ label, info, children }: { label: ReactNode; info?: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 42, fontSize: 14, fontWeight: 700 }}>
      <span className="ell">{label}</span>{info && <Info text={info} />}
      <span className="grow" />
      {children}
    </div>
  )
}
const Toggle = ({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} className={on ? 'sw on' : 'sw'} onClick={() => onChange(!on)}><span /></button>
)
/** Nombre saisi en texte (virgule acceptée), enregistré en sortant du champ ou sur Entrée ; hors bornes = l'ancien revient. */
function NumField({ value, unit, digits = 1, min = 0, max = Infinity, width = 70, onChange }: { value: number; unit: string; digits?: number; min?: number; max?: number; width?: number; onChange: (n: number) => void }) {
  const shown = value.toLocaleString('fr-FR', { maximumFractionDigits: digits, useGrouping: false })
  const [t, setT] = useState<string | null>(null) // texte saisi, le temps de l'édition
  const commit = () => { const n = t === null ? null : parseNum(t); if (n !== null && n >= min && n <= max && n !== value) onChange(n); setT(null) }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: '0 0 auto' }}>
      <input className="qin" style={{ width, height: 34, textAlign: 'right', padding: '0 10px' }} value={t ?? shown} onChange={(e) => setT(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <span style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{unit}</span>
    </span>
  )
}
function TextField({ value, placeholder, width = 260, mono, onChange }: { value: string; placeholder?: string; width?: number; mono?: boolean; onChange: (v: string) => void }) {
  const [t, setT] = useState<string | null>(null)
  return <input className="qin" style={{ width, height: 34, fontFamily: mono ? 'ui-monospace, Consolas, monospace' : undefined }} placeholder={placeholder} value={t ?? value}
    onChange={(e) => setT(e.target.value)} onBlur={() => { if (t !== null && t.trim() !== value) onChange(t.trim()); setT(null) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
function Chips({ values, placeholder, onChange }: { values: string[]; placeholder: string; onChange: (v: string[]) => void }) {
  const [t, setT] = useState('')
  const add = () => { const v = t.trim(); if (v && !values.includes(v)) onChange([...values, v]); setT('') }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {values.map((v) => (
        <span key={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 30, padding: '0 4px 0 12px', borderRadius: 9, background: 'var(--card-2)', fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12, fontWeight: 700 }}>
          {v}
          <button type="button" aria-label={`Retirer ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} style={{ border: 0, background: 'none', color: 'var(--muted)', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={12} /></button>
        </span>
      ))}
      <input aria-label={placeholder} placeholder={placeholder} value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} onBlur={add}
        style={{ width: 140, height: 30, border: '1px dashed var(--line-2)', borderRadius: 9, background: 'transparent', outline: 'none', fontSize: 13, color: 'var(--ink)', padding: '0 10px' }} />
    </div>
  )
}

// ---------- Catégories ----------
function Categories({ data, set }: { data: Data; set: (p: Partial<Settings>) => void }) {
  const list = data.settings.categories
  const [name, setName] = useState('')
  const [group, setGroup] = useState<GroupValue>('essential')
  const [color, setColor] = useState(PALETTE[4])
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null)
  const count = (id: string) => data.operations.filter((o) => o.categoryId === id).length
  const used = (id: string) => count(id) + data.recurrings.filter((r) => r.categoryId === id).length + data.budgets.filter((b) => b.categoryId === id).length + data.rules.filter((r) => r.categoryId === id).length
  const patch = (id: string, p: Partial<Category>) => set({ categories: list.map((c) => (c.id === id ? { ...c, ...p } : c)) })
  const add = () => {
    const n = name.trim()
    if (!n || list.some((c) => !c.archived && c.name.toLowerCase() === n.toLowerCase())) return
    set({ categories: [...list, { id: uid(), name: n, kind: group === 'income' ? 'income' : 'expense', ...(group !== 'income' && { group }), volet: 'perso', color, archived: false }] })
    setName('')
  }
  const shown = list.filter((c) => !c.archived)
  const archived = list.length - shown.length
  return (
    <Card title="Catégories" note={`Opérations, budget, récurrents${archived ? ` · ${archived} archivée${archived > 1 ? 's' : ''}` : ''}`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {shown.map((c) => {
          const n = count(c.id)
          return (
            <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr) 96px 110px 30px', alignItems: 'center', gap: 10, height: 38, padding: '0 4px 0 12px', borderRadius: 10, background: 'var(--card-2)' }}>
              <label title="Changer la couleur" style={{ position: 'relative', width: 12, height: 12, borderRadius: '50%', background: c.color, cursor: 'pointer' }}>
                <input type="color" aria-label={`Couleur de ${c.name}`} value={c.color} onChange={(e) => patch(c.id, { color: e.target.value.toUpperCase() })} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }} />
              </label>
              <NameInput value={c.name} onChange={(v) => patch(c.id, { name: v })} />
              {c.kind === 'expense'
                ? <label className="chip" title="Changer le groupe" style={{ width: 96, justifyContent: 'center', position: 'relative', cursor: 'pointer', background: 'var(--card-3)', color: 'var(--ink-2)' }}>
                  {GROUPS.find((g) => g.value === (c.group ?? 'essential'))!.label}<ChevronDown size={12} style={{ position: 'absolute', right: 6 }} />
                  <select aria-label={`Groupe de ${c.name}`} value={c.group ?? 'essential'} onChange={(e) => patch(c.id, { group: e.target.value as Category['group'] })}
                    style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}>
                    {GROUPS.filter((g) => g.value !== 'income').map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                  </select>
                </label>
                : <span className="chip" style={{ width: 96, justifyContent: 'center', background: '#7FCB9A1F', color: 'var(--green)' }}>Revenu</span>}
              <span style={{ fontSize: 13, color: 'var(--muted)', textAlign: 'right', whiteSpace: 'nowrap' }}>{n ? `${n} opération${n > 1 ? 's' : ''}` : 'inutilisée'}</span>
              <button type="button" aria-label={`Options de ${c.name}`} onClick={(e) => setMenu({ x: e.clientX, y: e.clientY, id: c.id })} style={{ border: 0, background: 'none', color: 'var(--muted)', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><MoreVertical size={16} /></button>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, border: '1.5px dashed var(--accent-ring)', background: 'var(--accent-bg)', borderRadius: 12, padding: '6px 6px 6px 14px', marginTop: 4 }}>
        <input aria-label="Nouvelle catégorie" placeholder="Nouvelle catégorie…" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }}
          style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', outline: 'none', fontSize: 14, fontWeight: 700, color: 'var(--ink)', height: 32 }} />
        <span style={{ width: 140, flex: '0 0 auto' }}><Select ariaLabel="Groupe de la nouvelle catégorie" className="selw q" value={group} options={GROUPS.map((g) => ({ ...g }))} onChange={setGroup} /></span>
        <span role="radiogroup" aria-label="Couleur" style={{ display: 'flex', gap: 6 }}>
          {PALETTE.map((p, i) => <button key={p} type="button" role="radio" aria-checked={color === p} aria-label={`Couleur ${i + 1}`} onClick={() => setColor(p)}
            style={{ width: 18, height: 18, border: 0, borderRadius: 5, padding: 0, background: p, boxShadow: color === p ? '0 0 0 2px var(--accent-bg), 0 0 0 4px var(--ink)' : undefined }} />)}
        </span>
        <button type="button" className="pill ac" disabled={!name.trim()} onClick={add} style={{ height: 34 }}><Plus size={15} />Ajouter</button>
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={used(menu.id)
        ? [{ label: 'Archiver (reste sur les opérations passées)', onClick: () => patch(menu.id, { archived: true }) }]
        : [{ label: 'Supprimer', danger: true, onClick: () => { const c = list.find((x) => x.id === menu.id)!; if (window.confirm(`Supprimer la catégorie « ${c.name} » ?`)) set({ categories: list.filter((x) => x.id !== menu.id) }) } }]} />}
    </Card>
  )
}
/** Nom modifiable sur place ; vide = l'ancien revient en sortant du champ. */
function NameInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [t, setT] = useState<string | null>(null)
  return <input aria-label="Nom de la catégorie" value={t ?? value} onChange={(e) => setT(e.target.value)} onBlur={() => { if (t?.trim() && t.trim() !== value) onChange(t.trim()); setT(null) }}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} style={{ minWidth: 0, border: 0, background: 'transparent', outline: 'none', fontSize: 14, fontWeight: 700, color: 'var(--ink)', height: 30 }} />
}

// ---------- Règles ----------
function Rules({ data }: { data: Data }) {
  const update = useStore((s) => s.update)
  const cat = (id: string) => data.settings.categories.find((c) => c.id === id)?.name ?? '—'
  return (
    <Card title="Règles de reconnaissance" note={`${data.rules.length} règle${data.rules.length > 1 ? 's' : ''} · créées à l’import`}>
      {data.rules.map((r) => (
        <div key={r.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 120px 28px', alignItems: 'center', gap: 10, height: 36, padding: '0 4px 0 12px', borderRadius: 10, background: 'var(--card-2)', fontSize: 14 }}>
          <span className="ell" title={r.pattern} style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12, color: 'var(--ink-2)' }}>{r.pattern}</span>
          <strong className="ell" title={r.label}>{r.label ?? '—'}</strong>
          <span className="ell" style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'right' }}>{cat(r.categoryId)}</span>
          <button type="button" aria-label={`Supprimer la règle ${r.pattern}`} onClick={() => update((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== r.id) }))}
            style={{ border: 0, background: 'none', color: 'var(--muted)', width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={14} /></button>
        </div>
      ))}
      {!data.rules.length && <span style={{ fontSize: 13, color: 'var(--muted)' }}>Aucune règle</span>}
    </Card>
  )
}

// ---------- Données ----------
function DataCard() {
  const filePath = useStore((s) => s.filePath)
  const api = window.finance
  const [files, setFiles] = useState<string[]>([])
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [msg, setMsg] = useState('')
  const refresh = () => { api?.backups().then((b) => setFiles(b.files)) }
  useEffect(refresh, [api])
  const label = (f: string) => {
    const m = /^finance-data_(\d{4})-(\d{2})-(\d{2})(?:_(\d{2})h(\d{2}))?\.json$/.exec(f)
    if (!m) return f
    const day = `${m[1]}-${m[2]}-${m[3]}`
    return `${day === today() ? 'Aujourd’hui' : `${m[3]}/${m[2]}/${m[1]}`}${m[4] ? ` à ${Number(m[4])}:${m[5]}` : ' (à l’ouverture)'}`
  }
  const last = files[0]
  const restore = async (f: string) => {
    if (!window.confirm(`Restaurer la sauvegarde « ${label(f)} » ?\n\nLes données actuelles seront remplacées ; une sauvegarde en est faite avant.`)) return
    await api?.backupNow()
    const ok = await api?.restore(f)
    refresh()
    setMsg(ok ? `Sauvegarde restaurée : ${label(f)}` : 'Restauration impossible')
  }
  return (
    <Card title="Données">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>Fichier de données</span>
          <strong className="ell" title={filePath ?? ''} style={{ fontSize: 14 }}>{filePath ?? 'Données de démonstration (hors appli de bureau)'}</strong>
        </span>
        <button type="button" className="pill soft" disabled={!filePath || !api} onClick={() => filePath && api?.openPath(filePath.replace(/[\\/][^\\/]+$/, ''))}>Ouvrir l’emplacement</button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>Dernière sauvegarde<Info text="Une copie par jour à l’ouverture, dans le dossier backups à côté du fichier. Les sauvegardes ne sont jamais supprimées." /></span>
          <strong className="ell" style={{ fontSize: 14 }}>{last ? label(last) : 'Aucune'}{files.length > 1 ? ` · ${files.length} sauvegardes` : ''}</strong>
        </span>
        <button type="button" className="pill soft" disabled={!api} onClick={async () => { const n = await api?.backupNow(); refresh(); if (n) setMsg(`Sauvegarde faite : ${label(n)}`) }}>Sauvegarder maintenant</button>
        <button type="button" className="pill soft" disabled={!files.length} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 6 }) }}>Restaurer…</button>
      </div>
      {msg && <span role="status" style={{ fontSize: 13, color: 'var(--accent-soft)', background: 'var(--accent-bg)', borderRadius: 10, padding: '8px 12px' }}>{msg}</span>}
      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={files.slice(0, 30).map((f) => ({ label: label(f), onClick: () => restore(f) }))} />}
    </Card>
  )
}

// ---------- Micro-entreprise ----------
function BusinessCard({ data, set }: { data: Data; set: (p: Partial<Settings>) => void }) {
  const u = data.settings.urssaf
  const rate = current(u.rates), period = current(u.periodicity)
  const setRate = (p: Partial<typeof rate>) => set({ urssaf: { ...u, rates: u.rates.map((r) => (r === rate ? { ...r, ...p } : r)) } })
  return (
    <Card title="Micro-entreprise" info={`Taux en vigueur depuis le ${rate.from.slice(8)}/${rate.from.slice(5, 7)}/${rate.from.slice(0, 4)}. Un paiement déjà enregistré garde son propre taux.`}>
      <Line label="Cotisations sociales (BIC)"><NumField value={rate.bic * 100} unit="%" max={100} onChange={(n) => setRate({ bic: Math.round(n * 10) / 1000 })} /></Line>
      <Line label="Versement libératoire"><NumField value={rate.vl * 100} unit="%" max={100} onChange={(n) => setRate({ vl: Math.round(n * 10) / 1000 })} /></Line>
      <Line label="Déclaration">
        <span className="seg" role="radiogroup" aria-label="Périodicité">
          {(['quarter', 'month'] as const).map((p) => <button key={p} type="button" role="radio" aria-checked={period.period === p} className={period.period === p ? 'on' : ''}
            onClick={() => set({ urssaf: { ...u, periodicity: u.periodicity.map((x) => (x === period ? { ...x, period: p } : x)) } })}>{p === 'quarter' ? 'Trimestrielle' : 'Mensuelle'}</button>)}
        </span>
      </Line>
      <div style={{ display: 'flex', alignItems: 'center', borderTop: '1px solid var(--line-2)', paddingTop: 12, marginTop: 4, fontSize: 15, fontWeight: 800 }}>
        <span className="grow">Total prélevé sur le chiffre d’affaires</span><span>{pct(rate.bic + rate.vl)} %</span>
      </div>
    </Card>
  )
}

// ---------- Investissement ----------
function InvestCard({ data, set }: { data: Data; set: (p: Partial<Settings>) => void }) {
  const update = useStore((s) => s.update)
  const t = data.settings.tax, sc = data.settings.simulation.scenarios
  const setTax = (p: Partial<typeof t>) => set({ tax: { ...t, ...p } })
  const rate = (n: number) => Math.round(n * 10) / 1000
  const scen = [['prudent', '#A9C9EC'], ['median', '#6FA3D9'], ['optimistic', '#5FC4B8']] as const
  const assets = data.assets.filter((a) => a.kind !== 'fixed_rate' || a.monthlyTargetCents !== undefined)
  return (
    <Card title="Investissement">
      <Line label="Impôts, PEA de moins de 5 ans" info="Prélèvements sociaux + impôt sur le revenu (12,8 %), sur les gains seulement.">
        <NumField value={(t.peaSocialRate + t.pfuIncomeRate) * 100} unit="%" max={100} onChange={(n) => setTax({ pfuIncomeRate: Math.max(0, rate(n) - t.peaSocialRate) })} />
      </Line>
      <Line label="Impôts, PEA de plus de 5 ans" info="Prélèvements sociaux seuls, sur les gains.">
        <NumField value={t.peaSocialRate * 100} unit="%" max={100} onChange={(n) => setTax({ peaSocialRate: rate(n), pfuIncomeRate: Math.max(0, rate((t.peaSocialRate + t.pfuIncomeRate) * 100) - rate(n)) })} />
      </Line>
      <Line label="Déduire les impôts sur les gains du capital théorique"><Toggle on={t.deductFromTheoretical} onChange={(v) => setTax({ deductFromTheoretical: v })} /></Line>
      <div style={{ borderTop: '1px solid var(--line-2)', marginTop: 4, paddingTop: 4 }}>
        <Line label="Scénarios" info="Rendements annuels des scénarios prudent, médian et optimiste de la simulation : des hypothèses, pas des prévisions.">
          {scen.map(([k, c]) => (
            <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: c }} />
              <NumField value={sc[k] * 100} unit="%" width={56} min={-50} max={50} onChange={(n) => set({ simulation: { scenarios: { ...sc, [k]: rate(n) } } })} />
            </span>
          ))}
        </Line>
      </div>
      {assets.map((a) => (
        <Line key={a.id} label={`Versement visé · ${a.name}`}>
          <NumField value={(a.monthlyTargetCents ?? 0) / 100} unit="€ / mois" digits={2} width={80}
            onChange={(n) => update((d) => ({ ...d, assets: d.assets.map((x) => (x.id === a.id ? { ...x, monthlyTargetCents: Math.round(n * 100) } : x)) }))} />
        </Line>
      ))}
    </Card>
  )
}

// ---------- Indices ----------
function IndicesCard({ data, set }: { data: Data; set: (p: Partial<Settings>) => void }) {
  const update = useStore((s) => s.update)
  const list = data.settings.indices
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [name, setName] = useState(''), [ticker, setTicker] = useState('')
  const patch = (id: string, p: Partial<(typeof list)[number]>) => set({ indices: list.map((x) => (x.id === id ? { ...x, ...p } : x)) })
  const refresh = async () => {
    setBusy(true); setMsg('')
    const { apply, errors } = await fetchQuotes(data, today(), true)
    update(apply)
    setBusy(false)
    setMsg(errors.length ? `Échec pour ${errors.length} source${errors.length > 1 ? 's' : ''} : la dernière valeur connue est gardée.` : 'Cours et indices à jour.')
  }
  const add = () => {
    if (!name.trim() || !ticker.trim()) return
    set({ indices: [...list, { id: uid(), name: name.trim(), ticker: ticker.trim().toUpperCase() }] })
    setName(''); setTicker('')
  }
  return (
    <Card title="Indices" info="Rendement annuel moyen sur 10 ans (ou depuis le début des données), dividendes réinvestis quand la source le permet. Sert à la Tendance de la simulation."
      action={<button type="button" className="pill soft" disabled={busy || !window.finance} onClick={refresh} style={{ height: 34 }}>{busy ? 'Actualisation…' : 'Actualiser'}</button>}>
      {list.map((x) => {
        const usedBy = data.assets.filter((a) => a.indexId === x.id).length
        return (
          <div key={x.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px 130px 28px', alignItems: 'center', gap: 10, minHeight: 38, fontSize: 14 }}>
            <strong className="ell" title={x.name}>{x.name}</strong>
            <TextField value={x.ticker ?? ''} width={120} mono placeholder="Code" onChange={(v) => patch(x.id, { ticker: v.toUpperCase() || undefined, cache: undefined })} />
            <span title={x.cache ? `Source Yahoo Finance · ${x.ticker} · données ${x.cache.from} → ${x.cache.to}, mises à jour le ${x.cache.fetchedAt.slice(8, 10)}/${x.cache.fetchedAt.slice(5, 7)}` : 'Pas encore de données'}
              style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 800, color: x.cache ? undefined : 'var(--muted)' }}>
              {x.cache ? `${pct(x.cache.annualReturn)} % / an` : '—'}
              {x.cache && <span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>{x.cache.from.slice(0, 4)} → {x.cache.to.slice(0, 4)}</span>}
            </span>
            <button type="button" aria-label={`Retirer ${x.name}`} disabled={usedBy > 0} title={usedBy ? 'Suivi par un titre : ne peut pas être retiré' : 'Retirer'}
              onClick={() => set({ indices: list.filter((y) => y.id !== x.id) })} style={{ border: 0, background: 'none', color: usedBy ? 'var(--faint)' : 'var(--muted)', width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={14} /></button>
          </div>
        )
      })}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <input className="qin" style={{ height: 34, flex: 1 }} placeholder="+ Indice (nom)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
        <input className="qin" style={{ height: 34, width: 120, fontFamily: 'ui-monospace, Consolas, monospace' }} placeholder="Code" value={ticker} onChange={(e) => setTicker(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
        <button type="button" className="pill soft" disabled={!name.trim() || !ticker.trim()} onClick={add} style={{ height: 34 }}><Plus size={15} />Ajouter</button>
      </div>
      {msg && <span role="status" style={{ fontSize: 13, color: 'var(--muted)' }}>{msg}</span>}
    </Card>
  )
}
