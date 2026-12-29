import { Bar, Head, Icon, TxRow } from '../components/ui.jsx'
import {
  budgetOf, expensesIn, goalsFor, incomeIn, money, monthName, monthsWithData, pace, spentFor, sum, todayStr, whole, ymOf,
} from '../lib/calc.js'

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

  const over = Object.entries(goals).filter(([key, goal]) => spentFor(key, rows, ix.byId) > goal).map(([key]) => ix.byId[key]?.name || key)
  const latest = s.transactions.filter((t) => t.month === ym).sort((a, b) => b.ts - a.ts).slice(0, 3)
  // how the month's saving compares with the plan: at this pace while it's running, for real once it's over
  const plan = budget ? income - budget : 0
  const short = plan - (p.current ? income - p.onPaceFor : income - spent)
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
        <span className="mu">{!p.current || !limit ? `Spent in ${monthName(ym)}` : spent > limit ? 'Over budget by' : 'Left to spend'}</span>
        <span className="huge">${money(p.current && limit ? Math.abs(limit - spent) : spent)}</span>
        {p.current && spent < limit && (
          <span style={{ fontSize: 15, fontWeight: 600 }}>{p.daysLeft > 0 ? `$${money(p.perDay)} a day for ${p.daysLeft} ${p.daysLeft === 1 ? 'day' : 'days'}` : 'for today, the last day'}</span>
        )}
        <Bar value={spent} max={limit} colour={spent > limit ? 'var(--red)' : '#fff'} track="#2E323B" style={{ marginTop: 6 }} />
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
        {over.length > 0 && (
          <a className="t" href="#/goals" style={{ background: 'var(--yel)', fontSize: 14, fontWeight: 600 }}>
            Over goal on {over.slice(0, 2).join(' and ')}{over.length > 2 ? ` and ${over.length - 2} more` : ''}
          </a>
        )}

        {income > 0 ? (
          <div className="t" style={{ background: 'var(--mint)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <span className="mu" style={{ color: '#24503A' }}>{p.current ? 'Saved so far' : 'Saved'}</span>
              <div className="big" style={{ color: income - spent < 0 ? 'var(--red)' : undefined }}>{income < spent ? '-' : ''}${whole(Math.abs(income - spent))}</div>
              <span className="mu" style={{ color: '#24503A' }}>of ${whole(income)} income</span>
            </div>
            {plan > 0 && (
              <div style={{ textAlign: 'right', fontSize: 13, color: '#24503A' }}>
                <b style={{ fontSize: 14, color: short > 0 ? '#B3261E' : '#173826' }}>{p.current ? (short > 0 ? 'Behind plan' : 'On pace') : short > 0 ? 'Below plan' : 'Plan met'}</b>
                <div>${whole(Math.abs(short))} {short > 0 ? 'less' : 'more'} than<br />the ${whole(plan)} planned</div>
              </div>
            )}
          </div>
        ) : (
          <a className="t" href="#/settings" style={{ background: 'var(--mint)' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Add your income</span>
            <span className="mu" style={{ color: '#24503A' }}>Set your monthly income in Settings to see what you're saving.</span>
          </a>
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
