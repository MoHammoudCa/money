// The link to "Our places", the couple's places site. An expense whose place is one of the places
// there is also logged as a visit, so a night out is typed once.
//
// Both sites are served from the same address (username.github.io), so the places passcode that
// the places site saved on this phone can be read here. Without it, Settings asks for it once.
// The places sheet's own script does the writing: nothing here needs a change on that side.
// A visit made from an expense has the id "m-" + the expense id, so editing or deleting the
// expense finds the same visit again, and sending it twice changes nothing.

import { useSyncExternalStore } from 'react'
import { placesUrl } from './config.js'

const THEIR_KEY = 'ourplaces.key' // saved by the places site itself
const OUR_KEY = 'money.places.key'
const CACHE = 'money.places.cache'
const OUTBOX = 'money.places.outbox'

const ls = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k) } catch { /* same */ } },
}
const json = (k, fallback) => { try { return JSON.parse(ls.get(k) || 'null') ?? fallback } catch { return fallback } }

export const visitId = (txId) => 'm-' + txId
const norm = (s) => String(s || '').trim().toLowerCase()

// money's "with" tags in the places site's words
const WITH = { partner: 'together', alone: 'solo', work: 'work', friends: 'friends', family: 'family' }
export const withWhoOf = (w) => WITH[w] || 'together'

// a sensible places category for a new place, from the expense's category
export function guessCategory(categoryId, names) {
  const want = categoryId === 'food.coffee' ? 'Coffee'
    : categoryId === 'food.desserts' ? 'Dessert'
    : categoryId === 'outdoor.cinema' ? 'Cinema'
    : categoryId?.startsWith('sports.') ? 'Sports'
    : categoryId?.startsWith('food.') ? 'Food'
    : 'Activity'
  return names.includes(want) ? want : names[0] || want
}

const DEFAULT_CATS = ['Coffee', 'Food', 'Dessert', 'Bakery', 'Cinema', 'Activity', 'Sports', 'Outdoors']

let state = {
  status: 'off', // off: no passcode · loading · ok · error · wrong: the passcode was refused
  ...json(CACHE, { places: [], visits: [], categories: DEFAULT_CATS }),
  outbox: json(OUTBOX, []),
}
const listeners = new Set()
const emit = (patch) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }
export const usePlaces = () => useSyncExternalStore(subscribe, () => state)

// with no places site set in config.js there's nothing to unlock, so the link stays off
export const passcode = () => (placesUrl && (ls.get(OUR_KEY) || ls.get(THEIR_KEY))) || ''

async function call(body, key = passcode()) {
  // text/plain on purpose: Apps Script can't answer the preflight a JSON content type would trigger
  const res = await fetch(placesUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...body, key }),
  })
  if (!res.ok) throw new Error('unreachable')
  const data = await res.json()
  if (data.error) throw new Error(data.error === 'wrong passcode' ? 'wrong' : data.error)
  return data
}

const keepCache = () => ls.set(CACHE, JSON.stringify({ places: state.places, visits: state.visits, categories: state.categories }))

// what the sheet holds plus what this phone hasn't sent yet
function withOutbox(places, visits, outbox) {
  const p = new Map(places.map((x) => [x.id, x]))
  const v = new Map(visits.map((x) => [x.id, x]))
  for (const op of outbox) {
    if (op.sheet === 'places' && op.type === 'put') p.set(op.id, op.row)
    if (op.sheet === 'places' && op.type === 'patch' && p.has(op.id)) p.set(op.id, { ...p.get(op.id), ...op.row })
    if (op.sheet === 'visits' && op.type === 'put') v.set(op.id, op.row)
    if (op.sheet === 'visits' && op.type === 'patch' && v.has(op.id)) v.set(op.id, { ...v.get(op.id), ...op.row })
    if (op.sheet === 'visits' && op.type === 'delete') v.delete(op.id)
  }
  return { places: [...p.values()], visits: [...v.values()] }
}

let loading = null
export function loadPlaces() {
  if (!passcode()) { emit({ status: 'off' }); return Promise.resolve() }
  if (loading) return loading
  if (state.status !== 'ok') emit({ status: 'loading' })
  loading = call({ action: 'load' })
    .then((data) => {
      let categories = DEFAULT_CATS
      const row = (data.config || []).find((r) => r.id === 'categories')
      try { const list = JSON.parse(row?.value || '[]').map((c) => c.name).filter(Boolean); if (list.length) categories = list } catch { /* keep defaults */ }
      const now = withOutbox(
        data.places.map((p) => ({ id: p.id, name: p.name, category: p.category, status: p.status })),
        data.visits.map((v) => ({ id: v.id, placeId: v.placeId, date: v.date, withWho: v.withWho })),
        state.outbox,
      )
      emit({ status: 'ok', ...now, categories })
      keepCache()
      flush()
    })
    .catch((err) => emit({ status: err.message === 'wrong' ? 'wrong' : state.places.length ? 'ok' : 'error' }))
    .finally(() => { loading = null })
  return loading
}

export async function setPasscode(key) {
  await call({ action: 'load' }, key) // throws when it's wrong
  ls.set(OUR_KEY, key)
  emit({ status: 'loading' })
  return loadPlaces()
}

export function forgetPasscode() {
  ls.del(OUR_KEY)
  emit({ status: passcode() ? state.status : 'off' })
}

// ---- sending

let sending = false
async function flush() {
  if (sending || !state.outbox.length || !passcode()) return
  sending = true
  const batch = state.outbox
  let sent = false
  try {
    await call({ ops: batch.map(({ k: _k, ...op }) => op) })
    emit({ outbox: state.outbox.filter((op) => !batch.includes(op)) })
    ls.set(OUTBOX, JSON.stringify(state.outbox))
    sent = true
  } catch { /* stays in the outbox for the next try */ }
  sending = false
  // changes made while that batch was on its way
  if (sent && state.outbox.length) flush()
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', flush)
  setInterval(flush, 60000)
}

function enqueue(ops) {
  const keys = new Set(ops.map((o) => o.k))
  const outbox = [...state.outbox.filter((o) => !keys.has(o.k)), ...ops]
  ls.set(OUTBOX, JSON.stringify(outbox))
  const now = withOutbox(state.places, state.visits, ops)
  emit({ outbox, ...now })
  keepCache()
  setTimeout(flush, 300)
}

// ---- what the add screen uses

// "Hayat Donor", "hayat doner" and "HayatDoner" all find Hayat Doner: spaces, case and
// punctuation don't count, and a typo or two is forgiven in longer names
const squash = (s) => norm(s).replace(/[^a-z0-9\u0600-\u06FF]/g, '')
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}
// spellings you've fixed before ("hayat" → Hayat Doner), kept on this phone
const ALIASES = 'money.places.aliases'
export function learnAlias(typed, place) {
  const k = squash(typed)
  if (!k || !place || k === squash(place.name)) return
  ls.set(ALIASES, JSON.stringify({ ...json(ALIASES, {}), [k]: place.id }))
}

export function matchPlace(name, places, aliases = json(ALIASES, {})) {
  const k = squash(name)
  if (!k) return null
  const exact = places.find((p) => squash(p.name) === k)
  if (exact) return exact
  const known = aliases[k] && places.find((p) => p.id === aliases[k])
  if (known) return known
  // the start of a name, when only one place starts that way ("hayat", "upper")
  if (k.length >= 4) {
    const starts = places.filter((p) => squash(p.name).startsWith(k))
    if (starts.length === 1) return starts[0]
  }
  const allowed = k.length >= 9 ? 2 : k.length >= 5 ? 1 : 0
  let best = null
  let bestD = allowed + 1
  for (const p of places) {
    const d = distance(k, squash(p.name))
    if (d < bestD) { best = p; bestD = d }
  }
  return best
}
export const findPlace = (name) => matchPlace(name, state.places)
export const hasVisit = (txId) => state.visits.some((v) => v.id === visitId(txId))

// a visit to this place on this day that was logged on the places site itself
export const loggedThere = (placeId, date) => state.visits.some((v) => v.placeId === placeId && v.date === date && !String(v.id).startsWith('m-'))

const newId = () => Math.random().toString(36).slice(2, 10)

// called after an expense is saved. link: { on, newCategory } from the add screen
export function syncVisit(tx, link, who) {
  if (!passcode()) return
  const vid = visitId(tx.id)
  if (!link?.on || tx.type !== 'expense' || !tx.place) {
    if (hasVisit(tx.id)) enqueue([{ k: 'v:' + vid, sheet: 'visits', type: 'delete', id: vid }])
    return
  }
  const ops = []
  let place = findPlace(tx.place)
  if (!place) {
    if (!link.newCategory) return
    const id = newId()
    place = { id, name: tx.place, category: link.newCategory, status: 'visited' }
    ops.push({
      k: 'p:' + id, sheet: 'places', type: 'put', id,
      row: { ...place, area: '', phone: '', menuUrl: '', mapsUrl: '', priceLevel: 0, tags: '', orderNote: '', neverAgain: 'false', ratings: '{}', wishSource: '', addedBy: who || '', createdAt: Date.now() },
    })
  } else if (place.status === 'wishlist') {
    // we went, so it's off the want-to-go list
    ops.push({ k: 'ps:' + place.id, sheet: 'places', type: 'patch', id: place.id, row: { status: 'visited' } })
  }
  const visit = { placeId: place.id, date: tx.date, withWho: withWhoOf(tx.with) }
  // a visit already in the sheet only gets what the expense knows, so a note written on Our places
  // stays. One still waiting to be sent has to go as a full row, or it would never be added.
  const unsent = state.outbox.some((o) => o.k === 'v:' + vid && o.type === 'put')
  ops.push(hasVisit(tx.id) && !unsent
    ? { k: 'v:' + vid, sheet: 'visits', type: 'patch', id: vid, row: visit }
    : { k: 'v:' + vid, sheet: 'visits', type: 'put', id: vid, row: { id: vid, ...visit, note: '', createdBy: who || '' } })
  enqueue(ops)
}

// log older expenses as visits; skips ones already there and days already logged on the places site
export function linkMany(txs, who) {
  if (!passcode()) return { linked: 0, missing: txs.length }
  let linked = 0
  let missing = 0
  for (const tx of txs) {
    if (tx.type !== 'expense' || !tx.place) { missing++; continue }
    const place = findPlace(tx.place)
    if (!place) { missing++; continue }
    if (hasVisit(tx.id) || loggedThere(place.id, tx.date)) continue
    syncVisit(tx, { on: true }, who)
    linked++
  }
  return { linked, missing }
}

// Once per tag rule: a visit on Our places takes the who-with tag of the matching expense
// (same place, same day), so fixing tags here fixes them there too.
const RETAGGED = 'money.places.retagged'
export function retagVisits(txs, rule) {
  if (!passcode() || state.status !== 'ok' || Number(ls.get(RETAGGED)) >= rule) return 0
  const ops = []
  for (const tx of txs) {
    if (tx.type !== 'expense' || !tx.place) continue
    const place = findPlace(tx.place)
    if (!place) continue
    const want = withWhoOf(tx.with)
    const mine = state.visits.find((v) => v.id === visitId(tx.id))
    const sameDay = state.visits.filter((v) => v.placeId === place.id && v.date === tx.date)
    // only touch a visit when it's clearly this one: ours, or the only one that day
    const v = mine || (sameDay.length === 1 ? sameDay[0] : null)
    if (v && v.withWho !== want) ops.push({ k: 'vw:' + v.id, sheet: 'visits', type: 'patch', id: v.id, row: { withWho: want } })
  }
  if (ops.length) enqueue(ops)
  ls.set(RETAGGED, String(rule))
  return ops.length
}

export function dropVisit(txId) {
  if (!passcode() || !hasVisit(txId)) return
  const vid = visitId(txId)
  enqueue([{ k: 'v:' + vid, sheet: 'visits', type: 'delete', id: vid }])
}
