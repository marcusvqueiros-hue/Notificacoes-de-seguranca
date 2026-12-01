import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart, HeatmapChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, MarkLineComponent, DataZoomComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsCoreOption, ECharts } from 'echarts/core'
import { useStore } from '../lib/store'

echarts.use([BarChart, LineChart, PieChart, HeatmapChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, MarkLineComponent, DataZoomComponent, CanvasRenderer])

export const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

export const palette = () => ({
  brand: css('--brand'),
  brand2: css('--brand-2'),
  accent: css('--accent'),
  good: css('--good'),
  warn: css('--warn'),
  muted: css('--muted'),
  text: css('--text'),
  line: css('--border'),
  surface: css('--surface'),
})

/** O Panel informa o título do quadro; o gráfico dentro dele usa esse título como nome para leitores de tela. */
export const ChartTitleContext = createContext('')

type Pt = number | { name?: string; value?: unknown } | undefined
const MAX_PTS = 12
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

/** Resume os dados do gráfico em texto (os valores que a imagem mostra), para quem não enxerga o canvas. */
function describeOption(option: EChartsCoreOption): string {
  const o = option as { xAxis?: unknown; yAxis?: unknown; series?: unknown }
  const first = <T,>(a: T | T[] | undefined) => (Array.isArray(a) ? a[0] : a)
  const axis = (a: unknown) => first(a as { type?: string; data?: unknown[] } | undefined)
  const x = axis(o.xAxis), y = axis(o.yAxis)
  const cats = (x?.type === 'category' ? x.data : y?.type === 'category' ? y.data : undefined) as string[] | undefined
  const series = ((Array.isArray(o.series) ? o.series : [o.series]) as { type?: string; name?: string; silent?: boolean; data?: Pt[] }[]).filter((s) => s && !s.silent && Array.isArray(s.data) && s.data.length)
  if (!series.length) return ''
  if (series.some((s) => s.type === 'heatmap')) return 'Mapa de calor com a quantidade por mês e por base.'
  return series.map((s) => {
    const pts = s.data!.map((d, i) => {
      const name = typeof d === 'object' && d?.name ? d.name : cats?.[i] ?? ''
      const raw = typeof d === 'object' ? d?.value : d
      return typeof raw === 'number' ? `${name ? `${name}: ` : ''}${num(raw)}` : ''
    }).filter(Boolean)
    const more = pts.length > MAX_PTS ? ` e mais ${pts.length - MAX_PTS}` : ''
    return `${s.name ? `${s.name} — ` : ''}${pts.slice(0, MAX_PTS).join('; ')}${more}.`
  }).join(' ')
}

interface Props {
  option: EChartsCoreOption
  height?: number | string
  onPick?: (name: string, params: { seriesName?: string; data?: unknown }) => void
  /** nome do gráfico para leitores de tela; padrão: título do Panel que o contém */
  label?: string
  /** monta já, sem esperar o gráfico chegar perto da área visível (usado na renderização fora da tela das fotografias) */
  eager?: boolean
}

export function Chart({ option, height = 260, onPick, label, eager }: Props) {
  const title = useContext(ChartTitleContext)
  const aria = useMemo(() => [label ?? title ?? '', describeOption(option)].filter(Boolean).join('. '), [label, title, option])
  const el = useRef<HTMLDivElement>(null)
  const inst = useRef<ECharts | null>(null)
  const pick = useRef(onPick)
  pick.current = onPick
  const theme = useStore((s) => s.theme)
  // gráficos fora da tela só são montados quando chegam perto dela (a Visão geral tem 8 de uma vez)
  const [ready, setReady] = useState(!!eager || typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (ready) return
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setReady(true) }, { rootMargin: '400px' })
    io.observe(el.current!)
    return () => io.disconnect()
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const chart = echarts.init(el.current!, undefined, { renderer: 'canvas' })
    inst.current = chart
    chart.on('click', (p) => {
      const name = (p.name as string) || String((p.data as { name?: string })?.name ?? '')
      if (name) pick.current?.(name, { seriesName: p.seriesName, data: p.data })
    })
    const ro = new ResizeObserver(() => chart.resize())
    ro.observe(el.current!)
    return () => {
      ro.disconnect()
      chart.dispose()
      inst.current = null
    }
  }, [ready])

  useEffect(() => {
    const p = palette()
    inst.current?.setOption(
      {
        backgroundColor: 'transparent',
        textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: p.muted },
        animationDuration: 700,
        animationEasing: 'cubicOut',
        tooltip: {
          backgroundColor: p.surface,
          borderColor: p.line,
          textStyle: { color: p.text, fontSize: 12 },
          extraCssText: 'box-shadow:0 12px 32px -8px rgba(0,0,0,.35);border-radius:10px;',
          confine: true,
        },
        ...option,
      },
      true,
    )
  }, [option, theme, ready])

  return <div ref={el} role="img" aria-label={aria || 'Gráfico'} style={{ height, width: '100%', cursor: onPick ? 'pointer' : 'default' }} />
}
