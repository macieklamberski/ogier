import { describe, expect, it } from 'bun:test'
import { defaultSizes } from './defaults.js'
import { renderPattern } from './patterns.js'
import { dark } from './themes/dark.js'
import type { Pattern } from './types/card.js'
import type { Node } from './types/render.js'

const color = dark.pattern
const line = {
  fill: 'none',
  stroke: color,
  strokeWidth: 1,
}

const tileCases: Array<[Pattern, Node, number]> = [
  ['dots', { type: 'circle', props: { cx: 12, cy: 12, r: 2, fill: color } }, 0],
  [
    'stripes',
    { type: 'line', props: { x1: 0, y1: 0, x2: 0, y2: 24, stroke: color, strokeWidth: 1 } },
    45,
  ],
  ['grid', { type: 'path', props: { d: 'M0 0V24M0 0H24', ...line } }, 0],
  ['crosses', { type: 'path', props: { d: 'M12 6V18M6 12H18', ...line } }, 0],
  ['waves', { type: 'path', props: { d: 'M0 12Q12 4 24 12T48 12', ...line } }, 0],
  ['checks', { type: 'path', props: { d: 'M0 0H12V12H0ZM12 12H24V24H12Z', fill: color } }, 0],
]

const getParts = (svg: Node) => {
  const [defs, rail] = svg.props.children as [Node, Node]
  const [tile, ...fade] = defs.props.children as [Node, ...Array<Node>]

  return { tile, fade, rail }
}

describe('renderPattern', () => {
  it.each(tileCases)('should draw the %s tile at its default angle', (pattern, shape, angle) => {
    const { tile } = getParts(renderPattern({ pattern }, defaultSizes, dark))
    const expected = {
      patternTransform: `rotate(${angle})`,
      children: shape,
    }

    expect(tile.props).toMatchObject(expected)
  })

  it('should give the wave a tile two steps wide', () => {
    const { tile } = getParts(renderPattern({ pattern: 'waves' }, defaultSizes, dark))

    expect(tile.props).toMatchObject({ width: 48, height: 24 })
  })

  it('should size the rail from the sizes table and fade it in', () => {
    const sizes = {
      ...defaultSizes,
      cardHeight: 400,
      railWidth: 300,
      railStep: 10,
    }
    const result = renderPattern({ pattern: 'dots' }, sizes, dark)
    const { tile, rail } = getParts(result)

    expect(result.props).toMatchObject({ viewBox: '0 0 300 400', width: 300, height: 400 })
    expect(tile.props).toMatchObject({ width: 10, height: 10 })
    expect(rail.props).toMatchObject({ width: 300, height: 400, mask: 'url(#mask)' })
  })

  it('should rotate the tile by the given angle', () => {
    const { tile } = getParts(renderPattern({ pattern: 'stripes', angle: 90 }, defaultSizes, dark))

    expect(tile.props.patternTransform).toBe('rotate(90)')
  })

  it('should drop the fade when fade is false', () => {
    const result = renderPattern({ pattern: 'stripes', fade: false }, defaultSizes, dark)
    const { fade, rail } = getParts(result)

    const expected = {
      width: 600,
      height: 630,
      fill: 'url(#tile)',
    }

    expect(fade).toHaveLength(0)
    expect(rail.props).toEqual(expected)
  })
})
