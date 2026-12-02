// Écran Comptes (maquette Comptes, ECRANS.md 9) : une carte par compte avec sa courbe depuis le début de l'historique
// (zoom commun), réorganisation par glisser-déposer, clic droit (renommer, ajuster le solde, archiver), import facultatif.
// Les comptes Tricount et prêts vivent dans Dettes et créances ; PayPal (compte de passage) montre ses derniers mouvements.
import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { balance, balanceSeries, capital, investment } from '../data/capital'
import { formatCents, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import type { Account, Data } from '../data/schema'
import { TimeChart, resetZoom } from '../Chart'
import { ContextMenu, CountUp, Info, MONTH_NAMES } from '../ui'
import { AccountDialog, AdjustDialog } from './AccountDialogs'
import ImportDialog from './ImportDialog'

export const TYPES: Record<Account['type'], { label: string; color: string }> = {
  checking: { label: 'Courant', color: '#A9C9EC' }, card_deferred: { label: 'Débit différé', color: '#C9A0DC' },
  savings: { label: 'Épargne', color: '#7FCB9A' }, investment: { label: 'Placement', color: '#5FC4B8' },
  shares: { label: 'Parts sociales', color: '#E6C36E' }, shared: { label: 'Tricount', color: '#F0A08A' }, debt: { label: 'Dette', color: '#F0A08A' },
}
export const isTransit = (a: Account) => /paypal/i.test(`${a.name} ${a.institution ?? ''}`)
const shown = (a: Account) => !a.archived && a.type !== 'shared' && a.type !== 'debt'
const dm = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`
const GROUP = 'accounts'

export default function Accounts() {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const today = isoDay(new Date())
  const [arrange, setArrange] = useState(false)
  const [dragged, setDragged] = useState<string | null>(null)
  const [zoomed, setZoomed] = useState(false)
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null)
  const [dialog, setDialog] = useState<{ kind: 'add' } | { kind: 'rename' | 'adjust'; id: string } | { kind: 'import' } | null>(null)

  const accounts = data.accounts.filter(shown)
  const cap = useMemo(() => capital(data, today), [data, today])
  const lastImport = data.imports.at(-1)
  const cols = accounts.length <= 6 ? 3 : accounts.length <= 8 ? 4 : 5
  // Axe commun : du début de l'historique à aujourd'hui.
  const start = useMemo(() => [...data.accounts.map((a) => a.openingDate), ...data.operations.map((o) => o.date)].sort()[0] ?? today, [data, today])

  const move = (from: string, to: string) => update((d) => {
    const list = [...d.accounts]
    const a = list.findIndex((x) => x.id === from), b = list.findIndex((x) => x.id === to)
    const [item] = list.splice(a, 1)
    list.splice(b, 0, item)
    return { ...d, accounts: list }
  })
  const archive = (id: string) => {
    const a = data.accounts.find((x) => x.id === id)!
    if (window.confirm(`Archiver « ${a.name} » ? Ses opérations restent ; il n’apparaît plus dans les listes.`)) update((d) => ({ ...d, accounts: d.accounts.map((x) => x.id === id ? { ...x, archived: true } : x) }))
  }

  const cards = [
    { label: 'Disponible', value: formatCents(cap.realCents), hl: true, tip: 'Comptes courants, carte à débit différé (en-cours déduit) et épargne disponible.' },
    { label: 'Placements', value: formatCents(cap.investmentsCents), color: 'var(--teal)', tip: 'Placements au cours du jour, espèces comprises, avant impôts.' },
    { label: 'Parts sociales', value: formatCents(cap.sharesCents), sub: 'non disponible' },
    { label: 'Dernier import', value: lastImport ? dm(lastImport.importedAt.slice(0, 10)) : 'Aucun', sub: lastImport?.file },
  ]

  return (
    <>
      <div className="head">
        <h1>Comptes</h1>
        <span className="grow" />
        {zoomed && <button type="button" className="pill" onClick={() => resetZoom(GROUP)}>Tout afficher</button>}
        {arrange
          ? <button type="button" className="pill ac" onClick={() => setArrange(false)}>Terminer</button>
          : <>
            <button type="button" className="pill" onClick={() => setArrange(true)}>Réorganiser</button>
            <button type="button" className="pill" onClick={() => setDialog({ kind: 'add' })}>Ajouter un compte</button>
            <button type="button" className="pill ac" onClick={() => setDialog({ kind: 'import' })}>Importer un relevé</button>
          </>}
      </div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}{c.tip && <Info text={c.tip} />}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0 }}>
              <strong style={{ color: c.color }}><CountUp text={c.value} /></strong>
              {c.sub && <span className="ell" title={c.sub} style={{ fontSize: 13, color: 'var(--muted)' }}>{c.sub}</span>}
            </div>
          </div>
        ))}
      </div>

      <div data-chart-group={GROUP} style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)', gap: 14 }}>
        {accounts.map((a, i) => (
          <AccountCard key={a.id} a={a} data={data} start={start} today={today} arrange={arrange} odd={i % 2 === 1} dragging={dragged === a.id}
            onDragStart={() => setDragged(a.id)} onDragEnd={() => setDragged(null)} onDrop={() => { if (dragged && dragged !== a.id) move(dragged, a.id) }}
            onZoom={setZoomed} onMenu={(e) => { e.preventDefault(); if (!arrange) setMenu({ x: e.clientX, y: e.clientY, id: a.id }) }} />
        ))}
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
        { label: 'Renommer…', onClick: () => setDialog({ kind: 'rename', id: menu.id }) },
        { label: 'Ajuster le solde…', onClick: () => setDialog({ kind: 'adjust', id: menu.id }) },
        'sep',
        { label: 'Archiver', danger: true, onClick: () => archive(menu.id) },
      ]} />}
      {dialog?.kind === 'add' && <AccountDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'rename' && <AccountDialog id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'adjust' && <AdjustDialog id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'import' && <ImportDialog onClose={() => setDialog(null)} />}
    </>
  )
}

function AccountCard({ a, data, start, today, arrange, odd, dragging, onDragStart, onDragEnd, onDrop, onZoom, onMenu }: {
  a: Account; data: Data; start: string; today: string; arrange: boolean; odd: boolean; dragging: boolean
  onDragStart: () => void; onDragEnd: () => void; onDrop: () => void; onZoom: (z: boolean) => void; onMenu: (e: React.MouseEvent) => void
}) {
  const type = TYPES[a.type]
  const transit = isTransit(a)
  const inv = a.type === 'investment' ? investment(data, a, today) : null
  const value = inv ? inv.valueCents : balance(data, a.id, today)
  const series = useMemo(() => (transit ? [] : balanceSeries(data, a, start, today)), [data, a, start, today, transit])
  const ops = data.operations.filter((o) => o.accountId === a.id && o.status === 'done' && o.date <= today)
  const lastOp = ops.reduce<string | undefined>((m, o) => (!m || o.date > m ? o.date : m), undefined)
  const lastPrice = inv ? data.prices.filter((p) => data.assets.some((x) => x.id === p.assetId && x.accountId === a.id)).map((p) => p.date).sort().at(-1) : undefined
  const sub = a.type === 'card_deferred' ? `en-cours de ${MONTH_NAMES[Number(today.slice(5, 7)) - 1].toLowerCase()}`
    : inv ? `au cours du jour · dont ${formatCents(inv.cashCents)} d’espèces` : a.type === 'shares' ? 'non disponible' : 'disponible'
  const foot = inv ? (lastPrice ? `Cours du ${dm(lastPrice)}` : 'Aucun cours') : a.type === 'shares' ? 'Valeur fixe' : lastOp ? `Dernier mouvement le ${dm(lastOp)}` : 'Aucun mouvement'
  const recent = transit ? [...ops].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6) : []

  return (
    <div className={`panel acc${arrange ? ' jig' : ''}${odd ? ' odd' : ''}`} draggable={arrange} onContextMenu={onMenu}
      onDragStart={onDragStart} onDragEnd={onDragEnd} onDragOver={(e) => arrange && e.preventDefault()} onDrop={onDrop}
      style={{ opacity: dragging ? 0.4 : 1, boxShadow: a.type === 'checking' && !transit ? 'inset 0 0 0 1px var(--accent-ring)' : undefined, background: a.type === 'checking' && !transit ? 'var(--accent-bg)' : undefined }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <strong className="ell grow" style={{ fontSize: 15 }} title={a.name}>{`${a.name}${a.mask ? ` ···${a.mask}` : ''}`}</strong>
        <span className="chip" style={{ background: `${type.color}1F`, color: type.color }}>{type.label}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <strong style={{ fontSize: 22, fontWeight: 800, whiteSpace: 'nowrap', color: value < 0 ? 'var(--orange)' : undefined }}>{value < 0 ? signedCents(value) : formatCents(value)}</strong>
        <span className="grow" />
        <span className="ell" style={{ fontSize: 12, color: 'var(--muted)' }}>{sub}</span>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {transit ? (
          <div className="scroll" style={{ display: 'flex', flexDirection: 'column', gap: 1, justifyContent: 'center' }}>
            {recent.map((o) => (
              <div key={o.id} className="up" style={{ gridTemplateColumns: '46px minmax(0, 1fr) auto' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>{dm(o.date)}</span>
                <span className="ell" title={o.label} style={{ fontWeight: 700 }}>{o.label}</span>
                <strong style={{ color: o.amountCents > 0 && o.kind !== 'transfer' ? 'var(--green)' : undefined, whiteSpace: 'nowrap' }}>{signedCents(o.amountCents)}</strong>
              </div>
            ))}
            {!recent.length && <span style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center' }}>Aucun mouvement</span>}
          </div>
        ) : <TimeChart series={series} color={type.color} group={GROUP} onZoom={onZoom} alwaysDaily={a.type === 'card_deferred'} />}
      </div>
      <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10, fontSize: 12, color: 'var(--muted)' }}>{foot}</div>
    </div>
  )
}
