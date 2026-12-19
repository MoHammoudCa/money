// `VITE_PREVIEW=1 npm run build` makes a build that keeps everything in the browser, for trying things out.
export const preview = import.meta.env.VITE_PREVIEW === '1'

// The web app link of the sheet's script (Deploy > Manage deployments, it ends in /exec).
// With it set here, a phone only needs a name and the secret phrase to connect.
// The link alone opens nothing: the script answers only to the phrase, which is never kept in this code.
export const sheetUrl = import.meta.env.VITE_SHEET_URL || ''
