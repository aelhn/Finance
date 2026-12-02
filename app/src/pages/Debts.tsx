// Écran Dettes et créances (maquettes Dettes, DettesNFois, DettesPret ; ECRANS.md 8) : Tricount, paiements en plusieurs
// fois et prêts, groupés à gauche ; détail à droite. Actions fréquentes en boutons, le reste au clic droit.
import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { debtItems, movements, nextInstallment, schedule, type Item, type Row } from '../data/debts'
import { formatCents, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import { ContextMenu, CountUp, Info, type MenuItem } from '../ui'
import { AccountDialog } from './AccountDialogs'
import ImportDialog from './ImportDialog'
import OperationDialog from './OperationDialog'
import { DebtDialog, PayDialog, RepayDialog, SettleDialog } from './DebtDialogs'

type Filter = 'current' | 'owed' | 'owe' | 'settled'
const GROUPS: { kind: Item['kind']; label: string }[] = [{ kind: 'tricount', label: 'Tricount' }, { kind: 'installments', label: 'Paiements en plusieurs fois' }, { kind: 'loan', label: 'Prêts' }]
const STATUS: Record<Row['status'], [string, string]> = {
  open: ['Ouvert', 'var(--ink-2)'], settled: ['Soldé', 'var(--faint)'], refund: ['Remboursement', 'var(--accent-soft)'], paid: ['Payée', 'var(--green)'],
  due: ['À venir', 'var(--ink-2)'], received: ['Reçu', 'var(--accent-soft)'], lent: ['Prêté', 'var(--accent-soft)'], repaid: ['Remboursé', 'var(--green)'],
}
const initials = (s: string) => s.replace(/^(Tricount|Prêt de|Avance à)\s+/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
const short = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(day.slice(0, 4) !== String(new Date().getFullYear()) ? { year: 'numeric' } : {}) })
const isSettled = (i: Item) => i.balanceCents === 0

export default function Debts() {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const today = isoDay(new Date())
  const [filter, setFilter] = useState<Filter>('current')
  const [tab, setTab] = useState<'detail' | 'all'>('detail')
  const [selected, setSelected] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; item: Item } | null>(null)
  type Dialog = { kind: 'new' } | { kind: 'edit' | 'settle' | 'pay' | 'repay' | 'rename'; item: Item } | { kind: 'share'; accountId: string } | { kind: 'import' }
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const items = useMemo(() => debtItems(data, today), [data, today])
  const accountName = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? '?'
  const shown = items.filter((i) => filter === 'settled' ? isSettled(i) : !isSettled(i) && (filter === 'current' || (filter === 'owed' ? i.balanceCents > 0 : i.balanceCents < 0)))
  const current = items.find((i) => i.id === selected) ?? shown[0]
  const owed = items.filter((i) => i.balanceCents > 0).reduce((t, i) => t + i.balanceCents, 0)
  const owe = -items.filter((i) => i.balanceCents < 0).reduce((t, i) => t + i.balanceCents, 0)
  const next = nextInstallment(data, today)
  // Échéancier dans l'ordre ; mouvements d'un Tricount ou d'un prêt du plus récent au plus ancien.
  const rows: Row[] = !current ? [] : current.kind === 'installments' ? schedule(data, current.debt!, accountName) : movements(data, current.account!, accountName).reverse()
  const allDue = data.debts.filter((x) => x.kind === 'installments' && !x.archived)
    .flatMap((debt) => schedule(data, debt, accountName).map((r) => ({ ...r, debt }))).sort((a, b) => a.date.localeCompare(b.date))

  const remove = (i: Item) => {
    if (i.count > 0) { window.alert('Cet élément a des mouvements : archivez-le plutôt.'); return }
    if (!window.confirm(`Supprimer « ${i.label} » ?`)) return
    update((d) => ({ ...d, debts: d.debts.filter((x) => x.id !== i.debt?.id), accounts: d.accounts.filter((a) => a.id !== i.account?.id || i.kind === 'installments') }))
  }
  const archive = (i: Item) => {
    if (!window.confirm(`Archiver « ${i.label} » ? Il disparaît des listes ; ses opérations restent.`)) return
    update((d) => ({
      ...d, debts: d.debts.map((x) => (x.id === i.debt?.id ? { ...x, archived: true } : x)),
      accounts: d.accounts.map((a) => (a.id === i.account?.id ? { ...a, archived: true } : a)),
    }))
  }
  const menuItems = (i: Item): MenuItem[] => [
    { label: 'Modifier…', onClick: () => setDialog(i.kind === 'installments' ? { kind: 'edit', item: i } : { kind: 'rename', item: i }) },
    ...(i.kind !== 'installments' ? [{ label: 'Solder…', onClick: () => setDialog({ kind: 'settle', item: i }) }] : []),
    { label: 'Archiver', onClick: () => archive(i) },
    'sep',
    { label: 'Supprimer', danger: true, onClick: () => remove(i) },
  ]
  const cards = [
    { label: 'On me doit', value: formatCents(owed), color: 'var(--green)', tip: 'Tricount et prêts accordés en ma faveur.' },
    { label: 'Je dois', value: formatCents(owe), color: owe ? 'var(--orange)' : undefined, tip: 'Tricount, prêts reçus et restes des paiements en plusieurs fois.' },
    { label: 'Solde net', value: signedCents(owed - owe), hl: true, tip: 'On me doit − je dois. Compte dans le capital théorique.' },
    { label: 'Prochaine échéance', value: next ? formatCents(next.effectCents) : 'Aucune', tip: next ? `${short(next.date)} · ${next.debt.label} · ${next.label}` : 'Aucun paiement en plusieurs fois en cours.' },
  ]

  return (
    <>
      <div className="head">
        <h1>Dettes et créances</h1>
        <span className="grow" />
        <button type="button" className="pill" onClick={() => setDialog({ kind: 'import' })}>Importer un Tricount</button>
        <button type="button" className="pill ac" onClick={() => setDialog({ kind: 'new' })}>Nouvelle dette ou créance</button>
      </div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}<Info text={c.tip} /></div>
            <strong style={{ color: c.color }}><CountUp text={c.value} /></strong>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 20, flex: 1, minHeight: 0 }}>
        <section className="panel" style={{ flex: '0 0 460px', padding: '18px 14px', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
          <div className="seg" style={{ background: 'var(--card-2)', alignSelf: 'flex-start' }}>
            {([['current', 'En cours'], ['owed', 'On me doit'], ['owe', 'Je dois'], ['settled', 'Soldées']] as const).map(([k, l]) => (
              <button key={k} type="button" className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <div className="scroll" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {GROUPS.map((g) => {
              const list = shown.filter((i) => i.kind === g.kind)
              if (!list.length) return null
              return (
                <div key={g.kind} style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--muted)', padding: '6px 10px' }}>{g.label}</span>
                  {list.map((i) => (
                    <button key={i.id} type="button" className={current?.id === i.id ? 'tier on' : 'tier'} onClick={() => { setSelected(i.id); setTab('detail') }}
                      onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, item: i }) }}>
                      <span className="badge">{i.kind === 'installments' ? `${i.total ?? '?'}×` : initials(i.label)}</span>
                      <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
                        <strong className="ell" title={i.label} style={{ fontSize: 14 }}>{i.label}</strong>
                        <span className="ell" style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {i.kind === 'installments' ? `${i.paid} / ${i.total ?? '?'} échéances payées` : `${i.count} mouvement${i.count > 1 ? 's' : ''}${i.lastDate ? ` · dernier le ${short(i.lastDate)}` : ''}`}
                        </span>
                        {i.kind === 'installments' && i.total && <span className="bar" style={{ minWidth: 0, height: 4 }}><span style={{ width: `${((i.paid ?? 0) / i.total) * 100}%`, background: 'var(--accent)' }} /></span>}
                      </span>
                      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flex: '0 0 auto' }}>
                        <strong style={{ color: i.balanceCents > 0 ? 'var(--green)' : i.balanceCents < 0 ? 'var(--orange)' : 'var(--muted)', whiteSpace: 'nowrap' }}>{i.balanceCents ? signedCents(i.balanceCents) : formatCents(0)}</strong>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>{i.balanceCents > 0 ? 'on me doit' : i.balanceCents < 0 ? 'je dois' : 'soldé'}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )
            })}
            {!shown.length && <span style={{ color: 'var(--muted)', fontSize: 14, textAlign: 'center', padding: 40 }}>Rien ici</span>}
          </div>
        </section>

        <section className="panel" style={{ flex: '1 1 auto', minWidth: 0, padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}>
          <div className="seg" style={{ background: 'var(--card-2)', alignSelf: 'flex-start' }}>
            <button type="button" className={tab === 'detail' ? 'on' : ''} onClick={() => setTab('detail')}>Détail</button>
            <button type="button" className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>Toutes les échéances</button>
          </div>
          {tab === 'detail' && current && (
            <>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <strong className="ell" style={{ fontSize: 24, fontWeight: 800 }}>{current.label}</strong>
                    <span className="chip" style={{ background: 'var(--card-2)', color: 'var(--ink-2)' }}>
                      {current.kind === 'tricount' ? 'Tricount' : current.kind === 'installments' ? `Paiement en ${current.total ?? '?'} fois` : rows.at(-1)?.status === 'lent' ? 'Prêt accordé' : 'Prêt reçu'}
                    </span>
                  </div>
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                    {current.kind === 'installments' ? `${current.debt!.counterparty} · ${current.total ?? '?'} × ${formatCents(current.debt!.installmentCents ?? 0)}`
                      : current.kind === 'loan' ? `${formatCents(current.debt!.totalCents)} le ${short(current.debt!.startDate)}` : `Partage par défaut ${data.settings.entry.defaultSharePct} %`}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <strong style={{ fontSize: 30, fontWeight: 800, color: current.balanceCents > 0 ? 'var(--green)' : current.balanceCents < 0 ? 'var(--orange)' : 'var(--muted)', whiteSpace: 'nowrap' }}>
                    {current.balanceCents ? signedCents(current.balanceCents) : formatCents(0)}
                  </strong>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>{current.balanceCents > 0 ? 'on me doit' : current.balanceCents < 0 ? 'je dois' : 'soldé'}</span>
                </div>
              </div>
              {current.kind === 'installments' && current.total && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span style={{ color: 'var(--ink-2)' }}>{current.paid} échéance{(current.paid ?? 0) > 1 ? 's' : ''} payée{(current.paid ?? 0) > 1 ? 's' : ''} sur {current.total}</span>
                    <strong>Reste {formatCents(-current.balanceCents)}</strong>
                  </div>
                  <span className="bar" style={{ minWidth: 0 }}><span style={{ width: `${((current.paid ?? 0) / current.total) * 100}%`, background: 'var(--accent)' }} /></span>
                </div>
              )}
              <div style={{ display: 'flex', gap: 10 }}>
                {current.kind === 'installments'
                  ? <button type="button" className="pill soft" disabled={current.balanceCents === 0} onClick={() => setDialog({ kind: 'pay', item: current })}>Payer une échéance</button>
                  : <>
                    <button type="button" className="pt" style={{ height: 40, padding: '0 18px', fontSize: 14 }} disabled={current.balanceCents === 0} onClick={() => setDialog({ kind: 'settle', item: current })}>Solder</button>
                    {current.kind === 'tricount'
                      ? <button type="button" className="pill soft" style={{ height: 40 }} onClick={() => setDialog({ kind: 'share', accountId: current.account!.id })}>Ajouter une dépense partagée</button>
                      : <button type="button" className="pill soft" style={{ height: 40 }} onClick={() => setDialog({ kind: 'repay', item: current })}>Ajouter un remboursement</button>}
                  </>}
              </div>
              <Movements rows={rows} />
            </>
          )}
          {tab === 'detail' && !current && <span style={{ color: 'var(--muted)', fontSize: 14 }}>Aucune dette ni créance</span>}
          {tab === 'all' && <Movements rows={allDue.map((r) => ({ ...r, label: `${r.debt.label} · ${r.label}` }))} />}
        </section>
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.item)} onClose={() => setMenu(null)} />}
      {dialog?.kind === 'new' && <DebtDialog onClose={() => setDialog(null)} onCreated={setSelected} />}
      {dialog?.kind === 'edit' && <DebtDialog debt={dialog.item.debt} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'rename' && dialog.item.account && <AccountDialog id={dialog.item.account.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'settle' && <SettleDialog tier={dialog.item.account!} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'pay' && <PayDialog debt={dialog.item.debt!} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'repay' && <RepayDialog item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'share' && <OperationDialog mode={{ mode: 'new', shareAccountId: dialog.accountId }} month={today.slice(0, 7)} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'import' && <ImportDialog onClose={() => setDialog(null)} />}
    </>
  )
}

function Movements({ rows }: { rows: Row[] }) {
  return (
    <div className="scroll">
      <table className="t">
        <thead><tr>
          <th className="fit" style={{ cursor: 'default' }}>Date</th><th className="grow" style={{ textAlign: 'left', cursor: 'default' }}>Libellé</th>
          <th className="fit" style={{ textAlign: 'left', cursor: 'default' }}>Détail</th><th className="fit" style={{ textAlign: 'right', cursor: 'default' }}>Effet sur le solde</th>
          <th className="fit" style={{ cursor: 'default' }}>Statut</th>
        </tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const [label, color] = STATUS[r.status]
            return (
              <tr key={`${r.opId ?? r.date}-${i}`} className={r.status === 'settled' ? 'in planned' : 'in'} style={{ animationDelay: `${Math.min(i, 12) * 0.025}s` }}>
                <td className="fit" style={{ textAlign: 'center', fontSize: 13 }}>{short(r.date)}</td>
                <td className="grow"><span className="ell" title={r.label} style={{ fontWeight: 700, display: 'block' }}>{r.label}</span></td>
                <td className="fit" style={{ color: 'var(--muted)', fontSize: 13 }}>{r.detail}</td>
                <td className="fit" style={{ textAlign: 'right', fontWeight: 800, color: r.status === 'paid' || r.status === 'due' ? undefined : r.effectCents > 0 ? 'var(--green)' : 'var(--orange)' }}>
                  {r.status === 'paid' || r.status === 'due' ? formatCents(r.effectCents) : signedCents(r.effectCents)}
                </td>
                <td className="fit" style={{ textAlign: 'center' }}><span className="chip" style={{ background: 'var(--card-2)', color }}>{label}</span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!rows.length && <div style={{ textAlign: 'center', color: 'var(--muted)', padding: 40, fontSize: 14 }}>Aucun mouvement</div>}
    </div>
  )
}
