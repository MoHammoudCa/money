import { useSyncExternalStore } from 'react'
import { preview } from './config.js'
import { DEFAULT_SETTINGS } from './defaults.js'
import { goalsFor, todayStr, ymOf } from './calc.js'
import { rowsToData } from './importer.js'
import { dropVisit } from './places.js'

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

  async importRows(rows) {
    const { transactions, newCategories } = rowsToData(rows, state.categories, { partnerWords: state.settings.partnerWords })
    const have = new Set(state.transactions.map((t) => t.id))
    const fresh = transactions.filter((t) => !have.has(t.id)).map((t) => ({ ...t, createdBy: state.user?.uid || null, createdAt: Date.now(), updatedAt: Date.now() }))
    await backend.bulk({ transactions: fresh, categories: newCategories })
    return { added: fresh.length, skipped: transactions.length - fresh.length }
  },

  wipe: () => backend.wipe(),
}
