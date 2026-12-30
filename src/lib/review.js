// The end-of-month review: what was unusual, what's a habit, what repeats, and what you'll change.
//
// Answers are rows in the sheet's Settings tab, sent one by one like the savings (see savings.js):
//   worth:<entry id>            was this buy worth it
//   change:<month>:<category>   a limit you picked for that month. It's also set as that month's goal.

import { average, expensesIn, placeKey, round2, shiftMonth, sum, topPlaces, totalsByCategory } from './calc.js'

// Map.groupBy is missing on phones that aren't fully up to date
const groupBy = (list, keyOf) => {
  const out = new Map()
  for (const x of list) out.set(keyOf(x), [...(out.get(keyOf(x)) || []), x])
  return out
}

const repeats = (t, ix) => t.id.startsWith('r-') || ix.groupOf(t.categoryId)?.id === 'subscriptions'

export const roundTo5 = (n) => Math.max(5, Math.round(n / 5) * 5)

// Each category against its average over the three months before, biggest difference first.
// Small wobbles are left out: it has to be $10 and 15% away from usual.
export function whatChanged(txs, ym) {
  const before = [1, 2, 3].map((i) => expensesIn(txs, shiftMonth(ym, -i))).filter((rows) => rows.length).map(totalsByCategory)
  if (!before.length) return { months: 0, usual: 0, up: [], down: [] }
  const now = totalsByCategory(expensesIn(txs, ym))
  const ids = new Set([...Object.keys(now), ...before.flatMap(Object.keys)])
  const rows = [...ids].map((id) => {
    const usual = average(before.map((m) => m[id] || 0))
    const spent = now[id] || 0
    return { id, spent, usual, diff: round2(spent - usual) }
  }).filter((r) => Math.abs(r.diff) >= 10 && Math.abs(r.diff) >= r.usual * 0.15)
  return {
    months: before.length,
    usual: average(before.map((m) => sum(Object.values(m)))),
    up: rows.filter((r) => r.diff > 0).sort((a, b) => b.diff - a.diff),
    down: rows.filter((r) => r.diff < 0).sort((a, b) => a.diff - b.diff),
  }
}

// Categories you paid for four times or more, and what going about a third less often would save.
export function habits(txs, ym, ix) {
  const byCat = groupBy(expensesIn(txs, ym).filter((t) => !repeats(t, ix)), (t) => t.categoryId)
  return [...byCat].filter(([, rows]) => rows.length >= 4).map(([id, rows]) => {
    const total = sum(rows, (t) => t.amount)
    const each = total / rows.length
    const fewer = Math.max(1, Math.round(rows.length / 3))
    const [top] = topPlaces(rows, 1, 'visits')
    return { id, total, times: rows.length, each: round2(each), fewer, saves: round2(fewer * each), place: top?.visits > 1 ? top : null }
  }).sort((a, b) => b.saves - a.saves)
}

// Places in the same category where a visit costs clearly less than at the one you go to most.
export function swaps(txs, ym, ix) {
  const recent = [0, 1, 2].flatMap((i) => expensesIn(txs, shiftMonth(ym, -i))).filter((t) => t.place && !repeats(t, ix))
  const now = new Set(expensesIn(txs, ym).map((t) => placeKey(t.place || '')))
  return [...groupBy(recent, (t) => t.categoryId)].flatMap(([id, rows]) => {
    const places = topPlaces(rows, 50, 'visits').filter((p) => p.visits >= 2).map((p) => ({ ...p, each: round2(p.total / p.visits) }))
    const usual = places.find((p) => now.has(placeKey(p.place)))
    const cheaper = usual && places.filter((p) => p.each <= usual.each * 0.75 && usual.each - p.each >= 2).sort((a, b) => a.each - b.each)[0]
    return cheaper ? [{ id, from: usual, to: cheaper, saves: round2(usual.each - cheaper.each) }] : []
  }).sort((a, b) => b.saves - a.saves)
}

// What leaves every month by itself: the monthly items, and subscriptions logged by hand.
export function everyMonth(txs, ym, ix, recurring = []) {
  const items = recurring.filter((r) => r.type === 'expense' && !r.stopped)
    .map((r) => ({ key: r.id, name: r.place || r.note || ix.byId[r.categoryId]?.name, amount: r.amount }))
  const byHand = expensesIn(txs, ym).filter((t) => !t.id.startsWith('r-') && repeats(t, ix))
  for (const [id, rows] of groupBy(byHand, (t) => t.categoryId)) {
    items.push({ key: id, name: ix.byId[id]?.name || id, amount: sum(rows, (t) => t.amount) })
  }
  return items.sort((a, b) => b.amount - a.amount)
}

export const biggestBuys = (txs, ym, ix) => expensesIn(txs, ym).filter((t) => !repeats(t, ix)).sort((a, b) => b.amount - a.amount).slice(0, 5)

// the limits picked for a month, with what was really spent
export function changesFor(settings, ym, txs) {
  const spent = totalsByCategory(expensesIn(txs, ym))
  const start = `change:${ym}:`
  return Object.entries(settings).filter(([key, v]) => key.startsWith(start) && v)
    .map(([key, v]) => ({ ...v, id: key.slice(start.length), spent: spent[key.slice(start.length)] || 0 }))
    .sort((a, b) => a.ts - b.ts)
}
