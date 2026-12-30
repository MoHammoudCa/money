// Unit checks for the import, the month maths and the offline queue.
// If a personal export sits in src/seed/ (git-ignored) with an expected.json beside it,
// the import is also checked against those real figures.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { rowsToData, withFromNote, placeFromNote } from '../src/lib/importer.js'
import { DEFAULT_CATEGORIES } from '../src/lib/defaults.js'
import { applyQueue, resolveCategory } from '../src/lib/backend-sheets.js'
import { potPlan, putIn, readPots } from '../src/lib/savings.js'
import { biggestBuys, changesFor, everyMonth, habits, swaps, whatChanged } from '../src/lib/review.js'
import * as c from '../src/lib/calc.js'

// who-with and place, read from a note
assert.equal(withFromNote('Burger place bel sheghel'), 'work')
assert.equal(withFromNote('Cafe lahalo'), 'alone')
assert.equal(withFromNote('hotbites lahlo'), 'alone')
assert.equal(withFromNote('Home alone'), 'partner')
assert.equal(withFromNote('cinema alone'), 'alone')
assert.equal(withFromNote('Dippers family'), 'family')
assert.equal(withFromNote('Spiderman with the boys'), 'family')
assert.equal(withFromNote('croissant shabeb'), 'friends')
assert.equal(withFromNote('crowason bl she8l'), 'work')
assert.equal(withFromNote('Pizza with fam'), 'family')
assert.equal(withFromNote('Cafe'), 'partner')
assert.equal(withFromNote(''), 'partner')
assert.equal(placeFromNote('Burger place bel sheghel'), 'Burger Place')
assert.equal(placeFromNote('upper gate + ice tea'), 'Upper Gate')
assert.equal(placeFromNote('Coffee van x2'), 'Coffee Van')
assert.equal(placeFromNote('Sheghel'), '')

// month maths
assert.equal(c.shiftMonth('2026-12', 1), '2027-01')
assert.equal(c.daysInMonth('2026-02'), 28)
const p = c.pace(600, 1400, '2026-12', '2026-12-19')
assert.deepEqual([p.left, p.daysLeft, p.perDay, Math.round(p.onPaceFor)], [800, 12, 66.67, 979])
assert.equal(c.pace(600, 1400, '2026-11', '2026-12-19').current, false)
assert.deepEqual(c.goalsFor({ '2026-06': { goals: { a: 1 } }, '2026-09': { goals: { a: 2 } } }, '2026-08'), { a: 1 })
assert.deepEqual(c.goalsFor({ '2026-06': { goals: { a: 1 } }, '2026-09': { goals: { a: 2 } } }, '2026-10'), { a: 2 })

// a small made-up export
const rows = [
  { date: '2026-12-01', time: '09:00:00', account: 'Card', category: '💰 Salary', subcategory: null, note: null, amount: 1000, type: 'Income' },
  { date: '2026-12-17', time: '09:00:00', account: 'Card', category: '💰 Salary', subcategory: null, note: 'January', amount: 1000, type: 'Income' },
  { date: '2026-12-05', time: '10:00:00', account: 'Card', category: 'Other', subcategory: null, note: 'Freelance', amount: 80, type: 'Income' },
  { date: '2026-12-06', time: '10:00:00', account: 'Card', category: 'Other', subcategory: null, note: 'Correction', amount: 50, type: 'Income' },
  { date: '2026-12-02', time: '13:00:00', account: 'Cash', category: '🍜 Food', subcategory: 'Lunch', note: 'hot bites', amount: 12, type: 'Expense' },
  { date: '2026-12-03', time: '13:00:00', account: 'Card', category: '🍜 Food', subcategory: 'Lunch', note: 'Hotbites bel sheghel', amount: 10, type: 'Expense' },
  { date: '2026-12-03', time: '18:00:00', account: 'Card', category: '🕹Subscriptions', subcategory: 'music', note: null, amount: 5, type: 'Expense' },
  { date: '2026-12-04', time: '08:00:00', account: 'Cash', category: '🍜 Food', subcategory: 'Coffee', note: 'Cafe', amount: 3, type: 'Expense' },
  { date: '2026-12-04', time: '08:00:00', account: 'Cash', category: '🍜 Food', subcategory: 'Coffee', note: 'Cafe', amount: 3, type: 'Expense' },
]
const { transactions, newCategories } = rowsToData(rows, DEFAULT_CATEGORIES)
const cats = [...DEFAULT_CATEGORIES, ...newCategories]
const { byId, groupOf } = c.indexCategories(cats)
assert.equal(new Set(transactions.map((t) => t.id)).size, rows.length, 'two identical rows on one day stay two entries')
assert.deepEqual(newCategories.map((x) => x.id).sort(), ['income.freelance', 'subscriptions.music'])
assert.equal(c.incomeIn(transactions, '2026-12', byId), 1080)   // salary + freelance, not the correction
assert.equal(c.incomeIn(transactions, '2027-01', byId), 1000)   // the salary marked "January"
const dec = c.expensesIn(transactions, '2026-12')
assert.equal(c.sum(dec, (t) => t.amount), 33)
assert.equal(c.spentFor('food', dec, byId), 28)
assert.equal(c.spentFor('subscriptions', dec, byId), 5)
assert.equal(groupOf('food.lunch').id, 'food')
const top = c.topPlaces(dec, 1)[0]
assert.deepEqual([top.visits, top.total], [2, 22], 'two spellings of one place are merged')
assert.equal(c.byWith(dec).work.count, 1)
// importing again changes nothing, whatever the reader did to the emoji in the category
const mangled = rows.map((r) => ({ ...r, category: r.category.replace(/[^\x00-\x7F]/g, '') }))
assert.deepEqual(rowsToData(mangled, cats).transactions.map((t) => t.id), transactions.map((t) => t.id))

// changes waiting on the phone are laid over what the sheet holds
const sheet = { entries: [{ id: '1', amount: 5 }, { id: '2', amount: 7 }], categories: [], goals: { '2026-12': { x: 1 } }, settings: { monthlyIncome: 1 } }
const now = applyQueue(sheet, [
  { t: 'tx', row: { id: '1', amount: 6 } }, { t: 'tx', row: { id: '3', amount: 9 } }, { t: 'txdel', id: '2' },
  { t: 'goals', ym: '2026-12', goals: { x: 2 } }, { t: 'settings', settings: { monthlyIncome: 3 } },
])
assert.deepEqual(now.entries.map((e) => [e.id, e.amount]), [['1', 6], ['3', 9]])
assert.deepEqual([now.goals['2026-12'].x, now.settings.monthlyIncome], [2, 3])
assert.equal(sheet.entries.length, 2, 'the copy of the sheet itself is left alone')

// a row typed into the sheet by hand, with a category name and no id
assert.equal(resolveCategory({ category: 'lunch', type: '' }, DEFAULT_CATEGORIES), 'food.lunch')
assert.equal(resolveCategory({ category: 'Salary', type: 'income' }, DEFAULT_CATEGORIES), 'income.salary')
assert.equal(resolveCategory({ category: 'no such thing', type: 'expense' }, DEFAULT_CATEGORIES), 'extra.other')
assert.equal(resolveCategory({ categoryId: 'food.coffee', category: 'whatever' }, DEFAULT_CATEGORIES), 'food.coffee')

const seedDir = new URL('../src/seed/', import.meta.url)
const have = (f) => fs.existsSync(new URL(f, seedDir))
// recurring items
{
  const r = { id: 'x', type: 'expense', amount: 20, categoryId: 'subscriptions', day: 31, start: '2026-10', lastMade: null }
  const due = c.dueRecurring([r], '2026-12-20')
  assert.deepEqual(due.map((t) => t.date), ['2026-10-31', '2026-11-30'])
  assert.equal(due[0].id, 'r-x-2026-10')
  assert.deepEqual(c.dueRecurring([{ ...r, lastMade: '2026-11' }], '2026-12-31').map((t) => t.date), ['2026-12-31'])
  assert.equal(c.dueRecurring([{ ...r, stopped: true }], '2026-12-31').length, 0)
  assert.equal(c.dueRecurring([{ ...r, day: 5, start: '2027-01' }], '2026-12-31').length, 0)
}
console.log('recurring checks passed')

// things you're saving for
{
  const settings = {
    monthlyIncome: 1,
    'pot:w': { name: 'Wedding', kind: 'wedding', target: 1000, by: '2027-03', ts: 1 },
    'pot:gone': null,
    'potmove:a': { pot: 'w', amount: 200, date: '2026-12-01', start: true, ts: 1 },
    'potmove:b': { pot: 'w', amount: 150, date: '2026-12-10', ts: 2 },
    'potmove:c': { pot: 'w', amount: -50, date: '2026-12-11', ts: 3 },
    'potmove:d': null,
  }
  const pots = readPots(settings)
  assert.deepEqual(pots.map((x) => [x.id, x.saved, x.moves.map((m) => m.id).join('')]), [['w', 300, 'cba']])
  assert.equal(putIn(pots, '2026-12'), 100, 'what you already had is not from this month')
  // 700 left, plus the 100 this month already gave, over December to March
  assert.deepEqual(potPlan(pots[0], '2026-12-29'), { left: 700, done: false, late: false, monthly: 200, thisMonth: 100 })
  assert.equal(potPlan(pots[0], '2027-04-01').late, true)
  assert.equal(potPlan({ ...pots[0], by: '' }, '2026-12-29').monthly, 0)
  assert.equal(potPlan({ ...pots[0], target: 300 }, '2026-12-29').done, true)
  // both phones add money at once: each change is its own row, so neither is lost
  const both = applyQueue({ entries: [], categories: [], goals: {}, settings }, [
    { t: 'settings', settings: { 'potmove:e': { pot: 'w', amount: 10, date: '2026-12-12', ts: 4 } } },
    { t: 'settings', settings: { monthlyIncome: 2 } },
  ])
  assert.equal(readPots(both.settings)[0].saved, 310)
}
console.log('saving checks passed')

// the month review
{
  const ix = c.indexCategories([
    { id: 'food', parentId: null }, { id: 'food.coffee', name: 'Coffee', parentId: 'food' }, { id: 'food.lunch', name: 'Lunch', parentId: 'food' },
    { id: 'subscriptions', parentId: null }, { id: 'subscriptions.tv', name: 'TV', parentId: 'subscriptions' },
  ])
  let n = 0
  const buy = (date, categoryId, amount, place = '', id = 'x' + ++n) => ({ id, type: 'expense', date, month: date.slice(0, 7), categoryId, amount, place })
  const txs = [
    buy('2026-10-05', 'food.coffee', 3, 'Kiosk'), buy('2026-10-06', 'food.coffee', 3, 'Kiosk'), buy('2026-10-07', 'food.lunch', 50),
    buy('2026-11-05', 'food.coffee', 6, 'Cafe'), buy('2026-11-07', 'food.lunch', 54),
    ...[1, 2, 3, 4, 5, 6].map((d) => buy('2026-12-0' + d, 'food.coffee', 6, 'Cafe')),
    buy('2026-12-07', 'food.lunch', 20), buy('2026-12-08', 'subscriptions.tv', 10), buy('2026-12-09', 'food.lunch', 9, 'Gym', 'r-1-2026-12'),
  ]
  const changed = whatChanged(txs, '2026-12')
  assert.deepEqual([changed.months, changed.usual], [2, 58])
  assert.deepEqual(changed.up.map((r) => [r.id, r.usual, r.diff]), [['food.coffee', 6, 30], ['subscriptions.tv', 0, 10]])
  assert.deepEqual(changed.down.map((r) => [r.id, r.diff]), [['food.lunch', -23]])
  assert.equal(whatChanged(txs, '2026-10').months, 0, 'nothing to compare the first month with')
  assert.deepEqual(habits(txs, '2026-12', ix).map((h) => [h.id, h.times, h.each, h.fewer, h.saves]), [['food.coffee', 6, 6, 2, 12]])
  assert.deepEqual(swaps(txs, '2026-12', ix).map((x) => [x.from.place, x.to.place, x.saves]), [['Cafe', 'Kiosk', 3]])
  const monthly = everyMonth(txs, '2026-12', ix, [{ id: '1', type: 'expense', amount: 9, place: 'Gym' }, { id: '2', type: 'expense', amount: 5, stopped: true }])
  assert.deepEqual(monthly.map((r) => [r.name, r.amount]), [['TV', 10], ['Gym', 9]])
  assert.equal(biggestBuys(txs, '2026-12', ix)[0].amount, 20)
  const plan = { 'change:2026-12:food.coffee': { limit: 30, ts: 1 }, 'change:2026-12:food.lunch': null, 'change:2027-01:food.lunch': { limit: 9, ts: 2 } }
  assert.deepEqual(changesFor(plan, '2026-12', txs), [{ limit: 30, ts: 1, id: 'food.coffee', spent: 36 }])
}
console.log('review checks passed')

if (!have('rows.json') || !have('expected.json')) { console.log('all checks passed (no personal export to compare against)'); process.exit(0) }

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, seedDir)))
const expected = read('expected.json')
const setup = have('setup.json') ? read('setup.json') : {}
const real = rowsToData(read('rows.json'), DEFAULT_CATEGORIES, { partnerWords: setup.settings?.partnerWords })
const realIx = c.indexCategories([...DEFAULT_CATEGORIES, ...real.newCategories])
assert.equal(real.transactions.length, expected.rows)
for (const [ym, total] of Object.entries(expected.spent)) assert.equal(c.sum(c.expensesIn(real.transactions, ym), (t) => t.amount), total, 'spent ' + ym)
for (const [ym, total] of Object.entries(expected.income)) assert.equal(c.incomeIn(real.transactions, ym, realIx.byId), total, 'income ' + ym)
if (setup.goals) for (const key of Object.keys(setup.goals)) assert.ok(realIx.byId[key], 'goal points at a real category: ' + key)
console.log('all checks passed, including', expected.rows, 'rows of the personal export')

