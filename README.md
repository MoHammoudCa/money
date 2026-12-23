# Money

A monthly budget for two people. You log what you spend, set a goal per category, and see where the month is going.

Built with React and Vite and hosted on GitHub Pages. There is no server to run: the data lives in a Google Sheet of your own, and a small script inside that sheet lets the app read and write it.

## Run it

```
npm install
VITE_PREVIEW=1 npm run dev
```

`VITE_PREVIEW=1` keeps everything in the browser, which is enough to try every screen. Without it the app asks for the link to your sheet.

## Set up the sheet

1. Create a new Google Sheet.
2. Extensions > Apps Script. Replace the sample code with `google/Code.gs` from this repo.
3. Change `SECRET` at the top to a phrase of your own.
4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. The first time, Google asks you to authorise your own script.
5. Copy the web app link (it ends in `/exec`).
6. Open the site on each phone, type a name, paste the link, type the phrase, and connect.

The script creates four tabs the first time the app connects: Entries, Categories, Goals and Settings.

"Anyone" only means the link can be reached without a Google login. Every request has to carry the secret phrase, and without it the script answers nothing. Keep the link and the phrase to yourselves. If either leaks, change the phrase in the script and deploy a new version.

If you edit the script later, use Deploy > Manage deployments > Edit > New version, so the link stays the same.

## How syncing works

- Each phone keeps a full copy and a list of changes not sent yet, so adding an expense works without signal.
- Changes are sent right after you make them, or as soon as there is signal again.
- The other phone's changes arrive when the app opens, when it comes back to the front, and within about 10 seconds while it's open.
- The sheet is the truth. Each entry is one row, so two phones adding at the same moment just add two rows. If both edit the very same entry at once, the later save wins.

## Working in the sheet directly

The Entries tab is yours to sort, filter, chart and pivot. You can also edit it:

- Change an amount, date, place or note and the app picks it up on its next full sync (opening the app, or Settings > Sync now).
- Add a row with a date, an amount and a category name. Leave Id empty; it gets one automatically.
- Delete a row and it disappears from the app.
- Leave the Id and Category id columns alone on existing rows.

The sheet's own File > Version history is the backup.

## Deploy the site

Push to `main`. The workflow in `.github/workflows/deploy.yml` builds the site and publishes it. Once, in the repo: Settings > Pages > Source > GitHub Actions.

## Bring in old data

Settings > Import from Money Manager takes the Excel export from the Money Manager app. Importing the same file twice adds nothing, so a newer export can go on top of an older one. Categories the app doesn't know yet are created from the export.

## Checks

`npm test` covers the import, the month maths and the offline queue. If a personal export and an `expected.json` sit in `src/seed/` (git-ignored), the import is also checked against those real figures.

## Linked to Our places

When the place you type on an expense is one of the places on the Our places site, the expense also counts as a visit there, so you don't log it twice. The add screen shows a "Count as a visit" switch for it, and a place that isn't there yet can be added from the same screen.

- Both sites live on the same github.io address, so a phone already signed in to Our places in the same browser is linked straight away. Otherwise Settings > Our places asks for its passcode once.
- The visit gets the id `m-` + the expense id. Editing the expense moves the visit; deleting the expense removes it.
- Editing an older expense never adds a visit, and a new expense skips the visit if one was already logged on the places site for that place and day.
- Nothing changes on the Our places side: the visits are written through its existing script.

## Also in the app

- **Every month:** on a new entry, tap "Repeat every month" and the same entry is added on that day each month (subscriptions, salary). Settings > Every month lists them, with Stop. They're kept in the Settings tab of the sheet; each made entry has the id `r-<item>-<month>`, so both phones catching up at once write one row, and an entry you delete isn't made again.
- **Calendar:** Entries > Calendar shows each day's spending, coloured against your daily budget. Tap a day to see its entries.
- **Change many at once:** the tick button on Entries lets you pick entries and set who you were with, cash or card, move them to another category, or delete them.
- **Rename a category:** Settings > Categories > Rename. Its entries are written again so the sheet shows the new name too.

Not built yet: the calendar doesn't show income, and a monthly item can't be edited (stop it and add it again).
