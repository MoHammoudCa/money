import { useState } from 'react'
import { Badge, Bar, Columns, Dot, Head, Icon, Segments } from '../components/ui.jsx'
import { withColour } from '../lib/defaults.js'
import MonthStats from './MonthStats.jsx'
import {
  average, budgetOf, byWith, shiftMonth, expensesIn, goalsFor, money, monthName, monthShort, monthsWithData, sum, todayStr, topPlaces, totalsByCategory, totalsByGroup, whole, ymOf,
} from '../lib/calc.js'

const RANK = ['var(--lil)', 'var(--pink)', 'var(--yel)']
const TABS = [['overview', 'Overview'], ['categories', 'Categories'], ['places', 'Places'], ['with', 'With']]

export default function Analytics({ s, ix }) {
  const [tab, setTab] = useState('overview')
  const now = ymOf(todayStr())
  const allExpenses = s.transactions.filter((t) => t.type === 'expense')
  const allMonths = monthsWithData(allExpenses).filter((m) => m <= now)

  // the months to look at; this month until you pick others
  const saved = JSON.parse(sessionStorage.getItem('money.range') || 'null')
  const [span, setSpan] = useState(() => saved || { from: now, to: now })
  const pick = (next) => {
    const r = next.from > next.to ? { from: next.to, to: next.from } : next
    setSpan(r)
    sessionStorage.setItem('money.range', JSON.stringify(r))
  }
  const shift = (n) => {
    const from = allMonths[Math.max(0, allMonths.length - n)] || now
    pick({ from, to: now })
  }
  const single = span.from === span.to
  const expenses = allExpenses.filter((t) => t.month >= span.from && t.month <= span.to)
  const months = allMonths.filter((m) => m >= span.from && m <= span.to)
  const totals = months.map((m) => sum(expensesIn(expenses, m), (t) => t.amount))
  const done = months.map((m, i) => [m, totals[i]]).filter(([m, v]) => m < now && v > 0)
  const best = [...done].sort((a, b) => a[1] - b[1])[0]
  const budget = budgetOf(goalsFor(s.months, now))
  const range = single ? `${monthName(span.from)} ${span.from.slice(0, 4)}` : months.length ? `${monthShort(months[0])} to ${monthShort(months[months.length - 1])}` : 'No data yet'
  const fullMonths = Math.max(1, done.length)

  const groups = Object.entries(totalsByGroup(expenses, ix.groupOf)).sort((a, b) => b[1] - a[1])
  const all = sum(expenses, (t) => t.amount) || 1
  const main = groups.slice(0, 4).map(([g, v]) => ({ key: g, value: v, colour: ix.byId[g]?.deep || '#B9BEC8', label: ix.byId[g]?.name || g }))
  const rest = sum(groups.slice(4), ([, v]) => v)
  const parts = rest > 0 ? [...main, { key: 'rest', value: rest, colour: '#B9BEC8', label: 'Other' }] : main

  const cats = Object.entries(totalsByCategory(expenses)).sort((a, b) => b[1] - a[1])
  const places = topPlaces(expenses, tab === 'places' ? 25 : 3)
  const split = Object.entries(byWith(expenses)).sort((a, b) => (a[0] === 'none') - (b[0] === 'none') || b[1].total - a[1].total)
  const tagged = sum(split.filter(([k]) => k !== 'none'), ([, v]) => v.total)

  const picker = (
    <div className="t" style={{ gap: 8 }}>
      <div className="two">
        <label className="mu" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>From
          <select className="in" style={{ height: 44 }} value={span.from} onChange={(e) => pick({ ...span, from: e.target.value })}>
            {allMonths.map((m) => <option key={m} value={m}>{monthName(m)} {m.slice(0, 4)}</option>)}
          </select>
        </label>
        <label className="mu" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>To
          <select className="in" style={{ height: 44 }} value={span.to} onChange={(e) => pick({ ...span, to: e.target.value })}>
            {allMonths.map((m) => <option key={m} value={m}>{monthName(m)} {m.slice(0, 4)}</option>)}
          </select>
        </label>
      </div>
      {span.from === span.to && (
        <div className="hrow" style={{ alignItems: 'center' }}>
          <button className="ib" style={{ background: '#F4F5F7' }} aria-label="Month before" disabled={span.from <= allMonths[0]} onClick={() => { const m = shiftMonth(span.from, -1); pick({ from: m, to: m }) }}><Icon name="back" size={18} /></button>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{monthName(span.from)} {span.from.slice(0, 4)}</span>
          <button className="ib" style={{ background: '#F4F5F7' }} aria-label="Month after" disabled={span.from >= now} onClick={() => { const m = shiftMonth(span.from, 1); pick({ from: m, to: m }) }}><Icon name="right" size={18} /></button>
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {[['This month', 1], ['Last 3', 3], ['Last 6', 6], ['All', 999]].map(([label, n]) => {
          const on = span.to === now && span.from === (allMonths[Math.max(0, allMonths.length - n)] || now)
          return <button key={label} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => shift(n)}>{label}</button>
        })}
      </div>
    </div>
  )

  if (!allExpenses.length) {
    return <div className="app"><Head title="Analytics" /><div className="t"><span className="h" style={{ padding: 0 }}>Nothing to chart yet</span><span className="mu">Add a few entries and this page fills in.</span></div></div>
  }

  return (
    <div className="app">
      <Head title="Analytics" right={<span className="pill" style={{ background: 'var(--yel)' }}>{range}</span>} />
      {picker}
      {!expenses.length && <div className="t"><span className="mu">Nothing was spent in these months.</span></div>}
      <div className="chips">
        {TABS.map(([key, label]) => <button key={key} className={'chip' + (tab === key ? ' on' : '')} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
      </div>

      {tab === 'overview' && single && expenses.length > 0 && (
        <a className="t" href={`#/review/${span.from}`} style={{ background: 'var(--mint)', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span><span style={{ fontSize: 15, fontWeight: 600 }}>Review {monthName(span.from)}</span><span className="mu" style={{ display: 'block', color: '#24503A' }}>What changed, and what to cut or swap</span></span>
          <Icon name="right" size={20} />
        </a>
      )}

      {tab === 'overview' && span.from === span.to && <MonthStats s={s} ix={ix} ym={span.from} />}

      {tab === 'overview' && span.from !== span.to && (<>
        <div className="t">
          <div className="hrow"><span className="h">Spent per month</span>{budget > 0 && <span className="mu">dashed line is ${whole(budget)}</span>}</div>
          <Columns values={totals} labels={months.map(monthShort)} goal={budget} height={96} base="var(--lil-d)" light="var(--lil)" lightLast={months[months.length - 1] === now}
            label={months.map((m, i) => `${monthName(m)} ${whole(totals[i])}`).join(', ')} />
        </div>
        <div className="two">
          <div className="t" style={{ background: 'var(--pink)' }}>
            <span className="mu" style={{ color: '#5C2740' }}>Average month</span>
            <span className="big">${whole(average(done.map(([, v]) => v)))}</span>
            <span className="mu" style={{ color: '#5C2740' }}>{done.length} full {done.length === 1 ? 'month' : 'months'}</span>
          </div>
          <div className="t" style={{ background: 'var(--mint)' }}>
            <span className="mu" style={{ color: '#24503A' }}>Lowest month</span>
            <span className="big">{best ? '$' + whole(best[1]) : 'n/a'}</span>
            <span className="mu" style={{ color: '#24503A' }}>{best ? monthName(best[0]) : 'needs a full month'}</span>
          </div>
        </div>
        <div className="t" style={{ gap: 8 }}>
          <span className="h" style={{ padding: 0 }}>Where it goes</span>
          <Segments parts={parts} label={parts.map((p) => `${p.label} ${whole((p.value / all) * 100)} percent`).join(', ')} />
          <div className="legend">{parts.map((p) => <span key={p.key}><Dot colour={p.colour} />{p.label} {whole((p.value / all) * 100)}%</span>)}</div>
        </div>
        <div className="t" style={{ gap: 0 }}>
          <div className="hrow"><span className="h">Top places</span><button className="link" onClick={() => setTab('places')}>See all</button></div>
          {places.map((p, i) => (
            <div className="it slim" key={p.place}>
              <span className="lead"><Badge text={i + 1} colour={RANK[i]} size={28} /><span className="txt">{p.place} <span className="mu" style={{ display: 'inline' }}>· {p.visits} visits</span></span></span>
              <span className="amt">{money(p.total)}</span>
            </div>
          ))}
        </div>
      </>)}

      {tab === 'categories' && (
        <div className="t" style={{ gap: 0 }}>
          <div className="hrow"><span className="h">Every category</span><span className="mu">{single ? 'total' : 'total · a month'}</span></div>
          {cats.map(([id, total]) => (
            <a className="it" key={id} href={`#/cat/${id}`}>
              <span className="lead">
                <Badge icon={ix.byId[id]?.icon || ix.groupOf(id)?.icon} colour={ix.groupOf(id)?.tint || '#E4E7EC'} />
                <span className="txt">{ix.byId[id]?.name || id}<span className="mu">{ix.groupOf(id)?.name}</span></span>
              </span>
              <span className="amt" style={{ textAlign: 'right' }}>{money(total)}{!single && <span className="mu" style={{ display: 'block', fontWeight: 400 }}>{whole(total / fullMonths)} a month</span>}</span>
            </a>
          ))}
        </div>
      )}

      {tab === 'places' && (
        <div className="t" style={{ gap: 0 }}>
          <div className="hrow"><span className="h">Places</span><span className="mu">by money spent</span></div>
          {places.map((p, i) => (
            <div className="it slim" key={p.place}>
              <span className="lead"><Badge text={i + 1} colour={RANK[i] || '#EEF0F3'} size={28} /><span className="txt">{p.place} <span className="mu" style={{ display: 'inline' }}>· {p.visits} {p.visits === 1 ? 'visit' : 'visits'}</span></span></span>
              <span className="amt">{money(p.total)}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'with' && (<>
        <div className="t" style={{ gap: 10 }}>
          <div className="hrow"><span className="h" style={{ padding: 0 }}>Who the money was spent with</span></div>
          {split.map(([key, v]) => (
            <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="hrow" style={{ fontSize: 14 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Dot colour={withColour(key, s.settings)} />{key === 'none' ? 'No tag yet' : s.settings.withLabels[key] || key}<span className="mu">{v.count} {v.count === 1 ? 'entry' : 'entries'}</span></span>
                <span className="amt">{money(v.total)}</span>
              </div>
              <Bar value={v.total} max={all} colour={withColour(key, s.settings)} />
            </div>
          ))}
        </div>
        {tagged < all * 0.98 && <div className="t" style={{ background: 'var(--yel)', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{whole((tagged / all) * 100)}% of your spending has a tag</span>
          <span className="mu" style={{ color: '#5A4A00' }}>Entries from Money Manager only got one when the note said it. Tag the rest and this page becomes useful.</span>
          <a className="btn small" href="#/entries?with=none">Go through the untagged ones</a>
        </div>}
      </>)}
    </div>
  )
}
