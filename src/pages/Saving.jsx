import { useState } from 'react'
import { actions } from '../lib/store.js'
import { go } from '../lib/route.js'
import { BackButton, Badge, Bar, GoalTabs, Head, Icon } from '../components/ui.jsx'
import { budgetOf, expensesIn, goalsFor, incomeIn, money, monthName, shortDay, sum, todayStr, whole, ymOf } from '../lib/calc.js'
import { KINDS, kindOf, monthLabel, potPlan, putIn, readPots } from '../lib/savings.js'

const toNumber = (v) => Number(String(v).replace(',', '.'))
const digits = (v) => v.replace(/[^0-9.,]/g, '')

function status(pot, plan) {
  if (plan.done) return 'You got there'
  if (plan.late) return `$${whole(plan.left)} to go, and ${monthLabel(pot.by)} has passed`
  if (plan.monthly) return `$${whole(plan.monthly)} a month until ${monthLabel(pot.by)}`
  return `$${whole(plan.left)} to go`
}

export default function Saving({ s, ix }) {
  const pots = readPots(s.settings)
  const ym = ymOf(todayStr())
  const income = incomeIn(s.transactions, ym, ix.byId, s.settings.monthlyIncome)
  const saved = income - sum(expensesIn(s.transactions, ym), (t) => t.amount)
  const budget = budgetOf(goalsFor(s.months, ym))
  const planned = budget ? income - budget : 0
  const aside = putIn(pots, ym)
  const needed = sum(pots, (p) => potPlan(p).monthly)

  return (
    <div className="app">
      <Head title="Goals" right={pots.length > 0 && <a className="ib" href="#/pot/new" aria-label="Add something to save for"><Icon name="plus" size={20} /></a>} />
      <GoalTabs on="saving" />

      {!pots.length && (
        <div className="t" style={{ gap: 10 }}>
          <span className="h" style={{ padding: 0 }}>What are you saving for?</span>
          <span className="mu">Pick one, say how much it needs and by when, and you'll see what to put aside each month.</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {KINDS.map((k) => (
              <a key={k.key} className="chip soft" href={`#/pot/new?kind=${k.key}`} style={{ background: k.tint, display: 'flex', alignItems: 'center', gap: 8 }}><Icon name={k.icon} size={18} />{k.name}</a>
            ))}
          </div>
        </div>
      )}

      {pots.map((pot) => {
        const kind = kindOf(pot)
        const plan = potPlan(pot)
        return (
          <a key={pot.id} className="t" href={`#/pot/${pot.id}`} style={{ background: kind.tint, gap: 8, padding: 16 }}>
            <span className="hrow" style={{ alignItems: 'center' }}>
              <span className="txt" style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
                <Badge icon={kind.icon} colour="#fff" /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pot.name}</span>
              </span>
              <span className="mu" style={{ color: kind.ink }}>{Math.floor(Math.min(100, (pot.saved / pot.target) * 100))}%</span>
            </span>
            <span><span className="big">${whole(pot.saved)}</span> <span className="mu" style={{ color: kind.ink }}>of ${whole(pot.target)}</span></span>
            <Bar value={pot.saved} max={pot.target} colour={kind.deep} track="#fff" />
            <span className="mu" style={{ color: kind.ink }}>{status(pot, plan)}</span>
          </a>
        )
      })}

      {pots.length > 0 && (
        <div className="t" style={{ gap: 4 }}>
          <span className="h">{monthName(ym)}</span>
          {income > 0 && <div className="hrow" style={{ fontSize: 14 }}><span>Saved so far</span><b>${whole(saved)}</b></div>}
          <div className="hrow" style={{ fontSize: 14 }}><span>{aside < 0 ? 'Taken out of these' : 'Put into these'}</span><b>${whole(Math.abs(aside))}</b></div>
          {needed > 0 && <div className="hrow" style={{ fontSize: 14 }}><span>They need each month</span><b>${whole(needed)}</b></div>}
          {needed > 0 && planned > 0 && (
            <span className="mu" style={{ paddingTop: 4 }}>
              {needed > planned
                ? `That's $${whole(needed - planned)} more than the $${whole(planned)} you plan to save a month. A later date or a lower monthly budget would close it.`
                : `The $${whole(planned)} you plan to save a month covers it.`}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

const Gone = () => (
  <div className="app"><Head title="Saving for" left={<BackButton to="#/saving" />} /><div className="t"><span className="h">This one no longer exists</span></div></div>
)

export function Pot({ s, id }) {
  const [out, setOut] = useState(false)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayStr)
  const [note, setNote] = useState('')
  const [picked, setPicked] = useState('')
  const pot = readPots(s.settings).find((p) => p.id === id)
  if (!pot) return <Gone />
  const kind = kindOf(pot)
  const plan = potPlan(pot)
  const n = toNumber(amount)
  const tooMuch = out && n > pot.saved

  const save = async (e) => {
    e.preventDefault()
    if (!(n > 0) || tooMuch) return
    await actions.movePot(id, { amount: out ? -n : n, date, note: note.trim() })
    setAmount('')
    setNote('')
    setDate(todayStr())
  }

  return (
    <div className="app">
      <Head title={pot.name} left={<BackButton to="#/saving" />} right={<a className="pill" href={`#/pot/${id}/edit`} style={{ minHeight: 44, display: 'flex', alignItems: 'center', padding: '0 14px' }}>Edit</a>} />

      <div className="t" style={{ background: kind.tint, padding: 18, gap: 6 }}>
        <span className="mu" style={{ color: kind.ink }}>Saved</span>
        <span className="huge">${money(pot.saved)}</span>
        <Bar value={pot.saved} max={pot.target} colour={kind.deep} track="#fff" style={{ marginTop: 4 }} />
        <span className="mu" style={{ color: kind.ink }}>of ${whole(pot.target)} · {status(pot, plan)}</span>
      </div>

      <form className="t" style={{ gap: 10 }} onSubmit={save}>
        <div className="segctl" style={{ background: 'var(--bg)' }}>
          <button type="button" className={out ? '' : 'on'} aria-pressed={!out} onClick={() => setOut(false)}>Put in</button>
          <button type="button" className={out ? 'on' : ''} aria-pressed={out} onClick={() => setOut(true)}>Take out</button>
        </div>
        <div className="two">
          <input className="in" inputMode="decimal" aria-label="Amount" placeholder="Amount in $" value={amount} onChange={(e) => setAmount(digits(e.target.value))} />
          <input className="in" type="date" aria-label="Date" value={date} max={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        {!out && plan.thisMonth > 0 && (
          <button type="button" className="chip soft" style={{ background: kind.tint, alignSelf: 'flex-start' }} onClick={() => setAmount(String(plan.thisMonth))}>
            ${money(plan.thisMonth)} covers {monthName(ymOf(todayStr()))}
          </button>
        )}
        <input className="in" aria-label="Note" placeholder="Note, optional" value={note} onChange={(e) => setNote(e.target.value)} />
        {tooMuch && <span className="err">There's only ${money(pot.saved)} in here.</span>}
        <button className="btn" disabled={!(n > 0) || tooMuch}>{out ? 'Take out' : 'Put in'}</button>
        <span className="mu">{out ? 'Paying for something with it? Log the expense as usual too.' : "This isn't counted as spending."}</span>
      </form>

      <div className="t" style={{ gap: 0 }}>
        <span className="h">In and out</span>
        {pot.moves.map((m) => (
          <div key={m.id}>
            <button type="button" className="it" aria-expanded={picked === m.id} onClick={() => setPicked(picked === m.id ? '' : m.id)}>
              <span className="txt">{m.note || (m.start ? 'Already saved' : m.amount < 0 ? 'Taken out' : 'Put in')}
                <span className="mu">{[shortDay(m.date), m.who !== 'local' && m.who].filter(Boolean).join(' · ')}</span>
              </span>
              <span className={'amt' + (m.amount > 0 ? ' up' : '')}>{m.amount > 0 ? '+' : '-'}{money(Math.abs(m.amount))}</span>
            </button>
            {picked === m.id && <button type="button" className="btn small danger" style={{ marginBottom: 10 }} onClick={() => actions.deleteMove(m.id)}>Remove this</button>}
          </div>
        ))}
        {!pot.moves.length && <span className="mu">Nothing yet.</span>}
      </div>
    </div>
  )
}

export function PotForm({ s, id, route }) {
  const pot = id ? readPots(s.settings).find((p) => p.id === id) : null
  const [f, setF] = useState(() => {
    if (pot) return { name: pot.name, kind: pot.kind, target: String(pot.target), by: pot.by || '', already: '' }
    const kind = KINDS.find((k) => k.key === route.query.get('kind')) || KINDS[0]
    return { name: kind.key === 'other' ? '' : kind.name, kind: kind.key, target: '', by: '', already: '' }
  })
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (patch) => setF((cur) => ({ ...cur, ...patch }))
  if (id && !pot) return <Gone />

  const now = ymOf(todayStr())
  const years = [...new Set([...Array(11).keys()].map((i) => String(Number(now.slice(0, 4)) + i)).concat(f.by ? f.by.slice(0, 4) : []))].sort()
  const [year, month] = f.by ? f.by.split('-') : ['', '']
  const setBy = (y, m) => set({ by: y ? `${y}-${m || (y === now.slice(0, 4) ? now.slice(5, 7) : '01')}` : '' })
  const target = toNumber(f.target)
  const already = toNumber(f.already || 0)
  // a new one can't be due in a month that's gone; an old one may keep its date
  const past = Boolean(f.by && f.by < now && f.by !== pot?.by)
  const valid = f.name.trim() && target > 0 && already >= 0 && !past

  const pick = (k) => {
    // the name follows the kind until you type your own
    const own = f.name.trim() && !KINDS.some((x) => x.name === f.name.trim())
    set({ kind: k.key, name: own ? f.name : k.key === 'other' ? '' : k.name })
  }
  const save = async (e) => {
    e.preventDefault()
    if (!valid) return
    const potId = await actions.savePot({ id, name: f.name.trim(), kind: f.kind, target, by: f.by }, id ? 0 : already)
    go('/pot/' + potId)
  }
  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true)
    await actions.deletePot(id)
    go('/saving')
  }

  return (
    <form className="app bare" onSubmit={save}>
      <Head title={id ? 'Edit' : 'Saving for'} left={<BackButton to={id ? `#/pot/${id}` : '#/saving'} />} />
      <div className="t" style={{ gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {KINDS.map((k) => (
            <button key={k.key} type="button" className={'chip ' + (f.kind === k.key ? 'sel' : 'soft')} aria-pressed={f.kind === k.key} style={{ background: k.tint, display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => pick(k)}>
              <Icon name={k.icon} size={18} />{k.name}
            </button>
          ))}
        </div>
        <label htmlFor="pn" className="h" style={{ padding: 0 }}>Name</label>
        <input id="pn" className="in" value={f.name} maxLength={40} placeholder="Italy in summer" onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="t" style={{ gap: 10 }}>
        <label htmlFor="pt" className="h" style={{ padding: 0 }}>How much it needs</label>
        <input id="pt" className="in" inputMode="decimal" placeholder="Amount in $" value={f.target} onChange={(e) => set({ target: digits(e.target.value) })} />
        {!id && <>
          <label htmlFor="pa" className="h" style={{ padding: 0 }}>Already saved</label>
          <input id="pa" className="in" inputMode="decimal" placeholder="Optional" value={f.already} onChange={(e) => set({ already: digits(e.target.value) })} />
        </>}
      </div>
      <div className="t" style={{ gap: 10 }}>
        <span className="h" style={{ padding: 0 }}>Ready by</span>
        <div className="two">
          <select className="in" aria-label="Year" value={year} onChange={(e) => setBy(e.target.value, month)}>
            <option value="">No date</option>
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
          <select className="in" aria-label="Month" value={month} disabled={!year} onChange={(e) => setBy(year, e.target.value)}>
            {!year && <option value="" />}
            {[...Array(12).keys()].map((i) => String(i + 1).padStart(2, '0')).map((m) => <option key={m} value={m}>{monthName('2000-' + m)}</option>)}
          </select>
        </div>
        {past && <span className="err">That month has already passed.</span>}
        <span className="mu">With a date, you'll see how much to put in each month.</span>
      </div>
      <div className="stack" style={{ marginTop: 'auto', paddingTop: 6 }}>
        <button className="btn" disabled={!valid}>{id ? 'Save changes' : 'Start saving'}</button>
        {id && <button type="button" className="btn danger" onClick={remove}>{confirmDelete ? 'Tap again to delete it and its history' : 'Delete'}</button>}
      </div>
    </form>
  )
}
