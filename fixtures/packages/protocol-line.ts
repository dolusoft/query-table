import {
  formatLine,
  parseLine,
  quoteLineValue,
  tokenizeLine,
  type LineList
} from '@dolusoft/query-protocol/line'

const list = {
  reservedKeys: ['source', 'no'],
  columns: [
    { field: 'port', type: 'integer', filterConditions: ['GreaterThanOrEqual'] },
    { field: 'user', filterDefaultCondition: 'Equal' }
  ]
} satisfies LineList
const text = `source:edge port:>=1024 user:${quoteLineValue('New User')}`
const parsed = parseLine(text, list)
document.body.textContent = JSON.stringify({
  text: formatLine(parsed.query, list),
  tokens: tokenizeLine(text),
  problems: parsed.problems
})
