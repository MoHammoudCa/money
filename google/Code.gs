/**
 * Money: the small script that lets the app read and write this spreadsheet.
 *
 * Set-up, once:
 *   1. In the spreadsheet: Extensions > Apps Script. Replace what's there with this file.
 *   2. Change SECRET below to a phrase of your own, 12 characters or more. Four random words work well.
 *      Anyone can reach the script's link, so a long phrase is what keeps your data private. Don't share it.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Copy the web app link. In the app, paste the link and type the same phrase.
 *
 * The four tabs (Entries, Categories, Goals, Settings) are created the first time the app connects.
 * You can sort, filter and edit Entries by hand. Leave the Id column alone; a row you add
 * yourself can leave it empty and gets one automatically.
 */
const SECRET = 'change-this-phrase'

const TABS = {
  Entries: ['Date', 'Type', 'Amount', 'Group', 'Category', 'Place', 'With', 'Account', 'Note', 'Budget month', 'Added by', 'Id', 'Category id', 'Source', 'Import key', 'Order', 'Updated'],
  Categories: ['Id', 'Name', 'Parent', 'Kind', 'Tint', 'Deep', 'Icon', 'Order', 'Archived', 'Counts as income'],
  Goals: ['Month', 'Key', 'Category', 'Goal'],
  Settings: ['Key', 'Value'],
}
// columns kept as plain text so Sheets doesn't turn "2026-12" into a date or an id into a number
const TEXT = {
  Entries: ['Place', 'Note', 'Budget month', 'Added by', 'Id', 'Category id', 'Import key'],
  Categories: ['Id', 'Name', 'Parent'],
  Goals: ['Month', 'Key', 'Category'],
  Settings: ['Key', 'Value'],
}
const ENTRY = {
  'Date': 'date', 'Type': 'type', 'Amount': 'amount', 'Group': 'group', 'Category': 'category', 'Place': 'place', 'With': 'with',
  'Account': 'account', 'Note': 'note', 'Budget month': 'month', 'Added by': 'createdBy', 'Id': 'id', 'Category id': 'categoryId',
  'Source': 'source', 'Import key': 'importKey', 'Order': 'ts', 'Updated': 'updatedAt',
}
const CATEGORY = {
  'Id': 'id', 'Name': 'name', 'Parent': 'parentId', 'Kind': 'kind', 'Tint': 'tint', 'Deep': 'deep', 'Icon': 'icon',
  'Order': 'order', 'Archived': 'archived', 'Counts as income': 'countsAsIncome',
}

function doGet() {
  return ContentService.createTextOutput('Money is connected to this spreadsheet. Open the app to use it.')
}

function doPost(e) {
  let out
  try {
    const req = JSON.parse(e.postData.contents)
    if (SECRET === 'change-this-phrase' || SECRET.length < 12) out = { error: 'setup' }
    else if (req.secret !== SECRET) out = { error: 'secret' }
    else {
      const lock = LockService.getScriptLock()
      lock.waitLock(25000)
      try {
        if (req.action === 'hello') out = { ok: true }
        else if (req.action === 'push') out = push_(req.ops || [])
        else if (req.action === 'pull') out = pull_(req.ifRev)
        else out = { error: 'unknown action' }
      } finally {
        lock.releaseLock()
      }
    }
  } catch (err) {
    out = { error: 'failed', detail: String(err) }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON)
}

// ---- tabs

function tab_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet()
  let sh = ss.getSheetByName(name)
  let changed = false
  if (!sh) {
    sh = ss.insertSheet(name)
    sh.setFrozenRows(1)
    changed = true
  }
  // a missing column (new tab, or one someone removed or renamed) is added at the end
  const head = headers_(sh).filter(String)
  TABS[name].forEach(function (h) {
    if (head.indexOf(h) < 0) {
      sh.getRange(1, head.length + 1).setValue(h).setFontWeight('bold')
      head.push(h)
      changed = true
    }
  })
  if (changed) {
    TEXT[name].forEach(function (h) {
      sh.getRange(1, head.indexOf(h) + 1, sh.getMaxRows(), 1).setNumberFormat('@')
    })
  }
  return sh
}

function headers_(sh) {
  const n = sh.getLastColumn()
  return n ? sh.getRange(1, 1, 1, n).getValues()[0].map(String) : []
}

function rows_(sh) {
  const last = sh.getLastRow()
  const head = headers_(sh)
  const values = last > 1 ? sh.getRange(2, 1, last - 1, head.length).getValues() : []
  return { head: head, values: values }
}

function rev_(bump) {
  const props = PropertiesService.getScriptProperties()
  let rev = Number(props.getProperty('rev') || 0)
  if (bump) props.setProperty('rev', String(++rev))
  return rev
}

// ---- reading

function dateText_(v, pattern) {
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone()
  if (v instanceof Date) return Utilities.formatDate(v, tz, pattern)
  const s = String(v == null ? '' : v).trim()
  if (/^\d{4}-\d{2}(-\d{2})?/.test(s)) return s.slice(0, pattern.length)
  const d = new Date(s)
  return s && !isNaN(d) ? Utilities.formatDate(d, tz, pattern) : ''
}

function readEntries_() {
  const sh = tab_('Entries')
  const data = rows_(sh)
  const idCol = data.head.indexOf('Id')
  const out = []
  data.values.forEach(function (row, i) {
    const o = {}
    data.head.forEach(function (h, c) { if (ENTRY[h]) o[ENTRY[h]] = row[c] })
    o.date = dateText_(o.date, 'yyyy-MM-dd')
    o.amount = Number(o.amount)
    if (!o.date || !isFinite(o.amount) || o.amount === 0) return   // a blank or half-typed row
    if (!o.id) {
      // typed in by hand: give it an id so the app can keep track of it
      o.id = Utilities.getUuid()
      sh.getRange(i + 2, idCol + 1).setValue(o.id)
    }
    o.id = String(o.id)
    o.month = dateText_(o.month, 'yyyy-MM')
    o.ts = Number(o.ts) || 0
    o.updatedAt = o.updatedAt instanceof Date ? o.updatedAt.getTime() : Number(o.updatedAt) || 0
    ;['type', 'account', 'with'].forEach(function (k) { o[k] = String(o[k] || '').trim().toLowerCase() })
    ;['place', 'note', 'createdBy', 'categoryId', 'source', 'importKey', 'group', 'category'].forEach(function (k) { o[k] = String(o[k] == null ? '' : o[k]) })
    out.push(o)
  })
  return out
}

function readCategories_() {
  const data = rows_(tab_('Categories'))
  return data.values.map(function (row) {
    const o = {}
    data.head.forEach(function (h, c) { if (CATEGORY[h]) o[CATEGORY[h]] = row[c] })
    o.id = String(o.id || '')
    o.parentId = o.parentId ? String(o.parentId) : null
    o.order = Number(o.order) || 0
    o.archived = o.archived === true || String(o.archived).toLowerCase() === 'true'
    o.countsAsIncome = !(o.countsAsIncome === false || String(o.countsAsIncome).toLowerCase() === 'false')
    return o
  }).filter(function (o) { return o.id })
}

function readGoals_() {
  const data = rows_(tab_('Goals'))
  const m = data.head.indexOf('Month'), k = data.head.indexOf('Key'), g = data.head.indexOf('Goal')
  const out = {}
  data.values.forEach(function (row) {
    const ym = dateText_(row[m], 'yyyy-MM'), key = String(row[k] || ''), goal = Number(row[g])
    if (!ym || !key || !isFinite(goal)) return
    out[ym] = out[ym] || {}
    out[ym][key] = goal
  })
  return out
}

function readSettings_() {
  const data = rows_(tab_('Settings'))
  const out = {}
  data.values.forEach(function (row) {
    if (!row[0]) return
    try { out[String(row[0])] = JSON.parse(row[1]) } catch (err) { out[String(row[0])] = row[1] }
  })
  return out
}

function pull_(ifRev) {
  const rev = rev_(false)
  if (ifRev !== null && ifRev !== undefined && Number(ifRev) === rev) return { rev: rev, unchanged: true }
  return { rev: rev, entries: readEntries_(), categories: readCategories_(), goals: readGoals_(), settings: readSettings_() }
}

// ---- writing

// add new rows in one go and overwrite existing ones, matched on the Id column
function upsert_(name, map, items) {
  if (!items.length) return
  const sh = tab_(name)
  const data = rows_(sh)
  const idCol = data.head.indexOf('Id')
  const where = {}
  data.values.forEach(function (row, i) { if (row[idCol]) where[String(row[idCol])] = i + 2 })
  const line = function (item) {
    return data.head.map(function (h) {
      const v = map[h] ? item[map[h]] : ''
      if (h === 'Updated' && typeof v === 'number') return new Date(v)   // readable in the sheet
      return v === undefined || v === null ? '' : v
    })
  }
  const fresh = []
  items.forEach(function (item) {
    const at = where[String(item.id)]
    if (at) sh.getRange(at, 1, 1, data.head.length).setValues([line(item)])
    else fresh.push(line(item))
  })
  if (fresh.length) sh.getRange(sh.getLastRow() + 1, 1, fresh.length, data.head.length).setValues(fresh)
}

function remove_(name, ids) {
  if (!ids.length) return
  const sh = tab_(name)
  const data = rows_(sh)
  const idCol = data.head.indexOf('Id')
  const gone = {}
  ids.forEach(function (id) { gone[String(id)] = true })
  for (let i = data.values.length - 1; i >= 0; i--) if (gone[String(data.values[i][idCol])]) sh.deleteRow(i + 2)
}

function setGoals_(ym, goals, names) {
  const sh = tab_('Goals')
  const data = rows_(sh)
  const m = data.head.indexOf('Month')
  for (let i = data.values.length - 1; i >= 0; i--) if (dateText_(data.values[i][m], 'yyyy-MM') === ym) sh.deleteRow(i + 2)
  const add = Object.keys(goals).map(function (key) {
    return data.head.map(function (h) {
      return h === 'Month' ? ym : h === 'Key' ? key : h === 'Category' ? (names && names[key]) || key : h === 'Goal' ? goals[key] : ''
    })
  })
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, data.head.length).setValues(add)
}

function setSettings_(settings) {
  const sh = tab_('Settings')
  const data = rows_(sh)
  const where = {}
  data.values.forEach(function (row, i) { if (row[0]) where[String(row[0])] = i + 2 })
  Object.keys(settings).forEach(function (key) {
    const value = JSON.stringify(settings[key])
    if (where[key]) sh.getRange(where[key], 2).setValue(value)
    else sh.appendRow([key, value])
  })
}

function push_(ops) {
  const entries = [], gone = [], cats = []
  ops.forEach(function (op) {
    if (op.t === 'tx') entries.push(op.row)
    else if (op.t === 'txdel') gone.push(op.id)
    else if (op.t === 'cat') cats.push(op.row)
  })
  // the same id twice in one batch: the later one is the one to keep
  const last = {}
  entries.forEach(function (r) { last[r.id] = r })
  upsert_('Entries', ENTRY, Object.keys(last).map(function (id) { return last[id] }).filter(function (r) { return gone.indexOf(r.id) < 0 }))
  remove_('Entries', gone)
  upsert_('Categories', CATEGORY, cats)
  ops.forEach(function (op) {
    if (op.t === 'goals') setGoals_(op.ym, op.goals || {}, op.names)
    else if (op.t === 'settings') setSettings_(op.settings || {})
  })
  return { ok: true, rev: rev_(true) }
}
