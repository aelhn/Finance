// Contrôle des imports sur les vrais relevés, lus sur place (cahier 6.6 bis) : npm run check:datas.
// Rien n'est copié ni écrit ; n'affiche que des compteurs et le résultat des contrôles. Sauté si le dossier n'existe pas (CI).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isValid, type Parsed } from '../src/import/common'
import { parseCaCsv } from '../src/import/caCsv'
import { parseCaPdf } from '../src/import/caPdf'
import { pdfLines } from '../src/import/pdf'
import { parsePaypal } from '../src/import/paypal'
import { parseTricount } from '../src/import/tricount'
import { parseHoldings, parseTradeNotice } from '../src/import/fortuneo'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { defaultData, serialize, uid, type Account, type Data } from '../src/data/schema'
import { recognize } from '../src/import/recognize'
import { applyImport, reconcile } from '../src/import/apply'

const DATAS = process.env.FINANCE_DATAS ?? 'C:/Users/Axel/Downloads/Finance_Conception/Datas'
const files = (dir: string, re: RegExp) => readdirSync(`${DATAS}/${dir}`).filter((f) => re.test(f)).map((f) => `${DATAS}/${dir}/${f}`)
const decode = (file: string, encoding: string) => new TextDecoder(encoding).decode(readFileSync(file))
function report(name: string, p: Parsed) {
  const hints: Record<string, number> = {}
  for (const l of p.lines) hints[l.hint ?? '-'] = (hints[l.hint ?? '-'] ?? 0) + 1
  const ko = p.checks.filter((c) => !c.ok).map((c) => `${c.label} : ${c.detail}`)
  console.log(`${name} · ${p.accounts.length} compte(s) · ${p.lines.length} lignes · ${p.checks.length} contrôles, ${ko.length} KO`, hints, ko)
}

describe.skipIf(!existsSync(DATAS))('vrais relevés', () => {
  it('Crédit Agricole CSV', () => {
    for (const f of files('Credit Agricole', /\.csv$/i)) {
      const p = parseCaCsv(decode(f, 'windows-1252'))
      report('CA CSV', p)
      expect(isValid(p)).toBe(true)
    }
  })

  it('Crédit Agricole PDF', async () => {
    let ok = 0, lines = 0
    for (const f of files('Credit Agricole', /\.pdf$/i)) {
      const p = parseCaPdf(await pdfLines(pdfjs, new Uint8Array(readFileSync(f))))
      lines += p.lines.length
      if (isValid(p)) ok++
      else report(f.split('_')[1].slice(0, 5) + ' ' + f.match(/du (\d\d-\d\d-\d{4})/)![1], p)
    }
    console.log(`CA PDF : ${ok} relevés justes sur ${files('Credit Agricole', /\.pdf$/i).length}, ${lines} lignes`)
    expect(ok).toBe(files('Credit Agricole', /\.pdf$/i).length)
  })

  it('PayPal CSV', () => {
    for (const f of files('Paypal', /\.csv$/i)) {
      const p = parsePaypal(decode(f, 'utf-8'))
      report('PayPal', p)
      expect(isValid(p)).toBe(true)
    }
  })

  it('Tricount CSV', () => {
    const read = (kind: string) => decode(files('Tricount', new RegExp(`_${kind}[.]csv$`))[0], 'utf-8')
    // Mon nom Tricount : réglé dans Paramètres dans l'appli ; ici FINANCE_TRICOUNT_NAME, sinon le payeur du premier
    // remboursement, lu dans le fichier (rien de personnel dans le code).
    const myName = process.env.FINANCE_TRICOUNT_NAME ?? read('reimbursements').split(/\r?\n/)[1].split(',')[4]
    const p = parseTricount({ expenses: read('expenses'), reimbursements: read('reimbursements'), summary: read('summary') }, myName)
    report('Tricount', p)
    console.log(p.checks.map((c) => `${c.label} : ${c.detail}`))
    expect(isValid(p)).toBe(true)
  })

  it('Fortuneo PDF', async () => {
    const pages = async (f: string) => pdfLines(pdfjs, new Uint8Array(readFileSync(f)))
    let notices = 0
    for (const f of files('Fortuneo', /^avis/i)) {
      const r = parseTradeNotice(await pages(f))
      notices += r.notices.length
      expect(r.checks.filter((c) => !c.ok)).toEqual([])
    }
    const holdings = await Promise.all(files('Fortuneo', /^releve-de-titres/i).map(async (f) => parseHoldings(await pages(f))))
    console.log(`Fortuneo : ${notices} avis justes ; relevés de titres :`, holdings.map((h) => `${h?.positions.length} ligne(s), ouverture ${h?.openedOn ? 'lue' : 'absente'}, versements ${h?.depositsCents ? 'lus' : 'absents'}`))
    expect(notices).toBe(files('Fortuneo', /^avis/i).length)
    for (const h of holdings) expect(h?.positions.length).toBeGreaterThan(0)
  })

  it('bout en bout, en mémoire : CA CSV puis PayPal puis Tricount', () => {
    const caText = decode(files('Credit Agricole', /\.csv$/i)[0], 'windows-1252')
    let d: Data = defaultData()
    d.settings.holderName = process.env.FINANCE_HOLDER ?? (/^(?:MONSIEUR|MADAME) (.+)$/m.exec(caText)?.[1] ?? '').trim()
    const acc = (name: string, type: Account['type'], mask?: string) => {
      const a: Account = { id: uid(), name, type, openingBalanceCents: 0, openingDate: '2023-01-01', archived: false, ...(mask ? { mask } : {}) }
      d.accounts.push(a)
      return a.id
    }
    const ca = parseCaCsv(caText)
    const map: Record<string, string> = {}
    for (const a of ca.accounts) map[a.key] = a.kind === 'card' ? acc('Carte', 'card_deferred') : acc(a.name, /livret/i.test(a.name) ? 'savings' : 'checking', a.mask)
    const pp = acc('PayPal', 'checking'), tc = acc('Tricount', 'shared')
    const step = (name: string, p: Parsed, accountOf: Record<string, string>) => {
      const props = recognize(d, p, accountOf)
      const count: Record<string, number> = {}
      for (const x of props) count[`${x.status}/${x.by}`] = (count[`${x.status}/${x.by}`] ?? 0) + 1
      d = applyImport(d, p, props, name)
      const gaps = reconcile(d, p, accountOf).map((r) => r.gapCents)
      console.log(name, count, 'écarts de solde (centimes, avant solde d’ouverture) :', gaps.slice(-4))
      expect(() => serialize(d)).not.toThrow()
    }
    step('CA CSV', ca, map)
    step('PayPal', parsePaypal(decode(files('Paypal', /\.csv$/i)[0], 'utf-8')), { paypal: pp })
    const read = (kind: string) => decode(files('Tricount', new RegExp(`_${kind}[.]csv$`))[0], 'utf-8')
    const myName = process.env.FINANCE_TRICOUNT_NAME ?? read('reimbursements').split(/\r?\n/)[1].split(',')[4]
    step('Tricount', parseTricount({ expenses: read('expenses'), reimbursements: read('reimbursements'), summary: read('summary') }, myName), { tricount: tc })
    // Second passage du même fichier : tout doit être reconnu comme doublon ou déjà rapproché, rien de nouveau.
    const again = recognize(d, parseCaCsv(caText), map)
    expect(again.filter((x) => x.status !== 'duplicate' && x.status !== 'matched')).toEqual([])
  })
})
