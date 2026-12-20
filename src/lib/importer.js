// Reads a Money Manager export and turns it into our transactions.
// The same function is used for the first big import and for any later top-up,
// so rows that were already imported are recognised and skipped.

import { toDateStr, ymOf, shiftMonth, monthName } from './calc.js'

// Money Manager's top-level names that map onto our groups; anything else becomes its own group
const GROUPS = {
  'food': 'food',
  'transport': 'transport',
  'outdoor activities': 'outdoor',
  'subscriptions': 'subscriptions',
  'extra expenses': 'extra',
  'sports': 'sports',
  'hygiene': 'hygiene',
}

// Arabizi and English ways of saying who a purchase was with
const WITH_RULES = [
  ['alone', /\blahal[oa]\b|\balone\b/i],
  ['work', /sheghel|she8l|\bat work\b/i],
  ['family', /\bfam(ily)?\b|3ayle/i],
  ['friends', /shabeb|the boys|friends/i],
]
const WITH_WORDS = /\b(bel|bl|with|w)\s+(sheghel|she8l|fam(ily)?|the boys)\b|\blahal[oa]\b|\bsheghel\b|\bshe8l\b|\bfamily$/gi

const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N}\s/&'.,+-]/gu, '').replace(/\s+/g, ' ').trim()
// category names come with emoji that some readers turn into stray characters, so keep plain letters only
const cleanCat = (s) => String(s ?? '').replace(/[^A-Za-z0-9\u0600-\u06FF\s/&-]/g, '').replace(/\s+/g, ' ').trim()
const slug = (s) => cleanCat(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

function hash(str) {
  let a = 0x811c9dc5, b = 5381
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = (Math.imul(b, 33) + c) >>> 0
  }
  return a.toString(36) + b.toString(36)
}

const wordList = (words) => (words || []).map((w) => w.trim().toLowerCase()).filter(Boolean)
const hasWord = (note, w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[^a-z0-9]/g, '')}([^a-z0-9]|$)`, 'i').test(note)

export function withFromNote(note, partnerWords = []) {
  for (const [tag, re] of WITH_RULES) if (re.test(note)) return tag
  if (wordList(partnerWords).some((w) => hasWord(note, w))) return 'partner'
  return null
}

// "upper gate" and "Upper Gate" should read the same; short joining words are left alone
const titleCase = (s) => s.split(' ').map((w) => (w.length > 2 && /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join(' ')

export function placeFromNote(note, partnerWords = []) {
  let p = note.replace(WITH_WORDS, ' ')
  for (const w of wordList(partnerWords)) p = p.replace(new RegExp(`\\b(with|w)?\\s*${w.replace(/[^a-z0-9]/g, '')}\\b`, 'gi'), ' ')
  p = p.split('+')[0].replace(/\s*x\d+$/i, '').replace(/\s+/g, ' ').trim()
  return p ? titleCase(p) : ''
}

// "January" written on a salary logged in mid December means it belongs to January
function monthNamedIn(note, ym) {
  const n = note.toLowerCase()
  for (let i = 0; i < 12; i++) {
    const m = shiftMonth(ym, i)
    if (n.includes(monthName(m).toLowerCase())) return m
  }
  return ym
}

export function rowsToData(rows, categories, { partnerWords = [] } = {}) {
  const known = new Set(categories.map((c) => c.id))
  const newCategories = []
  const seen = {}
  const transactions = []

  const ensure = (c) => {
    if (known.has(c.id)) return
    known.add(c.id)
    newCategories.push({ order: 900 + newCategories.length, archived: false, kind: 'expense', ...c })
  }

  for (const r of rows) {
    const amount = Number(r.amount)
    if (!r.date || !Number.isFinite(amount)) continue
    const note = clean(r.note)
    const isIncome = /income/i.test(r.type)
    // the time is left out on purpose: spreadsheet times shift with the reader's timezone, dates don't
    // and the text is cleaned first, because emoji in category names don't survive every reader
    const base = `${r.date}|${amount}|${cleanCat(r.category)}|${cleanCat(r.subcategory)}|${note}`.toLowerCase()
    seen[base] = (seen[base] || 0) + 1
    const importKey = seen[base] > 1 ? `${base}#${seen[base]}` : base
    const ym = ymOf(r.date)

    const tx = {
      id: 'i' + hash(importKey),
      type: isIncome ? 'income' : 'expense',
      amount,
      date: r.date,
      ts: Date.parse(`${r.date}T${r.time || '12:00:00'}`) || Date.parse(r.date),
      month: ym,
      categoryId: '',
      with: null,
      place: '',
      note,
      account: /cash/i.test(r.account) ? 'cash' : 'card',
      source: 'import',
      importKey,
    }

    if (isIncome) {
      const catName = cleanCat(r.category).toLowerCase()
      if (catName.includes('salary')) {
        tx.categoryId = 'income.salary'
        tx.month = monthNamedIn(note, ym)
      } else if (/correction|adjust/i.test(note)) tx.categoryId = 'income.correction'
      else if (note && slug(note)) {
        // a named side income ("Tutoring", "Freelance") gets its own income category
        tx.categoryId = `income.${slug(note)}`
        ensure({ id: tx.categoryId, name: cap(note), parentId: 'income', kind: 'income' })
      } else tx.categoryId = 'income.other'
    } else {
      const groupName = cleanCat(r.category)
      const groupId = GROUPS[groupName.toLowerCase()] || slug(groupName) || 'extra'
      ensure({ id: groupId, name: cap(groupName) || 'Other', parentId: null, tint: '#E4E7EC', deep: '#7A828F', icon: 'dot' })
      const subSlug = slug(r.subcategory) || 'other'
      tx.categoryId = `${groupId}.${subSlug}`
      ensure({ id: tx.categoryId, name: cap(cleanCat(r.subcategory)) || 'Other', parentId: groupId })
      tx.with = withFromNote(note, partnerWords)
      if (groupId === 'food' || groupId === 'outdoor') tx.place = placeFromNote(note, partnerWords)
    }
    transactions.push(tx)
  }
  return { transactions, newCategories }
}

// ---- reading the Excel file in the browser

// Excel stores a date as a day count. Converting it with plain arithmetic keeps the
// calendar day exact whatever timezone the phone is in.
function fromSerial(n) {
  const ms = Math.round((n - 25569) * 86400) * 1000
  const iso = new Date(ms).toISOString()
  return [iso.slice(0, 10), iso.slice(11, 19)]
}

function normaliseRow(r) {
  let date = r.Date, time = ''
  if (typeof date === 'number') {
    [date, time] = fromSerial(date)
  } else if (date instanceof Date) {
    time = date.toTimeString().slice(0, 8)
    date = toDateStr(date)
  } else {
    const s = String(date ?? '')
    const m = s.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}:\d{2}))?/) || []
    date = m[0] ? `${m[1]}-${m[2]}-${m[3]}` : ''
    time = m[4] || ''
  }
  return {
    date,
    time,
    account: r.Account,
    category: r.Category,
    subcategory: r.Subcategory,
    note: r.Note,
    amount: r.USD ?? r.Amount,
    type: r['Income/Expense'] ?? 'Expense',
  }
}

export async function readMoneyManagerFile(file) {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer())
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null })
  return rows.map(normaliseRow).filter((r) => r.date)
}

// ---- export, used as the backup

export async function exportEverything({ transactions, categories, months }, fileName) {
  const XLSX = await import('xlsx')
  const byId = Object.fromEntries(categories.map((c) => [c.id, c]))
  const tx = [...transactions].sort((a, b) => b.ts - a.ts).map((t) => ({
    Date: t.date,
    Type: t.type,
    Amount: t.amount,
    Group: byId[byId[t.categoryId]?.parentId]?.name || '',
    Category: byId[t.categoryId]?.name || t.categoryId,
    Place: t.place || '',
    With: t.with || '',
    Account: t.account,
    Note: t.note || '',
    'Budget month': t.month,
    Id: t.id,
  }))
  const goals = []
  for (const ym of Object.keys(months).sort()) {
    for (const [key, amount] of Object.entries(months[ym].goals || {})) {
      goals.push({ Month: ym, Category: byId[key]?.name || key, Goal: amount, Key: key })
    }
  }
  const cats = categories.map((c) => ({ Id: c.id, Name: c.name, Group: byId[c.parentId]?.name || '', Kind: c.kind, Archived: !!c.archived }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tx), 'Transactions')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(goals), 'Goals')
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cats), 'Categories')
  XLSX.writeFile(wb, fileName)
}

// Rows packed as short text (one line per entry), so a history can be pasted instead of uploaded.
export function unpackHistory(text) {
  const [head, body] = text.trim().split('\n===\n')
  const dict = JSON.parse(head)
  const pad = (n) => String(n).padStart(2, '0')
  return body.split('\n').filter(Boolean).map((line) => {
    const [d, t, f, c, s, n, amt] = line.trim().split(' ')
    const secs = parseInt(t, 36), flag = parseInt(f, 36)
    return {
      date: new Date(Date.UTC(2026, 5, 1) + parseInt(d, 36) * 86400000).toISOString().slice(0, 10),
      time: pad(Math.floor(secs / 3600)) + ':' + pad(Math.floor(secs / 60) % 60) + ':' + pad(secs % 60),
      account: dict.a[flag >> 1],
      category: dict.c[parseInt(c, 36)],
      subcategory: dict.s[parseInt(s, 36)] || null,
      note: dict.n[parseInt(n, 36)] || null,
      amount: Number(amt),
      type: flag & 1 ? 'Income' : 'Expense',
    }
  })
}
