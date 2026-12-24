import type { Background, Pattern, Sizes, Theme } from './types/card.js'
import type { Node } from './types/render.js'

type Tile = (sizes: Sizes, color: string) => { width: number; height: number; shape: Node }

// Each tile is railStep square, except the wave, which is two steps wide for a long, shallow
// swell, and repeats in both directions.
const tiles: Record<Pattern, Tile> = {
  dots: ({ railStep, railDotRadius }, fill) => {
    const center = railStep / 2
    const shape = { type: 'circle', props: { cx: center, cy: center, r: railDotRadius, fill } }

    return { width: railStep, height: railStep, shape }
  },
  stripes: ({ railStep, railStrokeWidth }, stroke) => {
    const props = { x1: 0, y1: 0, x2: 0, y2: railStep, stroke, strokeWidth: railStrokeWidth }

    return { width: railStep, height: railStep, shape: { type: 'line', props } }
  },
  grid: ({ railStep, railStrokeWidth }, stroke) => {
    const d = `M0 0V${railStep}M0 0H${railStep}`
    const props = { d, fill: 'none', stroke, strokeWidth: railStrokeWidth }

    return { width: railStep, height: railStep, shape: { type: 'path', props } }
  },
  crosses: ({ railStep, railStrokeWidth }, stroke) => {
    const center = railStep / 2
    const arm = railStep / 4
    const d = `M${center} ${center - arm}V${center + arm}M${center - arm} ${center}H${center + arm}`
    const props = { d, fill: 'none', stroke, strokeWidth: railStrokeWidth }

    return { width: railStep, height: railStep, shape: { type: 'path', props } }
  },
  waves: ({ railStep, railStrokeWidth }, stroke) => {
    const width = railStep * 2
    const middle = railStep / 2
    const crest = railStep / 3
    const d = `M0 ${middle}Q${width / 4} ${middle - crest} ${width / 2} ${middle}T${width} ${middle}`
    const props = { d, fill: 'none', stroke, strokeWidth: railStrokeWidth }

    return { width, height: railStep, shape: { type: 'path', props } }
  },
  checks: ({ railStep }, fill) => {
    const half = railStep / 2
    const d = `M0 0H${half}V${half}H0ZM${half} ${half}H${railStep}V${railStep}H${half}Z`

    return { width: railStep, height: railStep, shape: { type: 'path', props: { d, fill } } }
  },
}

const fadeStops = [
  { type: 'stop', props: { offset: 0, stopColor: '#000' } },
  { type: 'stop', props: { offset: 1, stopColor: '#fff' } },
]

// The rail is railWidth by cardHeight, pinned to the right edge, and the fade runs from clear
// on its left edge to full on the right, so the pattern rises behind the text without touching it.
// It is an element, not markup, because satori then turns the theme's color into one resvg reads.
export const renderPattern = (
  background: Extract<Background, { pattern: Pattern }>,
  sizes: Sizes,
  theme: Theme,
): Node => {
  const { pattern, angle = pattern === 'stripes' ? 45 : 0, fade = true } = background
  const { railWidth: width, cardHeight: height } = sizes
  const { shape, ...tileSize } = tiles[pattern](sizes, theme.pattern)
  const tileProps = {
    id: 'tile',
    ...tileSize,
    patternUnits: 'userSpaceOnUse',
    patternTransform: `rotate(${angle})`,
    children: shape,
  }
  const defs: Array<Node> = [{ type: 'pattern', props: tileProps }]

  if (fade) {
    const mask = { type: 'rect', props: { width, height, fill: 'url(#fade)' } }

    defs.push(
      {
        type: 'linearGradient',
        props: { id: 'fade', x1: 0, y1: 0, x2: 1, y2: 0, children: fadeStops },
      },
      { type: 'mask', props: { id: 'mask', children: mask } },
    )
  }

  const rail = { width, height, fill: 'url(#tile)', ...(fade ? { mask: 'url(#mask)' } : {}) }
  const children = [
    { type: 'defs', props: { children: defs } },
    { type: 'rect', props: rail },
  ]

  return { type: 'svg', props: { viewBox: `0 0 ${width} ${height}`, width, height, children } }
}
