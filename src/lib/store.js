import { useSyncExternalStore } from 'react'
import { preview } from './config.js'
import { DEFAULT_SETTINGS } from './defaults.js'
import { dueRecurring, goalsFor, todayStr, ymOf } from './calc.js'
import { rowsToData, withFromNote } from './importer.js'
import { dropVisit } from './places.js'
import { readPots } from './savings.js'

let state = {
  ready: false,
  mode: preview ? 'local' : 'cloud',
  user: null,
  authError: null,
  transactions: [],
  categories: [],
  months: {},
  settings: DEFAULT_SETTINGS,
  sync: { status: 'ok', pending: 0, last: null },
}
const listeners = new Set()
const set = (patch) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const get = () => state
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }

export const useStore = () => useSyncExternalStore(subscribe, get)

let backend
export async function start() {
  backend = preview
    ? (await import('./backend-local.js')).create(set, get)
    : (await import('./backend-sheets.js')).create(set, get)
  await backend.start()
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10))

export const actions = {
  signIn: (name, link, phrase) => backend.signIn(name, link, phrase),
  syncNow: () => backend.syncNow?.(),
  signOut: () => backend.signOut(),

  saveTx(input) {
    const now = Date.now()
    const date = input.date || todayStr()
    const tx = {
      type: 'expense', with: null, place: '', note: '', account: 'card', source: 'manual',
      ...input,
      id: input.id || newId(),
      amount: Number(input.amount),
      date,
      month: input.month || ymOf(date),
      // keeps same-day entries in the order they were added
      ts: input.ts || Date.parse(date + 'T' + new Date().toTimeString().slice(0, 8)),
      createdBy: input.createdBy || state.user?.uid || null,
      createdAt: input.createdAt || now,
      updatedAt: now,
    }
    return backend.putTx(tx)
  },
  deleteTx(id) {
    if (!preview) dropVisit(id)
    return backend.delTx(id)
  },

  // goals are stored per month; the first edit in a month copies what it inherited
  setGoals(ym, goals) {
    return backend.putMonth(ym, { ...(state.months[ym] || {}), goals })
  },
  setGoal(ym, key, value) {
    const goals = { ...goalsFor(state.months, ym) }
    if (value === null || value === '' || !Number.isFinite(Number(value))) delete goals[key]
    else goals[key] = Number(value)
    return actions.setGoals(ym, goals)
  },

  saveSettings: (patch) => backend.putSettings({ ...state.settings, ...patch }),
  saveCategory: (cat) => backend.putCategory(cat),

  // a new name for a category; its entries are written again so the sheet's Category column follows
  async renameCategory(id, name) {
    const cat = state.categories.find((c) => c.id === id)
    if (!cat || !name.trim()) return
    await backend.putCategory({ ...cat, name: name.trim() })
    const isGroup = !cat.parentId
    const touched = state.transactions.filter((t) => (isGroup ? state.categories.find((c) => c.id === t.categoryId)?.parentId === id : t.categoryId === id))
    if (touched.length) await backend.bulk({ transactions: touched.map((t) => ({ ...t, updatedAt: Date.now() })) })
  },

  // the same change on many entries at once (who with, category, place, cash or card)
  async updateMany(ids, patch) {
    const pick = new Set(ids)
    const now = Date.now()
    const changed = state.transactions.filter((t) => pick.has(t.id)).map((t) => {
      const next = { ...t, ...patch, updatedAt: now }
      if (t.type === 'income') next.with = null
      // an expense can't take an income category or the other way round
      if (patch.categoryId && state.categories.find((c) => c.id === patch.categoryId)?.kind !== (t.type === 'income' ? 'income' : 'expense')) next.categoryId = t.categoryId
      return next
    })
    if (changed.length) await backend.bulk({ transactions: changed })
    return changed.length
  },
  async deleteMany(ids) {
    for (const id of ids) await actions.deleteTx(id)
  },

  // Once: every expense gets its who-with tag from the rule (alone or work if the note says so,
  // otherwise together). An entry added in this app with a tag picked by hand keeps that tag.
  async applyWithRule() {
    if (state.settings.withRule >= 4) return 0
    const now = Date.now()
    const changed = []
    for (const t of state.transactions) {
      if (t.type !== 'expense') continue
      if (t.source === 'manual' && t.with) continue
      const w = withFromNote(t.note || '')
      if (w !== t.with) changed.push({ ...t, with: w, updatedAt: now })
    }
    if (changed.length) await backend.bulk({ transactions: changed })
    await actions.saveSettings({ withRule: 4 })
    return changed.length
  },

  // ---- recurring items
  addRecurring(item) {
    const r = { id: newId().slice(0, 8), stopped: false, ...item }
    return actions.saveSettings({ recurring: [...(state.settings.recurring || []), r] })
  },
  stopRecurring(id) {
    return actions.saveSettings({ recurring: (state.settings.recurring || []).filter((r) => r.id !== id) })
  },
  // makes the entries recurring items owe up to today; safe to call often
  async catchUpRecurring() {
    const items = state.settings.recurring || []
    const due = dueRecurring(items)
    if (!due.length) return 0
    const have = new Set(state.transactions.map((t) => t.id))
    const now = Date.now()
    const fresh = due.filter((t) => !have.has(t.id)).map((t) => ({
      ...t, ts: Date.parse(t.date + 'T08:00:00'), createdBy: state.user?.uid || null, createdAt: now, updatedAt: now,
    }))
    const last = {}
    for (const t of due) last[t.recurringId] = t.month
    await actions.saveSettings({ recurring: items.map((r) => (last[r.id] ? { ...r, lastMade: last[r.id] } : r)) })
    if (fresh.length) await backend.bulk({ transactions: fresh })
    return fresh.length
  },

  // ---- things you're saving for (see savings.js)
  async savePot({ id, name, kind, target, by }, already = 0) {
    const now = Date.now()
    const potId = id || newId().slice(0, 8)
    const ts = readPots(state.settings).find((p) => p.id === potId)?.ts || now
    const rows = { ['pot:' + potId]: { name, kind, target, by, ts } }
    if (already > 0) rows['potmove:' + newId().slice(0, 12)] = { pot: potId, amount: already, date: todayStr(), note: '', who: state.user?.uid || '', start: true, ts: now }
    await backend.putKeys(rows)
    return potId
  },
  // a minus amount takes money out
  movePot: (potId, { amount, date, note }) => backend.putKeys({
    ['potmove:' + newId().slice(0, 12)]: { pot: potId, amount, date, note, who: state.user?.uid || '', ts: Date.now() },
  }),
  deleteMove: (id) => backend.putKeys({ ['potmove:' + id]: null }),
  deletePot(id) {
    const pot = readPots(state.settings).find((p) => p.id === id)
    if (!pot) return
    return backend.putKeys(Object.fromEntries([['pot:' + id, null], ...pot.moves.map((m) => ['potmove:' + m.id, null])]))
  },

  // ---- the month review (see review.js)
  setWorth: (txId, yes) => backend.putKeys({ ['worth:' + txId]: yes === null ? null : { yes, who: state.user?.uid || '' } }),
  // A limit for the month ahead. `before` is the goal to go back to if you change your mind,
  // and a cut never raises it.
  async pickChange(ym, catId, limit, was) {
    const old = state.settings[`change:${ym}:${catId}`]
    const before = old ? old.before : goalsFor(state.months, ym)[catId] ?? null
    if (before > 0) limit = Math.min(limit, before)
    await backend.putKeys({ [`change:${ym}:${catId}`]: { limit, before, was: old?.was ?? was, ts: old?.ts || Date.now() } })
    return actions.setGoal(ym, catId, limit)
  },
  async dropChange(ym, catId) {
    const old = state.settings[`change:${ym}:${catId}`]
    await backend.putKeys({ [`change:${ym}:${catId}`]: null })
    return actions.setGoal(ym, catId, old?.before ?? null)
  },

  async importRows(rows) {
    const { transactions, newCategories } = rowsToData(rows, state.categories, { partnerWords: state.settings.partnerWords })
    const have = new Set(state.transactions.map((t) => t.id))
    const fresh = transactions.filter((t) => !have.has(t.id)).map((t) => ({ ...t, createdBy: state.user?.uid || null, createdAt: Date.now(), updatedAt: Date.now() }))
    await backend.bulk({ transactions: fresh, categories: newCategories })
    return { added: fresh.length, skipped: transactions.length - fresh.length }
  },

  wipe: () => backend.wipe(),
}
