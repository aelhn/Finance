// Fenêtre d'import (maquette Import, ECRANS.md 9, cahier 6.6) : Fichier → Vérification → Terminé. Facultative : un plus,
// jamais une obligation. Les fichiers sont lus puis oubliés : seules les opérations retenues sont gardées.
import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { formatCents, signedCents } from '../data/money'
import { uid, type Data } from '../data/schema'
import { isValid, type Check, type Parsed, type PdfLine } from '../import/common'
import { parseCaCsv } from '../import/caCsv'
import { parseCaPdf } from '../import/caPdf'
import { parsePaypal } from '../import/paypal'
import { parseTricount } from '../import/tricount'
import { parseHoldings, parseTradeNotice, type Holdings, type TradeNotice } from '../import/fortuneo'
import { pdfLines } from '../import/pdf'
import { isCatchAll, recognize, suggestPattern, type Proposal } from '../import/recognize'
import { applyImport, importTrades } from '../import/apply'
import { Info, Modal, Select } from '../ui'
import { isTransit } from './Accounts'

type Loaded =
  | { kind: 'statement'; parsed: Parsed; files: string[]; holder?: string; members?: string[]; tricount?: { expenses: string; reimbursements?: string; summary: string } }
  | { kind: 'trades'; notices: TradeNotice[]; checks: Check[]; files: string[] }
  | { kind: 'holdings'; holdings: Holdings; files: string[] }
type Edit = { label?: string; categoryId?: string; ignored?: boolean; remember?: boolean }
type Filter = 'all' | 'review' | 'new' | 'matched' | 'ignored'
const SOURCES: Record<Parsed['source'], string> = { ca_csv: 'Crédit Agricole · CSV', ca_pdf: 'Crédit Agricole · PDF', paypal: 'PayPal · CSV', tricount: 'Tricount · CSV', fortuneo: 'Fortuneo · PDF' }
const dm = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`

function decode(bytes: Uint8Array) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) } // CA : Windows-1252
}
async function readPdf(bytes: Uint8Array): Promise<PdfLine[][]> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  return pdfLines(pdfjs, bytes)
}
function merge(list: Parsed[]): Parsed {
  return {
    source: list[0].source, accounts: list.flatMap((p) => p.accounts).filter((a, i, all) => all.findIndex((b) => b.key === a.key) === i),
    lines: list.flatMap((p) => p.lines), balances: list.flatMap((p) => p.balances), checks: list.flatMap((p) => p.checks),
  }
}

/** Fichiers choisis → un relevé lu et contrôlé (un seul type de source à la fois). */
async function load(files: File[], d: Data): Promise<Loaded> {
  const read = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))
  const names = read.map((f) => f.name)
  const pdfs = read.filter((f) => /\.pdf$/i.test(f.name)), csvs = read.filter((f) => /\.csv$/i.test(f.name))
  if (pdfs.length && csvs.length) throw new Error('Un seul type de relevé à la fois.')
  if (pdfs.length) {
    const pages = await Promise.all(pdfs.map((f) => readPdf(f.bytes)))
    const text = pages.map((p) => p.flat().map((l) => l.items.map((i) => i.str).join(' ')).join('\n'))
    if (text.every((t) => /Date d'arrêté/.test(t))) return { kind: 'statement', parsed: merge(pages.map(parseCaPdf)), files: names }
    if (text.every((t) => /AVIS D'OP/i.test(t))) {
      const r = pages.map(parseTradeNotice)
      return { kind: 'trades', notices: r.flatMap((x) => x.notices), checks: r.flatMap((x) => x.checks), files: names }
    }
    const h = pages.length === 1 ? parseHoldings(pages[0]) : null
    if (h) return { kind: 'holdings', holdings: h, files: names }
    throw new Error('PDF non reconnu : relevé Crédit Agricole, avis d’opéré ou relevé de titres Fortuneo attendus.')
  }
  const texts = csvs.map((f) => ({ name: f.name, text: decode(f.bytes) }))
  const tc = (k: string) => texts.find((t) => new RegExp(`_${k}\\.csv$`, 'i').test(t.name))?.text
  if (tc('expenses')) {
    const tricount = { expenses: tc('expenses')!, reimbursements: tc('reimbursements'), summary: tc('summary') ?? '' }
    if (!tricount.summary) throw new Error('Tricount : choisissez aussi le fichier …_summary.csv (contrôle du solde).')
    const members = tricount.expenses.split(/\r?\n/)[0].split(',').slice(6).map((m) => m.trim())
    const group = texts[0].name.replace(/_(expenses|reimbursements|summary|settlements)\.csv$/i, '').replace(/_/g, ' ').trim()
    return { kind: 'statement', parsed: parseTricount(tricount, d.settings.tricountName, group), files: names, members, tricount }
  }
  if (texts.every((t) => /Numéro de transaction/.test(t.text))) return { kind: 'statement', parsed: merge(texts.map((t) => parsePaypal(t.text))), files: names }
  if (texts.every((t) => /carte n°/.test(t.text))) {
    const holder = /^(?:MONSIEUR|MADAME|MADEMOISELLE) (.+)$/m.exec(texts[0].text)?.[1]?.replace(/;.*$/, '').trim()
    return { kind: 'statement', parsed: merge(texts.map((t) => parseCaCsv(t.text))), files: names, holder }
  }
  throw new Error('Fichier non reconnu : export Crédit Agricole, relevé d’activité PayPal ou export Tricount attendus.')
}

/** Compte de l'appli correspondant à chaque compte du fichier (même fin de numéro, carte, PayPal, Tricount). */
function guessAccounts(d: Data, parsed: Parsed): Record<string, string> {
  const live = d.accounts.filter((a) => !a.archived)
  const out: Record<string, string> = {}
  for (const sa of parsed.accounts) {
    const hit = sa.kind === 'card' ? live.find((a) => a.type === 'card_deferred')
      : sa.kind === 'paypal' ? live.find(isTransit)
        : sa.kind === 'tricount' ? live.find((a) => a.type === 'shared')
          : live.find((a) => a.mask === sa.mask && a.type !== 'card_deferred')
    if (hit) out[sa.key] = hit.id
  }
  return out
}

export default function ImportDialog({ onClose }: { onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [accountOf, setAccountOf] = useState<Record<string, string>>({})
  const [me, setMe] = useState(data.settings.tricountName)
  const [edits, setEdits] = useState<Record<number, Edit>>({})
  const [filter, setFilter] = useState<Filter>('all')
  const [done, setDone] = useState<string | null>(null)
  const [peaId, setPeaId] = useState(data.accounts.find((a) => a.type === 'investment' && !a.archived)?.id ?? '')

  const choose = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true); setError(''); setEdits({})
    try {
      const l = await load([...files], data)
      setLoaded(l)
      if (l.kind === 'statement') setAccountOf(guessAccounts(data, l.parsed))
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  // Tricount : le membre « moi » se choisit dans la fenêtre s'il n'est pas encore réglé.
  const parsed = loaded?.kind === 'statement'
    ? (loaded.tricount && me !== data.settings.tricountName ? parseTricount(loaded.tricount, me, loaded.parsed.accounts[0].name) : loaded.parsed) : null
  const holder = data.settings.holderName || (loaded?.kind === 'statement' ? loaded.holder ?? '' : '')
  const mapped = !!parsed && parsed.accounts.every((a) => accountOf[a.key])
  const ok = !!parsed && isValid(parsed)
  const proposals = useMemo(() => (parsed && mapped && ok ? recognize({ ...data, settings: { ...data.settings, holderName: holder } }, parsed, accountOf) : []), [parsed, mapped, ok, data, holder, accountOf])
  const finals: Proposal[] = proposals.map((p, i) => {
    const e = edits[i] ?? {}
    const q = { ...p, label: e.label ?? p.label }
    if (e.categoryId !== undefined) { q.categoryId = e.categoryId || undefined; if (p.status === 'review' && e.categoryId) q.status = 'new' }
    if (e.ignored) q.status = 'ignored'
    return q
  })
  const counts = {
    all: finals.length, review: finals.filter((p) => p.status === 'review').length,
    new: finals.filter((p) => p.status === 'new' || p.status === 'transfer').length, matched: finals.filter((p) => p.status === 'matched').length,
    ignored: finals.filter((p) => p.status === 'ignored' || p.status === 'duplicate').length,
  }
  const visible = finals.map((p, i) => ({ p, i })).filter(({ p }) => filter === 'all' || (filter === 'new' ? p.status === 'new' || p.status === 'transfer'
    : filter === 'ignored' ? p.status === 'ignored' || p.status === 'duplicate' : p.status === filter))
  const edit = (i: number, e: Edit) => setEdits({ ...edits, [i]: { ...edits[i], ...e } })
  const newRules = finals.flatMap((p, i) => {
    const e = edits[i]
    if (!e?.categoryId || proposals[i].status !== 'review' || e.remember === false || isCatchAll(p.label)) return []
    const pattern = suggestPattern(p.label)
    return pattern && !data.rules.some((r) => r.pattern === pattern) ? [{ id: uid(), pattern, label: p.label, categoryId: e.categoryId }] : []
  }).filter((r, i, all) => all.findIndex((x) => x.pattern === r.pattern) === i)

  const validate = () => {
    if (!parsed || !loaded) return
    update((d) => {
      const next = applyImport(d, parsed, finals, loaded.files.join(', '))
      return { ...next, rules: [...next.rules, ...newRules], settings: { ...next.settings, holderName: next.settings.holderName || holder, tricountName: loaded.kind === 'statement' && loaded.tricount ? me : next.settings.tricountName } }
    })
    const added = finals.filter((p) => p.status === 'new' || p.status === 'transfer' || p.status === 'review').length
    setDone(`${added} opération${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}, ${counts.matched} rapprochée${counts.matched > 1 ? 's' : ''}${counts.review ? `, ${counts.review} à vérifier (sans catégorie)` : ''}${newRules.length ? `, ${newRules.length} règle${newRules.length > 1 ? 's' : ''} retenue${newRules.length > 1 ? 's' : ''}` : ''}.`)
  }
  const validateTrades = () => {
    if (loaded?.kind !== 'trades') return
    const fresh = loaded.notices.filter((n) => !data.trades.some((t) => t.ref === n.ref))
    update((d) => importTrades(d, loaded.notices, peaId))
    setDone(`${fresh.length} achat${fresh.length > 1 ? 's' : ''} de titres ajouté${fresh.length > 1 ? 's' : ''}.`)
  }

  const step = done ? 3 : loaded ? 2 : 1
  const failed = parsed ? parsed.checks.filter((c) => !c.ok) : loaded?.kind === 'trades' ? loaded.checks.filter((c) => !c.ok) : []
  const cats = data.settings.categories.filter((c) => !c.archived)
  const accName = (id?: string) => data.accounts.find((a) => a.id === id)?.name ?? ''
  const byText = (p: Proposal) => {
    const match = p.matchId ? data.operations.find((o) => o.id === p.matchId) : undefined
    switch (p.by) {
      case 'existing': return p.shareCents !== undefined ? `Dépense partagée du ${dm(match?.date ?? p.line.date)}` : `Opération déjà saisie le ${dm(match?.date ?? p.line.date)}`
      case 'recurring': return `Récurrent « ${data.recurrings.find((r) => r.id === (p.recurringId ?? match?.recurringId))?.label ?? p.label} »`
      case 'transfer': return p.counterAccountId ? `Virement ${p.line.amountCents < 0 ? 'vers' : 'depuis'} ${accName(p.counterAccountId)}` : 'Virement à mon nom : compte à choisir'
      case 'rule': return `Règle « ${p.rulePattern} »`
      case 'similar': return 'Ressemblance avec un libellé déjà saisi'
      default: return 'Aucune règle'
    }
  }
  const STATUS: Record<Proposal['status'], [string, string]> = {
    matched: ['Rapprochée', 'var(--green)'], new: ['Nouvelle', 'var(--accent-soft)'], transfer: ['Virement', 'var(--ink-2)'],
    review: ['À vérifier', 'var(--yellow)'], ignored: ['Ignorée', 'var(--faint)'], duplicate: ['Déjà importée', 'var(--faint)'],
  }

  return (
    <Modal label="Importer un relevé" width={1640} onClose={onClose}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <h2 className="grow">Importer un relevé</h2>
        {(['Fichier', 'Vérification', 'Terminé'] as const).map((s, i) => (
          <span key={s} style={{ display: 'contents' }}>
            {i > 0 && <span style={{ color: 'var(--faint)' }}>—</span>}
            <span className="chip" style={i + 1 < step ? { background: 'rgba(127,203,154,.12)', color: 'var(--green)' } : i + 1 === step ? { boxShadow: 'inset 0 0 0 1px var(--accent-ring)' } : { background: 'var(--card-2)', color: 'var(--faint)' }}>
              {i + 1} · {s}{i + 1 < step ? ' ✓' : ''}
            </span>
          </span>
        ))}
      </div>

      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '72px 0' }}>
          <label className="pill ac" style={{ cursor: 'pointer' }}>
            {busy ? 'Lecture…' : 'Choisir les fichiers'}
            <input type="file" multiple accept=".csv,.pdf" hidden disabled={busy} onChange={(e) => choose(e.target.files)} />
          </label>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>Crédit Agricole (CSV ou PDF) · PayPal (CSV) · Tricount (fichiers expenses, reimbursements, summary) · Fortuneo (PDF)</span>
          {error && <span className="msg">{error}</span>}
        </div>
      )}

      {step === 2 && loaded?.kind === 'statement' && parsed && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="chip" style={{ height: 34, fontSize: 13, background: 'var(--card-2)', color: 'var(--ink)' }}>{SOURCES[parsed.source]}</span>
            {parsed.accounts.map((sa) => (
              <Select key={sa.key} ariaLabel={`Compte pour ${sa.name}`} className={accountOf[sa.key] ? 'selw' : 'selw on'} value={accountOf[sa.key] ?? ''}
                onChange={(v) => setAccountOf({ ...accountOf, [sa.key]: v })}
                label={accountOf[sa.key] ? `${sa.name}${sa.mask ? ` ···${sa.mask}` : ''} → ${accName(accountOf[sa.key])}` : `${sa.name} → choisir le compte`}
                options={[{ value: '', label: 'Choisir le compte…' }, ...data.accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name }))]} />
            ))}
            {loaded.members && (
              <Select ariaLabel="Mon nom dans Tricount" className={me ? 'selw' : 'selw on'} value={me} onChange={setMe} label={me ? `Moi : ${me}` : 'Qui êtes-vous dans ce Tricount ?'}
                options={[{ value: '', label: 'Choisir…' }, ...loaded.members.map((m) => ({ value: m, label: m }))]} />
            )}
            {parsed.lines.length > 0 && <span className="chip" style={{ height: 34, fontSize: 13, background: 'var(--card-2)', color: 'var(--ink-2)' }}>
              {dm(parsed.lines.reduce((m, l) => (l.date < m ? l.date : m), '9999'))} → {dm(parsed.lines.reduce((m, l) => (l.date > m ? l.date : m), ''))} · {parsed.lines.length} lignes</span>}
            <span className="grow" />
            {ok && mapped && (
              <div className="seg">
                {([['all', 'Tout'], ['review', 'À vérifier'], ['new', 'Nouvelles et virements'], ['matched', 'Rapprochées'], ['ignored', 'Ignorées']] as const).map(([k, l]) => (
                  <button key={k} type="button" className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l} · {counts[k]}</button>
                ))}
              </div>
            )}
          </div>

          {!!failed.length && (
            <div className="error" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
              <strong>Le fichier ne tombe pas juste : il n’est pas importé.</strong>
              {failed.map((c) => <span key={c.label}>{c.label} : {c.detail}</span>)}
            </div>
          )}
          {ok && !mapped && <div style={{ color: 'var(--yellow)', fontSize: 14, padding: '24px 0' }}>Choisissez le compte de l’appli pour chaque compte du fichier.</div>}

          {ok && mapped && (
            <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 330px)', minHeight: 0 }}>
              <div className="scroll" style={{ flex: 1 }}>
                <table className="t" style={{ fontSize: 13 }}>
                  <thead><tr>
                    <th className="fit">Date</th><th className="fit" style={{ textAlign: 'right' }}>Montant</th><th className="grow" style={{ textAlign: 'left' }}>Libellé de la banque → libellé retenu</th>
                    <th className="fit">Catégorie</th><th className="fit" style={{ textAlign: 'left' }}>Reconnu par</th><th className="fit">Statut</th>
                  </tr></thead>
                  <tbody>
                    {visible.map(({ p, i }) => {
                      const locked = p.status === 'matched' || p.status === 'transfer' || p.status === 'duplicate' || p.kind === 'transfer'
                      const askRemember = proposals[i].status === 'review' && !!edits[i]?.categoryId && !isCatchAll(p.label)
                      const [st, color] = STATUS[p.status]
                      return (
                        <tr key={i} style={{ background: p.status === 'review' ? 'rgba(230,195,110,.05)' : undefined }}>
                          <td className="fit" style={{ textAlign: 'center' }}>{dm(p.line.date)}</td>
                          <td className="fit" style={{ textAlign: 'right', fontWeight: 800, color: p.line.amountCents > 0 ? 'var(--green)' : undefined }}>{signedCents(p.line.amountCents)}</td>
                          <td className="grow" style={{ height: 66, padding: '6px 8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                              <span className="ell" title={[p.line.raw, p.line.details].filter(Boolean).join(' · ')} style={{ fontFamily: 'Consolas, monospace', fontSize: 12, color: 'var(--muted)' }}>{p.line.raw}</span>
                              {p.explain && <Info text={p.explain} />}
                            </div>
                            <input className="qin" style={{ height: 32, marginTop: 4 }} value={p.label} disabled={p.status === 'duplicate'} onChange={(e) => edit(i, { label: e.target.value })} />
                          </td>
                          <td className="fit" style={{ minWidth: 190 }}>
                            {locked ? (p.kind === 'transfer' || p.categoryId ? <span className="tag" style={{ background: 'var(--card-2)', color: 'var(--ink-2)' }}>{p.kind === 'transfer' ? 'Virement' : cats.find((c) => c.id === p.categoryId)?.name}</span> : <span style={{ color: 'var(--faint)' }}>—</span>) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                <Select ariaLabel="Catégorie" className={p.categoryId ? 'selw q' : 'selw q on'} value={p.categoryId ?? ''} onChange={(v) => edit(i, { categoryId: v })}
                                  options={[{ value: '', label: 'Choisir…' }, ...cats.filter((c) => c.kind === (p.line.amountCents < 0 ? 'expense' : 'income')).map((c) => ({ value: c.id, label: c.name }))]} />
                                {askRemember && (
                                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
                                    <input type="checkbox" checked={edits[i]?.remember !== false} onChange={(e) => edit(i, { remember: e.target.checked })} />Retenir pour la prochaine fois
                                  </label>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="fit ell" style={{ color: 'var(--ink-2)', maxWidth: 260 }} title={byText(p)}>{byText(p)}</td>
                          <td className="fit" style={{ textAlign: 'center' }}>
                            <button type="button" className="chip" disabled={p.status === 'duplicate'} title={p.status === 'ignored' ? 'Reprendre' : 'Ignorer'}
                              style={{ border: 0, background: 'var(--card-2)', color, cursor: p.status === 'duplicate' ? 'default' : 'pointer' }}
                              onClick={() => edit(i, { ignored: !edits[i]?.ignored })}>{st}</button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <aside className="panel" style={{ flex: '0 0 320px', background: '#171B20', padding: '16px', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
                <strong style={{ fontSize: 15 }}>Règles de reconnaissance</strong>
                <div className="scroll" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {[...data.rules, ...newRules].map((r) => (
                    <div key={r.id} style={{ borderRadius: 10, background: 'var(--card-2)', padding: '8px 12px', fontSize: 12 }}>
                      <div style={{ fontFamily: 'Consolas, monospace', color: 'var(--muted)' }}>contient « {r.pattern} »{newRules.includes(r as never) ? ' · nouvelle' : ''}</div>
                      <div style={{ fontWeight: 700 }}>→ {r.label ? `${r.label} · ` : ''}{cats.find((c) => c.id === r.categoryId)?.name}</div>
                    </div>
                  ))}
                  {!data.rules.length && !newRules.length && <span style={{ fontSize: 12, color: 'var(--muted)' }}>Aucune règle</span>}
                </div>
                <strong style={{ fontSize: 13, color: 'var(--ink-2)' }}>Intermédiaires retirés du libellé</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {data.settings.intermediaries.map((m) => <span key={m} className="chip" style={{ fontFamily: 'Consolas, monospace', background: 'var(--card-2)', color: 'var(--ink-2)' }}>{m}</span>)}
                </div>
              </aside>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="grow" style={{ fontSize: 13, color: 'var(--muted)' }}>
              {ok && mapped ? `${counts.matched} rapprochées · ${counts.new} ajoutées (dont ${finals.filter((p) => p.status === 'transfer').length} virements) · ${counts.ignored} ignorées · ${counts.review} à vérifier` : ''}
            </span>
            <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
            <button type="button" className="pill ac" disabled={!ok || !mapped || !finals.length} onClick={validate}>Valider l’import</button>
          </div>
        </>
      )}

      {step === 2 && loaded?.kind === 'trades' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="chip" style={{ height: 34, fontSize: 13, background: 'var(--card-2)', color: 'var(--ink)' }}>Fortuneo · avis d’opéré</span>
            <Select ariaLabel="Placement" className="selw" value={peaId} onChange={setPeaId} label={peaId ? accName(peaId) : 'Choisir le placement'}
              options={[{ value: '', label: 'Choisir…' }, ...data.accounts.filter((a) => a.type === 'investment' && !a.archived).map((a) => ({ value: a.id, label: a.name }))]} />
          </div>
          {!!failed.length && <div className="error">{failed.map((c) => `${c.label} : ${c.detail}`).join(' · ')}</div>}
          <table className="t">
            <thead><tr><th className="fit">Date</th><th className="grow" style={{ textAlign: 'left' }}>Titre</th><th className="fit">Sens</th><th className="fit">Quantité</th><th className="fit">Cours</th><th className="fit">Frais</th><th className="fit">Net</th><th className="fit">Statut</th></tr></thead>
            <tbody>{loaded.notices.map((n) => (
              <tr key={n.ref}>
                <td className="fit">{dm(n.date)}</td><td className="grow ell">{n.name} ({n.isin})</td><td className="fit">{n.side === 'buy' ? 'Achat' : 'Vente'}</td>
                <td className="fit" style={{ textAlign: 'right' }}>{n.quantity}</td><td className="fit" style={{ textAlign: 'right' }}>{n.unitPrice.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €</td>
                <td className="fit" style={{ textAlign: 'right' }}>{formatCents(n.feesCents)}</td><td className="fit" style={{ textAlign: 'right', fontWeight: 800 }}>{formatCents(n.netCents)}</td>
                <td className="fit">{data.trades.some((t) => t.ref === n.ref) ? 'Déjà importé' : 'Nouveau'}</td>
              </tr>
            ))}</tbody>
          </table>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
            <button type="button" className="pill ac" disabled={!peaId || !!failed.length} onClick={validateTrades}>Valider l’import</button>
          </div>
        </>
      )}

      {step === 2 && loaded?.kind === 'holdings' && (
        <>
          <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>Relevé de titres au {dm(loaded.holdings.date)} · lignes comparées aux achats enregistrés</span>
          <table className="t">
            <thead><tr><th className="grow" style={{ textAlign: 'left' }}>Titre</th><th className="fit">Parts (relevé)</th><th className="fit">Parts (appli)</th><th className="fit">Prix de revient</th><th className="fit">Cours</th></tr></thead>
            <tbody>{loaded.holdings.positions.map((p) => {
              const asset = data.assets.find((a) => a.isin === p.isin)
              const qty = data.trades.filter((t) => t.assetId === asset?.id && t.date <= loaded.holdings.date).reduce((s, t) => s + (t.side === 'buy' ? t.quantity : -t.quantity), 0)
              return (
                <tr key={p.isin}>
                  <td className="grow ell">{asset?.name ?? p.isin}</td><td className="fit" style={{ textAlign: 'right' }}>{p.quantity}</td>
                  <td className="fit" style={{ textAlign: 'right', color: qty === p.quantity ? 'var(--green)' : 'var(--orange)' }}>{qty}</td>
                  <td className="fit" style={{ textAlign: 'right' }}>{p.costPrice.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} €</td>
                  <td className="fit" style={{ textAlign: 'right' }}>{p.price.toLocaleString('fr-FR')} € au {dm(p.priceDate)}</td>
                </tr>
              )
            })}</tbody>
          </table>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" className="pill ac" onClick={onClose}>Fermer</button></div>
        </>
      )}

      {step === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, padding: '56px 0' }}>
          <strong style={{ fontSize: 18 }}>Import terminé</strong>
          <span style={{ color: 'var(--ink-2)' }}>{done}</span>
          <button type="button" className="pill ac" onClick={onClose}>Fermer</button>
        </div>
      )}
    </Modal>
  )
}
