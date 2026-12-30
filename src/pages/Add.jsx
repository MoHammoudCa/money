import { useEffect, useMemo, useRef, useState } from 'react'
import { actions } from '../lib/store.js'
import { back } from '../lib/route.js'
import { Icon } from '../components/ui.jsx'
import { monthName, ordinal, shiftMonth, todayStr, topPlaces, ymOf } from '../lib/calc.js'
import { placesUrl, preview } from '../lib/config.js'
import { findPlace, guessCategory, learnAlias, hasVisit, loadPlaces, loggedThere, syncVisit, usePlaces } from '../lib/places.js'

const TINTS = { food: '#EFECFF', transport: '#E4F0FF', outdoor: '#FFF3C4', subscriptions: '#FFE8F1', extra: '#E3F8EC', sports: '#DFF7F8', hygiene: '#EEF0F3', income: '#E3F8EC' }

export default function Add({ s, ix, id }) {
  const existing = id ? s.transactions.find((t) => t.id === id) : null
  const lastAccount = useMemo(() => [...s.transactions].sort((a, b) => b.ts - a.ts).find((t) => t.source === 'manual')?.account || 'card', [s.transactions])

  // if the page reloads under you mid-entry (a new version going live), what you typed comes back
  const kept = window.claude?.hot?.data?.entry
  const [f, setF] = useState(() => kept && kept.for === (id || 'new') ? kept.form : existing
    ? { ...existing, amount: String(existing.amount) }
    : { type: 'expense', amount: '', date: todayStr(), categoryId: '', place: '', with: 'partner', account: lastAccount, note: '', month: '' })
  const [showAll, setShowAll] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (patch) => setF((cur) => ({ ...cur, ...patch }))
  const amtRef = useRef(null)
  const placeRef = useRef(null)
  const noteRef = useRef(null)
  // what you've picked yourself isn't overwritten by a guess
  const [touched, setTouched] = useState({})
  const touch = (k) => setTouched((t) => ({ ...t, [k]: true }))

  // the keyboard opens on the amount straight away (the + button already focused a stand-in field,
  // which is what lets iPhones open the keyboard without a second tap)
  useEffect(() => {
    if (existing) return
    const el = amtRef.current
    el?.focus({ preventScroll: true })
    document.getElementById('kbd-proxy')?.blur?.()
    el?.focus({ preventScroll: true })
  }, [])

  // last time at this place: its category, who with and how it was paid
  const lastAt = (name) => {
    const k = name.trim().toLowerCase()
    if (!k) return null
    return [...s.transactions].filter((t) => t.type === 'expense' && t.place.trim().toLowerCase() === k).sort((a, b) => b.ts - a.ts)[0] || null
  }
  const fillFromPlace = (name) => {
    const last = lastAt(name)
    if (!last || existing) return
    setF((cur) => ({
      ...cur,
      categoryId: cur.categoryId || last.categoryId,
      with: touched.with ? cur.with : last.with || cur.with,
      account: touched.account ? cur.account : last.account || cur.account,
    }))
  }

  // Our places: an expense at one of our places also counts as a visit there
  const pl = usePlaces()
  useEffect(() => { if (!preview) loadPlaces() }, [])
  // an older entry only stays linked if it already was, so editing it doesn't add a second visit
  const [link, setLink] = useState(() => ({ on: existing ? hasVisit(existing.id) : true, newCategory: '' }))
  const linkable = !preview && pl.status !== 'off' && pl.places.length > 0
  useEffect(() => { window.claude?.hot?.snapshot?.(() => ({ entry: { for: id || 'new', form: f } })) }, [f, id])

  const income = f.type === 'income'
  const cats = s.categories.filter((c) => c.parentId && !c.archived && c.kind === (income ? 'income' : 'expense'))

  // the seven categories used most in the last four months come first
  const quick = useMemo(() => {
    const since = Date.now() - 120 * 864e5
    const count = {}
    for (const t of s.transactions) if (t.type === f.type && t.ts > since) count[t.categoryId] = (count[t.categoryId] || 0) + 1
    const ranked = [...cats].sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0)).slice(0, 7)
    const chosen = cats.find((c) => c.id === f.categoryId)
    if (chosen && !ranked.includes(chosen)) {
      if (ranked.length >= 7) ranked[6] = chosen
      else ranked.push(chosen)
    }
    return ranked
  }, [s.transactions, f.type, f.categoryId, s.categories])

  const places = useMemo(() => {
    const typed = f.place.trim().toLowerCase()
    const fits = (p) => !typed || (p.toLowerCase().includes(typed) && p.toLowerCase() !== typed)
    const mine = topPlaces(s.transactions.filter((t) => t.categoryId === f.categoryId), 40, 'visits').map((p) => p.place).filter(fits)
    // while typing, places from Our places come first, so the name matches exactly
    const ours = typed ? (linkable ? pl.places : []).map((p) => p.name).filter(fits) : []
    const seen = new Set()
    return [...ours, ...mine].filter((p) => !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase())).slice(0, 3)
  }, [s.transactions, f.categoryId, f.place, pl.places, linkable])

  const matched = linkable ? findPlace(f.place) : null
  const already = matched && !existing && loggedThere(matched.id, f.date)

  const group = ix.groupOf(f.categoryId)
  const catName = ix.byId[f.categoryId]?.name
  const amount = Number(String(f.amount).replace(',', '.'))
  const valid = amount > 0 && f.categoryId

  const save = async () => {
    if (!valid) return
    const dateChanged = existing && existing.date !== f.date
    const tx = {
      ...f,
      id: f.id || (crypto.randomUUID ? crypto.randomUUID() : 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)),
      amount,
      place: f.place.trim(),
      note: (f.note || '').trim(),
      with: income ? null : f.with,
      month: income ? f.month || ymOf(f.date) : ymOf(f.date),
      ts: dateChanged ? undefined : f.ts,
    }
    await actions.saveTx(tx)
    if (repeat && !existing) {
      // this entry is the first one, so the item starts counting from the month after
      await actions.addRecurring({
        type: tx.type, amount, categoryId: tx.categoryId, place: tx.place, note: tx.note, account: tx.account, with: tx.with,
        day: Number(tx.date.slice(8, 10)), start: tx.month, lastMade: tx.month,
      })
    }
    if (linkable) {
      const on = link.on && !already && (matched || link.newCategory)
      syncVisit(tx, { on, newCategory: matched ? '' : link.newCategory }, s.user?.uid)
    }
    back()
  }
  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true)
    await actions.deleteTx(id)
    back()
  }

  const chip = (c) => {
    const tint = TINTS[c.parentId] || '#EEF0F3'
    const on = c.id === f.categoryId
    return (
      <button key={c.id} type="button" className={'chip ' + (on ? 'sel' : 'soft')} aria-pressed={on}
        style={{ background: on ? ix.groupOf(c.id)?.tint || tint : tint }}
        onClick={() => {
          set({ categoryId: c.id })
          // amount and category done: on to the place (an income has none)
          if (!existing && !income && !f.place && f.amount) setTimeout(() => placeRef.current?.focus(), 50)
        }}>{c.name}</button>
    )
  }

  if (id && !existing) {
    return <div className="app bare"><div className="t"><span className="h">This entry no longer exists</span><a className="btn" href="#/">Back to the month</a></div></div>
  }

  const thisMonth = ymOf(f.date)
  return (
    <div className="app bare">
      <div className="head">
        <div>
          <button className="ib" onClick={() => back()} aria-label="Close"><Icon name="close" size={20} /></button>
          <h1 style={{ fontSize: 20, letterSpacing: -.3 }}>{existing ? 'Edit entry' : 'New entry'}</h1>
        </div>
        <div className="segctl">
          <button type="button" className={income ? '' : 'on'} onClick={() => set({ type: 'expense', categoryId: '' })}>Expense</button>
          <button type="button" className={income ? 'on' : ''} onClick={() => set({ type: 'income', categoryId: '' })}>Income</button>
        </div>
      </div>

      <div className="t" style={{ background: group?.tint || 'var(--lil)', padding: '16px 18px', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
          <label htmlFor="amt" className="mu" style={{ color: '#3D3A5C' }}>Amount{catName ? ' · ' + catName : ''}</label>
          <div className="amount"><span>$</span>
            <input id="amt" ref={amtRef} inputMode="decimal" enterKeyHint="next" autoFocus={!existing} placeholder="0.00" value={f.amount}
              onChange={(e) => set({ amount: e.target.value.replace(/[^0-9.,]/g, '') })}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (f.categoryId && !income ? placeRef.current : null)?.focus() || e.currentTarget.blur() } }} />
          </div>
        </div>
        <input type="date" className="datebtn" aria-label="Date" value={f.date} max={shiftMonth(ymOf(todayStr()), 1) + '-28'} onChange={(e) => e.target.value && set({ date: e.target.value })} />
      </div>

      <div className="t">
        <div className="hrow"><span className="h">Category</span>
          {cats.length > 7 && <button type="button" className="link" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : 'Show all'}</button>}
        </div>
        {showAll ? (
          s.categories.filter((g) => !g.parentId && g.kind === (income ? 'income' : 'expense')).map((g) => {
            const kids = cats.filter((c) => c.parentId === g.id)
            if (!kids.length) return null
            return (
              <div key={g.id} style={{ paddingBottom: 8 }}>
                <div className="mu" style={{ padding: '4px 0 6px' }}>{g.name}</div>
                <div className="grid4">{kids.map(chip)}</div>
              </div>
            )
          })
        ) : (
          <div className="grid4">{quick.map(chip)}</div>
        )}
      </div>

      {income ? (
        <div className="t" style={{ gap: 8 }}>
          <label htmlFor="mo" className="h" style={{ padding: 0 }}>Counts toward</label>
          <select id="mo" className="in" value={f.month || thisMonth} onChange={(e) => set({ month: e.target.value })}>
            {[-1, 0, 1].map((d) => shiftMonth(thisMonth, d)).map((m) => <option key={m} value={m}>{monthName(m)} {m.slice(0, 4)}</option>)}
          </select>
        </div>
      ) : (<>
        <div className="t" style={{ gap: 8 }}>
          <label htmlFor="pl" className="h" style={{ padding: 0 }}>Place</label>
          <input id="pl" ref={placeRef} className="in" value={f.place} onChange={(e) => set({ place: e.target.value })} placeholder="Where was it?" autoComplete="off"
            enterKeyHint="next" autoCapitalize="words"
            onBlur={(e) => fillFromPlace(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); noteRef.current?.focus() } }} />
          {places.length > 0 && (
            <div className="chips" style={{ margin: 0, padding: 0 }}>
              {places.map((p) => <button key={p} type="button" className="chip soft" style={{ background: TINTS[group?.id] || '#EEF0F3' }} onClick={() => {
                // picking one of our places after typing something else teaches that spelling
                if (linkable && f.place.trim()) learnAlias(f.place, findPlace(p))
                set({ place: p })
                fillFromPlace(p)
              }}>{p}</button>)}
            </div>
          )}
          {!preview && placesUrl && !linkable && (pl.status === 'off' || pl.status === 'wrong') && f.place.trim() && (
            <a className="mu" href="#/settings" style={{ textDecoration: 'underline' }}>This phone isn't linked to Our places yet, so it won't count as a visit there. Link it in Settings.</a>
          )}
          {linkable && f.place.trim() && (matched ? (
            already ? (
              <span className="mu">Already logged in Our places for this day, so it won't be counted twice.</span>
            ) : (
              <button type="button" className={'chip soft' + (link.on ? ' on' : '')} aria-pressed={link.on} style={{ alignSelf: 'flex-start', whiteSpace: 'normal', textAlign: 'left', padding: '8px 14px', ...(link.on ? {} : { background: '#FFE8F1' }) }}
                onClick={() => setLink({ ...link, on: !link.on })}>
                {link.on ? '✓ ' : ''}Count as a visit to {matched.name} in Our places
              </button>
            )
          ) : (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className={'chip soft' + (link.newCategory ? ' on' : '')} aria-pressed={!!link.newCategory} style={link.newCategory ? undefined : { background: '#FFE8F1' }}
                onClick={() => setLink({ on: true, newCategory: link.newCategory ? '' : guessCategory(f.categoryId, pl.categories) })}>
                {link.newCategory ? '✓ ' : ''}Add it to Our places
              </button>
              {link.newCategory && (
                <select className="in" style={{ height: 40, width: 'auto', flex: 'none', padding: '0 8px' }} aria-label="Places category" value={link.newCategory}
                  onChange={(e) => setLink({ ...link, newCategory: e.target.value })}>
                  {pl.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
            </div>
          ))}
        </div>

        <div className="t" style={{ background: 'var(--pink)' }}>
          <span className="h">With</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {s.settings.withOptions.map((w) => (
              <button key={w} type="button" className={'chip soft' + (f.with === w ? ' on' : '')} aria-pressed={f.with === w} onClick={() => { touch('with'); set({ with: f.with === w ? null : w }) }}>
                {s.settings.withLabels[w] || w}
              </button>
            ))}
          </div>
        </div>
      </>)}

      <div className="two">
        <div className="t" style={{ background: 'var(--yel)' }}>
          <span className="h">{income ? 'Received in' : 'Paid with'}</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {['cash', 'card'].map((a) => (
              <button key={a} type="button" className={'chip soft' + (f.account === a ? ' on' : '')} style={{ flex: 1, padding: 0 }} aria-pressed={f.account === a} onClick={() => { touch('account'); set({ account: a }) }}>
                {a === 'cash' ? 'Cash' : 'Card'}
              </button>
            ))}
          </div>
        </div>
        <div className="t" style={{ gap: 8 }}>
          <label htmlFor="nt" className="h" style={{ padding: 0 }}>Note</label>
          <input id="nt" ref={noteRef} className="in" style={{ height: 44 }} value={f.note || ''} onChange={(e) => set({ note: e.target.value })} placeholder="Optional"
            enterKeyHint={valid ? 'done' : 'next'} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (valid) save(); else e.currentTarget.blur() } }} />
        </div>
      </div>

      {!existing ? (
        <button type="button" className={'chip soft' + (repeat ? ' on' : '')} aria-pressed={repeat} style={{ alignSelf: 'flex-start', background: repeat ? undefined : '#fff' }} onClick={() => setRepeat(!repeat)}>
          {repeat ? `✓ Repeats every month on the ${ordinal(Number(f.date.slice(8, 10)))}` : 'Repeat every month'}
        </button>
      ) : existing.source === 'recurring' && (
        <span className="mu" style={{ padding: '0 6px' }}>Made by a monthly item. You can stop it in Settings.</span>
      )}

      <div className="stack" style={{ marginTop: 'auto', paddingTop: 6 }}>
        <button className="btn" disabled={!valid} onClick={save}>{existing ? 'Save changes' : income ? 'Save income' : 'Save expense'}</button>
        {existing && <button className="btn danger" onClick={remove}>{confirmDelete ? 'Tap again to delete' : 'Delete entry'}</button>}
      </div>
    </div>
  )
}
