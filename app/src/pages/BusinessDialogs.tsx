// Fenêtres de l'écran Entreprise : vente (avec le revenu encaissé, proposé), facture (PDF copié dans pieces\),
// paiement Urssaf d'une période.
import { useState } from 'react'
import { useStore } from '../data/store'
import { payUrssaf, urssafRows } from '../data/business'
import { saveDraft } from '../data/edit'
import { editCents, formatCents, parseAmount } from '../data/money'
import { isoDay } from '../data/demo'
import { uid, type Sale } from '../data/schema'
import { Modal, Select } from '../ui'
import { accountShort } from './Operations'
import { isTransit } from './Accounts'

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

/** Nouvelle vente ou modification. À la création, le revenu encaissé est proposé sur le compte choisi (PayPal par défaut). */
export function SaleDialog({ id, onClose }: { id?: string; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const old = id ? data.sales.find((s) => s.id === id) : undefined
  const linked = old ? data.operations.find((o) => o.saleId === old.id) : undefined
  const accounts = data.accounts.filter((a) => !a.archived && (a.type === 'checking' || a.type === 'savings'))
  const [date, setDate] = useState(old?.date ?? isoDay(new Date()))
  const [amount, setAmount] = useState(old ? editCents(old.amountCents) : '')
  const [label, setLabel] = useState(old?.label ?? '')
  const [channel, setChannel] = useState(old?.channel ?? data.settings.channels[0] ?? '')
  const [declared, setDeclared] = useState<Sale['declared']>(old?.declared ?? 'yes')
  const [note, setNote] = useState(old?.note ?? '')
  const [accountId, setAccountId] = useState(old ? '' : (accounts.find(isTransit) ?? accounts[0])?.id ?? '')
  const [tried, setTried] = useState(false)
  const cents = parseAmount(amount) ?? 0
  const error = cents <= 0 ? 'Montant obligatoire' : !label.trim() ? 'Libellé obligatoire' : ''

  const save = () => {
    setTried(true)
    if (error) return
    const sale: Sale = { id: old?.id ?? uid(), date, label: label.trim(), channel, amountCents: cents, declared, ...(note.trim() ? { note: note.trim() } : {}), ...(old?.invoiceId ? { invoiceId: old.invoiceId } : {}) }
    // Modifier un côté propose de mettre l'autre à jour (cahier 4.7).
    // Seulement si on a changé le montant ou la date de la vente (le revenu lié peut être daté d'un jour d'écart).
    const syncOp = linked && old && (old.amountCents !== cents || old.date !== date) && window.confirm('Mettre aussi à jour le revenu lié dans Opérations (montant et date) ?\n\nAnnuler : seule la vente est modifiée.')
    update((d) => {
      let next = { ...d, sales: old ? d.sales.map((s) => (s.id === sale.id ? sale : s)) : [...d.sales, sale] }
      if (syncOp) next = { ...next, operations: next.operations.map((o) => (o.id === linked!.id ? { ...o, amountCents: cents, date } : o)) }
      if (!old && accountId) {
        const category = d.settings.categories.find((c) => c.volet === 'business' && c.kind === 'income' && !c.archived)
        next = saveDraft(next, { kind: 'income', date, amountCents: cents, label: sale.label, accountId, categoryId: category?.id, volet: declared === 'no' ? 'perso' : 'business' }).data
        const op = next.operations.at(-1)!
        next = { ...next, operations: next.operations.map((o) => (o.id === op.id ? { ...o, saleId: sale.id } : o)) }
      }
      return next
    })
    onClose()
  }
  return (
    <Modal label={old ? 'Modifier la vente' : 'Nouvelle vente'} onClose={onClose} onEnter={save}>
      <h2>{old ? 'Modifier la vente' : 'Nouvelle vente'}</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '170px minmax(0, 1fr)', gap: 14 }}>
        <label className="fl">Montant{euro(amount, setAmount, tried && cents <= 0, !old)}</label>
        <label className="fl">Libellé<input className={tried && !label.trim() ? 'qin bad' : 'qin'} value={label} onChange={(e) => setLabel(e.target.value)} /></label>
        <label className="fl">Date{dateInput(date, setDate)}</label>
        <div className="fl">Canal<Select ariaLabel="Canal" className="selw q" value={channel} onChange={setChannel} options={data.settings.channels.map((c) => ({ value: c, label: c }))} /></div>
      </div>
      <div className="fl">Déclarée
        <div className="seg" style={{ background: 'var(--card-2)', alignSelf: 'flex-start' }}>
          {([['yes', 'Oui'], ['no', 'Non (hors micro)'], ['unsure', 'À vérifier']] as const).map(([v, l]) => <button key={v} type="button" className={declared === v ? 'on' : ''} onClick={() => setDeclared(v)}>{l}</button>)}
        </div>
      </div>
      {old ? (
        <div style={{ borderRadius: 12, background: '#20252C', padding: '10px 14px', fontSize: 13, color: 'var(--ink-2)' }}>
          {linked ? `Revenu lié : ${formatCents(linked.amountCents)} le ${linked.date.split('-').reverse().join('/')} sur ${accountShort(data.accounts.find((a) => a.id === linked.accountId))}` : 'Aucun revenu lié dans Opérations'}
        </div>
      ) : (
        <div className="fl">Créer le revenu encaissé sur
          <Select ariaLabel="Compte d’encaissement" className="selw q" value={accountId} onChange={setAccountId}
            options={[...accounts.map((a) => ({ value: a.id, label: accountShort(a) })), { value: '', label: 'Ne pas créer (plus tard)' }]} />
        </div>
      )}
      <label className="fl">Note<input className="qin" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <Footer msg={tried ? error : ''} onClose={onClose} onSave={save} label={old ? 'Enregistrer' : 'Ajouter'} />
    </Modal>
  )
}

/** Ajouter une facture : le PDF est copié dans pieces\ (jamais déplacé), rattaché à une vente si choisie. */
export function InvoiceDialog({ saleId, onClose }: { saleId?: string; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const sale = saleId ? data.sales.find((s) => s.id === saleId) : undefined
  const year = new Date().getFullYear()
  const [number, setNumber] = useState(`F-${year}-${String(data.invoices.filter((i) => i.date.startsWith(String(year))).length + 1).padStart(3, '0')}`)
  const [date, setDate] = useState(sale?.date ?? isoDay(new Date()))
  const [client, setClient] = useState('')
  const [amount, setAmount] = useState(sale ? editCents(sale.amountCents) : '')
  const [linkTo, setLinkTo] = useState(saleId ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const cents = parseAmount(amount) ?? 0
  const canStore = !!window.finance
  const error = !number.trim() ? 'Numéro obligatoire' : cents <= 0 ? 'Montant obligatoire' : !file ? 'Choisissez le PDF de la facture' : !canStore ? 'Les fichiers ne se rangent que dans l’appli de bureau' : ''
  const free = data.sales.filter((s) => !s.invoiceId || s.id === saleId).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40)

  const save = async () => {
    setTried(true)
    if (error || !file || busy) return
    setBusy(true)
    const stored = await window.finance!.addPiece(file.name, new Uint8Array(await file.arrayBuffer()))
    const invoice = { id: uid(), number: number.trim(), date, ...(client.trim() ? { client: client.trim() } : {}), amountCents: cents, file: stored }
    update((d) => ({ ...d, invoices: [...d.invoices, invoice], sales: d.sales.map((s) => (s.id === linkTo ? { ...s, invoiceId: invoice.id } : s)) }))
    onClose()
  }
  return (
    <Modal label="Ajouter une facture" onClose={onClose} onEnter={save}>
      <h2>Ajouter une facture</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 170px', gap: 14 }}>
        <label className="fl">Numéro<input className="qin" value={number} onChange={(e) => setNumber(e.target.value)} /></label>
        <label className="fl">Date{dateInput(date, setDate)}</label>
        <label className="fl">Montant{euro(amount, setAmount, tried && cents <= 0)}</label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
        <label className="fl">Client<input className="qin" value={client} onChange={(e) => setClient(e.target.value)} /></label>
        <div className="fl">Vente<Select ariaLabel="Vente" className="selw q" value={linkTo} onChange={setLinkTo}
          options={[{ value: '', label: 'Aucune' }, ...free.map((s) => ({ value: s.id, label: `${s.date.split('-').reverse().join('/')} · ${s.label} · ${formatCents(s.amountCents)}` }))]} /></div>
      </div>
      <label className="pill soft" style={{ cursor: canStore ? 'pointer' : 'default', alignSelf: 'flex-start', opacity: canStore ? 1 : 0.5 }}>
        {file ? file.name : 'Choisir le PDF…'}
        <input type="file" accept=".pdf" hidden disabled={!canStore} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <Footer msg={tried ? error : ''} onClose={onClose} onSave={save} label={busy ? 'Copie…' : 'Ajouter'} />
    </Modal>
  )
}

/** Enregistrer le paiement Urssaf d'une période : période figée + dépense Urssaf rattachée sur le compte choisi. */
export function UrssafDialog({ row, onClose }: { row: ReturnType<typeof urssafRows>[number]; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const accounts = data.accounts.filter((a) => !a.archived && a.type === 'checking')
  // Période déjà payée : on corrige le paiement enregistré (montant, date, compte de la dépense liée).
  const linked = row.id ? data.operations.find((o) => o.urssafPeriodId === row.id) : undefined
  const editing = row.paidCents !== undefined
  const [amount, setAmount] = useState(editCents(row.paidCents ?? row.estimatedCents))
  const [date, setDate] = useState(row.paidOn ?? isoDay(new Date()))
  const [accountId, setAccountId] = useState(linked?.accountId ?? (accounts.find((a) => !isTransit(a)) ?? accounts[0])?.id ?? '')
  const cents = parseAmount(amount) ?? 0
  const save = () => {
    if (cents <= 0 || !accountId) return
    update((d) => payUrssaf(d, row.period, cents, accountId, date)) // la dépense, proposée « à confirmer », apparaît dans la cloche
    onClose()
  }
  return (
    <Modal label={editing ? 'Modifier le paiement Urssaf' : 'Paiement Urssaf'} width={560} onClose={onClose} onEnter={save}>
      <h2>{editing ? 'Modifier le paiement' : 'Paiement Urssaf'} · {row.period.label}</h2>
      <div style={{ display: 'flex', justifyContent: 'space-between', borderRadius: 12, background: '#20252C', padding: '10px 14px', fontSize: 13, color: 'var(--ink-2)' }}>
        <span>CA déclaré : <strong>{formatCents(row.revenueCents)}</strong></span><span>Estimé : <strong>{formatCents(row.estimatedCents)}</strong></span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr) minmax(0, 1fr)', gap: 14 }}>
        <label className="fl">Payé{euro(amount, setAmount, cents <= 0, true)}</label>
        <div className="fl">Depuis<Select ariaLabel="Compte" className="selw q" value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: accountShort(a) }))} /></div>
        <label className="fl">Le{dateInput(date, setDate)}</label>
      </div>
      <Footer msg="" onClose={onClose} onSave={save} label="Enregistrer" />
    </Modal>
  )
}

