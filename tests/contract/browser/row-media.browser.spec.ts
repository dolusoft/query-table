import axe from 'axe-core'
import { afterEach, describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-vue'

import '../../../apps/playground/playground.css'
import RowMedia from '../../../apps/playground/examples/RowMedia.vue'
import { setTheme } from '../../../apps/playground/harness/theme'

// The "Logos & icons in rows" page (#307): a logo, a picture or an icon in
// the `cell-name` slot, in both views, at the size the page sets.

afterEach(() => {
  cleanup()
  setTheme(null)
})

const boxes = () => [...document.querySelectorAll<HTMLElement>('.row-media')]
const images = () => [
  ...document.querySelectorAll<HTMLImageElement>('.row-media > img')
]
const boxSizes = () =>
  new Set(
    boxes().map(box => {
      const { width, height } = box.getBoundingClientRect()
      return `${width}x${height}`
    })
  )
const choose = (id: string, value: string) =>
  userEvent.selectOptions(
    document.querySelector<HTMLSelectElement>(`#media-${id}`)!,
    value
  )

describe.each([
  { view: 'table', heads: 1 },
  { view: 'list', heads: 0 }
])('row media, $view view (C-121, C-128)', ({ view, heads }) => {
  test('every row has a 40 × 40 box, and the size and shape follow the page', async () => {
    await render(RowMedia)
    await choose('view', view)
    await expect
      .poll(() => document.querySelectorAll('thead').length)
      .toBe(heads)
    expect(boxes()).toHaveLength(6)
    expect(boxSizes()).toEqual(new Set(['40x40']))

    await choose('size', '56')
    await expect.poll(boxSizes).toEqual(new Set(['56x56']))
    await choose('size', '24')
    await expect.poll(boxSizes).toEqual(new Set(['24x24']))

    const radius = () => getComputedStyle(boxes()[0]).borderRadius
    const rounded = radius()
    await choose('shape', 'circle')
    await expect.poll(radius).not.toBe(rounded)
  })

  test('SVG files and a PNG load; the other rows draw an icon', async () => {
    await render(RowMedia)
    await choose('view', view)
    await expect
      .poll(() => images().map(image => image.naturalWidth > 0))
      .toEqual([true, true, true])
    expect(images().map(image => getComputedStyle(image).objectFit)).toEqual([
      'contain',
      'contain',
      'contain'
    ])
    expect(document.querySelectorAll('.row-media > svg')).toHaveLength(3)
  })

  test.each(['light', 'dark'] as const)(
    'has no axe violation, %s theme',
    async theme => {
      setTheme(theme)
      await render(RowMedia)
      await choose('view', view)
      await expect
        .poll(() => document.querySelectorAll('thead').length)
        .toBe(heads)
      const { violations } = await axe.run(
        document.querySelector('.qt-datatable')!,
        { resultTypes: ['violations'] }
      )
      expect(violations.map(violation => violation.id)).toEqual([])
    }
  )
})
