// PDF → lignes de texte avec abscisses (pdf.js). Le module pdf.js est passé en paramètre : version navigateur dans l'appli,
// version Node dans les contrôles locaux. Les parseurs ne voient que des PdfLine, faciles à fabriquer dans les tests.
import type { PdfLine } from './common'

type TextItem = { str: string; transform: number[] }
type PdfJs = {
  getDocument: (src: { data: Uint8Array; verbosity?: number }) => {
    promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: unknown[] }> }> }>
  }
}
const SYMBOLS = /^[¨þ¢¾\s]*$/ // cases à cocher et puces dessinées en police symbole

/** Pages → lignes, de haut en bas ; deux morceaux à 2 points d'écart ou moins sont sur la même ligne. */
export async function pdfLines(pdfjs: PdfJs, data: Uint8Array): Promise<PdfLine[][]> {
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise
  const pages: PdfLine[][] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent()
    const lines: PdfLine[] = []
    for (const it of items as TextItem[]) {
      if (typeof it.str !== 'string' || SYMBOLS.test(it.str)) continue
      const x = it.transform[4], y = it.transform[5]
      const line = lines.find((l) => Math.abs(l.y - y) <= 2) ?? lines[lines.push({ y, items: [] }) - 1]
      line.items.push({ x, str: it.str.trim() })
    }
    for (const l of lines) l.items.sort((a, b) => a.x - b.x)
    pages.push(lines.sort((a, b) => b.y - a.y))
  }
  return pages
}
