// Fortuneo (cahier 6.6 bis) : pas d'export tableur, deux sortes de PDF à format constant.
// · Avis d'opéré (un par ordre) : titre + ISIN, date, référence, sens, quantité, cours, brut, courtage, net.
//   Contrôles : quantité × cours = brut, brut ± courtage = net. La référence évite les doublons.
// · Relevé de titres (trimestriel) : date d'ouverture du PEA, cumul des versements, et par ligne quantité, cours, prix de
//   revient : sert à contrôler les quantités et le prix moyen calculés par l'appli.
import { amount, check, dmy, frenchDate, lineText, type Check, type PdfLine } from './common'

const ISIN = /\(?([A-Z]{2}[A-Z0-9]{9}\d)\)?/
const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'))

export type TradeNotice = {
  name: string; isin: string; date: string; ref: string; side: 'buy' | 'sell'
  quantity: number; unitPrice: number; grossCents: number; feesCents: number; netCents: number
}
export type Holdings = {
  date: string; openedOn?: string; depositsCents?: number
  positions: { isin: string; quantity: number; price: number; priceDate: string; costPrice: number }[]
}

export function parseTradeNotice(pages: PdfLine[][]): { notices: TradeNotice[]; checks: Check[] } {
  const lines = pages.flat().map(lineText)
  const notices: TradeNotice[] = [], checks: Check[] = []
  const after = (from: number, re: RegExp) => { for (let i = from; i < lines.length; i++) { const m = re.exec(lines[i]); if (m) return m } return null }
  lines.forEach((l, i) => {
    const isin = ISIN.exec(l)
    if (!isin || !/\(/.test(l)) return
    const name = l.slice(0, isin.index).replace(/^.*?TRACKER\s*:\s*/, '').replace(/^[¢\s]+/, '').trim()
    const dateRef = after(i, /(\d\d-\d\d-\d{4})\s+Référence\s+(\S+)/), side = after(i, /Sens\s+(Achat|Vente)/)
    const qty = after(i, /Quantité\s+([\d\s]+?)\s+Cours\s+([\d\s,]+)\s*€/)
    const gross = after(i, /Montant Brut\s+([\d\s,]+)\s*€/), fees = after(i, /Courtage et Commission\s+([\d\s,]+)\s*€/)
    const net = after(i, /Montant NET\s+([\d\s,]+)\s*€/)
    if (!dateRef || !side || !qty || !gross || !net) { checks.push({ label: `Avis ${isin[1]}`, ok: false, detail: 'champ introuvable' }); return }
    const n: TradeNotice = {
      name, isin: isin[1], date: dmy(dateRef[1]), ref: dateRef[2], side: side[1] === 'Achat' ? 'buy' : 'sell',
      quantity: num(qty[1]), unitPrice: num(qty[2]), grossCents: amount(gross[1]), feesCents: fees ? amount(fees[1]) : 0, netCents: amount(net[1]),
    }
    notices.push(n)
    checks.push(
      check(`Avis ${n.ref} : quantité × cours = brut`, n.grossCents, Math.round(n.quantity * n.unitPrice * 100)),
      check(`Avis ${n.ref} : brut ${n.side === 'buy' ? '+' : '−'} courtage = net`, n.netCents, n.grossCents + (n.side === 'buy' ? n.feesCents : -n.feesCents)),
    )
  })
  if (!notices.length && !checks.length) checks.push({ label: 'Format', ok: false, detail: 'avis d’opéré Fortuneo non reconnu' })
  return { notices, checks }
}

export function parseHoldings(pages: PdfLine[][]): Holdings | null {
  const lines = pages.flat()
  const texts = lines.map(lineText)
  const at = texts.find((t) => /^Au \d{1,2} \S+ \d{4}/.test(t))
  if (!at || !texts.some((t) => /ÉVALUATION DE PORTEFEUILLE/i.test(t))) return null
  const opened = texts.map((t) => /Date d'ouverture de votre compte\s+(\d\d-\d\d-\d{4})/.exec(t)).find(Boolean)
  const deposits = texts.map((t) => /Cumul de vos versements.*?([\d\s]+,\d\d)\s*€/.exec(t)).find(Boolean)
  const positions: Holdings['positions'] = []
  for (const l of lines) {
    const i = l.items.findIndex((it) => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(it.str))
    if (i < 0) continue
    const rest = l.items.slice(i + 1).map((it) => it.str)
    const priceDate = rest.findIndex((s) => /^\d\d\/\d\d\/\d\d$/.test(s))
    const cost = rest.find((s) => /^\d+,\d{4}$/.test(s)) // prix de revient : 4 décimales
    if (priceDate < 2 || !cost) continue
    positions.push({ isin: l.items[i].str, quantity: num(rest[0]), price: num(rest[priceDate - 1]), priceDate: dmy(rest[priceDate]), costPrice: num(cost) })
  }
  return { date: frenchDate(at), openedOn: opened ? dmy(opened[1]) : undefined, depositsCents: deposits ? amount(deposits[1]) : undefined, positions }
}
