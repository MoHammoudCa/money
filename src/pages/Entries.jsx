import { useMemo, useState } from 'react'
import { Head, Icon, TxRow } from '../components/ui.jsx'
import { budgetOf, dayLabel, daysInMonth, goalsFor, money, monthName, monthsWithData, shiftMonth, sum, todayStr, whole, ymOf } from '../lib/calc.js'
import { actions } from '../lib/store.js'
import { linkMany, loadPlaces, usePlaces } from '../lib/places.js'
import { preview } from '../lib/config.js'

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export default function Entries({ s, ix, ym, setYm, route }) {
  const [view, setView] = useState(() => sessionStorage.getItem('money.entriesView') || 'list')
  const [pickedDay, setPickedDay] = useState(null)
  const [selecting, setSelecting] = useState(false)
  const [chosen, setChosen] = useState(() => new Set())
  const [bulkCat, setBulkCat] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const [note, setNote] = useState('')
  const pl = usePlaces()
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

  const calendar = view === 'calendar' && !everywhere
  const switchView = (v) => { setView(v); sessionStorage.setItem('money.entriesView', v); setPickedDay(null) }
  const byDay = useMemo(() => {
    const out = {}
    for (const t of rows) if (t.type === 'expense') out[t.date] = (out[t.date] || 0) + t.amount
    return out
  }, [rows])
  const shown = calendar ? days.filter(([d]) => !pickedDay || d === pickedDay) : days
  const months = monthsWithData(s.transactions)
  const today = todayStr()

  const toggle = (id) => setChosen((cur) => {
    const next = new Set(cur)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const stopSelecting = () => { setSelecting(false); setChosen(new Set()); setConfirmDel(false); setBulkCat('') }
  const apply = async (patch, what) => {
    const n = await actions.updateMany([...chosen], patch)
    setNote(`${what} on ${n} ${n === 1 ? 'entry' : 'entries'}.`)
    stopSelecting()
  }
  const allShown = shown.flatMap(([, list]) => list.map((t) => t.id))

  return (
    <div className="app">
      <Head title="Entries" right={<>
        <span className="pill" style={{ background: 'var(--lil)' }}>{everywhere ? 'All months' : monthName(ym)} · ${money(total)}</span>
        <button className="ib" aria-label={selecting ? 'Stop selecting' : 'Select entries'} aria-pressed={selecting} onClick={() => (selecting ? stopSelecting() : (setSelecting(true), setNote(''), preview || loadPlaces()))}
          style={selecting ? { background: 'var(--ink)', color: '#fff' } : undefined}><Icon name="check" size={20} /></button>
      </>} />

      {!everywhere && (
        <div className="segctl" style={{ alignSelf: 'stretch', display: 'flex' }}>
          <button type="button" style={{ flex: 1 }} className={calendar ? '' : 'on'} onClick={() => switchView('list')}>List</button>
          <button type="button" style={{ flex: 1 }} className={calendar ? 'on' : ''} onClick={() => switchView('calendar')}>Calendar</button>
        </div>
      )}

      {note && <div className="t" style={{ background: 'var(--mint)', padding: '10px 16px' }} role="status"><span style={{ fontSize: 14 }}>{note}</span></div>}

      {calendar && (() => {
        const first = new Date(ym + '-01T12:00:00').getDay() // 0 is Sunday
        const blanks = (first + 6) % 7
        const n = daysInMonth(ym)
        const i = months.indexOf(ym)
        return (
          <div className="t" style={{ gap: 8 }}>
            <div className="hrow" style={{ alignItems: 'center' }}>
              <button className="ib" aria-label="Previous month" disabled={i <= 0} onClick={() => { setYm(shiftMonth(ym, -1)); setPickedDay(null) }}><Icon name="back" size={18} /></button>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{monthName(ym)} {ym.slice(0, 4)}</span>
              <button className="ib" aria-label="Next month" disabled={ym >= ymOf(today)} onClick={() => { setYm(shiftMonth(ym, 1)); setPickedDay(null) }}><Icon name="right" size={18} /></button>
            </div>
            <div className="cal">
              {WEEK.map((w, k) => <span key={k} className="wd" aria-hidden="true">{w}</span>)}
              {Array.from({ length: blanks }, (_, k) => <span key={'b' + k} />)}
              {Array.from({ length: n }, (_, k) => {
                const date = `${ym}-${String(k + 1).padStart(2, '0')}`
                const spent = byDay[date] || 0
                const heat = spent === 0 ? '#F4F5F7' : spent > perDay * 1.5 ? 'var(--pink)' : spent > perDay ? 'var(--yel)' : 'var(--mint)'
                const sel = pickedDay === date
                return (
                  <button key={date} type="button" className={(date === today ? 'today ' : '') + (sel ? 'sel' : '')} disabled={date > today && !spent}
                    style={sel ? undefined : { background: heat }} aria-pressed={sel}
                    aria-label={`${dayLabel(date)}: ${spent ? '$' + money(spent) : 'nothing spent'}`}
                    onClick={() => setPickedDay(sel ? null : date)}>
                    {k + 1}<small>{spent ? whole(spent) : ''}</small>
                  </button>
                )
              })}
            </div>
            <span className="mu">{pickedDay ? 'Tap the day again to see the whole month.' : `Green is under $${whole(perDay)} a day, yellow over it, pink well over. Tap a day to see it.`}</span>
          </div>
        )
      })()}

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

      {shown.map(([date, list]) => {
        const dayTotal = sum(list.filter((t) => t.type === 'expense'), (t) => t.amount)
        return (
          <div className="t" key={date} style={{ gap: 0 }}>
            <div className="hrow" style={{ alignItems: 'center', paddingBottom: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{dayLabel(date)}{everywhere ? ' ' + date.slice(0, 4) : ''}</span>
              <span className="tag" style={{ background: dayTotal > perDay ? 'var(--pink)' : 'var(--mint)' }}>${money(dayTotal)}</span>
            </div>
            {list.map((tx) => <TxRow key={tx.id} tx={tx} ix={ix} labels={labels} selecting={selecting} selected={chosen.has(tx.id)} onToggle={() => toggle(tx.id)} />)}
          </div>
        )
      })}

      {!rows.length && <div className="t"><span className="h" style={{ padding: 0 }}>Nothing matches</span><span className="mu">Try another filter or a different search.</span></div>}
      {calendar && pickedDay && !shown.length && <div className="t"><span className="mu">Nothing logged on {dayLabel(pickedDay)}.</span></div>}

      {selecting && (
        <div className="bulk" role="region" aria-label="Change the selected entries">
          <div className="hrow" style={{ alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{chosen.size ? `${chosen.size} selected` : 'Tap entries to select them'}</span>
            <span style={{ display: 'flex', gap: 6 }}>
              <button className="link" onClick={() => setChosen(new Set(chosen.size === allShown.length ? [] : allShown))}>{chosen.size === allShown.length && allShown.length ? 'None' : 'All'}</button>
              <button className="link" onClick={stopSelecting}>Done</button>
            </span>
          </div>
          {chosen.size > 0 && <>
            <span className="mu">With</span>
            <div className="row">
              {s.settings.withOptions.map((w) => (
                <button key={w} className="chip soft" style={{ background: 'var(--pink)' }} onClick={() => apply({ with: w }, `Tagged "${labels[w] || w}"`)}>{labels[w] || w}</button>
              ))}
              <button className="chip soft" style={{ background: '#EEF0F3' }} onClick={() => apply({ with: null }, 'Removed the tag')}>No tag</button>
            </div>
            <div className="row">
              <button className="chip soft" style={{ background: 'var(--yel)' }} onClick={() => apply({ account: 'cash' }, 'Set to cash')}>Cash</button>
              <button className="chip soft" style={{ background: 'var(--yel)' }} onClick={() => apply({ account: 'card' }, 'Set to card')}>Card</button>
              <select className="in" style={{ height: 44, width: 'auto', flex: 'none', padding: '0 10px' }} aria-label="Move to category" value={bulkCat}
                onChange={(e) => { const id = e.target.value; setBulkCat(id); if (id) apply({ categoryId: id }, `Moved to ${ix.byId[id]?.name}`) }}>
                <option value="">Move to category…</option>
                {s.categories.filter((g) => !g.parentId).map((g) => (
                  <optgroup key={g.id} label={g.name}>
                    {s.categories.filter((c) => c.parentId === g.id && !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </select>
              {!preview && pl.places.length > 0 && (
                <button className="chip soft" style={{ background: 'var(--mint)' }} onClick={() => {
                  const { linked, missing } = linkMany(s.transactions.filter((t) => chosen.has(t.id)), s.user?.uid)
                  setNote(`${linked} ${linked === 1 ? 'visit' : 'visits'} added to Our places.` + (missing ? ` ${missing} didn't match a place there.` : '') + (chosen.size - linked - missing > 0 ? ` ${chosen.size - linked - missing} were already logged.` : ''))
                  stopSelecting()
                }}>Log in Our places</button>
              )}
              <button className="chip soft" style={{ background: confirmDel ? 'var(--red)' : '#FDE2E0', color: confirmDel ? '#fff' : 'var(--red)' }}
                onClick={async () => {
                  if (!confirmDel) return setConfirmDel(true)
                  const n = chosen.size
                  await actions.deleteMany([...chosen])
                  setNote(`Deleted ${n} ${n === 1 ? 'entry' : 'entries'}.`)
                  stopSelecting()
                }}>{confirmDel ? `Tap to delete ${chosen.size}` : 'Delete'}</button>
            </div>
          </>}
        </div>
      )}
      {selecting && <div aria-hidden="true" style={{ height: chosen.size ? 150 : 20 }} />}
    </div>
  )
}
