import { useState } from 'react'
import { actions } from '../lib/store.js'
import { Badge, GoalTabs, Head } from '../components/ui.jsx'
import { budgetOf, expensesIn, goalsFor, incomeIn, monthName, recentAverage, shiftMonth, spentFor, whole } from '../lib/calc.js'

const nice = (n) => Math.max(5, Math.round(n / 5) * 5)

export default function Goals({ s, ix, ym }) {
  const [review, setReview] = useState(false)
  const goals = goalsFor(s.months, ym)
  const budget = budgetOf(goals)
  const income = incomeIn(s.transactions, ym, ix.byId, s.settings.monthlyIncome)
  const own = Boolean(s.months[ym]?.goals)
  const rowsNow = expensesIn(s.transactions, ym)

  // anything with a goal, plus anything you actually spent on lately
  const keys = s.categories.filter((c) => c.kind === 'expense' && !c.archived).map((c) => {
    const avg = recentAverage(c.id, s.transactions, ix.byId, ym)
    return { c, avg, goal: goals[c.id], spent: spentFor(c.id, rowsNow, ix.byId) }
  }).filter((r) => (r.c.parentId ? r.goal !== undefined || r.avg > 0 || r.spent > 0 : r.goal !== undefined))

  const off = keys.filter((r) => r.goal > 0 && r.avg > 0 && Math.abs(r.avg - r.goal) / r.goal > 0.3 && Math.abs(r.avg - r.goal) >= 20)
  const applySuggested = async () => {
    const next = { ...goals }
    for (const r of off) next[r.c.id] = nice(r.avg)
    await actions.setGoals(ym, next)
    setReview(false)
  }
  const prev = shiftMonth(ym, -1)

  return (
    <div className="app">
      <Head title="Goals" right={<span className="pill" style={{ background: 'var(--pink)' }}>{monthName(ym)}</span>} />
      <GoalTabs on="month" />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 10 }}>
        <div className="t" style={{ background: 'var(--sky)' }}>
          <span className="mu" style={{ color: '#1E3A5F' }}>Budget for the month</span>
          <span className="big" style={{ fontSize: 34, lineHeight: '40px' }}>${whole(budget)}</span>
          <span className="mu" style={{ color: '#1E3A5F' }}>of ${whole(income)} income</span>
        </div>
        <div className="t" style={{ background: income - budget < 0 ? 'var(--yel)' : 'var(--mint)' }}>
          <span className="mu" style={{ color: '#24503A' }}>Planned savings</span>
          <span className="big" style={{ fontSize: 34, lineHeight: '40px' }}>${whole(income - budget)}</span>
          <span className="mu" style={{ color: '#24503A' }}>{income > 0 ? whole(((income - budget) / income) * 100) : 0}% of income</span>
        </div>
      </div>

      {off.length > 0 && (
        <div className="t" style={{ background: 'var(--yel)', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{off.length} {off.length === 1 ? "goal doesn't" : "goals don't"} match how you spend</span>
          {review ? (<>
            {off.map((r) => (
              <div key={r.c.id} className="hrow" style={{ fontSize: 14 }}><span>{r.c.name}</span><span><s>{whole(r.goal)}</s> &rarr; <b>{nice(r.avg)}</b></span></div>
            ))}
            <div className="two">
              <button className="btn small ghost" onClick={() => setReview(false)}>Keep mine</button>
              <button className="btn small" onClick={applySuggested}>Use these</button>
            </div>
          </>) : (<>
            <span className="mu" style={{ color: '#5A4A00' }}>
              {off.slice(0, 2).map((r) => `${r.c.name} averages ${whole(r.avg)} against a goal of ${whole(r.goal)}`).join('. ')}.
            </span>
            <button className="btn small" onClick={() => setReview(true)}>Review suggested goals</button>
          </>)}
        </div>
      )}

      <div className="t" style={{ gap: 0 }}>
        <div className="hrow"><span className="h">By category</span>
          {!own && <span className="mu">same as the month before</span>}
          {own && Object.keys(goalsFor(s.months, prev)).length > 0 && <button className="link" onClick={() => actions.setGoals(ym, goalsFor(s.months, prev))}>Copy {monthName(prev)}</button>}
        </div>
        {keys.map(({ c, avg, goal }) => {
          const group = ix.groupOf(c.id)
          const far = goal > 0 && avg > goal * 1.1
          return (
            <div className="it" key={c.id}>
              <a className="lead" href={`#/cat/${c.id}`}>
                <Badge icon={c.icon || group?.icon} colour={group?.tint} />
                <span className="txt">{c.name}{!c.parentId ? ' (whole group)' : ''}
                  <span className="mu" style={far ? { color: '#B3261E', fontWeight: 500 } : undefined}>{avg > 0 ? `3-month average ${whole(avg)}` : 'no spending lately'}</span>
                </span>
              </a>
              <GoalInput key={ym + c.id + (goal ?? '')} name={c.name} value={goal} onSave={(v) => actions.setGoal(ym, c.id, v)} />
            </div>
          )
        })}
      </div>
      <p className="mu" style={{ margin: '0 6px' }}>Clear a box to remove that goal. Changes apply from {monthName(ym)} onward and leave earlier months as they were.</p>
    </div>
  )
}

function GoalInput({ name, value, onSave }) {
  const [v, setV] = useState(value ?? '')
  const commit = () => {
    const next = v === '' ? null : Number(v)
    if (next === (value ?? null) || (next !== null && !Number.isFinite(next))) return
    onSave(next)
  }
  return (
    <input className="in num" aria-label={`${name} goal`} inputMode="numeric" placeholder="none" value={v}
      onChange={(e) => setV(e.target.value.replace(/[^0-9.]/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
  )
}
