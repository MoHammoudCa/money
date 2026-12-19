import { useMemo, useState } from 'react'
import { Head, Icon, TxRow } from '../components/ui.jsx'
import { budgetOf, dayLabel, daysInMonth, goalsFor, money, monthName, sum } from '../lib/calc.js'

export default function Entries({ s, ix, ym, route }) {
  const catId = route.query.get('cat')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState(route.query.get('with') ? 'with:' + route.query.get('with') : 'all')
  const labels = s.settings.withLabels

  const filters = [
    ['all', 'All'],
    ...s.settings.withOptions.map((w) => ['with:' + w, w === 'partner' ? 'With ' + (labels[w] || w) : labels[w] || w]),
    ['with:none', 'No tag'],
    ['acct:cash', 'Cash'],
    ['acct:card', 'Card'],
  ]

  // a search or a category link looks through every month, otherwise just the one on screen
  const everywhere = Boolean(q.trim() || catId)
  const rows = useMemo(() => {
    const text = q.trim().toLowerCase()
    const isGroup = catId && ix.byId[catId] && !ix.byId[catId].parentId
    return s.transactions.filter((t) => {
      if (!everywhere && t.month !== ym) return false
      if (catId && (isGroup ? ix.byId[t.categoryId]?.parentId !== catId : t.categoryId !== catId)) return false
      if (filter.startsWith('with:')) {
        if (t.type !== 'expense') return false
        const w = filter.slice(5)
        if (w === 'none' ? t.with : t.with !== w) return false
      }
      if (filter.startsWith('acct:') && t.account !== filter.slice(5)) return false
      if (text) {
        const hay = `${t.place} ${t.note} ${ix.byId[t.categoryId]?.name} ${t.amount}`.toLowerCase()
        if (!hay.includes(text)) return false
      }
      return true
    }).sort((a, b) => b.ts - a.ts)
  }, [s.transactions, ym, q, filter, catId, everywhere, ix])

  const days = useMemo(() => {
    const map = new Map()
    for (const t of rows) {
      if (!map.has(t.date)) map.set(t.date, [])
      map.get(t.date).push(t)
    }
    return [...map.entries()].slice(0, 120)
  }, [rows])

  const total = sum(rows.filter((t) => t.type === 'expense'), (t) => t.amount)
  const budget = budgetOf(goalsFor(s.months, ym))
  const perDay = budget ? budget / daysInMonth(ym) : 45

  return (
    <div className="app">
      <Head title="Entries" right={<span className="pill" style={{ background: 'var(--lil)' }}>{everywhere ? 'All months' : monthName(ym)} · ${money(total)}</span>} />

      <div className="t" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: '0 16px', color: 'var(--mu)' }}>
        <Icon name="search" size={20} />
        <input aria-label="Search entries" placeholder="Search a place, note or amount" value={q} onChange={(e) => setQ(e.target.value)}
          style={{ flex: 1, minWidth: 0, height: 48, border: 0, background: 'none', padding: 0, fontSize: 15, color: 'var(--ink)', outline: 'none' }} />
      </div>

      {catId && (
        <div className="t" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', background: ix.groupOf(catId)?.tint, padding: '6px 8px 6px 16px' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Only {ix.byId[catId]?.name || catId}</span>
          <a className="ib" href="#/entries" aria-label="Show every category" style={{ background: 'none' }}><Icon name="close" size={18} /></a>
        </div>
      )}

      <div className="chips">
        {filters.map(([key, label]) => (
          <button key={key} className={'chip' + (filter === key ? ' on' : '')} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>

      {days.map(([date, list]) => {
        const dayTotal = sum(list.filter((t) => t.type === 'expense'), (t) => t.amount)
        return (
          <div className="t" key={date} style={{ gap: 0 }}>
            <div className="hrow" style={{ alignItems: 'center', paddingBottom: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{dayLabel(date)}{everywhere ? ' ' + date.slice(0, 4) : ''}</span>
              <span className="tag" style={{ background: dayTotal > perDay ? 'var(--pink)' : 'var(--mint)' }}>${money(dayTotal)}</span>
            </div>
            {list.map((tx) => <TxRow key={tx.id} tx={tx} ix={ix} labels={labels} />)}
          </div>
        )
      })}

      {!rows.length && <div className="t"><span className="h" style={{ padding: 0 }}>Nothing matches</span><span className="mu">Try another filter or a different search.</span></div>}
    </div>
  )
}
