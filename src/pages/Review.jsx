import { useState } from 'react'
import { actions } from '../lib/store.js'
import { BackButton, Badge, Head, Icon } from '../components/ui.jsx'
import { expensesIn, money, monthName, shiftMonth, shortDay, sum, todayStr, whole, ymOf } from '../lib/calc.js'
import { biggestBuys, changesFor, everyMonth, habits, roundTo5, swaps, whatChanged } from '../lib/review.js'

const MOST = 2 // more changes than this at once rarely stick

export default function Review({ s, ix, ym }) {
  const [more, setMore] = useState(false)
  const txs = s.transactions
  const next = shiftMonth(ym, 1)
  const spent = sum(expensesIn(txs, ym), (t) => t.amount)
  const changed = whatChanged(txs, ym)
  const often = habits(txs, ym, ix).slice(0, 4)
  const swap = swaps(txs, ym, ix).slice(0, 2)
  const monthly = everyMonth(txs, ym, ix, s.settings.recurring)
  const monthlyTotal = sum(monthly, (r) => r.amount)
  const buys = biggestBuys(txs, ym, ix)
  const last = changesFor(s.settings, ym, txs)
  const picked = changesFor(s.settings, next, txs)
  const regrets = buys.filter((t) => s.settings['worth:' + t.id]?.yes === false)
  const running = ymOf(todayStr()) === ym
  const diff = spent - changed.usual

  const name = (id) => ix.byId[id]?.name || id
  const badge = (id) => <Badge icon={ix.byId[id]?.icon || ix.groupOf(id)?.icon} colour={ix.groupOf(id)?.tint || '#E4E7EC'} />
  const pick = (id, limit, was) => {
    const on = picked.some((c) => c.id === id)
    return (
      <button type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} disabled={!on && picked.length >= MOST} style={{ opacity: !on && picked.length >= MOST ? 0.4 : 1 }}
        aria-label={`Cut ${name(id)} in ${monthName(next)}`} onClick={() => (on ? actions.dropChange(next, id) : actions.pickChange(next, id, roundTo5(limit), was))}>
        {on ? 'Picked' : 'Cut this'}
      </button>
    )
  }
  const change = (r) => (
    <div className="it" key={r.id}>
      <span className="lead">{badge(r.id)}<span className="txt">{name(r.id)}<span className="mu">${whole(r.spent)}, usually ${whole(r.usual)}</span></span></span>
      <span className="lead"><span className="amt" style={{ color: r.diff > 0 ? '#B3261E' : '#1B7A4B' }}>{r.diff > 0 ? '+' : '-'}${whole(Math.abs(r.diff))}</span>{/* a habit has its button further down */}{r.diff > 0 && r.usual >= 5 && !often.some((h) => h.id === r.id) && pick(r.id, r.usual, r.spent)}</span>
    </div>
  )

  if (!spent) return <div className="app"><Head title="Review" left={<BackButton to="#/analytics" />} /><div className="t"><span className="mu">Nothing was spent in {monthName(ym)}.</span></div></div>

  return (
    <div className="app">
      <Head title={`Review ${monthName(ym)}`} left={<BackButton to="#/analytics" />} />

      <div className="t dark">
        <span className="mu">Spent{running ? ' so far' : ''}</span>
        <span className="huge">${money(spent)}</span>
        <span className="mu">{changed.months ? `$${whole(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than a usual month` : 'Next month this will compare with your usual spending'}</span>
      </div>

      {last.length > 0 && (
        <div className="t" style={{ gap: 0 }}>
          <span className="h">What you said you'd change</span>
          {last.map((c) => (
            <div className="it" key={c.id}>
              <span className="lead">{badge(c.id)}<span className="txt">{name(c.id)}<span className="mu">${whole(c.spent)}, limit ${whole(c.limit)}</span></span></span>
              <span className="tag" style={{ background: c.spent <= c.limit ? 'var(--mint)' : 'var(--yel)' }}>{c.spent <= c.limit ? (running ? 'On track' : 'You did it') : `$${whole(c.spent - c.limit)} over`}</span>
            </div>
          ))}
        </div>
      )}

      {changed.up.length + changed.down.length > 0 && (
        <div className="t" style={{ gap: 0 }}>
          <span className="h">What changed</span>
          {changed.up.slice(0, more ? 99 : 3).map(change)}
          {changed.down.slice(0, more ? 99 : 2).map(change)}
          {(changed.up.length > 3 || changed.down.length > 2) && <button type="button" className="link" style={{ minHeight: 44, textAlign: 'left' }} aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show less' : 'Show all'}</button>}
        </div>
      )}

      {often.length > 0 && (
        <div className="t" style={{ gap: 0 }}>
          <span className="h">Habits</span>
          {often.map((h) => (
            <div className="it" key={h.id} style={{ padding: '10px 0' }}>
              <span className="lead">{badge(h.id)}
                <span style={{ minWidth: 0 }}>{name(h.id)}
                  <span className="mu" style={{ display: 'block' }}>{h.times} times, about ${whole(h.each)} each. {h.fewer} fewer saves ${whole(h.saves)}.</span>
                </span>
              </span>
              {pick(h.id, h.total - h.saves, h.total)}
            </div>
          ))}
        </div>
      )}

      {swap.length > 0 && (
        <div className="t" style={{ background: 'var(--sky)', gap: 8 }}>
          <span className="h" style={{ padding: 0 }}>Easy swaps</span>
          {swap.map((x) => (
            <span key={x.id} style={{ fontSize: 14 }}><b>{x.to.place}</b> instead of <b>{x.from.place}</b>
              <span className="mu" style={{ display: 'block', color: '#1E3A5F' }}>{name(x.id)}: about ${whole(x.to.each)} a visit, not ${whole(x.from.each)}</span>
            </span>
          ))}
        </div>
      )}

      {monthly.length > 0 && (
        <div className="t" style={{ gap: 0 }}>
          <div className="hrow"><span className="h">Every month</span><span className="mu">${whole(monthlyTotal * 12)} a year</span></div>
          {monthly.map((r) => (
            <div className="it slim" key={r.key}><span className="txt">{r.name}</span><span className="amt">{money(r.amount)}</span></div>
          ))}
          <span className="mu" style={{ paddingTop: 6 }}>Still using all of them?</span>
        </div>
      )}

      <div className="t" style={{ gap: 0 }}>
        <div className="hrow"><span className="h">Biggest buys</span><span className="mu">worth it?</span></div>
        {buys.map((t) => {
          const said = s.settings['worth:' + t.id]?.yes
          const answer = (yes, label) => (
            <button type="button" className={'chip' + (said === yes ? ' on' : '')} aria-pressed={said === yes} aria-label={`${label}, ${t.place || name(t.categoryId)}`} onClick={() => actions.setWorth(t.id, said === yes ? null : yes)}>{label}</button>
          )
          return (
            <div className="it" key={t.id}>
              <span className="txt">{t.place || name(t.categoryId)}<span className="mu">${money(t.amount)} · {shortDay(t.date)}</span></span>
              <span style={{ display: 'flex', gap: 6 }}>{answer(true, 'Yes')}{answer(false, 'No')}</span>
            </div>
          )
        })}
        {regrets.length > 0 && <span className="mu" style={{ paddingTop: 8 }}>${whole(sum(regrets, (t) => t.amount))} you'd rather have kept.</span>}
      </div>

      <div className="t" style={{ background: 'var(--mint)', gap: 8 }}>
        <span className="h" style={{ padding: 0 }}>Your plan for {monthName(next)}</span>
        {picked.map((c) => (
          <div className="hrow" key={c.id} style={{ alignItems: 'center' }}>
            <span style={{ fontSize: 14, minWidth: 0 }}><b>{name(c.id)}</b><span className="mu" style={{ display: 'block', color: '#24503A' }}>it was ${whole(c.was)} in {monthName(ym)}</span></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <Limit key={c.limit} name={name(c.id)} value={c.limit} max={c.before} onSave={(v) => actions.pickChange(next, c.id, v, c.was)} />
              <button type="button" className="ib" style={{ background: 'none' }} aria-label={`Drop ${name(c.id)}`} onClick={() => actions.dropChange(next, c.id)}><Icon name="close" size={18} /></button>
            </span>
          </div>
        ))}
        <span className="mu" style={{ color: '#24503A' }}>
          {!picked.length ? 'Tap "Cut this" on one or two things above. They become your goals, and next month shows if it worked.'
            : `That's $${whole(Math.max(0, sum(picked, (c) => c.was - c.limit)))} less than ${monthName(ym)}. ${picked.length >= MOST ? 'Two is enough for one month.' : 'You can pick one more.'}`}
        </span>
      </div>
    </div>
  )
}

function Limit({ name, value, max, onSave }) {
  const [v, setV] = useState(String(value))
  const commit = () => {
    if (!(Number(v) > 0)) return setV(String(value))
    const next = max > 0 ? Math.min(Number(v), max) : Number(v)
    setV(String(next))
    if (next !== value) onSave(next)
  }
  return <>
    <span>at most $</span>
    <input className="in num" aria-label={`Most to spend on ${name}`} inputMode="numeric" value={v}
      onChange={(e) => setV(e.target.value.replace(/[^0-9.]/g, ''))} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
  </>
}
