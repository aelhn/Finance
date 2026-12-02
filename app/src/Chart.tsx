// Courbe dans le temps (règle commune des graphes, ECRANS.md 0) : du début des données à aujourd'hui, zoom à la molette
// centré sur le pointeur, double-clic = tout afficher ; un point par mois au-delà de deux mois affichés, un point par jour
// en dessous ; infobulle au centime. Les graphes d'un même groupe zooment ensemble.
import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { formatCents } from './data/money'

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, DataZoomComponent, MarkLineComponent, SVGRenderer]) // SVG : net, et capturable hors écran

type Point = [string, number] // [AAAA-MM-JJ, centimes]
const DAY_SPAN = 62 // jours affichés au plus pour passer à un point par jour

/** Un point par fin de mois, plus le premier et le dernier jour (la courbe couvre tout l'axe). */
export function monthly(series: Point[]): Point[] {
  return series.filter((p, i) => i === 0 || i === series.length - 1 || series[i + 1][0].slice(0, 7) !== p[0].slice(0, 7))
}
const fr = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', o)

// alwaysDaily : courbe qui n'a de sens qu'au jour (carte à débit différé, remise à 0 chaque fin de mois).
export function TimeChart({ series, color, group, onZoom, alwaysDaily }: { series: Point[]; color: string; group?: string; onZoom?: (zoomed: boolean) => void; alwaysDaily?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const zoomCb = useRef(onZoom)
  useEffect(() => { zoomCb.current = onZoom })

  useEffect(() => {
    const el = box.current
    if (!el || !series.length) return
    const chart = echarts.init(el, undefined, { renderer: 'svg' })
    const first = Date.parse(series[0][0]), last = Date.parse(series.at(-1)![0])
    let daily = false
    // Tout en UTC (données, axe, étiquettes) : un jour « AAAA-MM-JJ » lu en heure locale tomberait la veille de l'axe.
    const data = (d: boolean) => (d || alwaysDaily ? series : monthly(series)).map(([day, cents]) => [Date.parse(day), cents / 100])
    const iso = (v: number) => new Date(v).toISOString().slice(0, 10)
    chart.setOption({
      useUTC: true,
      animationDuration: 700,
      grid: { left: 0, right: 0, top: 8, bottom: 22, outerBoundsMode: 'none' }, // la courbe va d'un bord à l'autre de la carte
      xAxis: {
        type: 'time', min: first, max: last, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
        axisLabel: { color: '#939CA8', fontSize: 11, fontFamily: 'Manrope Variable', hideOverlap: true, alignMinLabel: 'left', alignMaxLabel: 'right',
          formatter: (v: number) => fr(iso(v), daily || alwaysDaily && last - first < DAY_SPAN * 86400000 ? { day: 'numeric', month: 'short' } : { month: 'short', year: '2-digit' }) },
      },
      yAxis: { type: 'value', scale: true, show: false },
      tooltip: {
        trigger: 'axis', backgroundColor: '#1A1E24', borderColor: '#333B46', textStyle: { color: '#EDF1F6', fontFamily: 'Manrope Variable', fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: '#333B46' } },
        formatter: (ps: { value: [number, number] }[]) => {
          const [t, euros] = ps[0].value
          return `${fr(iso(t), { day: 'numeric', month: 'long', year: 'numeric' })}<br/><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span><b>${formatCents(Math.round(euros * 100))}</b>`
        },
      },
      dataZoom: [{ type: 'inside', zoomOnMouseWheel: true, moveOnMouseMove: true, minValueSpan: 7 * 86400000 }],
      series: [{
        type: 'line', data: data(false), showSymbol: false, smooth: false, lineStyle: { color, width: 2 }, itemStyle: { color },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: `${color}55` }, { offset: 1, color: `${color}08` }]) },
      }],
    })
    chart.on('datazoom', () => {
      const z = (chart.getOption().dataZoom as { start: number; end: number }[])[0]
      const span = ((last - first) * (z.end - z.start)) / 100 / 86400000
      if ((span <= DAY_SPAN) !== daily) { daily = !daily; chart.setOption({ series: [{ data: data(daily) }] }) }
      zoomCb.current?.(z.start > 0 || z.end < 100)
    })
    el.ondblclick = () => chart.dispatchAction({ type: 'dataZoom', start: 0, end: 100 })
    if (group) { chart.group = group; echarts.connect(group) }
    const ro = new ResizeObserver(() => chart.resize())
    ro.observe(el)
    return () => { ro.disconnect(); chart.dispose() }
  }, [series, color, group, alwaysDaily])

  return <div ref={box} style={{ width: '100%', height: '100%', minHeight: 0 }} />
}

/** « Tout afficher » : remet tous les graphes du groupe à la vue complète. */
export function resetZoom(group: string) {
  const el = document.querySelector<HTMLElement>(`[data-chart-group="${group}"] [_echarts_instance_]`) // un seul suffit : ils sont liés
  const chart = el && echarts.getInstanceByDom(el)
  chart?.dispatchAction({ type: 'dataZoom', start: 0, end: 100 })
}

/** Barres par mois (CA) : montant au-dessus de chaque barre, zoom à la molette, couleur par barre ; double-clic = tout. */
export function MonthBars({ bars }: { bars: { label: string; cents: number; color: string; strong?: boolean }[] }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el || !bars.length) return
    const chart = echarts.init(el, undefined, { renderer: 'svg' })
    const visible = Math.min(bars.length, 15) // au plus 15 mois affichés d'emblée, les plus récents
    chart.setOption({
      animationDuration: 700,
      grid: { left: 0, right: 0, top: 22, bottom: 24, outerBoundsMode: 'none' },
      xAxis: { type: 'category', data: bars.map((b) => b.label), axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: '#C4CCD6', fontSize: 12, fontFamily: 'Manrope Variable', interval: 0,
          formatter: (v: string, i: number) => (bars[i]?.strong ? `{b|${v}}` : v), rich: { b: { fontWeight: 800, color: '#EDF1F6' } } } },
      yAxis: { type: 'value', show: false },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(255,255,255,.03)' } }, backgroundColor: '#1A1E24', borderColor: '#333B46',
        textStyle: { color: '#EDF1F6', fontFamily: 'Manrope Variable', fontSize: 12 }, formatter: (ps: { dataIndex: number }[]) => `${bars[ps[0].dataIndex].label}<br/><b>${formatCents(bars[ps[0].dataIndex].cents)}</b>` },
      dataZoom: [{ type: 'inside', startValue: bars.length - visible, endValue: bars.length - 1, zoomOnMouseWheel: true, moveOnMouseMove: true, minValueSpan: 3 }],
      series: [{
        type: 'bar', barMaxWidth: 56, barCategoryGap: '28%',
        data: bars.map((b) => ({ value: b.cents / 100, itemStyle: { color: b.color, borderRadius: [8, 8, 2, 2] } })),
        label: { show: true, position: 'top', color: '#939CA8', fontSize: 11, fontWeight: 700, fontFamily: 'Manrope Variable', formatter: (p: { value: number }) => (p.value ? `${Math.round(p.value)} €` : '') },
      }],
    })
    el.ondblclick = () => chart.dispatchAction({ type: 'dataZoom', startValue: 0, endValue: bars.length - 1 })
    const ro = new ResizeObserver(() => chart.resize())
    ro.observe(el)
    return () => { ro.disconnect(); chart.dispose() }
  }, [bars])
  return <div ref={box} style={{ width: '100%', height: '100%', minHeight: 0 }} />
}

export type Curve = { name: string; color: string; points: [string, number][]; dashed?: boolean; step?: boolean; hidden?: boolean }
/** Plusieurs courbes dans le temps (Investissement) : axe des montants visible, pointillés en marches pour « versé »,
 *  repère vertical facultatif, infobulle au centime ; molette = zoom, double-clic = tout afficher. */
export function MultiChart({ curves, mark, zoom = true }: { curves: Curve[]; mark?: { date: string; label: string }; zoom?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    const shown = curves.filter((c) => !c.hidden && c.points.length)
    if (!el || !shown.length) return
    const chart = echarts.init(el, undefined, { renderer: 'svg' })
    const days = shown.flatMap((c) => c.points.map(([d]) => Date.parse(d)))
    const first = Math.min(...days), last = Math.max(...days)
    const iso = (v: number) => new Date(v).toISOString().slice(0, 10)
    const span = (last - first) / 86400000
    chart.setOption({
      useUTC: true, animationDuration: 700,
      grid: { left: 56, right: 8, top: 26, bottom: 24, outerBoundsMode: 'none' },
      xAxis: { type: 'time', min: first, max: last, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
        axisLabel: { color: '#939CA8', fontSize: 11, fontFamily: 'Manrope Variable', hideOverlap: true, alignMinLabel: 'left', alignMaxLabel: 'right',
          formatter: (v: number) => fr(iso(v), span > 400 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }) } },
      yAxis: { type: 'value', axisLabel: { color: '#939CA8', fontSize: 10, fontFamily: 'Manrope Variable', formatter: (v: number) => `${Math.round(v).toLocaleString('fr-FR')} €` },
        splitLine: { lineStyle: { color: '#222830' } } },
      tooltip: {
        trigger: 'axis', backgroundColor: '#1A1E24', borderColor: '#333B46', textStyle: { color: '#EDF1F6', fontFamily: 'Manrope Variable', fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: '#333B46' } },
        formatter: (ps: { seriesName: string; color: string; value: [number, number] }[]) => `${fr(iso(ps[0].value[0]), { day: 'numeric', month: 'long', year: 'numeric' })}<br/>` +
          ps.map((p) => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};margin-right:6px"></span>${p.seriesName} <b>${formatCents(Math.round(p.value[1] * 100))}</b>`).join('<br/>'),
      },
      dataZoom: zoom ? [{ type: 'inside', zoomOnMouseWheel: true, moveOnMouseMove: true, minValueSpan: 7 * 86400000 }] : [],
      series: shown.map((c, i) => ({
        name: c.name, type: 'line', showSymbol: false, step: c.step ? 'end' : false, color: c.color,
        lineStyle: { color: c.color, width: c.dashed ? 1.5 : 2, type: c.dashed ? 'dashed' : 'solid' },
        data: c.points.map(([d, v]) => [Date.parse(d), v / 100]),
        ...(i === 0 && mark && Date.parse(mark.date) <= last ? {
          markLine: { symbol: 'none', silent: true, lineStyle: { color: '#4A5260', type: 'dotted' }, label: { formatter: mark.label, color: '#C4CCD6', fontSize: 11, position: 'end', rotate: 0, distance: 4 }, data: [{ xAxis: Date.parse(mark.date) }] },
        } : {}),
      })),
    })
    el.ondblclick = () => chart.dispatchAction({ type: 'dataZoom', start: 0, end: 100 })
    const ro = new ResizeObserver(() => chart.resize())
    ro.observe(el)
    return () => { ro.disconnect(); chart.dispose() }
  }, [curves, mark, zoom])
  return <div ref={box} style={{ width: '100%', height: '100%', minHeight: 0 }} />
}
