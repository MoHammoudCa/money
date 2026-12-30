// Uses the built site the way a phone does: connect, add, edit, delete, save for something, open every page.
// The sheet's real script answers, on a sheet that only exists in memory.
import assert from 'node:assert/strict'
import { shiftMonth, todayStr, ymOf } from '../src/lib/calc.js'
import { people, placesUrl, sheetUrl } from '../src/lib/config.js'
import { openSite, run, until } from './browser.mjs'
import { fakeSheet } from './fake-sheet.mjs'

const phrase = 'only for the tests'
const sheet = fakeSheet('../google/Code.gs', 'change-this-phrase', phrase)
const entries = () => sheet.rows('Entries')

// a small stand-in for the Our places script
const visits = []
const places = (text) => {
  for (const op of JSON.parse(text).ops || []) if (op.sheet === 'visits' && op.type === 'put') visits.push(op.row)
  return JSON.stringify({ places: [{ id: 'p1', name: 'Test Cafe', category: 'Coffee', status: 'visited' }], visits, config: [] })
}

const answers = { [sheetUrl]: sheet.ask }
if (placesUrl) answers[placesUrl] = places
const site = await openSite(answers)
const one = await site.phone()
const two = await site.phone()

const connect = async (page, name, typed) => {
  await page.goto(site.site)
  await page.getByText('Who are you?').tap()
  await page.getByRole('option', { name }).tap()
  await page.locator('input[type=password]').fill(typed)
  await page.getByRole('button', { name: 'Connect' }).tap()
}
const add = async (page, { type = 'expense', amount, category, place }) => {
  await page.getByRole('link', { name: 'Add an entry' }).tap()
  if (type === 'income') await page.getByRole('button', { name: 'Income', exact: true }).tap()
  await page.getByLabel('Amount').fill(amount)
  await page.getByRole('button', { name: category, exact: true }).tap()
  if (place) await page.getByLabel('Place', { exact: true }).fill(place)
  await page.getByRole('button', { name: 'Save ' + type }).tap()
}

await run(site, {
  'a wrong phrase is refused': async () => {
    await connect(one, people[0].name, 'not the phrase')
    await one.getByText("isn't its secret phrase").waitFor()
  },
  'the right phrase connects': async () => {
    await one.locator('input[type=password]').fill(phrase)
    await one.getByRole('button', { name: 'Connect' }).tap()
    await one.getByRole('link', { name: 'Add an entry' }).waitFor()
  },
  'add an expense': async () => {
    await add(one, { amount: '12.50', category: 'Coffee', place: 'Test Cafe' })
    await until('the expense is in the sheet', () => entries().length === 1)
    const [row] = entries()
    assert.deepEqual([row.Type, row.Amount, row.Category, row.Place, row['Added by']], ['expense', 12.5, 'Coffee', 'Test Cafe', people[0].name])
  },
  'add an income': async () => {
    await add(one, { type: 'income', amount: '900', category: 'Salary' })
    await until('the income is in the sheet', () => entries().some((r) => r.Type === 'income' && r.Amount === 900))
  },
  'edit an expense': async () => {
    await one.goto(site.site + '#/edit/' + entries()[0].Id)
    await one.getByLabel('Amount').fill('15')
    await one.getByRole('button', { name: 'Save changes' }).tap()
    await until('the new amount is in the sheet', () => entries()[0].Amount === 15)
  },
  'the other phone sees it': async () => {
    await connect(two, people.at(-1).name, phrase)
    await two.goto(site.site + '#/entries')
    await two.getByText('Test Cafe').waitFor()
  },
  'every page opens, on a phone with entries': async () => {
    for (const [path, text] of [
      ['/', 'Latest'], ['/entries', 'Entries'], ['/analytics', 'Where it went'], ['/goals', 'By category'], ['/saving', 'What are you saving for?'],
      ['/pot/new', 'How much it needs'], ['/settings', 'Set up'], ['/cat/food.coffee', 'Month by month'], ['/add', 'New entry'],
    ]) {
      await two.goto(site.site + '#' + path)
      await two.getByText(text).first().waitFor()
    }
  },
  'save for something, put money in and take it out': async () => {
    await one.goto(site.site + '#/pot/new?kind=travel')
    await one.getByLabel('How much it needs').fill('1000')
    await one.getByRole('button', { name: 'Start saving' }).tap()
    await one.getByLabel('Amount').fill('300')
    await one.locator('form').getByRole('button', { name: 'Put in' }).last().tap()
    await one.getByText('$300.00').waitFor()
    await one.getByRole('button', { name: 'Take out' }).tap()
    await one.getByLabel('Amount').fill('50')
    await one.locator('form').getByRole('button', { name: 'Take out' }).last().tap()
    await one.getByText('$250.00').waitFor()
    await until('both amounts are in the sheet', () => sheet.rows('Settings').filter((r) => r.Key.startsWith('potmove:')).length === 2)
  },
  ...(placesUrl && {
    'an expense at one of our places counts as a visit there': async () => {
      await one.evaluate(() => localStorage.setItem('money.places.key', 'test'))
      await one.goto(site.site + '#/')
      await one.reload()
      await one.getByRole('link', { name: 'Add an entry' }).tap()
      await one.getByLabel('Amount').fill('7')
      await one.getByRole('button', { name: 'Coffee', exact: true }).tap()
      await one.getByLabel('Place', { exact: true }).fill('test cafe')
      await one.getByRole('button', { name: /Count as a visit to Test Cafe/ }).waitFor()
      await one.getByRole('button', { name: 'Save expense' }).tap()
      await until('the visit was sent', () => visits.some((v) => v.placeId === 'p1'))
    },
  }),
  'review the month and plan a cut': async () => {
    const month = ymOf(todayStr())
    const next = shiftMonth(month, 1)
    // four dinners make it a habit, and 40 is the goal already there
    for (let i = 0; i < 4; i++) await add(one, { amount: '20', category: 'Dinner' })
    await until('the dinners are in the sheet', () => entries().filter((r) => r.Category === 'Dinner').length === 4)
    const settings = () => Object.fromEntries(sheet.rows('Settings').map((r) => [r.Key, r.Value]))
    const goal = () => sheet.rows('Goals').find((r) => r.Month === next && r.Category === 'Dinner')?.Goal
    await one.goto(site.site + '#/goals')
    await one.getByLabel('Dinner goal').fill('40')
    await one.getByLabel('Dinner goal').blur()
    await one.goto(site.site + '#/analytics')
    await one.getByRole('link', { name: /^Review/ }).tap()
    await one.getByRole('button', { name: /^Yes, / }).first().tap()
    await until('the answer is in the sheet', () => Object.keys(settings()).some((k) => k.startsWith('worth:')))
    await one.getByRole('button', { name: /^Cut Dinner/ }).tap()
    await until("the cut is next month's goal, and no higher than the old one", () => goal() === 40)
    await one.getByLabel('Most to spend on Dinner').fill('35')
    await one.getByLabel('Most to spend on Dinner').blur()
    await until('the new limit is in the sheet', () => goal() === 35)
    await one.getByRole('button', { name: 'Drop Dinner' }).tap()
    await until('dropping it brings the old goal back', () => goal() === 40)
  },
  'delete an expense': async () => {
    const id = entries()[0].Id
    await one.goto(site.site + '#/edit/' + id)
    await one.getByRole('button', { name: 'Delete entry' }).tap()
    await one.getByRole('button', { name: 'Tap again to delete' }).tap()
    await until('it is gone from the sheet', () => !entries().some((r) => r.Id === id))
  },
  'an expense added without signal is sent later': async () => {
    const sent = () => entries().some((r) => r.Category === 'Lunch')
    await two.goto(site.site + '#/')
    await two.context().setOffline(true)
    await add(two, { amount: '4', category: 'Lunch' })
    await two.getByText('Lunch').first().waitFor()
    assert.equal(sent(), false)
    await two.context().setOffline(false)
    await until('it reached the sheet', sent)
  },
})
