// Everything to change when you make this site your own is in this file.

// 1. The web app link of your sheet's script (Deploy > Manage deployments, it ends in /exec).
// The link alone opens nothing: the script answers only to the secret phrase, which is never kept in this code.
const SHEET_URL =
  'https://script.google.com/macros/s/AKfycbzJ86gL3UjvgVnykSqVMoJq4KwdPFF7h03qdjFzxbyW_a0BT2HTj-jO6wykKCgK8FYk/exec'

// 2. The people who use it. The connect screen offers these names, and entries show who added them.
export const people = [
  { name: 'Mhmd', tint: 'var(--sky)', tilt: -6 },
  { name: 'Rimo', tint: 'var(--pink)', tilt: 6 },
]

// 3. The script link of an Our places site, to count expenses as visits there. Set it to '' if you don't have one.
export const placesUrl =
  'https://script.google.com/macros/s/AKfycbxoV-mx4Bjx1cOsiO0e_FMQMUzYKouDZt6WvA8U08JMxCWcQGAL03c2a4UgHswvFY0MmQ/exec'

// Nothing to change below. `VITE_PREVIEW=1 npm run dev` keeps everything in the browser, for trying things out.
// (the env is missing when the tests run in plain Node)
const env = import.meta.env || {}
export const preview = env.VITE_PREVIEW === '1'
export const sheetUrl = env.VITE_SHEET_URL || SHEET_URL
