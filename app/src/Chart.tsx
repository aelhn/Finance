// Courbe dans le temps (règle commune des graphes, ECRANS.md 0) : du début des données à aujourd'hui, zoom à la molette
// centré sur le pointeur, double-clic = tout afficher ; un point par mois au-delà de deux mois affichés, un point par jour
// en dessous ; infobulle au centime. Les graphes d'un même groupe zooment ensemble.
import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import { formatCents } from './data/money'

echarts.use([LineChart, GridComponent, TooltipComponent, DataZoomComponent, SVGRenderer]) // SVG : net, et capturable hors écran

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
