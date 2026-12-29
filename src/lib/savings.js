// Things you're saving for: a wedding, a trip, a car.
//
// Each one, and each amount put in or taken out, is its own row in the sheet's Settings tab
// (pot:<id> and potmove:<id>, as JSON). That way two phones adding money at the same moment write
// two rows, and the script in the sheet didn't have to change. A deleted one is left as null.
// Putting money in isn't an expense: it's part of what the month already saved.

import { monthName, round2, sum, todayStr, ymOf } from './calc.js'

export const KINDS = [
  { key: 'wedding', name: 'Wedding', icon: 'rings', tint: 'var(--pink)', deep: '#E0527A', ink: '#5C2740' },
  { key: 'travel', name: 'Travel', icon: 'plane', tint: 'var(--sky)', deep: '#3B82F6', ink: '#1E3A5F' },
  { key: 'home', name: 'Home', icon: 'home', tint: 'var(--mint)', deep: '#2FA36B', ink: '#24503A' },
  { key: 'car', name: 'Car', icon: 'car', tint: 'var(--yel)', deep: '#B98900', ink: '#5A4A00' },
  { key: 'other', name: 'Something else', icon: 'star', tint: 'var(--lil)', deep: '#7A6CF0', ink: '#3D3A5C' },
]
export const kindOf = (pot) => KINDS.find((k) => k.key === pot.kind) || KINDS[KINDS.length - 1]

export const monthLabel = (ym) => `${monthName(ym)} ${ym.slice(0, 4)}`

const rowsOf = (settings, prefix) => Object.entries(settings)
  .filter(([key, v]) => key.startsWith(prefix) && v && typeof v === 'object')
  .map(([key, v]) => ({ ...v, id: key.slice(prefix.length) }))

// every pot with its moves (newest first) and what's in it
export function readPots(settings) {
  const moves = rowsOf(settings, 'potmove:')
  return rowsOf(settings, 'pot:')
    .map((p) => {
      const mine = moves.filter((m) => m.pot === p.id).sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts)
      return { ...p, moves: mine, saved: sum(mine, (m) => m.amount) }
    })
    .sort((a, b) => a.ts - b.ts)
}

// put in minus taken out during a month; money you already had when you set the pot up doesn't count
export const putIn = (pots, ym) => sum(pots.flatMap((p) => p.moves).filter((m) => !m.start && ymOf(m.date) === ym), (m) => m.amount)

const monthNumber = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7))

// What a pot needs each month to be full in time. This month counts as one of the months, and what
// went in this month doesn't lower the monthly figure, it lowers what this month still needs.
export function potPlan(pot, today = todayStr()) {
  const left = round2(Math.max(0, pot.target - pot.saved))
  const plan = { left, done: left === 0, late: false, monthly: 0, thisMonth: 0 }
  if (plan.done || !pot.by) return plan
  const ym = ymOf(today)
  const months = monthNumber(pot.by) - monthNumber(ym) + 1
  if (months < 1) return { ...plan, late: true }
  const already = putIn([pot], ym)
  const monthly = round2((left + already) / months)
  return { ...plan, monthly, thisMonth: round2(Math.min(left, Math.max(0, monthly - already))) }
}
