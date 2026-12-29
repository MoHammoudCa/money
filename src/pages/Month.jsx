import { Badge, Bar, Dot, Head, Icon, TxRow } from '../components/ui.jsx'
import {
  budgetOf, expensesIn, goalsFor, incomeIn, money, monthName, monthsWithData, pace, spentFor, sum, todayStr, totalsByCategory, whole, ymOf,
} from '../lib/calc.js'
import { kindOf, readPots } from '../lib/savings.js'

export default function Month({ s, ix, ym, setYm }) {
  const rows = expensesIn(s.transactions, ym)
  const spent = sum(rows, (t) => t.amount)
  const goals = goalsFor(s.months, ym)
  const budget = budgetOf(goals)
  const income = incomeIn(s.transactions, ym, ix.byId, s.settings.monthlyIncome)
  const p = pace(spent, budget || income, ym)
  const limit = budget || income
  // income can be logged for next month, but there's nothing to look at there yet
  const months = monthsWithData(s.transactions).filter((m) => m <= ymOf(todayStr()))

  const byCat = Object.entries(totalsByCategory(rows)).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const over = Object.entries(goals).filter(([key, goal]) => spentFor(key, rows, ix.byId) > goal).map(([key]) => ix.byId[key]?.name || key)
  const card = sum(rows.filter((t) => t.account === 'card'), (t) => t.amount)
  const cash = sum(rows.filter((t) => t.account !== 'card'), (t) => t.amount)
  const latest = s.transactions.filter((t) => t.month === ym).sort((a, b) => b.ts - a.ts).slice(0, 3)
  const pots = p.current ? readPots(s.settings) : []
  const empty = s.transactions.length === 0

  return (
    <div className="app">
      <Head right={<>
        <span className="pill">{p.current ? `day ${p.day} of ${p.total}` : ym.slice(0, 4)}</span>
        <a className="ib" href="#/settings" aria-label="Settings"><Icon name="sliders" size={20} /></a>
      </>}>
        <h1 style={{ display: 'flex' }}>
          <select className="monthsel" aria-label="Month" value={ym} onChange={(e) => setYm(e.target.value)}>
            {[...months].reverse().map((m) => <option key={m} value={m}>{monthName(m)}{m.slice(0, 4) !== ym.slice(0, 4) ? ' ' + m.slice(0, 4) : ''}</option>)}
          </select>
        </h1>
      </Head>

      <div className="t dark">
        <span className="mu">{p.current ? 'Left to spend' : `Spent in ${monthName(ym)}`}</span>
        <span className="huge">${money(p.current ? limit - spent : spent)}</span>
        <Bar value={spent} max={limit} colour={spent > limit ? 'var(--red)' : '#fff'} track="#2E323B" style={{ marginTop: 4 }} />
        <span className="mu">
          {budget ? `$${money(spent)} of $${whole(budget)} spent` : <>No goals for this month yet. <a href="#/goals" style={{ textDecoration: 'underline' }}>Set them</a></>}
        </span>
      </div>

      {empty ? (
        <div className="t" style={{ gap: 10 }}>
          <span className="h" style={{ padding: 0 }}>Nothing here yet</span>
          <span className="mu">Add your first expense, or bring in everything you logged in Money Manager.</span>
          <a className="btn" href="#/add">Add an expense</a>
          <a className="btn ghost" href="#/settings">Import from Money Manager</a>
        </div>
      ) : (<>
        {income > 0 ? (() => {
          const goal = budget ? income - budget : 0
          const projected = p.current ? income - p.onPaceFor : income - spent
          const short = goal - projected
          const logged = s.transactions.some((t) => t.type === 'income' && t.month === ym)
          return (
            <div className="t" style={{ background: 'var(--mint)', gap: 10 }}>
              <div className="two" style={{ gap: 12 }}>
                <div>
                  <span className="mu" style={{ color: '#24503A' }}>Income</span>
                  <div className="big">${whole(income)}</div>
                  <span className="mu" style={{ color: '#24503A' }}>{logged ? 'logged this month' : <a href="#/settings" style={{ textDecoration: 'underline' }}>from Settings</a>}</span>
                </div>
                <div>
                  <span className="mu" style={{ color: '#24503A' }}>{p.current ? 'Saved so far' : 'Saved'}</span>
                  <div className="big" style={{ color: income - spent < 0 ? 'var(--red)' : undefined }}>${whole(income - spent)}</div>
                  <span className="mu" style={{ color: '#24503A' }}>{whole(Math.max(0, ((income - spent) / income) * 100))}% of income</span>
                </div>
              </div>
              {goal > 0 && <>
                <Bar value={Math.max(0, projected)} max={goal} colour={short > 0 ? 'var(--red)' : '#24503A'} track="#FFFFFF" />
                <span style={{ fontSize: 13, fontWeight: 600, color: '#173826' }}>
                  {p.current
                    ? short > 0
                      ? `To save the planned $${whole(goal)}, spend $${whole(short)} less than you're on pace for this month.`
                      : `On pace to save $${whole(projected)}, which is $${whole(-short)} more than the $${whole(goal)} you planned.`
                    : short > 0
                      ? `Saved $${whole(short)} less than the $${whole(goal)} you planned.`
                      : `Saved $${whole(-short)} more than the $${whole(goal)} you planned.`}
                </span>
              </>}
            </div>
          )
        })() : (
          <a className="t" href="#/settings" style={{ background: 'var(--mint)' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Add your income</span>
            <span className="mu" style={{ color: '#24503A' }}>Set your monthly income in Settings to see what you're saving.</span>
          </a>
        )}

        {p.current ? (
          <div className="two">
            <div className="t" style={{ background: 'var(--pink)' }}>
              <span className="mu" style={{ color: '#5C2740' }}>You can spend</span>
              <span className="big">${money(Math.max(0, p.perDay))}</span>
              <span className="mu" style={{ color: '#5C2740' }}>{p.daysLeft > 0 ? `a day for ${p.daysLeft} ${p.daysLeft === 1 ? 'day' : 'days'}` : 'left for today'}</span>
            </div>
            <div className="t" style={{ background: p.onPaceFor > limit ? 'var(--yel)' : 'var(--mint)' }}>
              <span className="mu" style={{ color: '#24503A' }}>On pace for</span>
              <span className="big">${whole(p.onPaceFor)}</span>
              <span className="mu" style={{ color: '#24503A' }}>${whole(Math.abs(limit - p.onPaceFor))} {p.onPaceFor > limit ? 'over' : 'under'} budget</span>
            </div>
          </div>
        ) : (
          <div className="two">
            <div className="t" style={{ background: 'var(--mint)' }}>
              <span className="mu" style={{ color: '#24503A' }}>Left over</span>
              <span className="big">${money(income - spent)}</span>
              <span className="mu" style={{ color: '#24503A' }}>of ${whole(income)} income</span>
            </div>
            <div className="t" style={{ background: 'var(--pink)' }}>
              <span className="mu" style={{ color: '#5C2740' }}>Against budget</span>
              <span className="big">${whole(Math.abs(budget - spent))}</span>
              <span className="mu" style={{ color: '#5C2740' }}>{spent > budget ? 'over' : 'under'} ${whole(budget)}</span>
            </div>
          </div>
        )}

        <div className="two">
          <div className="t" style={{ gap: 0 }}>
            <span className="h">{p.current ? 'Biggest so far' : 'Biggest'}</span>
            {byCat.map(([id, total]) => (
              <a key={id} className="it slim" href={`#/cat/${id}`}>
                <span className="lead" style={{ gap: 8 }}><Dot colour={ix.groupOf(id)?.deep} /><span className="txt">{ix.byId[id]?.name || id}</span></span>
                <span className="amt">{whole(total)}</span>
              </a>
            ))}
          </div>
          <div className="stack">
            <a className="t" href="#/goals" style={{ background: over.length ? 'var(--yel)' : 'var(--mint)', flex: 1 }}>
              <span className="mu" style={{ color: over.length ? '#5A4A00' : '#24503A' }}>Over goal</span>
              <span className="big">{over.length}</span>
              <span className="mu" style={{ color: over.length ? '#5A4A00' : '#24503A' }}>
                {over.length ? over.slice(0, 2).join(', ') + (over.length > 2 ? ` +${over.length - 2}` : '') : 'every goal is on track'}
              </span>
            </a>
            <div className="t" style={{ flex: 1, gap: 6 }}>
              <span className="mu">Card {whole(spent ? (card / spent) * 100 : 0)}% · Cash {whole(spent ? (cash / spent) * 100 : 0)}%</span>
              <Bar value={card} max={spent} track="#B9BEC8" />
              <span style={{ fontSize: 13, fontWeight: 600 }}>${money(card)} · ${money(cash)}</span>
            </div>
          </div>
        </div>

        {pots.length > 0 && (
          <div className="t" style={{ gap: 0 }}>
            <div className="hrow"><span className="h">Saving for</span>{pots.length > 3 && <a className="link" href="#/saving">All {pots.length}</a>}</div>
            {pots.slice(0, 3).map((pot) => (
              <a key={pot.id} className="it" href={`#/pot/${pot.id}`}>
                <Badge icon={kindOf(pot).icon} colour={kindOf(pot).tint} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5, padding: '10px 0' }}>
                  <span className="hrow"><span className="txt">{pot.name}</span><span className="amt">${whole(pot.saved)} <span className="mu" style={{ fontWeight: 400 }}>of ${whole(pot.target)}</span></span></span>
                  <Bar value={pot.saved} max={pot.target} colour={kindOf(pot).deep} />
                </span>
              </a>
            ))}
          </div>
        )}

        <div className="t" style={{ gap: 0 }}>
          <div className="hrow"><span className="h">Latest</span><a className="link" href="#/entries">All entries</a></div>
          {latest.map((tx) => <TxRow key={tx.id} tx={tx} ix={ix} labels={s.settings.withLabels} showDate />)}
          {!latest.length && <span className="mu">No entries this month.</span>}
        </div>
      </>)}
    </div>
  )
}
