import { useMemo, useState } from 'react'
import { Badge, Bar, Columns, Dot } from '../components/ui.jsx'
import { withColour } from '../lib/defaults.js'
import {
  budgetOf, byWith, daysInMonth, expensesIn, goalsFor, money, monthName, shiftMonth, shortDay, sum, todayStr, topPlaces, totalsByCategory, totalsByGroup, whole, ymOf,
} from '../lib/calc.js'

const RANK = ['var(--lil)', 'var(--pink)', 'var(--yel)']

// a ring split by group, total in the middle
function Donut({ parts, total, label }) {
  const r = 52
  const c = 2 * Math.PI * r
  let at = 0
  return (
    <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={label} style={{ flex: 'none' }}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="#EEF0F3" strokeWidth="22" />
      {parts.map((p) => {
        const len = (p.value / (total || 1)) * c
        const el = (
          <circle key={p.key} cx="70" cy="70" r={r} fill="none" stroke={p.colour} strokeWidth="22"
            strokeDasharray={`${Math.max(len - 2, 0.5)} ${c}`} strokeDashoffset={-at} transform="rotate(-90 70 70)" />
        )
        at += len
        return el
      })}
      <text x="70" y="66" textAnchor="middle" fontSize="11" fill="#7A828F">spent</text>
      <text x="70" y="84" textAnchor="middle" fontSize="19" fontWeight="700" fill="#15171C">${whole(total)}</text>
    </svg>
  )
}

// Everything about one month: what it came to, where it went, which days, and the biggest buys.
export default function MonthStats({ s, ix, ym }) {
  const [open, setOpen] = useState(null)
  const rows = expensesIn(s.transactions, ym)
  const spent = sum(rows, (t) => t.amount)
  const prev = sum(expensesIn(s.transactions, shiftMonth(ym, -1)), (t) => t.amount)
  const budget = budgetOf(goalsFor(s.months, ym))
  const today = todayStr()
  const current = ymOf(today) === ym
  const days = daysInMonth(ym)
  const daysSoFar = current ? Number(today.slice(8, 10)) : days

  const groups = Object.entries(totalsByGroup(rows, ix.groupOf)).sort((a, b) => b[1] - a[1])
  const parts = groups.map(([g, v]) => ({ key: g, value: v, colour: ix.byId[g]?.deep || '#B9BEC8', label: ix.byId[g]?.name || 'Other' }))
  const cats = totalsByCategory(rows)

  const perDay = useMemo(() => {
    const out = Array.from({ length: days }, () => 0)
    for (const t of rows) out[Number(t.date.slice(8, 10)) - 1] += t.amount
    return out
  }, [rows, days])
  const bigDayIdx = perDay.indexOf(Math.max(...perDay))
  const quietDays = perDay.slice(0, daysSoFar).filter((v) => v === 0).length
  const weeks = [0, 7, 14, 21, 28].filter((d) => d < days).map((d) => ({ from: d + 1, to: Math.min(d + 7, days), total: perDay.slice(d, d + 7).reduce((a, b) => a + b, 0) }))
  const maxWeek = Math.max(...weeks.map((w) => w.total), 1)

  const biggest = [...rows].sort((a, b) => b.amount - a.amount).slice(0, 5)
  const places = topPlaces(rows, 5)
  const withSplit = Object.entries(byWith(rows)).sort((a, b) => b[1].total - a[1].total)
  const card = sum(rows.filter((t) => t.account === 'card'), (t) => t.amount)
  const diff = prev ? Math.round(((spent - prev) / prev) * 100) : null

  if (!rows.length) return <div className="t"><span className="mu">Nothing was spent in {monthName(ym)}.</span></div>

  return (<>
    <div className="t dark">
      <span className="mu">Spent in {monthName(ym)}{current ? ' so far' : ''}</span>
      <span className="huge">${money(spent)}</span>
      {budget > 0 && <Bar value={spent} max={budget} colour={spent > budget ? 'var(--red)' : '#fff'} track="#2E323B" style={{ marginTop: 4 }} />}
      <span className="mu">
        {budget > 0 ? `${whole((spent / budget) * 100)}% of the $${whole(budget)} budget. ` : ''}
        {diff !== null ? `${diff === 0 ? 'Same as' : `${Math.abs(diff)}% ${diff > 0 ? 'more than' : 'less than'}`} ${monthName(shiftMonth(ym, -1))}${current ? ' in total' : ''}.` : ''}
      </span>
    </div>

    <div className="t" style={{ gap: 10 }}>
      <span className="h" style={{ padding: 0 }}>Where it went</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <Donut parts={parts} total={spent} label={parts.map((p) => `${p.label} ${whole((p.value / spent) * 100)} percent`).join(', ')} />
        <div className="legend" style={{ flexDirection: 'column', gap: 6 }}>
          {parts.slice(0, 6).map((p) => <span key={p.key}><Dot colour={p.colour} />{p.label} <b>{whole((p.value / spent) * 100)}%</b></span>)}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {parts.map((p) => {
          const kids = Object.entries(cats).filter(([id]) => ix.groupOf(id)?.id === p.key).sort((a, b) => b[1] - a[1])
          const isOpen = open === p.key
          return (
            <div key={p.key}>
              <button className="it" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.key)}>
                <span className="lead">
                  <Badge icon={ix.byId[p.key]?.icon} colour={ix.byId[p.key]?.tint || '#E4E7EC'} />
                  <span className="txt">{p.label}<span className="mu">{whole((p.value / spent) * 100)}% · {kids.length} {kids.length === 1 ? 'category' : 'categories'}</span></span>
                </span>
                <span className="amt">{money(p.value)}</span>
              </button>
              {isOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '2px 0 12px 46px' }}>
                  {kids.map(([id, v]) => (
                    <a key={id} href={`#/entries?cat=${encodeURIComponent(id)}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span className="hrow" style={{ fontSize: 13 }}><span>{ix.byId[id]?.name || id}</span><span className="amt">{money(v)}</span></span>
                      <Bar value={v} max={p.value} colour={p.colour} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>

    <div className="t" style={{ gap: 8 }}>
      <div className="hrow"><span className="h" style={{ padding: 0 }}>Day by day</span><span className="mu">{budget ? `dashed line is $${whole(budget / days)} a day` : ''}</span></div>
      <Columns values={perDay} labels={perDay.map((_, i) => ([0, 6, 13, 20, 27].includes(i) ? String(i + 1) : ''))} goal={budget ? budget / days : 0} height={90}
        base="var(--lil-d)" light="var(--lil)" label={`Spending per day in ${monthName(ym)}`} />
      <div className="two" style={{ marginTop: 6 }}>
        <div><span className="mu">A day on average</span><div className="big" style={{ fontSize: 20 }}>${whole(spent / daysSoFar)}</div></div>
        <div><span className="mu">Biggest day</span><div className="big" style={{ fontSize: 20 }}>${whole(perDay[bigDayIdx])}</div><span className="mu">{shortDay(`${ym}-${String(bigDayIdx + 1).padStart(2, '0')}`)}</span></div>
      </div>
      <span className="mu">{quietDays} {quietDays === 1 ? 'day' : 'days'} with nothing spent{current ? ' so far' : ''}.</span>
    </div>

    <div className="t" style={{ gap: 8 }}>
      <span className="h" style={{ padding: 0 }}>Week by week</span>
      {weeks.map((w) => (
        <div key={w.from} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="hrow" style={{ fontSize: 13 }}><span>{w.from} to {w.to} {monthName(ym).slice(0, 3)}</span><span className="amt">{money(w.total)}</span></span>
          <Bar value={w.total} max={maxWeek} colour="var(--lil-d)" />
        </div>
      ))}
    </div>

    <div className="t" style={{ gap: 0 }}>
      <span className="h">Biggest buys</span>
      {biggest.map((t, i) => (
        <a className="it slim" key={t.id} href={`#/edit/${t.id}`}>
          <span className="lead"><Badge text={i + 1} colour={RANK[i] || '#EEF0F3'} size={28} /><span className="txt">{t.place || ix.byId[t.categoryId]?.name}<span className="mu">{ix.byId[t.categoryId]?.name} · {shortDay(t.date)}</span></span></span>
          <span className="amt">{money(t.amount)}</span>
        </a>
      ))}
    </div>

    {places.length > 0 && (
      <div className="t" style={{ gap: 0 }}>
        <span className="h">Places this month</span>
        {places.map((p, i) => (
          <div className="it slim" key={p.place}>
            <span className="lead"><Badge text={i + 1} colour={RANK[i] || '#EEF0F3'} size={28} /><span className="txt">{p.place} <span className="mu" style={{ display: 'inline' }}>· {p.visits} {p.visits === 1 ? 'time' : 'times'}</span></span></span>
            <span className="amt">{money(p.total)}</span>
          </div>
        ))}
      </div>
    )}

    <div className="two">
      <div className="t" style={{ gap: 8 }}>
        <span className="h" style={{ padding: 0 }}>With</span>
        {withSplit.map(([k, v]) => (
          <span key={k} className="hrow" style={{ fontSize: 13 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Dot colour={withColour(k, s.settings)} />{k === 'none' ? 'No tag' : s.settings.withLabels[k] || k}</span>
            <span>{whole((v.total / spent) * 100)}%</span>
          </span>
        ))}
      </div>
      <div className="t" style={{ gap: 8, background: 'var(--yel)' }}>
        <span className="h" style={{ padding: 0 }}>Paid with</span>
        <span className="hrow" style={{ fontSize: 13 }}><span>Card</span><span className="amt">{whole(card)}</span></span>
        <span className="hrow" style={{ fontSize: 13 }}><span>Cash</span><span className="amt">{whole(spent - card)}</span></span>
        <span className="mu" style={{ color: '#5A4A00' }}>{rows.length} entries</span>
      </div>
    </div>
  </>)
}
