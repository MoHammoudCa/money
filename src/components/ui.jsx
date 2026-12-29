import { money, shortDay } from '../lib/calc.js'
import { go } from '../lib/route.js'

const PATHS = {
  home: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  plus: <path d="M12 5v14M5 12h14" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  sliders: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  back: <path d="M15 6l-6 6 6 6" />,
  right: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  coffee: <path d="M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8zM16 9h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2" />,
  food: <path d="M7 3v18M5 3v4a2 2 0 0 0 4 0V3M16 21V3c-2.5 2-2.5 7 0 9" />,
  car: <path d="M5 16l1.5-5h11L19 16M4 16h16v3H4zM7 19v1.5M17 19v1.5" />,
  film: <><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M8 5v14M16 5v14M4 10h4M4 14h4M16 10h4M16 14h4" /></>,
  repeat: <path d="M4 10a5 5 0 0 1 5-5h9M15 2l3 3-3 3M20 14a5 5 0 0 1-5 5H6M9 22l-3-3 3-3" />,
  gift: <><rect x="4" y="10" width="16" height="10" rx="1" /><path d="M12 10v10M3 10h18M12 10c-2-4-6-3-4 0M12 10c2-4 6-3 4 0" /></>,
  ball: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  drop: <path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" />,
  dollar: <path d="M12 3v18M16 7.5c0-1.7-1.8-2.5-4-2.5s-4 1-4 3 2 2.7 4 3 4 1 4 3-1.8 3-4 3-4-.8-4-2.5" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  down: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  up: <path d="M12 16V5M7 9l5-5 5 5M5 20h14" />,
  dot: <circle cx="12" cy="12" r="3" />,
  chev: <path d="M6 9l6 6 6-6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cal: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  rings: <><circle cx="9" cy="15" r="5.5" /><circle cx="15.5" cy="15" r="5.5" /><path d="M7 5h4l1 1.8L9 9.5 6 6.8z" /></>,
  plane: <path d="M21 3L3 10.5l6.5 3L12.5 20 21 3zM9.5 13.5L21 3" />,
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
}

export function Icon({ name, size = 22, stroke = 2 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name] || PATHS.dot}
    </svg>
  )
}

export function Badge({ icon, text, colour, size = 36 }) {
  return (
    <span className="badge" aria-hidden="true" style={{ width: size, height: size, borderRadius: size / 3, background: colour }}>
      {text ?? <Icon name={icon} size={18} />}
    </span>
  )
}

export const Dot = ({ colour }) => <i className="dot" aria-hidden="true" style={{ background: colour }} />

export function Head({ title, left, right, children }) {
  return (
    <div className="head">
      <div>{left}{children || <h1>{title}</h1>}</div>
      {right && <div>{right}</div>}
    </div>
  )
}

export const BackButton = ({ to = '#/' }) => <a className="ib" href={to} aria-label="Back"><Icon name="back" size={20} /></a>

export function Bar({ value, max, colour = '#15171C', track, style }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return <div className="bar" style={{ background: track, ...style }}><div style={{ width: pct + '%', background: colour }} /></div>
}

// Month columns with a dashed goal line. Over-goal months turn red, the month in progress is lighter.
export function Columns({ values, labels, goal, height = 90, base, light, lightLast, label }) {
  const max = Math.max(...values, goal || 0, 1)
  return (
    <div role="img" aria-label={label}>
      <div className="chart" style={{ height }}>
        {values.map((v, i) => (
          <div key={i} className="col" style={{
            height: Math.round((v / max) * height),
            background: goal && v > goal ? 'var(--red)' : lightLast && i === values.length - 1 ? light : base,
          }} />
        ))}
        {goal > 0 && <div className="goal" aria-hidden="true" style={{ bottom: Math.round((goal / max) * height) }} />}
      </div>
      <div className="xlabels mu" aria-hidden="true">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
    </div>
  )
}

export function Segments({ parts, label }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1
  return (
    <div className="seg" role="img" aria-label={label}>
      {parts.filter((p) => p.value > 0).map((p) => <div key={p.key} style={{ width: (p.value / total) * 100 + '%', background: p.colour }} />)}
    </div>
  )
}

// the two halves of the Goals screen
export function GoalTabs({ on }) {
  const tab = (key, path, label) => <button type="button" className={on === key ? 'on' : ''} aria-pressed={on === key} onClick={() => go(path)}>{label}</button>
  return <div className="segctl">{tab('month', '/goals', 'Monthly spending')}{tab('saving', '/saving', 'Saving for')}</div>
}

export function Nav({ active }) {
  const item = (key, href, label, icon) => (
    <a href={href} aria-label={label} className={key === active ? 'on' : ''} aria-current={key === active ? 'page' : undefined}><Icon name={icon} /></a>
  )
  return (
    <nav className="nav" aria-label="Main">
      {item('month', '#/', 'Month', 'home')}
      {item('entries', '#/entries', 'Entries', 'list')}
      {/* focusing a stand-in field during the tap lets iPhones open the keyboard for the amount */}
      <a className="plus" href="#/add" aria-label="Add an entry" onClick={() => document.getElementById('kbd-proxy')?.focus()}><Icon name="plus" size={24} stroke={2.5} /></a>
      {item('analytics', '#/analytics', 'Analytics', 'chart')}
      {item('goals', '#/goals', 'Goals', 'target')}
    </nav>
  )
}

// One entry in a list. Shows the place if there is one, otherwise the category.
export function TxRow({ tx, ix, labels, showDate, selecting, selected, onToggle }) {
  const cat = ix.byId[tx.categoryId]
  const group = ix.groupOf(tx.categoryId)
  const title = tx.place || cat?.name || 'Entry'
  const meta = [
    tx.place ? cat?.name : null,
    tx.with ? labels[tx.with] || tx.with : null,
    !tx.place && tx.note && tx.note !== title ? tx.note : null,
    showDate ? shortDay(tx.date) : tx.account,
  ].filter(Boolean).join(' · ')
  const badge = selecting
    ? <span className={'tick' + (selected ? ' on' : '')} aria-hidden="true">{selected && <Icon name="check" size={18} stroke={3} />}</span>
    : <Badge icon={cat?.icon || group?.icon} colour={group?.tint || '#E4E7EC'} />
  const Tag = selecting ? 'button' : 'a'
  const props = selecting ? { type: 'button', onClick: onToggle, 'aria-pressed': selected } : { href: `#/edit/${tx.id}` }
  return (
    <Tag className="it" {...props}>
      <span className="lead">
        {badge}
        <span className="txt">{title}<span className="mu">{meta}</span></span>
      </span>
      <span className={'amt' + (tx.type === 'income' ? ' up' : '')}>{tx.type === 'income' ? '+' : ''}{money(tx.amount)}</span>
    </Tag>
  )
}
