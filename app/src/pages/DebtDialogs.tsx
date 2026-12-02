// Fenêtres de l'écran Dettes et créances : nouvelle dette ou créance (ou modification d'un paiement en N fois),
// solder, payer une échéance, ajouter un remboursement de prêt.
import { useState } from 'react'
import { useStore } from '../data/store'
import { balance } from '../data/capital'
import { settle, type Item } from '../data/debts'
import { saveDraft } from '../data/edit'
import { editCents, formatCents, parseAmount, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import { uid, type Account, type Debt } from '../data/schema'
import { Modal, Select } from '../ui'
import { accountShort } from './Operations'

const euro = (value: string, set: (v: string) => void, bad: boolean, autoFocus = false) => (
  <div style={{ position: 'relative' }}>
    <input className={bad ? 'qin bad' : 'qin'} inputMode="decimal" autoFocus={autoFocus} value={value} style={{ textAlign: 'right', fontWeight: 800, paddingRight: 30 }}
      onChange={(e) => { const v = e.target.value.replace(/\s|€/g, ''); if (/^\d*([.,]\d{0,2})?$/.test(v)) set(v) }} />
    <span style={{ position: 'absolute', right: 12, top: 0, height: 42, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800 }}>€</span>
  </div>
)
const dateInput = (value: string, set: (v: string) => void) => (
  <input className="qin" type="date" value={value} onChange={(e) => e.target.value && set(e.target.value)}
    onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* déjà ouvert */ } }} style={{ colorScheme: 'dark', textAlign: 'center', cursor: 'pointer' }} />
)
const Footer = ({ msg, onClose, onSave, label }: { msg: string; onClose: () => void; onSave: () => void; label: string }) => (
  <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
    <span className="grow msg">{msg}</span>
    <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
    <button type="button" className="pill ac" onClick={onSave}>{label}</button>
  </div>
)
function useBank() {
  const data = useStore((s) => s.data)!
  const banks = data.accounts.filter((a) => !a.archived && (a.type === 'checking' || a.type === 'savings' || a.type === 'card_deferred'))
  return { banks, options: banks.map((a) => ({ value: a.id, label: accountShort(a) })), first: banks.find((a) => a.type === 'checking')?.id ?? banks[0]?.id ?? '' }
}

type Kind = 'installments' | 'loan_in' | 'loan_out' | 'tricount'
/** Nouvelle dette ou créance ; avec `debt`, modification d'un paiement en plusieurs fois. */
export function DebtDialog({ debt, onClose, onCreated }: { debt?: Debt; onClose: () => void; onCreated?: (id: string) => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const bank = useBank()
  const [kind, setKind] = useState<Kind>('installments')
  const [label, setLabel] = useState(debt?.label ?? '')
  const [who, setWho] = useState(debt?.counterparty ?? '')
  const [total, setTotal] = useState(debt ? editCents(debt.totalCents) : '')
  const [count, setCount] = useState(String(debt?.installments ?? 4))
  const [date, setDate] = useState(debt?.startDate ?? isoDay(new Date()))
  const [categoryId, setCategoryId] = useState(debt?.categoryId ?? '')
  const [accountId, setAccountId] = useState(bank.first)
  const [tried, setTried] = useState(false)
  const cents = parseAmount(total) ?? 0, n = Number(count)
  const k: Kind = debt ? 'installments' : kind
  const error = k === 'tricount' ? (!label.trim() ? 'Nom obligatoire' : '')
    : k === 'installments' ? (!label.trim() ? 'Libellé obligatoire' : cents <= 0 ? 'Montant obligatoire' : !(n >= 2 && n <= 48) ? 'Entre 2 et 48 échéances' : !categoryId ? 'Catégorie obligatoire' : '')
      : !who.trim() ? 'Nom obligatoire' : cents <= 0 ? 'Montant obligatoire' : !accountId ? 'Compte obligatoire' : ''

  const save = () => {
    setTried(true)
    if (error) return
    if (k === 'installments') {
      const fields = { label: label.trim(), counterparty: who.trim(), totalCents: cents, installments: n, installmentCents: Math.round(cents / n), startDate: date, categoryId }
      if (debt) update((d) => ({ ...d, debts: d.debts.map((x) => (x.id === debt.id ? { ...x, ...fields } : x)) }))
      else { const id = uid(); update((d) => ({ ...d, debts: [...d.debts, { id, kind: 'installments', ...fields, archived: false }] })); onCreated?.(id) }
    } else if (k === 'tricount') {
      update((d) => ({ ...d, accounts: [...d.accounts, { id: uid(), name: label.trim(), type: 'shared', openingBalanceCents: 0, openingDate: date, archived: false }] }))
    } else {
      // Prêt : un compte de tiers + le virement initial (reçu : du tiers vers mon compte ; accordé : de mon compte vers le tiers).
      const account: Account = { id: uid(), name: k === 'loan_in' ? `Prêt de ${who.trim()}` : `Avance à ${who.trim()}`, type: 'debt', openingBalanceCents: 0, openingDate: date, archived: false }
      const id = uid()
      update((d) => {
        const withAccount = { ...d, accounts: [...d.accounts, account], debts: [...d.debts, { id, kind: 'loan' as const, label: account.name, counterparty: who.trim(), accountId: account.id, totalCents: cents, startDate: date, archived: false }] }
        return saveDraft(withAccount, { kind: 'transfer', date, amountCents: cents, label: account.name, accountId: k === 'loan_in' ? account.id : accountId, toAccountId: k === 'loan_in' ? accountId : account.id, volet: 'perso' }).data
      })
      onCreated?.(id)
    }
    onClose()
  }
  const cats = data.settings.categories.filter((c) => c.kind === 'expense' && !c.archived)
  return (
    <Modal label={debt ? 'Modifier le paiement' : 'Nouvelle dette ou créance'} onClose={onClose} onEnter={save}>
      <h2>{debt ? 'Modifier le paiement' : 'Nouvelle dette ou créance'}</h2>
      {!debt && (
        <div className="seg" style={{ background: 'var(--card-2)', alignSelf: 'flex-start' }}>
          {([['installments', 'Paiement en plusieurs fois'], ['loan_in', 'Prêt reçu'], ['loan_out', 'Prêt accordé'], ['tricount', 'Tricount']] as const).map(([v, l]) => (
            <button key={v} type="button" className={kind === v ? 'on' : ''} onClick={() => setKind(v)}>{l}</button>
          ))}
        </div>
      )}
      {k === 'tricount' && <label className="fl">Nom du Tricount<input className={tried && error ? 'qin bad' : 'qin'} autoFocus value={label} onChange={(e) => setLabel(e.target.value)} /></label>}
      {k === 'installments' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 14 }}>
            <label className="fl">Achat<input className="qin" autoFocus value={label} onChange={(e) => setLabel(e.target.value)} /></label>
            <label className="fl">Organisme<input className="qin" value={who} onChange={(e) => setWho(e.target.value)} /></label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '160px 110px minmax(0, 1fr) minmax(0, 1fr)', gap: 14 }}>
            <label className="fl">Montant total{euro(total, setTotal, tried && cents <= 0)}</label>
            <label className="fl">Échéances<input className="qin" inputMode="numeric" value={count} style={{ textAlign: 'center' }} onChange={(e) => /^\d{0,2}$/.test(e.target.value) && setCount(e.target.value)} /></label>
            <label className="fl">1re échéance{dateInput(date, setDate)}</label>
            <div className="fl">Catégorie<Select ariaLabel="Catégorie" className="selw q" value={categoryId} onChange={setCategoryId} options={[{ value: '', label: 'Choisir…' }, ...cats.map((c) => ({ value: c.id, label: c.name }))]} /></div>
          </div>
          {cents > 0 && n >= 2 && <span style={{ fontSize: 13, color: 'var(--muted)' }}>{n} × {formatCents(Math.round(cents / n))}</span>}
        </>
      )}
      {(k === 'loan_in' || k === 'loan_out') && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 160px', gap: 14 }}>
          <label className="fl">{k === 'loan_in' ? 'Prêteur' : 'Emprunteur'}<input className="qin" autoFocus value={who} onChange={(e) => setWho(e.target.value)} /></label>
          <label className="fl">Montant{euro(total, setTotal, tried && cents <= 0)}</label>
          <div className="fl">{k === 'loan_in' ? 'Reçu sur' : 'Versé depuis'}<Select ariaLabel="Compte" className="selw q" value={accountId} onChange={setAccountId} options={bank.options} /></div>
          <label className="fl">Le{dateInput(date, setDate)}</label>
        </div>
      )}
      <Footer msg={tried ? error : ''} onClose={onClose} onSave={save} label={debt ? 'Enregistrer' : 'Ajouter'} />
    </Modal>
  )
}

/** Solder un Tricount ou un prêt : montant réellement échangé ; l'écart est noté en ajustement. */
export function SettleDialog({ tier, onClose }: { tier: Account; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const bank = useBank()
  const [date, setDate] = useState(isoDay(new Date()))
  const owed = balance(data, tier.id, date)
  const [amount, setAmount] = useState(editCents(Math.abs(owed)))
  const [accountId, setAccountId] = useState(bank.first)
  const cents = parseAmount(amount || '0') ?? 0
  const gap = Math.abs(owed) - cents
  const save = () => { update((d) => settle(d, tier, cents, accountId, date)); onClose() }
  return (
    <Modal label="Solder" width={520} onClose={onClose} onEnter={save}>
      <h2>Solder · {tier.name}</h2>
      <div style={{ borderRadius: 12, background: '#20252C', padding: '10px 14px', fontSize: 13, color: 'var(--ink-2)' }}>
        Solde actuel : <strong style={{ color: owed > 0 ? 'var(--green)' : 'var(--orange)' }}>{signedCents(owed)}</strong> · {owed > 0 ? 'on me doit' : 'je dois'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr) minmax(0, 1fr)', gap: 14 }}>
        <label className="fl">{owed > 0 ? 'Reçu' : 'Versé'}{euro(amount, setAmount, false, true)}</label>
        <div className="fl">{owed > 0 ? 'Sur' : 'Depuis'}<Select ariaLabel="Compte" className="selw q" value={accountId} onChange={setAccountId} options={bank.options} /></div>
        <label className="fl">Le{dateInput(date, setDate)}</label>
      </div>
      {gap !== 0 && <span style={{ fontSize: 13, color: 'var(--yellow)' }}>Écart de {formatCents(Math.abs(gap))} noté en ajustement ({gap > 0 ? 'une perte' : 'un gain'}), à catégoriser dans Opérations.</span>}
      <Footer msg="" onClose={onClose} onSave={save} label="Solder" />
    </Modal>
  )
}

/** Payer une échéance d'un paiement en plusieurs fois : une dépense de la catégorie de l'achat, rattachée. */
export function PayDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const last = data.operations.filter((o) => o.debtId === debt.id).sort((a, b) => b.date.localeCompare(a.date))[0]
  const bank = useBank()
  const accounts = data.accounts.filter((a) => !a.archived && a.type !== 'shared' && a.type !== 'debt')
  const [amount, setAmount] = useState(editCents(debt.installmentCents ?? 0))
  const [date, setDate] = useState(isoDay(new Date()))
  const [accountId, setAccountId] = useState(last?.accountId ?? bank.first)
  const cents = parseAmount(amount) ?? 0
  const save = () => {
    if (cents <= 0) return
    update((d) => saveDraft(d, { kind: 'expense', date, amountCents: cents, label: debt.label, accountId, categoryId: debt.categoryId, volet: 'perso', debtId: debt.id }).data)
    onClose()
  }
  return (
    <Modal label="Payer une échéance" width={560} onClose={onClose} onEnter={save}>
      <h2>Payer une échéance · {debt.label}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr) minmax(0, 1fr)', gap: 14 }}>
        <label className="fl">Montant{euro(amount, setAmount, cents <= 0, true)}</label>
        <div className="fl">Prélevé sur<Select ariaLabel="Compte" className="selw q" value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: accountShort(a) }))} /></div>
        <label className="fl">Le{dateInput(date, setDate)}</label>
      </div>
      <Footer msg="" onClose={onClose} onSave={save} label="Payer" />
    </Modal>
  )
}

/** Ajouter un remboursement de prêt : virement dans le sens qui réduit le solde. */
export function RepayDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const update = useStore((s) => s.update)
  const bank = useBank()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(isoDay(new Date()))
  const [accountId, setAccountId] = useState(bank.first)
  const cents = parseAmount(amount) ?? 0
  const iOwe = item.balanceCents < 0
  const save = () => {
    if (cents <= 0 || !item.account) return
    update((d) => saveDraft(d, { kind: 'transfer', date, amountCents: cents, label: `Remboursement · ${item.label}`, volet: 'perso',
      accountId: iOwe ? accountId : item.account!.id, toAccountId: iOwe ? item.account!.id : accountId }).data)
    onClose()
  }
  return (
    <Modal label="Ajouter un remboursement" width={560} onClose={onClose} onEnter={save}>
      <h2>Remboursement · {item.label}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr) minmax(0, 1fr)', gap: 14 }}>
        <label className="fl">{iOwe ? 'Je rembourse' : 'On me rembourse'}{euro(amount, setAmount, false, true)}</label>
        <div className="fl">{iOwe ? 'Depuis' : 'Sur'}<Select ariaLabel="Compte" className="selw q" value={accountId} onChange={setAccountId} options={bank.options} /></div>
        <label className="fl">Le{dateInput(date, setDate)}</label>
      </div>
      <Footer msg={cents > Math.abs(item.balanceCents) ? 'Plus que le reste dû' : ''} onClose={onClose} onSave={save} label="Ajouter" />
    </Modal>
  )
}
