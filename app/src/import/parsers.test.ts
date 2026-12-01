// Chaque format d'import sur des fixtures inventées (noms, montants et numéros fictifs), à l'image des vrais fichiers.
import { describe, expect, it } from 'vitest'
import { isValid, parseCsv, type PdfLine } from './common'
import { parseCaCsv } from './caCsv'
import { parseCaPdf } from './caPdf'
import { parsePaypal } from './paypal'
import { parseTricount } from './tricount'
import { parseHoldings, parseTradeNotice } from './fortuneo'

const failed = (p: { checks: { ok: boolean; label: string }[] }) => p.checks.filter((c) => !c.ok).map((c) => c.label)

describe('CSV', () => {
  it('lit guillemets, guillemets doublés, retours à la ligne dans un champ et fins de ligne Windows', () => {
    expect(parseCsv('a;"b\r\nc";"d ""e""";\r\n1;2;3;\n', ';')).toEqual([['a', 'b\r\nc', 'd "e"', ''], ['1', '2', '3', '']])
  })
})

// ---------- Crédit Agricole CSV ----------
const CA_CSV = [
  'Téléchargement du 01/12/2026;', '', '', 'MONSIEUR MARTIN JEAN', 'Compte de Dépôt carte n° 11122233412;', 'Solde au 01/12/2026 1 204,50 €', '',
  'Liste des opérations du compte entre le 01/11/2026 et le 30/11/2026;', '', "Date d'opération;Date valeur;Libellé;Débit euros;Crédit euros;",
  '28/11/2026;28/11/2026;"Prélèvement carte\nDEPENSES CARTE X0000 AU 27/11/26\n";60,50;;',
  '15/11/2026;15/11/2026;"Prélèvement\nPayPal Europe S.a.r.l. et Cie S. - PayPal - 1000000000001/PAYPAL\nREF1   ;LU00ZZZ0000\nREF1";9,99;;',
  '05/11/2026;05/11/2026;"Virement en votre faveur\nEMPLOYEUR SARL - SALAIRE NOVEMBRE\n";;1 850,00;',
  'MR MARTIN JEAN - Porteur;', ' carte n° 497000******0001', '',
  'Encours débité le 27 novembre 2026;-60.50 €', '', 'Date;Libellé;Débit euros;Crédit euros;',
  '03/11/2026;"SUMUP *CAFE DU COIN\n";4,50;;', '10/11/2026;"SUPERMARCHE 0042 PARIS\n";58,00;;', '12/11/2026;"REMBOURSEMENT BOUTIQUE\n";;2,00;',
  'Livret A carte n° 11122233965', 'Solde au 01/12/2026 3 000,00 €', '', "Date d'opération;Date valeur;Libellé;Débit euros;Crédit euros;",
  '20/11/2026;20/11/2026;"Virement en votre faveur\nVIR INST de MARTIN JEAN\n";;200,00;',
].join('\n')

describe('Crédit Agricole CSV', () => {
  it('lit les sections, masque les numéros, garde les références en note et contrôle le détail carte', () => {
    const p = parseCaCsv(CA_CSV)
    expect(failed(p)).toEqual([])
    expect(p.accounts.map((a) => [a.key, a.kind, a.mask])).toEqual([['412', 'bank', '412'], ['card', 'card', undefined], ['965', 'bank', '965']])
    expect(p.balances).toEqual([{ accountKey: '412', date: '2026-12-01', cents: 120450 }, { accountKey: '965', date: '2026-12-01', cents: 300000 }])
    const [settlement, paypal, salary, ...rest] = p.lines
    expect(settlement).toMatchObject({ date: '2026-11-28', amountCents: -6050, hint: 'card_settlement' })
    expect(paypal).toMatchObject({ amountCents: -999, hint: 'paypal_topup', details: 'REF1 ;LU00ZZZ0000 REF1' })
    expect(salary).toMatchObject({ amountCents: 185000, raw: 'Virement en votre faveur · EMPLOYEUR SARL - SALAIRE NOVEMBRE', counterparty: 'EMPLOYEUR SARL - SALAIRE NOVEMBRE' })
    expect(rest.map((l) => [l.accountKey, l.amountCents])).toEqual([['card', -450], ['card', -5800], ['card', 200], ['965', 20000]])
    expect(JSON.stringify(p)).not.toContain('11122233') // jamais le numéro complet
  })

  it('refuse un détail carte qui ne retombe pas sur l’encours débité', () => {
    const p = parseCaCsv(CA_CSV.replace('58,00', '57,00'))
    expect(isValid(p)).toBe(false)
    expect(p.checks.find((c) => !c.ok)?.detail).toBe('attendu 60,50 €, calculé 59,50 €')
  })
})

// ---------- Crédit Agricole PDF ----------
const L = (y: number, ...items: [number, string][]): PdfLine => ({ y, items: items.map(([x, str]) => ({ x, str })) })
const caPdf = (lastAmount = '80,00'): PdfLine[][] => [[
  L(818, [405, "Date d'arrêté : 24 Janvier 2025"]),
  L(816, [6, '000000'], [131, 'AQUITAINE']), // code de marge, à ignorer
  L(488, [14, 'Monsieur Jean Martin - Compte Chèque n° 11122233412']),
  L(457, [79, 'Libellé des opérations'], [437, 'Débit'], [519, 'Crédit']),
  L(435, [6, '000000'], [206, 'Ancien solde créditeur au'], [328, '24.12.2024'], [510, '1 000,00']),
  L(419, [19, '28.12'], [50, '28.12'], [79, 'Prlv'], [114, 'Dépenses Carte X0000 Au 27/12/24'], [433, '120,00']),
  L(395, [19, '05.01'], [50, '05.01'], [79, 'Virement'], [123, 'De Employeur Sarl'], [510, '1 850,00']),
  L(383, [79, 'Salaire janvier']),
  L(370, [19, '10.01'], [50, '10.01'], [79, 'Prlv'], [114, 'Paypal Europe S.a.r.l. et Cie S.'], [438, lastAmount]),
  L(358, [19, '12.01'], [48, 'Frais prélèvement impayé'], [540, '12,00']), // frais annoncés pour plus tard
  L(346, [319, 'Total des frais débité le 10.03.2025'], [540, '12,00']),
  L(330, [289, 'Total des opérations'], [433, '200,00'], [510, '1 850,00']),
  L(315, [202, 'Nouveau solde créditeur au 24.01.2025'], [510, '2 650,00']),
  L(280, [14, 'Mr Jean Martin - Visa Premier n° 497000xxxxxxxx01']),
  L(260, [79, 'Libellé des opérations'], [437, 'Débit'], [519, 'Crédit']),
  L(240, [19, '02.12'], [79, 'Boulangerie'], [156, '47 Agen'], [442, '20,00']),
  L(228, [19, '15.12'], [79, 'Supermarche 0042'], [156, 'Agen'], [433, '100,00']),
  L(200, [236, 'Montant prélevé au 28.12.2024'], [433, '120,00']),
]]

describe('Crédit Agricole PDF', () => {
  it('lit compte et carte, place débit et crédit d’après les colonnes, déduit l’année et contrôle les soldes', () => {
    const p = parseCaPdf(caPdf())
    expect(failed(p)).toEqual([])
    expect(p.accounts.map((a) => [a.key, a.kind])).toEqual([['412', 'bank'], ['card', 'card']])
    expect(p.lines.map((l) => [l.accountKey, l.date, l.amountCents, l.hint])).toEqual([
      ['412', '2024-12-28', -12000, 'card_settlement'], ['412', '2025-01-05', 185000, undefined], ['412', '2025-01-10', -8000, 'paypal_topup'],
      ['card', '2024-12-02', -2000, undefined], ['card', '2024-12-15', -10000, undefined],
    ])
    expect(p.lines[1].details).toBe('Salaire janvier')
    expect(p.balances).toEqual([{ accountKey: '412', date: '2024-12-24', cents: 100000 }, { accountKey: '412', date: '2025-01-24', cents: 265000 }])
  })

  it('refuse un relevé dont les soldes ne tombent pas juste', () => {
    expect(failed(parseCaPdf(caPdf('81,00')))).toEqual(['Compte Chèque : ancien solde + crédits − débits = nouveau solde', 'Compte Chèque : total des débits'])
    expect(failed(parseCaPdf([[L(10, [0, 'autre chose'])]]))).toEqual(['Format'])
  })
})

// ---------- PayPal ----------
const PP_HEADER = '"Date","Heure","Fuseau horaire","Description","Devise","Brut ","Frais ","Net","Solde","Numéro de transaction","Adresse email de l\'expéditeur","Nom","Nom de la banque","Compte bancaire","Montant des frais de livraison et de traitement","TVA","Numéro de facture","Numéro de la transaction de référence"'
const pp = (date: string, desc: string, cur: string, net: string, bal: string, id: string, name = '', ref = '', fee = '0,00') =>
  [date, '10:00:00', 'Europe/Berlin', desc, cur, net, fee, net, bal, id, '', name, '', '', '0,00', '0,00', '', ref].map((v) => `"${v}"`).join(',')
const PAYPAL = '﻿' + [
  PP_HEADER,
  pp('01/11/2026', 'Virement bancaire sur le compte PayPal', 'EUR', '9,99', '9,99', 'T1'),
  pp('01/11/2026', "Paiement préapprouvé d'un utilisateur de facture de paiement", 'EUR', '-9,99', '0,00', 'T2', 'Musique en ligne'),
  pp('05/11/2026', 'Paiement mobile', 'EUR', '25,00', '25,00', 'T3', 'Client Exemple'),
  pp('07/11/2026', 'Paiement Express Checkout', 'USD', '-10,00', '-10,00', 'T4', 'Boutique US'),
  pp('07/11/2026', 'Conversion de devise standard', 'USD', '10,00', '0,00', 'T5', '', 'T4'),
  pp('07/11/2026', 'Conversion de devise standard', 'EUR', '-9,20', '15,80', 'T6', '', 'T4'),
  pp('20/11/2026', "Retrait initié par l'utilisateur", 'EUR', '-15,80', '0,00', 'T7'),
].join('\r\n')

describe('PayPal', () => {
  it('un mouvement par opération, paiement en devise ramené à son montant en EUR, solde contrôlé ligne à ligne', () => {
    const p = parsePaypal(PAYPAL)
    expect(failed(p)).toEqual([])
    expect(p.lines.map((l) => [l.date, l.amountCents, l.hint, l.sourceRef, l.counterparty])).toEqual([
      ['2026-11-01', 999, 'paypal_topup', 'T1', undefined],
      ['2026-11-01', -999, undefined, 'T2', 'Musique en ligne'],
      ['2026-11-05', 2500, undefined, 'T3', 'Client Exemple'],
      ['2026-11-07', -920, undefined, 'T4', 'Boutique US'],
      ['2026-11-20', -1580, 'paypal_withdrawal', 'T7', undefined],
    ])
    expect(p.balances).toEqual([{ accountKey: 'paypal', date: '2026-11-20', cents: 0 }])
  })

  it('refuse un relevé dont un solde ne suit pas', () => {
    expect(failed(parsePaypal(PAYPAL.replace('"15,80","T6"', '"15,90","T6"')))).toContain('Solde EUR ligne après ligne')
    expect(() => parsePaypal('"a","b"\n"1","2"')).toThrow(/colonne « Date »/)
  })
})

// ---------- Tricount ----------
const TC = {
  expenses: [
    'date,type,description,category,paid_by,total,Alex Martin,Sam Durand',
    '2026-11-02,expense,Courses,GROCERIES,Alex Martin,46.20,23.10,23.10',
    '2026-11-03,expense,Restaurant,FOOD_AND_DRINK,Sam Durand,30.00,15.00,15.00',
    '2026-11-04,expense,Boulangerie,GROCERIES,Alex Martin,3.45,1.73,1.72', // partage impair
    '2026-11-05,expense,Cadeau,UNCATEGORIZED,Sam Durand,10.00,10.00,',
  ].join('\n'),
  reimbursements: 'date,type,description,category,paid_by,total,Alex Martin,Sam Durand\n2026-11-10,reimbursement,Remboursement,UNCATEGORIZED,Sam Durand,5.00,5.00,',
  // Tricount garde 1,725 / 1,725 : mon solde réel est 23,10 − 15,00 + 1,725 − 10,00 − 5,00 = −5,175, résumé arrondi à −5,17 ;
  // l'export, lui, m'a donné le centime impair (1,73) : −5,18 calculé, 1 centime d'écart toléré.
  summary: 'member,total_fronted,fair_share,fronted_for_others,reimbursements_received,reimbursements_sent,balance\nAlex Martin,49.65,49.82,0,5.00,0,-5.17\nSam Durand,40.00,34.83,0,0,5.00,5.17',
}

describe('Tricount', () => {
  it('effet sur mon solde = payé − ma part ; demi-centimes des partages impairs tolérés', () => {
    const p = parseTricount(TC, 'alex martin', 'Maison')
    expect(failed(p)).toEqual([])
    expect(p.lines.map((l) => [l.date, l.amountCents, l.hint, l.share?.paidByMe])).toEqual([
      ['2026-11-02', 2310, 'tricount_expense', true], ['2026-11-03', -1500, 'tricount_expense', false],
      ['2026-11-04', 172, 'tricount_expense', true], ['2026-11-05', -1000, 'tricount_expense', false],
      ['2026-11-10', -500, 'tricount_reimbursement', false],
    ])
    expect(p.checks[0].detail).toMatch(/écart d'arrondi de 1 centime/)
    expect(p.balances).toEqual([{ accountKey: 'tricount', date: '2026-11-10', cents: -517 }])
  })

  it('refuse un nom absent du groupe ou un solde qui ne tombe pas juste', () => {
    expect(failed(parseTricount(TC, 'Inconnu'))).toEqual(['Membre'])
    expect(failed(parseTricount({ ...TC, summary: TC.summary.replace('-5.17', '-6.17') }, 'Alex Martin'))).toEqual(['Solde du résumé Tricount'])
  })
})

// ---------- Fortuneo ----------
describe('Fortuneo', () => {
  it('avis d’opéré : achat lu et contrôlé', () => {
    const r = parseTradeNotice([[
      L(524, [102, '¢ TRACKER : ETF MONDE ACC (FR0000000001)']),
      L(505, [36, '04-05-2026'], [94, 'Référence'], [172, '26F0001']),
      L(494, [41, '10:01:02'], [94, 'Sens'], [172, 'Achat comptant - Exécution unique']),
      L(452, [94, 'Quantité'], [172, '18'], [219, 'Cours'], [360, '5,4870 €']),
      L(442, [219, 'Montant Brut'], [360, '98,77 €']),
      L(431, [219, 'Courtage et Commission'], [365, '0,99 €']),
      L(421, [219, 'Montant NET'], [358, '99,76 €'], [422, '99,76 €']),
    ]])
    expect(r.checks.filter((c) => !c.ok)).toEqual([])
    expect(r.notices).toEqual([{ name: 'ETF MONDE ACC', isin: 'FR0000000001', date: '2026-05-04', ref: '26F0001', side: 'buy', quantity: 18, unitPrice: 5.487, grossCents: 9877, feesCents: 99, netCents: 9976 }])
  })

  it('relevé de titres : ouverture, versements et lignes détenues', () => {
    const h = parseHoldings([[
      L(686, [28, 'ÉVALUATION DE PORTEFEUILLE']), L(674, [28, 'Au 30 septembre 2026']),
      L(556, [34, "Date d'ouverture de votre compte"], [304, '07-04-2026']),
      L(540, [34, 'Cumul de vos versements (**)'], [314, '600,00 €']),
      L(451, [143, 'FR0000000001'], [240, '100'], [280, '5,61'], [309, '29/09/26'], [391, '561,00'], [425, '561,00'], [477, '5,5230'], [544, '8,70']),
    ]])
    expect(h).toEqual({ date: '2026-09-30', openedOn: '2026-04-07', depositsCents: 60000, positions: [{ isin: 'FR0000000001', quantity: 100, price: 5.61, priceDate: '2026-09-29', costPrice: 5.523 }] })
    expect(parseHoldings([[L(1, [0, 'autre'])]])).toBeNull()
  })
})
