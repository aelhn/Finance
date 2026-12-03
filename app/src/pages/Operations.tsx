// Écran Opérations (maquette Main, version D validée ; ECRANS.md, section 2).
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, Search } from 'lucide-react'
import { useStore } from '../data/store'
import { addRecurrings, balancesAfter, confirmOps, deleteOps, duplicateMonth, fold, monthRows, type Row } from '../data/edit'
import { formatCents, signedCents } from '../data/money'
import { monthStats, myAmount, budgetMonth } from '../data/ops'
import type { Account, Data, Operation } from '../data/schema'
import { currentMonth, useNav } from '../nav'
import { ContextMenu, CountUp, Info, MonthPicker, Select, monthLabel, shiftMonth, useStored, type MenuItem } from '../ui'
import OperationDialog, { type DialogMode } from './OperationDialog'
import ImportDialog from './ImportDialog'

type Kind = 'all' | 'expense' | 'income' | 'transfer'
type SortKey = 'date' | 'amount' | 'label' | 'category' | 'account' | 'balance'
const UNCATEGORIZED = '#5B6370' // « À catégoriser » : gris foncé, distinct de toutes les couleurs de catégorie
const VOLETS = { perso: { label: 'Perso', color: 'transparent' }, business: { label: 'Entreprise', color: 'var(--violet)' }, invest: { label: 'Investissement', color: 'var(--teal)' } }

export const accountShort = (a?: Account) => {
  if (!a) return ''
  const name = a.name.replace(/^Compte\s+/i, '')
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}${a.mask ? ` ···${a.mask}` : ''}`
}
const shortDay = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

export default function Operations() {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const { month, setMonth, focusOp, clearFocus } = useNav()
  const [q, setQ] = useState('')
  const [kind, setKind] = useStored<Kind>('ops-kind', 'all')
  const [account, setAccount] = useStored('ops-account', '')
  const [volet, setVolet] = useStored('ops-volet', '')
  const [cat, setCat] = useStored('ops-cat', '')
  const [sort, setSort] = useStored<{ key: SortKey; desc: boolean }>('ops-sort', { key: 'date', desc: true })
  const [sel, setSel] = useState<string[]>([])
  const anchor = useRef<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [dialog, setDialog] = useState<DialogMode | null>(() => new URLSearchParams(location.search).get('dialog') === 'new' ? { mode: 'new' } : null) // ?dialog=new : captures
  const [hover, setHover] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  // Squelette à chaque changement de mois, puis lignes qui arrivent en douceur (cahier 2 bis).
  const [shown, setShown] = useState('')
  useEffect(() => { const t = setTimeout(() => setShown(month), 220); return () => clearTimeout(t) }, [month])
  const loading = shown !== month

  // Mois vide, en cours ou à venir : récurrents ajoutés « à confirmer » (réglage), une fois par mois et par session.
  const filled = useRef(new Set<string>())
  useEffect(() => {
    if (!data.settings.entry.recurringOnNewMonth || month < currentMonth() || filled.current.has(month)) return
    filled.current.add(month)
    if (!data.operations.some((o) => budgetMonth(o, data) === month)) update((d) => addRecurrings(d, month))
  }, [month, data, update])

  // Ctrl+N : nouvelle opération.
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); setDialog({ mode: 'new' }) } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  const accounts = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts])
  const cats = useMemo(() => new Map(data.settings.categories.map((c) => [c.id, c])), [data.settings.categories])
  const after = useMemo(() => balancesAfter(data), [data])
  const all = useMemo(() => monthRows(data, month), [data, month])
  const stats = useMemo(() => monthStats(data, month), [data, month])
  const prev = useMemo(() => monthStats(data, shiftMonth(month, -1)), [data, month])
  const planned = all.filter((r) => r.op.status === 'planned').sort((a, b) => a.op.date.localeCompare(b.op.date))
  const plannedCents = planned.reduce((t, r) => t + (r.to ? 0 : r.op.amountCents), 0)

  const catLabel = (r: Row) => (r.to ? 'Virement' : cats.get(r.op.categoryId ?? '')?.name ?? 'À catégoriser')
  const accLabel = (r: Row) => (r.to ? `${accountShort(accounts.get(r.op.accountId)).replace(/ ···\d+$/, '')} → ${accountShort(accounts.get(r.to.accountId)).replace(/ ···\d+$/, '')}` : accountShort(accounts.get(r.op.accountId)))
  const rows = useMemo(() => {
    const t = fold(q.trim())
    const list = all.filter((r) => {
      const k = r.to ? 'transfer' : r.op.kind
      if (kind !== 'all' && k !== kind) return false
      if (account && r.op.accountId !== account && r.to?.accountId !== account) return false
      if (volet && r.op.volet !== volet) return false
      if (cat && (r.to || r.op.categoryId !== cat)) return false
      return !t || fold(`${r.op.label} ${r.op.note ?? ''} ${catLabel(r)} ${formatCents(r.op.amountCents)}`).includes(t)
    })
    const val = (r: Row): string | number => {
      switch (sort.key) {
        case 'amount': return r.to ? Math.abs(r.op.amountCents) : r.op.amountCents
        case 'label': return fold(r.op.label)
        case 'category': return fold(catLabel(r))
        case 'account': return fold(accLabel(r))
        case 'balance': return after.get((r.here ?? r.op).id) ?? -Infinity
        default: return r.op.date
      }
    }
    const index = new Map(data.operations.map((o, i) => [o.id, i]))
    return list.sort((a, b) => {
      const x = val(a), y = val(b)
      const c = x < y ? -1 : x > y ? 1 : (index.get(a.op.id)! - index.get(b.op.id)!)
      return sort.desc ? -c : c
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- catLabel / accLabel ne dépendent que de cats et accounts
  }, [all, q, kind, account, volet, cat, sort, after, cats, accounts, data.operations])

  const changeMonth = (m: string) => { setSel([]); setMonth(m) }
  const pick = (e: React.MouseEvent, id: string) => {
    if (e.shiftKey && anchor.current) {
      const ids = rows.map((r) => r.op.id), a = ids.indexOf(anchor.current), b = ids.indexOf(id)
      if (a >= 0 && b >= 0) { setSel(ids.slice(Math.min(a, b), Math.max(a, b) + 1)); return }
    }
    anchor.current = id
    setSel([id])
  }
  const confirm = (ids: string[]) => update((d) => confirmOps(d, ids))

  const sharedAccounts = data.accounts.filter((a) => a.type === 'shared' && !a.archived)
  const pct = data.settings.entry.defaultSharePct
  const menuItems = (): MenuItem[] => {
    const one = sel.length === 1 ? sel[0] : null
    const expenses = sel.map((id) => data.operations.find((o) => o.id === id)).filter((o): o is Operation => !!o && o.kind === 'expense' && accounts.get(o.accountId)?.type !== 'shared')
    return [
      ...(one ? [
        { label: 'Détails et modification…', onClick: () => setDialog({ mode: 'edit', id: one }) },
        { label: 'Dupliquer', onClick: () => setDialog({ mode: 'duplicate', id: one }) },
        { label: 'Ajouter une note', onClick: () => setDialog({ mode: 'edit', id: one, focus: 'note' }) },
      ] : []),
      ...(expenses.length ? sharedAccounts.map((s) => ({
        label: `Partager sur ${s.name} (${pct} %)`,
        onClick: () => update((d) => ({ ...d, operations: d.operations.map((o) => expenses.some((e) => e.id === o.id) ? { ...o, shareAccountId: s.id, shareCents: Math.round(Math.abs(o.amountCents) * pct / 100) } : o) })),
      })) : []),
      ...(one && expenses.length ? [{ label: 'Rattacher à une dette…', onClick: () => setDialog({ mode: 'edit', id: one, focus: 'debt' as const }) }] : []),
      ...(sel.some((id) => data.operations.find((o) => o.id === id)?.status === 'planned') ? [{ label: 'Confirmer', onClick: () => confirm(sel) }] : []),
      'sep',
      {
        label: sel.length > 1 ? `Supprimer les ${sel.length} lignes` : 'Supprimer', danger: true,
        onClick: () => { if (window.confirm(sel.length > 1 ? `Supprimer les ${sel.length} opérations ? Un virement part avec son autre côté.` : 'Supprimer cette opération ?')) { update((d) => deleteOps(d, sel)); setSel([]) } },
      },
    ]
  }

  // Dates fusionnées en tri par date : la date n'apparaît qu'une fois par jour.
  const byDate = sort.key === 'date'
  const spans = rows.map((r, i) => {
    if (!byDate) return 1
    if (i > 0 && rows[i - 1].op.date === r.op.date) return 0
    let n = 1
    while (rows[i + n]?.op.date === r.op.date) n++
    return n
  })

  const heads: { key: SortKey; label: string; align: string; cls: string }[] = [
    { key: 'date', label: 'Date', align: 'center', cls: 'fit' }, { key: 'amount', label: 'Montant', align: 'right', cls: 'fit' },
    { key: 'label', label: 'Libellé', align: 'left', cls: 'grow' }, { key: 'category', label: 'Catégorie', align: 'center', cls: 'fit' },
    { key: 'account', label: 'Compte', align: 'center', cls: 'fit' }, { key: 'balance', label: 'Solde après', align: 'right', cls: 'fit' },
  ]
  const filtered = !!(kind !== 'all' || account || volet || cat || q)
  const cards = [
    { label: 'Revenus', value: signedCents(stats.incomeCents), color: 'var(--green)' },
    { label: 'Dépenses', value: signedCents(-stats.expenseCents) },
    { label: 'Épargne du mois', value: signedCents(stats.savingCents), hl: true, tip: 'Revenus − dépenses du mois ; les virements (livret, PEA, PayPal) n’y entrent jamais.' },
    { label: 'À confirmer', value: signedCents(plannedCents), tip: 'Lignes prévues (récurrents, mois dupliqué) pas encore passées sur le compte.' },
  ]

  return (
    <>
      <div className="head">
        <h1>Opérations</h1>
        <MonthPicker month={month} onChange={changeMonth} />
        <span className="grow" />
        <label className="search"><Search size={18} aria-hidden="true" /><input aria-label="Rechercher" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button type="button" className="pill" onClick={() => setImporting(true)}>Importer un relevé</button>
        <button type="button" className="pill ac" onClick={() => setDialog({ mode: 'new' })}>Nouvelle opération</button>
      </div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}{c.tip && <Info text={c.tip} />}</div>
            {loading ? <div className="sk" style={{ height: 30, width: '60%' }} /> : <strong style={{ color: c.color }}><CountUp text={c.value} /></strong>}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 20, flex: 1, minHeight: 0 }}>
        <section className="panel" style={{ flex: '0 0 400px', padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          <strong style={{ fontSize: 16, padding: '0 6px' }}>Dépenses par catégorie</strong>
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly' }}>
            <Donut data={data} stats={stats} prev={prev} hover={hover} setHover={setHover} filter={cat} setFilter={(c) => setCat(cat === c ? '' : c)} animate={!loading} key={shown} />
            {!!planned.length && (
              <>
                <div style={{ height: 1, background: 'var(--card-3)', margin: '0 6px' }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
                    <strong style={{ fontSize: 16 }}>À venir ce mois-ci</strong>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{plural(planned.length, 'prélèvement', 'prélèvements')} · {signedCents(plannedCents)}</span>
                  </div>
                  <div className="scroll" style={{ maxHeight: 168, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {planned.map((r) => (
                      <div key={r.op.id} className="up">
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textAlign: 'center' }}>{shortDay(r.op.date)}</span>
                        <span className="ell" title={r.op.label} style={{ fontWeight: 700 }}>{r.op.label}</span>
                        <strong>{r.to ? formatCents(-r.op.amountCents) : signedCents(r.op.amountCents)}</strong>
                        <button type="button" className="pt" onClick={() => confirm([r.op.id])}>Confirmer</button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        <section style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="seg">
              {(['all', 'expense', 'income', 'transfer'] as Kind[]).map((k) => (
                <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{{ all: 'Tout', expense: 'Dépenses', income: 'Revenus', transfer: 'Virements' }[k]}</button>
              ))}
            </div>
            <Select ariaLabel="Compte" className={account ? 'selw on' : 'selw'} value={account} onChange={setAccount}
              options={[{ value: '', label: 'Tous les comptes' }, ...data.accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: accountShort(a) }))]} />
            <Select ariaLabel="Volet" className={volet ? 'selw on' : 'selw'} value={volet} onChange={setVolet}
              options={[{ value: '', label: 'Tous les volets' }, ...Object.entries(VOLETS).map(([v, x]) => ({ value: v, label: x.label }))]} />
            <Select ariaLabel="Catégorie" className={cat ? 'selw on' : 'selw'} value={cat} onChange={setCat}
              options={[{ value: '', label: 'Toutes les catégories' }, ...data.settings.categories.filter((c) => !c.archived).map((c) => ({ value: c.id, label: c.name }))]} />
            <button type="button" className="link" onClick={() => { setKind('all'); setAccount(''); setVolet(''); setCat(''); setQ('') }}>Réinitialiser</button>
          </div>

          <div className="panel" style={{ padding: '10px 14px 0', display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
            <div className="scroll">
              <table className="t">
                <thead><tr>
                  {heads.map((h) => (
                    <th key={h.key} className={h.cls} style={{ textAlign: h.align as 'left' }} onClick={() => setSort({ key: h.key, desc: sort.key === h.key ? !sort.desc : h.key === 'date' })}>
                      {h.label}<span style={{ display: 'inline-block', width: 14, color: 'var(--accent)' }}>{sort.key === h.key ? (sort.desc ? '↓' : '↑') : ''}</span>
                    </th>
                  ))}
                  <th className="fit" />
                </tr></thead>
                {!loading && (
                  <tbody key={shown}>
                    {rows.map((r, i) => (
                      <OpRow key={r.op.id} r={r} data={data} span={spans[i]} merged={byDate} delay={Math.min(i, 12) * 0.025}
                        selected={sel.includes(r.op.id)} incoming={!!account && r.to?.accountId === account} balance={after.get((r.here ?? r.op).id)} cat={cats.get(r.op.categoryId ?? '')} catText={catLabel(r)} accText={accLabel(r)}
                        onPick={(e) => pick(e, r.op.id)} onOpen={() => setDialog({ mode: 'edit', id: r.op.id })} onConfirm={() => confirm([r.op.id])}
                        onMenu={(e) => { e.preventDefault(); if (!sel.includes(r.op.id)) { anchor.current = r.op.id; setSel([r.op.id]) } setMenu({ x: e.clientX, y: e.clientY }) }} />
                    ))}
                  </tbody>
                )}
              </table>
              {loading && <Skeleton />}
              {!loading && !all.length && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '64px 0' }}>
                  <strong style={{ fontSize: 18 }}>{monthLabel(month)} n’a encore aucune opération</strong>
                  <div style={{ display: 'flex', gap: 12 }}>
                    <button type="button" className="pill ac" onClick={() => update((d) => addRecurrings(d, month))}>Récupérer les paiements récurrents</button>
                    <button type="button" className="pill soft" onClick={() => update((d) => duplicateMonth(d, shiftMonth(month, -1), month))}>Dupliquer le mois précédent</button>
                  </div>
                </div>
              )}
              {!loading && !!all.length && !rows.length && <div style={{ textAlign: 'center', color: 'var(--muted)', padding: 40, fontSize: 14 }}>Aucune opération{filtered ? ' pour ces filtres' : ''}</div>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 10px', borderTop: '1px solid var(--line)', fontSize: 13, color: 'var(--muted)' }}>
              <span><strong style={{ color: 'var(--ink)' }}>{rows.length}</strong> {rows.length > 1 ? 'opérations' : 'opération'}{sel.length > 1 ? ` · ${sel.length} sélectionnées` : ''}</span>
              <span className="grow" />
              {(['business', 'invest'] as const).map((v) => (
                <span key={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 4, height: 14, borderRadius: 2, background: VOLETS[v].color }} />{VOLETS[v].label}</span>
              ))}
            </div>
          </div>
        </section>
      </div>
      {menu && sel.length > 0 && <ContextMenu x={menu.x} y={menu.y} items={menuItems()} onClose={() => setMenu(null)} />}
      {dialog && <OperationDialog mode={dialog} month={month} onClose={() => setDialog(null)} />}
      {focusOp && !dialog && <OperationDialog mode={{ mode: 'edit', id: focusOp.id, complete: focusOp.complete }} month={month} onClose={clearFocus} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  )
}

function OpRow({ r, data, span, merged, delay, selected, incoming, balance, cat, catText, accText, onPick, onOpen, onMenu, onConfirm }: {
  r: Row; data: Data; span: number; merged: boolean; delay: number; selected: boolean; incoming: boolean; balance?: number
  cat?: { color: string }; catText: string; accText: string
  onPick: (e: React.MouseEvent) => void; onOpen: () => void; onMenu: (e: React.MouseEvent) => void; onConfirm: () => void
}) {
  const { op } = r
  const planned = op.status === 'planned'
  const transfer = !!r.to
  // Virement : − côté compte qui paie ; + seulement quand on regarde le compte qui reçoit.
  const amount = signedCents(transfer && incoming ? -op.amountCents : op.amountCents)
  const amountColor = planned ? undefined : op.amountCents > 0 && !transfer ? 'var(--green)' : transfer ? 'var(--ink-2)' : undefined
  const badges: string[] = []
  if (op.recurringId) badges.push('Récurrent')
  if (op.shareCents) badges.push(`Partagée · ma part ${formatCents(-myAmount(op))}`)
  const debt = op.debtId ? data.debts.find((x) => x.id === op.debtId) : undefined
  if (debt?.installments) {
    const paid = data.operations.filter((o) => o.debtId === debt.id).sort((a, b) => a.date.localeCompare(b.date))
    badges.push(`Dette ${paid.findIndex((o) => o.id === op.id) + 1}/${debt.installments}`)
  }
  const sale = op.saleId ? data.sales.find((s) => s.id === op.saleId) : undefined
  if (sale?.declared === 'yes') badges.push('Déclarée')
  if (op.tradeId) badges.push('Achat lié')
  const color = transfer ? '#939CA8' : cat?.color ?? UNCATEGORIZED
  const icon = transfer ? <ArrowLeftRight size={15} /> : op.amountCents < 0 ? '−' : '+'
  const cls = [planned && 'planned', selected && 'sel', span > 0 && merged && 'gs', 'in'].filter(Boolean).join(' ')
  return (
    <tr className={cls} style={{ animationDelay: `${delay}s` }} onClick={onPick} onDoubleClick={onOpen} onContextMenu={onMenu}>
      {merged ? span > 0 && (
        <td className="fit" rowSpan={span} style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 13, fontWeight: 700, background: 'transparent', borderRadius: 0 }}>{shortDay(op.date)}</td>
      ) : <td className="fit" style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 13, fontWeight: 700 }}>{shortDay(op.date)}</td>}
      <td className="fit" style={{ fontWeight: 800, color: amountColor, borderRadius: 0, paddingLeft: 6 }} title={op.volet !== 'perso' ? VOLETS[op.volet].label : undefined}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 4, height: 26, borderRadius: 2, flex: '0 0 auto', background: VOLETS[op.volet].color }} />
          <span style={{ flex: 1, textAlign: 'right' }}>{amount}</span>
        </div>
      </td>
      <td className="grow">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div style={{ width: 30, height: 30, flex: '0 0 30px', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 800,
            background: !transfer && op.amountCents > 0 ? 'rgba(127,203,154,.14)' : 'var(--card-2)', color: !transfer && op.amountCents > 0 ? 'var(--green)' : 'var(--ink-2)' }}>{icon}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span className="ell" title={op.label} style={{ fontWeight: 700 }}>{op.label}</span>
              {badges.map((b) => <span key={b} className="chip">{b}</span>)}
            </div>
            {op.note && <span className="ell" title={op.note} style={{ fontSize: 12, color: 'var(--muted)' }}>{op.note}</span>}
          </div>
        </div>
      </td>
      <td className="fit" style={{ textAlign: 'center' }}><span className="tag" style={{ background: `${color}26`, color }}>{catText}</span></td>
      <td className="fit" style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 13 }} title={accText}>{accText}</td>
      <td className="fit" style={{ textAlign: 'right', color: 'var(--muted)', fontWeight: 700 }}>{planned || balance === undefined ? '' : formatCents(balance)}</td>
      <td className="fit" style={{ textAlign: 'center', minWidth: 84 }}>{planned && <button type="button" className="pt" onClick={(e) => { e.stopPropagation(); onConfirm() }}>Confirmer</button>}</td>
    </tr>
  )
}

const Skeleton = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '12px 8px' }} aria-busy="true" aria-label="Chargement">
    {['72%', '48%', '64%', '40%', '58%', '70%', '44%', '62%'].map((w, i) => (
      <div key={i} style={{ display: 'grid', gridTemplateColumns: '60px 100px minmax(0, 1fr) 110px 120px 60px', gap: 14, alignItems: 'center', height: 40 }}>
        <div className="sk" style={{ height: 12 }} /><div className="sk" style={{ height: 30, borderRadius: 9 }} /><div className="sk" style={{ height: 14, width: w }} />
        <div className="sk" style={{ height: 22 }} /><div className="sk" style={{ height: 12 }} /><div className="sk" style={{ height: 14 }} />
      </div>
    ))}
  </div>
)

/** Anneau des dépenses du mois + légende (écart avec le mois précédent). Survol = les autres s'estompent ; clic = filtre. */
function Donut({ data, stats, prev, hover, setHover, filter, setFilter, animate }: {
  data: Data; stats: ReturnType<typeof monthStats>; prev: ReturnType<typeof monthStats>; hover: string | null
  setHover: (c: string | null) => void; filter: string; setFilter: (c: string) => void; animate: boolean
}) {
  const slices = [...stats.byCategory].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([id, cents]) => {
    const c = data.settings.categories.find((x) => x.id === id)
    return { id, cents, name: c?.name ?? 'À catégoriser', color: c?.color ?? UNCATEGORIZED, prev: prev.byCategory.get(id) ?? 0 }
  })
  const total = stats.expenseCents
  const R = 104, C = 2 * Math.PI * R, GAP = slices.length > 1 ? 3 : 0
  const focus = hover ?? (filter || null)
  const center = slices.find((s) => s.id === focus)
  let offset = 0
  return (
    <>
      <div style={{ position: 'relative', width: 250, height: 250, alignSelf: 'center', flex: '0 0 auto' }} onMouseLeave={() => setHover(null)}>
        <svg width="250" height="250" viewBox="0 0 250 250" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="125" cy="125" r={R} fill="none" stroke="var(--card-2)" strokeWidth="42" />
          {animate && slices.map((s) => {
            const len = total ? (s.cents / total) * C : 0
            const el = (
              <circle key={s.id} className="slice" cx="125" cy="125" r={R} fill="none" stroke={s.color} strokeWidth="42"
                strokeDasharray={`${Math.max(0, len - GAP)} ${C}`} strokeDashoffset={-offset}
                style={{ opacity: focus && focus !== s.id ? 0.25 : 1, transition: 'opacity .15s', cursor: 'pointer' }}
                onMouseEnter={() => setHover(s.id)} onClick={() => setFilter(s.id)} />
            )
            offset += len
            return el
          })}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', gap: 1 }}>
          <span className="ell" style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', maxWidth: 130, textAlign: 'center' }}>{center?.name ?? 'Total dépensé'}</span>
          <strong style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>{formatCents(center?.cents ?? total)}</strong>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>{center ? `${Math.round((center.cents / total) * 100)} %` : plural(slices.length, 'catégorie', 'catégories')}</span>
        </div>
      </div>
      {!!slices.length && (
        <div className="scroll" style={{ flex: '0 0 auto', maxHeight: 210, display: 'flex', flexDirection: 'column', gap: 1 }} onMouseLeave={() => setHover(null)}>
          {slices.map((s) => {
            const delta = s.prev ? Math.round(((s.cents - s.prev) / s.prev) * 100) : null
            return (
              <button key={s.id} type="button" className={filter === s.id ? 'lg on' : 'lg'} style={{ opacity: focus && focus !== s.id ? 0.35 : 1 }}
                onMouseEnter={() => setHover(s.id)} onClick={() => setFilter(s.id)}>
                <span style={{ width: 12, height: 12, borderRadius: 4, background: s.color }} />
                <span className="ell" style={{ color: 'var(--ink-2)', fontWeight: 600 }}>{s.name}</span>
                <strong style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{formatCents(s.cents)}</strong>
                <span style={{ textAlign: 'right', color: 'var(--muted)', fontWeight: 700 }}>{Math.round((s.cents / total) * 100)} %</span>
                <span style={{ width: 1, height: 16, background: 'var(--line-2)' }} />
                <span title={s.prev ? `Mois précédent : ${formatCents(s.prev)}` : 'Rien le mois précédent'} style={{ textAlign: 'right', fontSize: 12, fontWeight: 800, color: delta === null || delta === 0 ? 'var(--muted)' : delta < 0 ? 'var(--green)' : 'var(--orange)' }}>
                  {delta === null ? 'nouveau' : delta === 0 ? '=' : `${delta < 0 ? '↓' : '↑'} ${Math.abs(delta)} %`}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
