// `VITE_PREVIEW=1 npm run build` makes a build that keeps everything in the browser, for trying things out.
export const preview = import.meta.env.VITE_PREVIEW === '1'

// The web app link of the sheet's script (Deploy > Manage deployments, it ends in /exec).
// With it set here, a phone only needs a name and the secret phrase to connect.
// The link alone opens nothing: the script answers only to the phrase, which is never kept in this code.
export const sheetUrl =
  import.meta.env.VITE_SHEET_URL ||
  'https://script.google.com/macros/s/AKfycbzJ86gL3UjvgVnykSqVMoJq4KwdPFF7h03qdjFzxbyW_a0BT2HTj-jO6wykKCgK8FYk/exec'

// The people who use it. The connect screen offers these names, and entries show who added them.
export const people = [
  { name: 'Mhmd', tint: 'var(--sky)', tilt: -6 },
  { name: 'Rimo', tint: 'var(--pink)', tilt: 6 },
]
