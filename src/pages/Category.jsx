import { BackButton, Badge, Bar, Columns, Dot, Head, Segments, TxRow } from '../components/ui.jsx'
import { withColour } from '../lib/defaults.js'
import {
  byWith, expensesIn, goalsFor, money, monthName, monthShort, round2, shiftMonth, spentFor, sum, todayStr, topPlaces, totalsByCategory, whole, ymOf,
} from '../lib/calc.js'

const RANK = ['var(--lil)', 'var(--pink)', 'var(--yel)']

export default function Category({ s, ix, ym, id }) {
  const cat = ix.byId[id]
  if (!cat) return <div className="app"><Head title="Not found" left={<BackButton />} /></div>
  const isGroup = !cat.parentId
  const group = ix.groupOf(id)
  const mine = (t) => t.type === 'expense' && (isGroup ? ix.byId[t.categoryId]?.parentId === id : t.categoryId === id)
  const all = s.transactions.filter(mine)
  const rows = all.filter((t) => t.month === ym).sort((a, b) => b.ts - a.ts)
  const spent = sum(rows, (t) => t.amount)
  const goal = goalsFor(s.months, ym)[id]
  const current = ymOf(todayStr()) === ym

  const months = [6, 5, 4, 3, 2, 1, 0].map((i) => shiftMonth(ym, -i))
  const values = months.map((m) => spentFor(id, expensesIn(s.transactions, m), ix.byId))

  const split = byWith(all)
  const untagged = split.none?.count || 0
  const parts = Object.entries(split).sort((a, b) => (a[0] === 'none') - (b[0] === 'none') || b[1].total - a[1].total)
    .map(([key, v]) => ({ key, value: v.total, count: v.count, colour: withColour(key, s.settings), label: key === 'none' ? 'No tag' : s.settings.withLabels[key] || key }))
  const places = topPlaces(all, 3)
  const kids = isGroup ? Object.entries(totalsByCategory(rows)).sort((a, b) => b[1] - a[1]) : []

  return (
    <div className="app">
      <Head title={cat.name} left={<BackButton />} right={
        <a className="pill" href="#/goals" style={{ background: 'var(--pink)', minHeight: 44, display: 'flex', alignItems: 'center', padding: '0 14px' }}>
          {goal ? `Goal ${whole(goal)}` : 'Set a goal'}
        </a>} />

      <div className="t" style={{ background: group.tint, padding: 18, gap: 6 }}>
        <span className="mu" style={{ color: '#3D3A5C' }}>Spent in {monthName(ym)}</span>
        <span className="huge">${money(spent)}</span>
        {goal > 0 && <Bar value={spent} max={goal} colour={spent > goal ? 'var(--red)' : group.deep} track="#fff" style={{ marginTop: 4 }} />}
        <span className="mu" style={{ color: '#3D3A5C' }}>
          {goal > 0 && (spent > goal ? `$${whole(spent - goal)} over · ` : `$${whole(goal - spent)} left · `)}
          {rows.length} {rows.length === 1 ? 'entry' : 'entries'}{rows.length ? `, $${money(round2(spent / rows.length))} on average` : ''}
        </span>
      </div>

      <div className="t">
        <div className="hrow"><span className="h">Month by month</span>{goal > 0 && <span className="mu">dashed line is the goal</span>}</div>
        <Columns values={values} labels={months.map(monthShort)} goal={goal} base={group.deep} light={group.tint} lightLast={current}
          label={months.map((m, i) => `${monthName(m)} ${money(values[i])}`).join(', ')} />
      </div>

      {isGroup && kids.length > 0 && (
        <div className="t" style={{ gap: 0 }}>
          <span className="h">Inside {cat.name}</span>
          {kids.map(([kid, total]) => (
            <a key={kid} className="it slim" href={`#/cat/${kid}`}>
              <span className="lead" style={{ gap: 8 }}><Dot colour={group.deep} /><span className="txt">{ix.byId[kid]?.name || kid}</span></span>
              <span className="amt">{money(total)}</span>
            </a>
          ))}
        </div>
      )}

      {all.length > 0 && (
        <div className="t" style={{ gap: 8 }}>
          <div className="hrow"><span className="h" style={{ padding: 0 }}>Who with, all time</span><span className="mu">{all.length} entries</span></div>
          <Segments parts={parts} label={parts.map((p) => `${p.label} ${whole(p.value)}`).join(', ')} />
          <div className="legend">{parts.slice(0, 4).map((p) => <span key={p.key}><Dot colour={p.colour} />{p.label} ${whole(p.value)}</span>)}</div>
          {untagged > 0 && <a className="btn small warn" href={`#/entries?cat=${id}&with=none`}>Tag the {untagged} without one</a>}
        </div>
      )}

      {places.length > 0 && (
        <div className="t" style={{ gap: 0 }}>
          <span className="h">Usual places</span>
          {places.map((p, i) => (
            <div className="it slim" key={p.place}>
              <span className="lead"><Badge text={i + 1} colour={RANK[i]} size={28} /><span className="txt">{p.place} <span className="mu" style={{ display: 'inline' }}>· {p.visits} {p.visits === 1 ? 'visit' : 'visits'}</span></span></span>
              <span className="amt">{money(p.total)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="t" style={{ gap: 0 }}>
        <div className="hrow"><span className="h">In {monthName(ym)}</span><a className="link" href={`#/entries?cat=${id}`}>Every month</a></div>
        {rows.slice(0, 8).map((tx) => <TxRow key={tx.id} tx={tx} ix={ix} labels={s.settings.withLabels} showDate />)}
        {!rows.length && <span className="mu">Nothing in this month.</span>}
      </div>
    </div>
  )
}
