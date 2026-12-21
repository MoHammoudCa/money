// All the arithmetic lives here so the screens stay dumb and this file can be tested on its own.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const pad = (n) => String(n).padStart(2, '0')
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100
export const sum = (list, f = (x) => x) => round2(list.reduce((a, x) => a + f(x), 0))

export const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayStr = () => toDateStr(new Date())
export const ymOf = (dateStr) => dateStr.slice(0, 7)
export const monthName = (ym) => MONTHS[Number(ym.slice(5, 7)) - 1]
export const monthShort = (ym) => monthName(ym).slice(0, 3)
export const daysInMonth = (ym) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate()
export const shiftMonth = (ym, by) => {
  const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + by, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
export const dayLabel = (dateStr) => {
  const d = new Date(dateStr + 'T12:00:00')
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}
export const shortDay = (dateStr) => `${Number(dateStr.slice(8, 10))} ${monthShort(dateStr)}`

export const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const whole = (n) => Math.round(n).toLocaleString('en-US')

// ---- categories

export function indexCategories(categories) {
  const byId = Object.fromEntries(categories.map((c) => [c.id, c]))
  const groupOf = (id) => {
    const c = byId[id]
    if (!c) return null
    return c.parentId ? byId[c.parentId] : c
  }
  return { byId, groupOf }
}

// ---- month slices

export const expensesIn = (txs, ym) => txs.filter((t) => t.type === 'expense' && t.month === ym)

export function incomeIn(txs, ym, categoriesById, fallback = 0) {
  const rows = txs.filter((t) => t.type === 'income' && t.month === ym && categoriesById[t.categoryId]?.countsAsIncome !== false)
  return rows.length ? sum(rows, (t) => t.amount) : fallback
}

export function totalsByCategory(txs) {
  const out = {}
  for (const t of txs) out[t.categoryId] = round2((out[t.categoryId] || 0) + t.amount)
  return out
}

export function totalsByGroup(txs, groupOf) {
  const out = {}
  for (const t of txs) {
    const g = groupOf(t.categoryId)?.id || 'other'
    out[g] = round2((out[g] || 0) + t.amount)
  }
  return out
}

// what a goal key has spent: a category's own total, or everything under a group
export function spentFor(key, txs, categoriesById) {
  const isGroup = categoriesById[key] && !categoriesById[key].parentId
  return sum(txs.filter((t) => (isGroup ? categoriesById[t.categoryId]?.parentId === key : t.categoryId === key)), (t) => t.amount)
}

// ---- goals

// A month uses its own goals if it has any, otherwise the latest earlier month's.
export function goalsFor(months, ym) {
  const keys = Object.keys(months).filter((k) => k <= ym && months[k]?.goals && Object.keys(months[k].goals).length).sort()
  return keys.length ? months[keys[keys.length - 1]].goals : {}
}

export const budgetOf = (goals) => sum(Object.values(goals))

// ---- pace, only meaningful for the month we're in

export function pace(spent, budget, ym, today = todayStr()) {
  const total = daysInMonth(ym)
  if (ymOf(today) !== ym) return { current: false, total }
  const day = Number(today.slice(8, 10))
  const daysLeft = total - day
  const left = round2(budget - spent)
  return {
    current: true,
    day,
    total,
    daysLeft,
    left,
    perDay: daysLeft > 0 ? round2(left / daysLeft) : left,
    onPaceFor: round2((spent / day) * total),
  }
}

// ---- history

export function monthsWithData(txs, today = todayStr()) {
  const set = new Set(txs.map((t) => t.month))
  set.add(ymOf(today))
  return [...set].sort()
}

export function average(list) {
  return list.length ? round2(list.reduce((a, b) => a + b, 0) / list.length) : 0
}

// average monthly spend on a goal key over the n full months before ym
export function recentAverage(key, txs, categoriesById, ym, n = 3) {
  const vals = []
  for (let i = 1; i <= n; i++) {
    const m = shiftMonth(ym, -i)
    const rows = expensesIn(txs, m)
    if (rows.length) vals.push(spentFor(key, rows, categoriesById))
  }
  return average(vals)
}

// "Hot bites" and "Hotbites" are the same place
export const placeKey = (p) => p.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '')

export function topPlaces(txs, limit = 3, by = 'total') {
  const map = new Map()
  for (const t of txs) {
    if (!t.place) continue
    const k = placeKey(t.place)
    const cur = map.get(k) || { visits: 0, total: 0, names: {} }
    cur.visits += 1
    cur.total = round2(cur.total + t.amount)
    cur.names[t.place] = (cur.names[t.place] || 0) + 1
    map.set(k, cur)
  }
  return [...map.values()]
    // show the spelling used most often
    .map((p) => ({ place: Object.entries(p.names).sort((a, b) => b[1] - a[1])[0][0], visits: p.visits, total: p.total }))
    .sort((a, b) => b[by] - a[by]).slice(0, limit)
}

export function byWith(txs) {
  const out = {}
  for (const t of txs) {
    const k = t.with || 'none'
    const cur = out[k] || { total: 0, count: 0 }
    cur.total = round2(cur.total + t.amount)
    cur.count += 1
    out[k] = cur
  }
  return out
}

// ---- recurring items

// The entries a recurring item still owes, up to today. Each item remembers the last month it made
// (lastMade), so an entry you delete isn't brought back. The id is fixed per item and month, so two
// phones that both catch up at the same time write the same row instead of two.
export function dueRecurring(items, today = todayStr()) {
  const out = []
  const nowYm = ymOf(today)
  for (const r of items || []) {
    if (r.stopped) continue
    let ym = r.lastMade ? shiftMonth(r.lastMade, 1) : r.start
    while (ym <= nowYm) {
      const day = Math.min(r.day, daysInMonth(ym))
      const date = `${ym}-${pad(day)}`
      if (date > today) break
      out.push({
        id: `r-${r.id}-${ym}`, recurringId: r.id, type: r.type, amount: r.amount, categoryId: r.categoryId,
        place: r.place || '', note: r.note || '', account: r.account, with: r.with || null, date, month: ym, source: 'recurring',
      })
      ym = shiftMonth(ym, 1)
    }
  }
  return out
}

export const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')
