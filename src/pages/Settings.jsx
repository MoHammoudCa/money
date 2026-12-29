import { useEffect, useRef, useState } from 'react'
import { actions } from '../lib/store.js'
import { BackButton, Badge, Head, Icon } from '../components/ui.jsx'
import { exportEverything, readMoneyManagerFile } from '../lib/importer.js'
import { money, ordinal, todayStr } from '../lib/calc.js'
import { loadPlaces, passcode, setPasscode, usePlaces } from '../lib/places.js'
import { placesUrl } from '../lib/config.js'

export default function Settings({ s }) {
  const file = useRef(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [income, setIncome] = useState(String(s.settings.monthlyIncome || ''))
  const [partner, setPartner] = useState(s.settings.withLabels?.partner || '')
  const [confirmOut, setConfirmOut] = useState(false)
  const [showCats, setShowCats] = useState(false)
  const [newCat, setNewCat] = useState({ name: '', parentId: 'food' })
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [rename, setRename] = useState({ id: '', name: '' })
  const [stopping, setStopping] = useState('')
  const recurring = s.settings.recurring || []
  const pl = usePlaces()
  const [placesKey, setPlacesKey] = useState('')
  const [placesMsg, setPlacesMsg] = useState('')
  useEffect(() => { if (s.mode !== 'local') loadPlaces() }, [s.mode])

  const linkPlaces = async () => {
    setPlacesMsg('')
    try {
      await setPasscode(placesKey.trim())
      setPlacesKey('')
    } catch (err) {
      setPlacesMsg(err.message === 'wrong' ? "That's not the Our places passcode." : "Couldn't reach Our places. Check your connection.")
    }
  }

  const groups = s.categories.filter((c) => !c.parentId)
  const kids = s.categories.filter((c) => c.parentId)
  const daysSince = s.settings.lastExport ? Math.floor((Date.now() - s.settings.lastExport) / 864e5) : null

  const onFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setBusy(true)
    setMsg('')
    try {
      const rows = await readMoneyManagerFile(f)
      if (!rows.length) throw new Error('empty')
      const { added, skipped } = await actions.importRows(rows)
      setMsg(`${added} entries added${skipped ? `, ${skipped} were already here` : ''}.`)
    } catch {
      setMsg("That file couldn't be read. It should be the Excel export from Money Manager.")
    }
    setBusy(false)
  }

  const doExport = async () => {
    // an embedded preview isn't allowed to start downloads, so don't pretend it worked
    if (window.top !== window) return setMsg("Downloads are blocked inside this preview. Export works on the real site.")
    setBusy(true)
    try {
      await exportEverything(s, `money-backup-${todayStr()}.xlsx`)
      await actions.saveSettings({ lastExport: Date.now() })
      setMsg('Backup saved to your downloads.')
    } catch {
      setMsg("The backup couldn't be saved from here.")
    }
    setBusy(false)
  }

  const addCategory = async () => {
    const name = newCat.name.trim()
    if (!name) return
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'c' + Date.now()
    const id = `${newCat.parentId}.${slug}`
    if (s.categories.some((c) => c.id === id)) return setMsg('That category already exists.')
    const kind = groups.find((g) => g.id === newCat.parentId)?.kind || 'expense'
    await actions.saveCategory({ id, name, parentId: newCat.parentId, kind, order: s.categories.length, archived: false })
    setNewCat({ ...newCat, name: '' })
  }

  const row = (icon, colour, title, sub, props) => (
    <button className="it" {...props}>
      <span className="lead"><Badge icon={icon} colour={colour} /><span className="txt">{title}<span className="mu">{sub}</span></span></span>
      <span style={{ color: 'var(--mu)', display: 'flex' }}><Icon name="right" size={18} /></span>
    </button>
  )

  return (
    <div className="app bare">
      <Head title="Settings" left={<BackButton />} />

      {s.mode === 'local' ? (
        <div className="t" style={{ background: 'var(--sky)', gap: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Preview mode</span>
          <span className="mu" style={{ color: '#1E3A5F' }}>Everything is saved in this browser only and isn't shared with anyone. The real site syncs between your two phones.</span>
        </div>
      ) : (
        <div className="t" style={{ background: s.sync.pending ? 'var(--yel)' : 'var(--mint)', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>
            {s.sync.status === 'syncing' ? 'Syncing' : s.sync.pending ? `${s.sync.pending} ${s.sync.pending === 1 ? 'change' : 'changes'} waiting to sync` : 'Everything is synced'}
          </span>
          <span className="mu" style={{ color: s.sync.pending ? '#5A4A00' : '#24503A' }}>
            {s.sync.pending ? 'Saved on this phone. They go to the sheet as soon as there is signal.' : s.sync.last ? `Last checked at ${new Date(s.sync.last).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. The other phone's changes show up within seconds.` : 'Not checked yet.'}
          </span>
          <button className="btn small" onClick={() => actions.syncNow()} disabled={s.sync.status === 'syncing'}>Sync now</button>
        </div>
      )}

      <div className="t" style={{ gap: 0 }}>
        <span className="h">Set up</span>
        {row('grid', 'var(--lil)', 'Categories', `${kids.filter((c) => !c.archived).length} categories in ${groups.length} groups`, { onClick: () => setShowCats(!showCats), 'aria-expanded': showCats })}
        {showCats && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 0 12px' }}>
            {groups.map((g) => (
              <div key={g.id}>
                <div className="mu" style={{ padding: '6px 0' }}>{g.name}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {kids.filter((c) => c.parentId === g.id).map((c) => (
                    <button key={c.id} className="chip soft" title={c.archived ? 'Bring back' : 'Hide from the add screen'}
                      style={{ background: c.archived ? '#EEF0F3' : g.tint, textDecoration: c.archived ? 'line-through' : 'none', color: c.archived ? 'var(--mu)' : 'var(--ink)' }}
                      onClick={() => actions.saveCategory({ ...c, archived: !c.archived })}>{c.name}</button>
                  ))}
                </div>
              </div>
            ))}
            <span className="mu">Tap a category to hide it. Its history stays.</span>
            <div className="mu" style={{ paddingTop: 6 }}>Rename</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <select className="in" style={{ height: 44, width: 140, flex: 'none', padding: '0 8px' }} aria-label="Category to rename" value={rename.id}
                onChange={(e) => setRename({ id: e.target.value, name: s.categories.find((c) => c.id === e.target.value)?.name || '' })}>
                <option value="">Pick one</option>
                {groups.map((g) => (
                  <optgroup key={g.id} label={g.name}>
                    <option value={g.id}>{g.name} (whole group)</option>
                    {kids.filter((c) => c.parentId === g.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </select>
              <input className="in" style={{ height: 44 }} aria-label="New name" placeholder="New name" value={rename.name} disabled={!rename.id} onChange={(e) => setRename({ ...rename, name: e.target.value })} />
            </div>
            <button className="btn small" disabled={!rename.id || !rename.name.trim() || rename.name.trim() === s.categories.find((c) => c.id === rename.id)?.name}
              onClick={async () => { await actions.renameCategory(rename.id, rename.name); setMsg(`Renamed to ${rename.name.trim()}.`); setRename({ id: '', name: '' }) }}>Rename</button>
            <div className="mu" style={{ paddingTop: 6 }}>Add one</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="in" style={{ height: 44 }} aria-label="New category name" placeholder="New category" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
              <select className="in" style={{ height: 44, width: 130, flex: 'none', padding: '0 8px' }} aria-label="Group" value={newCat.parentId} onChange={(e) => setNewCat({ ...newCat, parentId: e.target.value })}>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <button className="btn small" onClick={addCategory} disabled={!newCat.name.trim()}>Add category</button>
          </div>
        )}
        <div className="it">
          <span className="lead"><Badge text="2" colour="var(--pink)" /><label htmlFor="pn" className="txt">Partner's name<span className="mu">shown on the "with" tag</span></label></span>
          <input id="pn" className="in" style={{ width: 110, height: 44, flex: 'none', padding: '0 10px' }} value={partner} placeholder="Name" onChange={(e) => setPartner(e.target.value)}
            onBlur={() => {
              const name = partner.trim()
              if (name === (s.settings.withLabels?.partner || '')) return
              actions.saveSettings({ withLabels: { ...s.settings.withLabels, partner: name || 'Partner' }, partnerWords: name ? [name.toLowerCase()] : [] })
            }} />
        </div>
        <div className="it">
          <span className="lead"><Badge icon="dollar" colour="var(--mint)" /><label htmlFor="inc" className="txt">Monthly income<span className="mu">used when no salary is logged yet</span></label></span>
          <input id="inc" className="in num" inputMode="numeric" value={income} onChange={(e) => setIncome(e.target.value.replace(/[^0-9.]/g, ''))}
            onBlur={() => Number(income) !== s.settings.monthlyIncome && actions.saveSettings({ monthlyIncome: Number(income) || 0 })} />
        </div>
      </div>

      {s.mode !== 'local' && placesUrl && (
        <div className="t" style={{ background: 'var(--pink)', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Our places</span>
          {pl.status === 'ok' || (pl.status === 'loading' && pl.places.length) ? (
            <span className="mu" style={{ color: '#5C2338' }}>
              Linked, {pl.places.length} places. An expense at one of them also counts as a visit there.
              {pl.outbox.length ? ` ${pl.outbox.length} waiting to send.` : ''}
            </span>
          ) : pl.status === 'loading' ? (
            <span className="mu" style={{ color: '#5C2338' }}>Checking…</span>
          ) : pl.status === 'error' ? (
            <>
              <span className="mu" style={{ color: '#5C2338' }}>Couldn't reach Our places just now.</span>
              <button className="btn small" onClick={() => loadPlaces()}>Try again</button>
            </>
          ) : (
            <>
              <span className="mu" style={{ color: '#5C2338' }}>
                {pl.status === 'wrong' && passcode() ? 'The saved passcode no longer works. ' : ''}
                Type the Our places passcode once, and expenses at your places will count as visits there.
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="in" style={{ height: 44 }} type="password" aria-label="Our places passcode" placeholder="Passcode" value={placesKey} onChange={(e) => setPlacesKey(e.target.value)} />
                <button className="btn small" style={{ flex: 'none' }} onClick={linkPlaces} disabled={!placesKey.trim()}>Link</button>
              </div>
            </>
          )}
          {placesMsg && <span className="mu" role="status" style={{ color: 'var(--ink)' }}>{placesMsg}</span>}
        </div>
      )}

      <div className="t" style={{ gap: 0 }}>
        <span className="h">Every month</span>
        {recurring.length === 0 && <span className="mu" style={{ paddingBottom: 6 }}>Nothing repeats yet. When you add an entry, tap "Repeat every month" and it's added for you each month, like a subscription or your salary.</span>}
        {recurring.map((r) => {
          const cat = s.categories.find((c) => c.id === r.categoryId)
          return (
            <div className="it" key={r.id}>
              <span className="lead"><Badge icon="repeat" colour={r.type === 'income' ? 'var(--mint)' : 'var(--pink)'} />
                <span className="txt">{r.place || cat?.name || 'Entry'}<span className="mu">{r.type === 'income' ? '+' : ''}${money(r.amount)} on the {ordinal(r.day)} · {r.account}</span></span>
              </span>
              <button className="chip soft" style={{ background: stopping === r.id ? 'var(--red)' : '#EEF0F3', color: stopping === r.id ? '#fff' : 'var(--ink)' }}
                onClick={() => (stopping === r.id ? (actions.stopRecurring(r.id), setStopping('')) : setStopping(r.id))}>
                {stopping === r.id ? 'Tap to stop' : 'Stop'}
              </button>
            </div>
          )
        })}
      </div>

      <div className="t" style={{ gap: 0 }}>
        <span className="h">Your data</span>
        {row('down', 'var(--sky)', 'Import from Money Manager', `${s.transactions.length} entries here now`, { onClick: () => file.current?.click(), disabled: busy })}
        {row('up', 'var(--yel)', 'Export everything to Excel', daysSince === null ? 'No backup yet' : daysSince === 0 ? 'Backed up today' : `Last backup ${daysSince} days ago`, { onClick: doExport, disabled: busy })}
        <input ref={file} type="file" accept=".xlsx,.xls,.csv" hidden onChange={onFile} />
        {msg && <span className="mu" role="status" style={{ padding: '8px 0 2px', color: 'var(--ink)' }}>{msg}</span>}
      </div>

      {(daysSince === null || daysSince > 30) && s.transactions.length > 0 && (
        <div className="t" style={{ background: 'var(--yel)', gap: 4 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{daysSince === null ? 'No backup yet' : 'Time for a backup'}</span>
          <span className="mu" style={{ color: '#5A4A00' }}>Export once a month and keep the file somewhere safe.</span>
        </div>
      )}

      <div className="stack" style={{ marginTop: 'auto', paddingTop: 6 }}>
        {s.mode === 'local'
          ? <button className="btn ghost" onClick={() => (confirmWipe ? (actions.wipe(), setConfirmWipe(false), setMsg('Preview data reset.')) : setConfirmWipe(true))}>{confirmWipe ? 'Tap again to reset' : 'Reset preview data'}</button>
          : <>
            <span className="mu" style={{ textAlign: 'center' }}>This phone is connected as {s.user.email}</span>
            <button className="btn ghost" onClick={() => (confirmOut ? actions.signOut() : setConfirmOut(true))}>
              {confirmOut ? (s.sync.pending ? `Tap again: ${s.sync.pending} unsynced ${s.sync.pending === 1 ? 'change' : 'changes'} will be lost` : 'Tap again to disconnect') : 'Disconnect this phone'}
            </button>
          </>}
      </div>
    </div>
  )
}
