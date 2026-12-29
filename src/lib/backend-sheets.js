// Storage in a Google Sheet, through the small script in google/Code.gs.
//
// The phone keeps a full copy and a list of changes not sent yet, so the app opens and saves
// without signal. To sync, the waiting changes are sent first, then the whole sheet is read back.
// The sheet is the truth: a row edited or deleted there by hand shows up in the app too.

import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './defaults.js'
import { ymOf } from './calc.js'

const LINK = 'money.link'
const SECRET = 'money.secret'
const WHO = 'money.who'
const CACHE = 'money.sheet.v1'

const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch { /* private mode: keep going from memory */ } },
  del(k) { try { localStorage.removeItem(k) } catch { /* same */ } },
}

class KeyError extends Error {}
const empty = () => ({ entries: [], categories: [], goals: {}, settings: {} })

// what the sheet holds plus what this phone hasn't sent yet
export function applyQueue(snap, queue) {
  const entries = new Map(snap.entries.map((e) => [e.id, e]))
  const categories = new Map(snap.categories.map((c) => [c.id, c]))
  const goals = { ...snap.goals }
  let settings = snap.settings
  for (const op of queue) {
    if (op.t === 'tx') entries.set(op.row.id, op.row)
    else if (op.t === 'txdel') entries.delete(op.id)
    else if (op.t === 'cat') categories.set(op.row.id, op.row)
    else if (op.t === 'goals') goals[op.ym] = op.goals
    else if (op.t === 'settings') settings = { ...settings, ...op.settings }
  }
  return { entries: [...entries.values()], categories: [...categories.values()], goals, settings }
}

// a row someone typed into the sheet may only have a category name; find the category it means
export function resolveCategory(entry, categories) {
  if (entry.categoryId && categories.some((c) => c.id === entry.categoryId)) return entry.categoryId
  const name = (entry.category || '').trim().toLowerCase()
  const kind = entry.type === 'income' ? 'income' : 'expense'
  const hit = categories.find((c) => c.parentId && c.kind === kind && c.name.toLowerCase() === name)
  return hit?.id || entry.categoryId || (kind === 'income' ? 'income.other' : 'extra.other')
}

export function create(set) {
  let link = store.get(LINK)
  let secret = store.get(SECRET)
  let snap = empty()
  let queue = []
  let rev = null
  let lastSync = null
  let timer = null
  let busy = false
  let again = false
  let wired = false

  try {
    const saved = JSON.parse(store.get(CACHE) || 'null')
    if (saved) ({ snap, queue, rev } = saved)
  } catch { /* a broken cache is rebuilt from the sheet */ }

  const publish = (extra = {}) => {
    const now = applyQueue(snap, queue)
    const categories = now.categories.length ? [...now.categories].sort((a, b) => a.order - b.order) : DEFAULT_CATEGORIES
    set({
      transactions: now.entries.map((e) => ({
        id: e.id,
        type: e.type === 'income' ? 'income' : 'expense',
        amount: Number(e.amount),
        date: e.date,
        ts: Number(e.ts) || Date.parse(e.date + 'T12:00:00'),
        month: e.month || ymOf(e.date),
        categoryId: resolveCategory(e, categories),
        with: e.with || null,
        place: e.place || '',
        note: e.note || '',
        account: e.account === 'cash' ? 'cash' : 'card',
        source: e.source || 'sheet',
        importKey: e.importKey || '',
        createdBy: e.createdBy || '',
        updatedAt: e.updatedAt || 0,
      })),
      categories,
      months: Object.fromEntries(Object.entries(now.goals).map(([ym, goals]) => [ym, { goals }])),
      settings: { ...DEFAULT_SETTINGS, ...now.settings },
      sync: { pending: queue.length, last: lastSync, ...extra },
    })
    store.set(CACHE, JSON.stringify({ snap, queue, rev }))
  }

  // a newer change to the same thing replaces the one still waiting
  const enqueue = (ops) => {
    for (const op of ops) queue = [...queue.filter((o) => o.k !== op.k), op]
    publish({ status: 'saving' })
    clearTimeout(timer)
    // sent almost straight away, so the other phone can pick it up on its next check
    timer = setTimeout(() => sync(), 400)
  }

  async function post(body) {
    // sent as plain text on purpose: it keeps the browser from asking Google's server for permission first
    const res = await fetch(link, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret, ...body }),
    })
    if (!res.ok) throw new Error('http ' + res.status)
    const out = JSON.parse(await res.text())
    if (out.error === 'secret' || out.error === 'setup') throw new KeyError(out.error)
    if (out.error) throw new Error(out.detail || out.error)
    return out
  }

  // full: read the whole sheet even if the script says nothing changed (catches edits made by hand)
  async function sync(full = false) {
    if (!link) return
    if (busy) { again = true; return }
    busy = true
    publish({ status: 'syncing' })
    try {
      if (queue.length) {
        const sending = [...queue]
        await post({ action: 'push', ops: sending.map(({ k, ...op }) => op) })
        queue = queue.filter((o) => !sending.includes(o))
      }
      const got = await post({ action: 'pull', ifRev: full ? null : rev })
      if (!got.unchanged) {
        snap = { entries: got.entries, categories: got.categories, goals: got.goals, settings: got.settings }
        // a brand new sheet gets the starting categories once
        if (!snap.categories.length && !queue.some((o) => o.t === 'cat')) queue = [...queue, ...DEFAULT_CATEGORIES.map((row) => ({ k: 'cat:' + row.id, t: 'cat', row }))]
      }
      rev = got.rev
      lastSync = Date.now()
      publish({ status: 'ok' })
      if (queue.length) again = true
    } catch (err) {
      if (err instanceof KeyError) {
        publish({ status: 'key' })
        set({ user: null, authError: "The sheet didn't accept the secret phrase. Type it again to carry on; nothing on this phone is lost." })
      } else {
        publish({ status: navigator.onLine === false ? 'offline' : 'waiting' })
      }
    }
    busy = false
    if (again) { again = false; sync() }
  }

  const who = () => store.get(WHO) || 'me'
  const names = () => Object.fromEntries(applyQueue(snap, queue).categories.map((c) => [c.id, c]))
  const txRow = (tx) => {
    const cats = names()
    const cat = cats[tx.categoryId]
    return { ...tx, with: tx.with || '', group: cats[cat?.parentId]?.name || '', category: cat?.name || '', updatedAt: Date.now() }
  }

  return {
    async start() {
      if (!link || !secret) return set({ user: null, ready: true })
      publish({ status: 'syncing' })
      set({ user: { uid: who(), email: who() }, ready: snap.categories.length > 0 })
      await sync(true)
      set({ ready: true })
      if (wired) return
      wired = true
      // look for the other phone's changes every minute, and read everything when the app comes back to the front
      // While the app is open it asks the sheet every 10 seconds whether anything changed. That check is
      // tiny (the sheet answers "unchanged" from a counter), so the other phone's expense shows up within
      // seconds. Opening or switching back to the app reads everything at once.
      setInterval(() => document.visibilityState === 'visible' && sync(), 10000)
      let lastFull = 0
      const onOpen = () => {
        if (document.visibilityState !== 'visible' || Date.now() - lastFull < 3000) return
        lastFull = Date.now()
        sync(true)
      }
      document.addEventListener('visibilitychange', onOpen)
      // a home-screen app on iPhone often comes back through these instead
      window.addEventListener('pageshow', onOpen)
      window.addEventListener('focus', onOpen)
      window.addEventListener('online', () => sync())
    },

    // connecting a phone: the link to the sheet's script and the phrase set inside it
    async signIn(name, url, phrase) {
      link = url.trim()
      secret = phrase
      try {
        await post({ action: 'hello' })
      } catch (err) {
        link = null
        secret = null
        throw new Error(err instanceof KeyError ? err.message : 'link')
      }
      store.set(LINK, link)
      store.set(SECRET, secret)
      store.set(WHO, name.trim() || 'me')
      set({ authError: null, ready: false })
      await this.start()
    },
    async signOut() {
      link = null
      secret = null
      ;[LINK, SECRET, CACHE].forEach(store.del)
      snap = empty()
      queue = []
      rev = null
      set({ user: null, transactions: [], months: {} })
    },

    async putTx(tx) { enqueue([{ k: 'tx:' + tx.id, t: 'tx', row: txRow(tx) }]) },
    async delTx(id) { enqueue([{ k: 'tx:' + id, t: 'txdel', id }]) },
    async putMonth(ym, data) {
      const cats = names()
      const goals = data.goals || {}
      enqueue([{ k: 'goals:' + ym, t: 'goals', ym, goals, names: Object.fromEntries(Object.keys(goals).map((key) => [key, cats[key]?.name || key])) }])
    },
    async putSettings(settings) {
      const { monthlyIncome, withOptions, withLabels, partnerWords, lastExport, recurring, withRule } = settings
      enqueue([{ k: 'settings', t: 'settings', settings: { monthlyIncome, withOptions, withLabels, partnerWords, lastExport, recurring, withRule } }])
    },
    // single rows of the Settings tab, each sent on its own so the two phones don't overwrite each other's
    async putKeys(rows) {
      enqueue(Object.entries(rows).map(([key, value]) => ({ k: 'settings:' + key, t: 'settings', settings: { [key]: value } })))
    },
    async putCategory(cat) { enqueue([{ k: 'cat:' + cat.id, t: 'cat', row: cat }]) },
    async bulk({ transactions = [], categories = [], months = {} }) {
      // categories first, so the entries can be written with their category names
      enqueue(categories.map((row) => ({ k: 'cat:' + row.id, t: 'cat', row })))
      for (const [ym, data] of Object.entries(months)) await this.putMonth(ym, data)
      enqueue(transactions.map((tx) => ({ k: 'tx:' + tx.id, t: 'tx', row: txRow(tx) })))
    },
    async wipe() {},
    syncNow: () => sync(true),
  }
}
