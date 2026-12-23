// Checks for the link to Our places: what an expense sends when it's added, edited or deleted.
import assert from 'node:assert/strict'

const store = new Map([['money.places.key', 'test']])
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}

// a stand-in for the places sheet, with the same put, patch and delete as its script
const sheet = {
  places: [
    { id: 'p1', name: 'Coffee Van', category: 'Coffee', status: 'visited' },
    { id: 'p2', name: 'Hot Bites', category: 'Food', status: 'visited' },
  ],
  visits: [],
}
let online = true
globalThis.fetch = async (_url, { body }) => {
  if (!online) throw new Error('offline')
  for (const op of JSON.parse(body).ops || []) {
    const rows = sheet[op.sheet]
    const at = rows.findIndex((r) => r.id === op.id)
    if (op.type === 'put') at < 0 ? rows.push({ ...op.row }) : (rows[at] = { ...op.row })
    if (op.type === 'patch' && at >= 0) Object.assign(rows[at], op.row)
    if (op.type === 'delete' && at >= 0) rows.splice(at, 1)
  }
  return { ok: true, json: async () => structuredClone({ ...sheet, config: [] }) }
}
const sent = () => new Promise((done) => setTimeout(done, 400))

const { loadPlaces, syncVisit, dropVisit } = await import('../src/lib/places.js')
await loadPlaces()

const tx = { id: 'a', type: 'expense', place: 'Coffee Van', date: '2026-12-20', with: 'partner' }
syncVisit(tx, { on: true }, 'Rimo')
await sent()
assert.deepEqual(sheet.visits, [{ id: 'm-a', placeId: 'p1', date: '2026-12-20', withWho: 'together', note: '', createdBy: 'Rimo' }])

// a note added on Our places is still there after the expense is edited, and so is who logged it
sheet.visits[0].note = 'try the iced one'
syncVisit({ ...tx, place: 'Hot Bites', date: '2026-12-21', with: 'friends' }, { on: true }, 'Mhmd')
await sent()
assert.deepEqual(sheet.visits, [{ id: 'm-a', placeId: 'p2', date: '2026-12-21', withWho: 'friends', note: 'try the iced one', createdBy: 'Rimo' }])

// added and then edited without signal: the visit still arrives, with the edit
online = false
syncVisit({ ...tx, id: 'b' }, { on: true }, 'Rimo')
await sent()
syncVisit({ ...tx, id: 'b', date: '2026-12-22' }, { on: true }, 'Rimo')
await sent()
online = true
await loadPlaces()
await sent()
assert.equal(sheet.visits.find((v) => v.id === 'm-b')?.date, '2026-12-22')

dropVisit('a')
await sent()
assert.deepEqual(sheet.visits.map((v) => v.id), ['m-b'])

console.log('places link checks passed')
