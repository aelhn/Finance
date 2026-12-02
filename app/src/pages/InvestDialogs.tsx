// Fenêtres de l'écran Investissement : nouvel achat (titre existant ou nouveau, espèces restantes ou manquantes, virement
// proposé dans la fenêtre même) et ajustement du cours (saisie manuelle, prioritaire sur la source).
import { useState } from 'react'
import { useStore } from '../data/store'
import { investment } from '../data/capital'
import { saveDraft } from '../data/edit'
import { formatCents, parseAmount, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import { uid, type Account, type Asset } from '../data/schema'
import { Modal, Select } from '../ui'
import { accountShort } from './Operations'
import { isTransit } from './Accounts'

const decimal = (value: string, set: (v: string) => void, places: number, bad = false, suffix = '€', autoFocus = false) => (
  <div style={{ position: 'relative' }}>
    <input className={bad ? 'qin bad' : 'qin'} inputMode="decimal" autoFocus={autoFocus} value={value} style={{ textAlign: 'right', fontWeight: 800, paddingRight: suffix ? 30 : 14 }}
      onChange={(e) => { const v = e.target.value.replace(/\s|€/g, ''); if (new RegExp(`^\\d*([.,]\\d{0,${places}})?$`).test(v)) set(v) }} />
    {suffix && <span style={{ position: 'absolute', right: 12, top: 0, height: 42, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800 }}>{suffix}</span>}
  </div>
)
const num = (s: string) => Number(s.replace(',', '.')) || 0
const dateInput = (value: string, set: (v: string) => void) => (
  <input className="qin" type="date" value={value} onChange={(e) => e.target.value && set(e.target.value)}
    onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* déjà ouvert */ } }} style={{ colorScheme: 'dark', textAlign: 'center', cursor: 'pointer' }} />
)

/** Nouvel achat : date, titre, parts, cours, frais ; total et espèces du placement après l'achat. S'il en manque, la fenêtre
 *  propose (case cochée) de créer le virement depuis le compte chèque : rien n'est créé en silence. */
export function TradeDialog({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const [accountId, setAccountId] = useState(accounts[0].id)
  const owned = data.assets.filter((a) => a.accountId === accountId)
  const [assetId, setAssetId] = useState(owned[0]?.id ?? 'new')
  const [name, setName] = useState(''), [isin, setIsin] = useState(''), [ticker, setTicker] = useState('')
  const [date, setDate] = useState(isoDay(new Date()))
  const [qty, setQty] = useState(''), [price, setPrice] = useState(''), [fees, setFees] = useState('0')
  const bank = data.accounts.filter((a) => !a.archived && a.type === 'checking' && !isTransit(a))
  const [fromId, setFromId] = useState(bank[0]?.id ?? '')
  const [withTransfer, setWithTransfer] = useState(true)
  const [tried, setTried] = useState(false)
  const account = data.accounts.find((a) => a.id === accountId)!
  const total = Math.round(num(qty) * num(price) * 100) + (parseAmount(fees || '0') ?? 0)
  const cashAfter = investment(data, account, date).cashCents - total
  const missing = Math.max(0, -cashAfter)
  const error = assetId === 'new' && !name.trim() ? 'Nom du titre obligatoire' : num(qty) <= 0 ? 'Nombre de parts obligatoire' : num(price) <= 0 ? 'Cours obligatoire' : ''

  const save = () => {
    setTried(true)
    if (error) return
    update((d) => {
      let next = d
      let id = assetId
      if (assetId === 'new') {
        const asset: Asset = { id: uid(), name: name.trim(), kind: 'etf', accountId, ...(isin.trim() ? { isin: isin.trim().toUpperCase() } : {}), ...(ticker.trim() ? { ticker: ticker.trim().toUpperCase() } : {}) }
        id = asset.id
        next = { ...next, assets: [...next.assets, asset] }
      }
      if (missing > 0 && withTransfer && fromId) next = saveDraft(next, { kind: 'transfer', date, amountCents: missing, label: `Versement ${account.name}`, accountId: fromId, toAccountId: accountId, volet: 'invest' }).data
      return { ...next, trades: [...next.trades, { id: uid(), date, assetId: id, side: 'buy', quantity: num(qty), unitPrice: Math.round(num(price) * 1e4) / 1e4, feesCents: parseAmount(fees || '0') ?? 0 }] }
    })
    onClose()
  }
  return (
    <Modal label="Nouvel achat" onClose={onClose} onEnter={save}>
      <h2>Nouvel achat</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
        {accounts.length > 1 && <div className="fl">Placement<Select ariaLabel="Placement" className="selw q" value={accountId} onChange={(v) => { setAccountId(v); setAssetId(data.assets.find((a) => a.accountId === v)?.id ?? 'new') }} options={accounts.map((a) => ({ value: a.id, label: a.name }))} /></div>}
        <div className="fl">Titre<Select ariaLabel="Titre" className="selw q" value={assetId} onChange={setAssetId} options={[...owned.map((a) => ({ value: a.id, label: a.name })), { value: 'new', label: 'Nouveau titre…' }]} /></div>
        <label className="fl">Date{dateInput(date, setDate)}</label>
      </div>
      {assetId === 'new' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 160px 120px', gap: 14 }}>
          <label className="fl">Nom<input className={tried && !name.trim() ? 'qin bad' : 'qin'} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="fl">ISIN<input className="qin" value={isin} onChange={(e) => setIsin(e.target.value)} /></label>
          <label className="fl">Code de cours<input className="qin" value={ticker} onChange={(e) => setTicker(e.target.value)} /></label>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
        <label className="fl">Parts{decimal(qty, setQty, 4, tried && num(qty) <= 0, '', true)}</label>
        <label className="fl">Cours{decimal(price, setPrice, 4, tried && num(price) <= 0)}</label>
        <label className="fl">Frais{decimal(fees, setFees, 2)}</label>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderRadius: 12, background: '#20252C', padding: '10px 14px', fontSize: 13 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--ink-2)' }}>Total</span><strong>{formatCents(total)}</strong></div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span style={{ color: 'var(--ink-2)' }}>{cashAfter >= 0 ? 'Espèces restantes' : 'Espèces manquantes'}</span>
          <strong style={{ color: cashAfter >= 0 ? 'var(--green)' : 'var(--orange)' }}>{cashAfter >= 0 ? formatCents(cashAfter) : signedCents(cashAfter)}</strong>
        </div>
        {missing > 0 && bank.length > 0 && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink-2)' }}>
            <input type="checkbox" checked={withTransfer} onChange={(e) => setWithTransfer(e.target.checked)} />
            Créer aussi le virement de {formatCents(missing)} depuis
            <span style={{ width: 200 }}><Select ariaLabel="Compte" className="selw q" value={fromId} onChange={setFromId} options={bank.map((a) => ({ value: a.id, label: accountShort(a) }))} /></span>
          </label>
        )}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <span className="grow msg">{tried ? error : ''}</span>
        <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
        <button type="button" className="pill ac" onClick={save}>Enregistrer l’achat</button>
      </div>
    </Modal>
  )
}

/** Ajuster le cours d'un titre à une date : saisie manuelle, prioritaire sur la source pour ce jour-là. */
export function PriceDialog({ assets, onClose }: { assets: Asset[]; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const [assetId, setAssetId] = useState(assets[0].id)
  const [date, setDate] = useState(isoDay(new Date()))
  const last = data.prices.filter((p) => p.assetId === assetId && p.date <= date).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  const [price, setPrice] = useState('')
  const save = () => {
    const close = Math.round(num(price) * 1e4) / 1e4
    if (close <= 0) return
    update((d) => ({ ...d, prices: [...d.prices.filter((p) => !(p.assetId === assetId && p.date === date && p.source === 'manual')), { assetId, date, close, source: 'manual' }] }))
    onClose()
  }
  return (
    <Modal label="Ajuster le cours" width={520} onClose={onClose} onEnter={save}>
      <h2>Ajuster le cours</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 150px 150px', gap: 14 }}>
        <div className="fl">Titre<Select ariaLabel="Titre" className="selw q" value={assetId} onChange={setAssetId} options={assets.map((a) => ({ value: a.id, label: a.name }))} /></div>
        <label className="fl">Le{dateInput(date, setDate)}</label>
        <label className="fl">Cours{decimal(price, setPrice, 4, false, '€', true)}</label>
      </div>
      {last && <span style={{ fontSize: 13, color: 'var(--muted)' }}>Dernier cours connu : {last.close.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} € le {last.date.split('-').reverse().join('/')}{last.source === 'manual' ? ' (saisi à la main)' : ''}</span>}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
        <button type="button" className="pill ac" onClick={save}>Enregistrer</button>
      </div>
    </Modal>
  )
}
