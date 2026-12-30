import { useEffect, useMemo, useState } from 'react'
import { actions, useStore } from './lib/store.js'
import { loadPlaces, passcode, retagVisits, usePlaces } from './lib/places.js'
import { preview } from './lib/config.js'
import { useRoute } from './lib/route.js'
import { indexCategories, todayStr, ymOf } from './lib/calc.js'
import { Nav } from './components/ui.jsx'
import Login from './pages/Login.jsx'
import Month from './pages/Month.jsx'
import Add from './pages/Add.jsx'
import Entries from './pages/Entries.jsx'
import Category from './pages/Category.jsx'
import Analytics from './pages/Analytics.jsx'
import Goals from './pages/Goals.jsx'
import Saving, { Pot, PotForm } from './pages/Saving.jsx'
import Review from './pages/Review.jsx'
import Settings from './pages/Settings.jsx'

export default function App() {
  const s = useStore()
  const route = useRoute()
  const [ym, setYm] = useState(() => ymOf(todayStr()))
  const ix = useMemo(() => indexCategories(s.categories), [s.categories])

  useEffect(() => { window.scrollTo(0, 0) }, [route.path])

  // recurring items are made once the sheet has been read, so this phone knows what the other one already made
  const synced = s.mode === 'local' ? s.ready : Boolean(s.ready && s.sync.last)
  const day = todayStr()
  useEffect(() => { if (synced && s.user) actions.catchUpRecurring() }, [synced, s.user, day, s.settings.recurring?.length])
  useEffect(() => { if (synced && s.user && !(s.settings.withRule >= 4)) actions.applyWithRule() }, [synced, s.user, s.settings.withRule])
  // then the same tags on Our places' visits, once the places list is in
  const pl = usePlaces()
  useEffect(() => {
    if (!preview && synced && s.settings.withRule >= 4 && pl.status === 'ok') retagVisits(s.transactions, 4)
    else if (!preview && synced && pl.status === 'off' && passcode()) loadPlaces()
  }, [synced, s.settings.withRule, pl.status])

  if (!s.ready) return <div className="app bare"><div className="center mu" style={{ textAlign: 'center' }}>Loading</div></div>
  if (!s.user) return <Login error={s.authError} />

  const props = { s, ix, ym, setYm, route }
  const [, page, arg, sub] = route.path.split('/')

  if (page === 'add') return <Add {...props} key="new" />
  if (page === 'edit') return <Add {...props} id={arg} key={arg} />
  if (page === 'settings') return <Settings {...props} />
  if (page === 'cat') return <><Category {...props} id={decodeURIComponent(arg || '')} /><Nav active="month" /></>
  if (page === 'entries') return <><Entries {...props} /><Nav active="entries" /></>
  if (page === 'analytics') return <><Analytics {...props} /><Nav active="analytics" /></>
  if (page === 'review') return <><Review {...props} ym={arg || ym} key={arg} /><Nav active="analytics" /></>
  if (page === 'goals') return <><Goals {...props} /><Nav active="goals" /></>
  if (page === 'saving') return <><Saving {...props} /><Nav active="goals" /></>
  if (page === 'pot' && (arg === 'new' || sub === 'edit')) return <PotForm {...props} id={arg === 'new' ? null : arg} key={arg} />
  if (page === 'pot') return <><Pot {...props} id={arg} key={arg} /><Nav active="goals" /></>
  return <><Month {...props} /><Nav active="month" /></>
}
