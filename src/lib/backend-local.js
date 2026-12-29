// Demo mode: everything is kept in this browser's storage. No account, no sync.

import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './defaults.js'
import { rowsToData } from './importer.js'

const KEY = 'money.v1'
// Personal files dropped in src/seed/ are loaded on first run (the folder is git-ignored):
// rows.json is a Money Manager export, setup.json holds goals and settings.
const seeds = import.meta.glob('../seed/*.json', { eager: true })
const seed = (name) => seeds[`../seed/${name}.json`]?.default

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function firstRun() {
  const setup = seed('setup') || {}
  const data = { transactions: [], categories: DEFAULT_CATEGORIES, months: {}, settings: { ...DEFAULT_SETTINGS, ...setup.settings } }
  const rows = seed('rows')
  if (rows?.length) {
    const { transactions, newCategories } = rowsToData(rows, data.categories, { partnerWords: data.settings.partnerWords })
    data.transactions = transactions
    data.categories = [...data.categories, ...newCategories]
    const first = transactions.map((t) => t.month).sort()[0]
    if (setup.goals) data.months = { [first]: { goals: setup.goals } }
  }
  return data
}

export function create(set, get) {
  const persist = () => {
    const { transactions, categories, months, settings } = get()
    try {
      localStorage.setItem(KEY, JSON.stringify({ transactions, categories, months, settings }))
    } catch {
      // storage can be unavailable in some embeds; the session still works from memory
    }
  }
  const update = (patch) => { set(patch); persist() }

  return {
    async start() {
      const data = load() || firstRun()
      set({ ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings }, user: { uid: 'local', email: 'demo' }, ready: true })
      persist()
    },
    async signIn() {},
    async signOut() {},
    async putTx(tx) {
      const rest = get().transactions.filter((t) => t.id !== tx.id)
      update({ transactions: [...rest, tx] })
    },
    async delTx(id) {
      update({ transactions: get().transactions.filter((t) => t.id !== id) })
    },
    async putMonth(ym, data) {
      update({ months: { ...get().months, [ym]: data } })
    },
    async putSettings(settings) {
      update({ settings })
    },
    async putKeys(rows) {
      update({ settings: { ...get().settings, ...rows } })
    },
    async putCategory(cat) {
      const rest = get().categories.filter((c) => c.id !== cat.id)
      update({ categories: [...rest, cat].sort((a, b) => a.order - b.order) })
    },
    async bulk({ transactions = [], categories = [], months = {} }) {
      const ids = new Set(transactions.map((t) => t.id))
      const catIds = new Set(categories.map((c) => c.id))
      update({
        transactions: [...get().transactions.filter((t) => !ids.has(t.id)), ...transactions],
        categories: [...get().categories.filter((c) => !catIds.has(c.id)), ...categories].sort((a, b) => a.order - b.order),
        months: { ...get().months, ...months },
      })
    },
    async wipe() {
      try { localStorage.removeItem(KEY) } catch { /* nothing to clear */ }
      const data = firstRun()
      update({ ...data })
    },
  }
}
