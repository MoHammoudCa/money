// Runs the sheet's real script on a spreadsheet that only exists in memory.
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import vm from 'node:vm'

// placeholder is the example passcode in the script; the copy run here gets `secret` in its place
export function fakeSheet(file, placeholder, secret) {
  const tabs = {}
  const props = new Map()

  const tab = () => {
    const rows = []
    const cell = (r, c) => rows[r - 1]?.[c - 1] ?? ''
    const put = (r, c, v) => {
      while (rows.length < r) rows.push([])
      rows[r - 1][c - 1] = typeof v === 'string' ? v.replace(/^'/, '') : v
    }
    const lastRow = () => rows.findLastIndex((row) => row.some((v) => v !== '' && v != null)) + 1
    return {
      setFrozenRows() {}, getMaxRows: () => 1000, insertRowsAfter() {}, getLastRow: lastRow,
      getLastColumn: () => Math.max(0, ...rows.map((row) => row.length)),
      deleteRow: (n) => rows.splice(n - 1, 1),
      appendRow: (row) => { const r = lastRow() + 1; row.forEach((v, i) => put(r, i + 1, v)) },
      getRange(r, c, h = 1, w = 1) {
        const values = () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => cell(r + i, c + j)))
        const range = {
          getValues: values,
          getDisplayValues: () => values().map((row) => row.map(String)),
          getDisplayValue: () => String(cell(r, c)),
          setValue(v) { put(r, c, v); return range },
          setValues(all) { all.forEach((row, i) => row.forEach((v, j) => put(r + i, c + j, v))); return range },
          setFontWeight: () => range,
          setNumberFormat: () => range,
        }
        return range
      },
    }
  }

  const book = { getSheetByName: (name) => tabs[name] || null, insertSheet: (name) => (tabs[name] = tab()), getSpreadsheetTimeZone: () => 'UTC' }
  const world = {
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: randomUUID, formatDate: (d, _zone, pattern) => new Date(d).toISOString().slice(0, pattern.length) },
    ContentService: { MimeType: {}, createTextOutput: (text) => ({ text, setMimeType() { return this } }) },
  }
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  if (!source.includes(`= '${placeholder}'`)) throw new Error(`${file} no longer starts from '${placeholder}'`)
  vm.createContext(world)
  vm.runInContext(source.replace(`= '${placeholder}'`, `= '${secret}'`), world)

  return {
    ask: (text) => world.doPost({ postData: { contents: text } }).text,
    // a tab as a list of { column: value }
    rows(name) {
      const [head = [], ...rest] = tabs[name]?.getRange(1, 1, Math.max(1, tabs[name].getLastRow()), tabs[name].getLastColumn()).getValues() || []
      return rest.map((row) => Object.fromEntries(head.map((h, i) => [h, row[i]])))
    },
  }
}
