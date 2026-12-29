import { useState } from 'react'
import { actions } from '../lib/store.js'
import { sheetUrl, people } from '../lib/config.js'
import { Icon } from '../components/ui.jsx'

const tile = (flex, colour, icon, ink) => (
  <i style={{ flex, background: colour, color: ink }}><Icon name={icon} size={30} /></i>
)

function NamePicker({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const picked = people.find((p) => p.name === value)
  const initial = (p) => (
    <span className="initial" style={{ background: p ? p.tint : 'var(--bg)', transform: `rotate(${p ? p.tilt : -6}deg)` }}>{p ? p.name[0] : '?'}</span>
  )

  return (
    <div
      className="picker"
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    >
      <button id="nm" type="button" className="picker-btn" aria-haspopup="listbox" aria-expanded={open} aria-labelledby="nm-label nm" onClick={() => setOpen(!open)}>
        {initial(picked)}
        {picked ? picked.name : <span className="picker-hint">Who are you?</span>}
        <span className="chev"><Icon name="chev" size={20} stroke={2.5} /></span>
      </button>
      {open && (
        <div className="picker-menu" role="listbox" aria-labelledby="nm-label">
          {people.map((p) => (
            <button
              key={p.name} type="button" role="option" aria-selected={p.name === value} className="picker-option"
              style={p.name === value ? { background: p.tint } : undefined}
              onClick={() => { onChange(p.name); setOpen(false) }}
            >
              {initial(p)}
              {p.name}
              {p.name === value && <span className="chev"><Icon name="heart" size={18} stroke={2.5} /></span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// There are no accounts. A phone is connected once with the link to the sheet's script and its secret phrase.
export default function Login({ error }) {
  // the picked name is remembered, so a reload before connecting doesn't lose it
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('money.pick') || '' } catch { return '' }
  })
  const [link, setLink] = useState(sheetUrl)
  const [phrase, setPhrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!name) return setProblem('Pick your name first.')
    setBusy(true)
    setProblem('')
    try {
      await actions.signIn(name, link, phrase)
    } catch (err) {
      setProblem(navigator.onLine === false ? "You're offline. Connect once with signal, after that it works without."
        : err.message === 'secret' ? "The sheet answered, but that isn't its secret phrase."
        : err.message === 'setup' ? "The script needs a phrase of your own, at least 12 characters long. Change SECRET in the script and deploy a new version."
        : "That link didn't answer. It should be the web app link from the script's Deploy screen, ending in /exec.")
    }
    setBusy(false)
  }

  return (
    <div className="app bare">
      <div className="center">
        <div className="mosaic" aria-hidden="true">
          <div>{tile(1.5, 'var(--lil)', 'coffee')}{tile(1, 'var(--yel)', 'film')}{tile(1, 'var(--ink)', 'dollar', '#fff')}</div>
          <div>{tile(1, 'var(--sky)', 'car')}{tile(1, 'var(--pink)', 'gift')}{tile(1.5, 'var(--mint)', 'food')}</div>
        </div>
        <h1 style={{ margin: '0 4px', fontSize: 36, lineHeight: '40px', letterSpacing: -1 }}>Our month,<br />in one place.</h1>
        <p className="mu" style={{ margin: '0 4px 10px', fontSize: 15 }}>Connect this phone once and it stays connected.</p>
        <form className="t" style={{ gap: 8, padding: 16 }} onSubmit={submit}>
          <span id="nm-label" style={{ fontSize: 13, fontWeight: 500 }}>Your name</span>
          <NamePicker value={name} onChange={(picked) => {
            setName(picked); setProblem('')
            try { localStorage.setItem('money.pick', picked) } catch { /* private mode */ }
          }} />
          {!sheetUrl && (<>
            <label htmlFor="lk" style={{ fontSize: 13, fontWeight: 500, paddingTop: 4 }}>Link to the sheet</label>
            <input id="lk" className="in" type="url" inputMode="url" autoComplete="off" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://script.google.com/…/exec" />
          </>)}
          <label htmlFor="ky" style={{ fontSize: 13, fontWeight: 500, paddingTop: 4 }}>Secret phrase</label>
          <input id="ky" className="in" type="password" autoComplete="off" required value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="The one set in the script" />
          {(problem || error) && <span className="err" role="alert">{problem || error}</span>}
          <button className="btn" style={{ marginTop: 8 }} disabled={busy}>{busy ? 'Connecting' : 'Connect'}</button>
        </form>
        <p className="mu" style={{ margin: 4, textAlign: 'center' }}>The phrase is kept on this phone only and goes nowhere except your own Google Sheet.</p>
      </div>
    </div>
  )
}
