import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'

import type { FilterMenuSlotProps, TableLabels } from '@dolusoft/query-table'

import {
  makeColumns,
  makeQuery,
  mountTable,
  type Mounted
} from '../../support/mount-table'

let mounted: Mounted | null = null
const mountIt = (...args: Parameters<typeof mountTable>) => {
  mounted = mountTable(...args)
  return mounted
}

afterEach(() => {
  mounted?.wrapper.unmount()
  mounted = null
})

const everything = {
  filterable: true,
  sortable: true,
  hasSubtable: true,
  hasRightPanel: true,
  columns: [
    ...makeColumns(),
    { field: 'active', title: 'Active', type: 'bool' }
  ]
}
const menu = {
  slots: { 'filter-menu': (p: FilterMenuSlotProps) => h(p.trigger) }
}

const names = (m: Mounted) =>
  m.wrapper.findAll('[aria-label]').map(el => el.attributes('aria-label'))

describe('C-44 Labels', () => {
  it('names every control in English by default', () => {
    const m = mountIt(everything, menu)
    expect(names(m)).toEqual(
      expect.arrayContaining([
        'Clear all filters',
        'Filter Name',
        'Filter options for Name',
        'Expand row',
        'Open right panel'
      ])
    )
    expect(
      m.wrapper.findAll('select.qt-filter-input option').map(o => o.text())
    ).toEqual(['All', 'True', 'False'])
  })

  it('takes every text from the labels prop', () => {
    const m = mountIt(
      {
        ...everything,
        labels: {
          clearAllFilters: 'Tüm filtreleri temizle',
          expandRow: 'Satırı aç',
          openRightPanel: 'Paneli aç',
          filterInput: (column: string) => `${column} filtresi`,
          filterOptions: (column: string) => `${column} filtre seçenekleri`,
          boolAll: 'Tümü',
          boolTrue: 'Evet',
          boolFalse: 'Hayır'
        }
      },
      menu
    )
    const all = names(m)
    expect(all).toEqual(
      expect.arrayContaining([
        'Tüm filtreleri temizle',
        'Name filtresi',
        'Name filtre seçenekleri',
        'Satırı aç',
        'Paneli aç'
      ])
    )
    expect(all.filter(name => /Filter|Expand|Open|Clear/.test(name!))).toEqual(
      []
    )
    expect(m.wrapper.find('.qt-clear-all-button').attributes('title')).toBe(
      'Tüm filtreleri temizle'
    )
    expect(
      m.wrapper.findAll('select.qt-filter-input option').map(o => o.text())
    ).toEqual(['Tümü', 'Evet', 'Hayır'])
  })

  it('keeps the English default of an entry that is not given', () => {
    const m = mountIt({ ...everything, labels: { expandRow: 'Aç' } }, menu)
    expect(names(m)).toEqual(
      expect.arrayContaining(['Aç', 'Open right panel', 'Filter Name'])
    )
  })

  // 3.26: a separate test, so the ones above still compare with older builds.
  it('gives filterOptions the column and whether it is filtered', () => {
    const filtered = {
      ...everything,
      query: makeQuery({
        filters: [{ field: 'name', condition: 'Contains', value: 'a' }]
      })
    }
    const nameOf = (labels: Partial<TableLabels>) =>
      mountIt({ ...filtered, labels }, menu)
        .wrapper.find('th[data-field="name"] .qt-filter-button')
        .attributes('aria-label')
    expect(
      nameOf({
        filterOptions: (column, isFiltered) =>
          `${column} filtre seçenekleri${isFiltered ? ', filtreli' : ''}`
      })
    ).toBe('Name filtre seçenekleri, filtreli')
    // A function of the column alone, as before 3.26, stays valid.
    expect(
      nameOf({ filterOptions: column => `${column} filtre seçenekleri` })
    ).toBe('Name filtre seçenekleri')
  })

  // 3.1 (C-73): a separate test, so the ones above still compare with 3.0.0.
  it('names the reorder handles by moveColumn', () => {
    const handles = (m: Mounted) =>
      m.wrapper
        .findAll('.qt-reorder-handle')
        .map(el => el.attributes('aria-label'))
    expect(
      handles(
        mountIt({
          reorderable: true,
          columns: [{ field: 'city' }, ...makeColumns()]
        })
      )
    ).toEqual(['Move city', 'Move ID', 'Move Name', 'Move Age', 'Move Joined'])
    mounted?.wrapper.unmount()
    expect(
      handles(
        mountIt({
          reorderable: true,
          columns: [{ field: 'name', title: 'Name' }],
          labels: { moveColumn: (column: string) => `${column} sütununu taşı` }
        })
      )
    ).toEqual(['Name sütununu taşı'])
  })

  const filtered = {
    filterable: true,
    columns: makeColumns(),
    query: makeQuery({
      filters: [
        { field: 'name', condition: 'StartsWith', value: 'a' },
        { field: 'age', condition: 'GreaterThan', value: 20 },
        { field: 'age', condition: 'LessThan', value: 40 },
        { field: 'joined', condition: 'GreaterThan', value: '2024-01-01' }
      ]
    })
  }
  const conditionTexts = (m: Mounted): Record<string, string> =>
    Object.fromEntries(
      m.wrapper
        .findAll('th[data-field]')
        .filter(th => th.find('.qt-filter-condition').exists())
        .map((th): [string, string] => [
          th.attributes('data-field') ?? '',
          th.find('.qt-filter-condition').text()
        ])
    )
  const menuSpy = () => {
    const seen: Record<string, FilterMenuSlotProps['conditions']> = {}
    return {
      seen,
      slots: {
        'filter-menu': (p: FilterMenuSlotProps) => {
          seen[p.column.field] = p.conditions
          return h(p.trigger)
        }
      }
    }
  }

  it('writes the condition label in English by default', () => {
    const spy = menuSpy()
    const m = mountIt(filtered, { slots: spy.slots })
    expect(conditionTexts(m)).toEqual({
      name: 'Starts With',
      age: 'Greater Than (>) (2)',
      joined: 'After (>)'
    })
    expect(spy.seen.name.map(o => o.label)).toEqual([
      'Contains',
      'Not Contains',
      'Equal (=)',
      'Not Equal (≠)',
      'Starts With',
      'Ends With'
    ])
    expect(spy.seen.joined.map(o => o.label)).toEqual([
      'Equal (=)',
      'Not Equal (≠)',
      'After (>)',
      'Before (<)'
    ])
  })

  // 3.2: a separate test, so the ones above still compare with 3.1.0.
  it('takes the condition label from filterCondition', () => {
    const turkish: Record<string, string> = {
      Contains: 'İçerir',
      NotContains: 'İçermez',
      Equal: 'Eşit',
      NotEqual: 'Eşit değil',
      StartsWith: 'İle başlar',
      EndsWith: 'İle biter',
      GreaterThan: 'Büyük',
      LessThan: 'Küçük'
    }
    const calls: [string, string][] = []
    const spy = menuSpy()
    const m = mountIt(
      {
        ...filtered,
        labels: {
          filterCondition: (condition: string, type: string) => {
            calls.push([condition, type])
            if (type === 'date' && condition === 'GreaterThan') {
              return 'Sonra'
            }
            return turkish[condition] ?? condition
          }
        }
      },
      { slots: spy.slots }
    )
    expect(conditionTexts(m)).toEqual({
      name: 'İle başlar',
      age: 'Büyük (2)',
      joined: 'Sonra'
    })
    expect(calls).toEqual(
      expect.arrayContaining([
        ['StartsWith', 'string'],
        ['GreaterThan', 'number'],
        ['GreaterThan', 'date']
      ])
    )
    expect(spy.seen.name.map(o => o.label)).toEqual([
      'İçerir',
      'İçermez',
      'Eşit',
      'Eşit değil',
      'İle başlar',
      'İle biter'
    ])
    expect(spy.seen.joined).toEqual([
      { value: 'Equal', label: 'Eşit' },
      { value: 'NotEqual', label: 'Eşit değil' },
      { value: 'GreaterThan', label: 'Sonra' },
      { value: 'LessThan', label: 'Küçük' }
    ])
    expect(m.wrapper.text()).not.toMatch(/Starts With|Greater Than|After/)
  })

  // 3.2: a separate test, so the ones above still compare with 3.1.0.
  it('rewrites the condition label when labels change', async () => {
    const m = mountIt(filtered)
    expect(conditionTexts(m).name).toBe('Starts With')
    await m.wrapper.setProps({
      labels: { filterCondition: () => 'Başlar' }
    })
    expect(conditionTexts(m)).toEqual({
      name: 'Başlar',
      age: 'Başlar (2)',
      joined: 'Başlar'
    })
    await m.wrapper.setProps({ labels: {} })
    expect(conditionTexts(m)).toEqual({
      name: 'Starts With',
      age: 'Greater Than (>) (2)',
      joined: 'After (>)'
    })
  })

  it('names the selection checkboxes by selectRow and selectAllRows', () => {
    const checkboxNames = (m: Mounted) => [
      m.wrapper.find('.qt-select-all').attributes('aria-label'),
      ...m.wrapper
        .findAll('.qt-select-row')
        .map(el => el.attributes('aria-label'))
    ]
    const english = mountIt({ selection: {}, rowKey: 'id' })
    expect(new Set(checkboxNames(english))).toEqual(
      new Set(['Select all rows', 'Select row'])
    )
    english.wrapper.unmount()
    const turkish = mountIt({
      selection: {},
      rowKey: 'id',
      labels: { selectRow: 'Satırı seç', selectAllRows: 'Tüm satırları seç' }
    })
    expect(new Set(checkboxNames(turkish))).toEqual(
      new Set(['Tüm satırları seç', 'Satırı seç'])
    )
  })

  it('names a column without a title by its field', () => {
    const m = mountIt({ filterable: true, columns: [{ field: 'city' }] }, menu)
    expect(names(m)).toEqual(['Filter city', 'Filter options for city'])
  })
})

describe('C-45 Header semantics', () => {
  it('marks every header cell as a column header', () => {
    const m = mountIt(everything)
    const cells = m.wrapper.findAll('thead th')
    // The columns and the utility cell that holds the clear-all button.
    expect(cells.length).toBe(everything.columns.length + 1)
    expect(cells.map(th => th.attributes('scope'))).toEqual(
      cells.map(() => 'col')
    )
    expect(cells[0].find('.qt-clear-all-button').exists()).toBe(true)
  })

  it('draws an empty utility header cell as a td, not an empty th', () => {
    const m = mountIt({ ...everything, filterable: false })
    expect(m.wrapper.findAll('thead th')).toHaveLength(
      everything.columns.length
    )
    const empty = m.wrapper.findAll('thead td')
    expect(empty).toHaveLength(2)
    expect(empty.map(td => td.element.childElementCount)).toEqual([0, 0])
  })

  it('names a sort button by its field when the column has no title', () => {
    const m = mountIt({
      sortable: true,
      columns: [{ field: 'city' }, { field: 'name', title: 'Name' }]
    })
    const buttons = m.wrapper.findAll('.qt-sort')
    expect(buttons[0].attributes('aria-label')).toBe('city')
    // A title is the button's own text, so it needs no aria-label.
    expect(buttons[1].attributes('aria-label')).toBeUndefined()
    expect(buttons[1].text()).toBe('Name')
  })
})
