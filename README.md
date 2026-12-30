# Money

A monthly budget for two people who share expenses. You log what you spend, set a goal for each category, and see how much is left this month. It works on any phone, even without signal, and both phones stay in sync.

![The home screen, the Saving for screen and the analytics screen, with made-up data](docs/screenshot.png)

It's free to run. There's no server and no subscription: your entries live in a Google Sheet that belongs to you.

**Want your own copy?** You don't need to know how to code. Follow [Set up your own](#set-up-your-own); it takes about 20 minutes on a computer.

The live site linked to this repo is our personal one, so it only opens with our phrase. To use the app you need your own copy.

## What you can do with it

- **Add an expense** with the + button: amount, category, place, who you were with, card or cash.
- **See the month at a glance:** what's left, what you can spend per day, and whether you're on pace to save.
- **Set a goal per category** and see which ones are over.
- **Review the month together**: what changed, which habits cost the most, cheaper swaps, and one or two cuts for next month.
- **Save for something**, like a wedding or a trip: set the amount and a month, put money in, and see how much it needs each month.
- **Repeat an entry every month**, for a subscription or a salary.
- **Look back** by month, category, place or person, as a list, a calendar or charts.
- **Change many entries at once** with the tick button on the Entries screen.
- **Bring in old data** from the Money Manager app's Excel export, and **export everything to Excel** as a backup.

## Set up your own

There are four steps: make the sheet, copy the project, connect the two, then open it on your phones.

### Step 1. Make the Google Sheet

1. Go to [sheets.new](https://sheets.new) to create an empty Google Sheet. Call it whatever you like.
2. In the sheet's menu, open **Extensions > Apps Script**. A code editor opens in a new tab.
3. Delete everything in the editor. Open [`google/Code.gs`](google/Code.gs) here on GitHub, press the copy button at the top right of the file, and paste it into the editor.
4. Near the top, find the line that starts with `const SECRET`. Replace `change-this-phrase` with your own phrase, keeping the quote marks. Use at least 6 characters. Longer is safer: four random words are easy to type and hard to guess, for example the style of `lamp river tiger bread` (pick your own, not these).
5. Press the save icon, then **Deploy > New deployment**. Press the gear next to "Select type" and choose **Web app**.
6. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then press **Deploy**.
7. Google asks for permission. Pick your account. You'll probably see "Google hasn't verified this app", because it's a private script that you just pasted in. Press **Advanced**, then **Go to (your project's name)**, then **Allow**.
8. Copy the **Web app URL**. It ends in `/exec`. You need it in step 3.

### Step 2. Copy the project

You need a free [GitHub account](https://github.com/signup).

1. At the top right of this page, press **Fork**, then **Create fork**. You now have your own copy, and everything from here on happens in that copy.
2. Open its **Actions** tab and press the green button to turn workflows on.
3. Open **Settings > Pages**. Under "Build and deployment", set **Source** to **GitHub Actions**.

### Step 3. Connect them

1. In your copy, open [`src/lib/config.js`](src/lib/config.js) and press the pencil icon to edit it.
2. Replace the link under `SHEET_URL` with your own Web app URL. Keep the quote marks.
3. Under `people`, change the two names to yours. You can add a line for a third person. The colours to choose from are `--sky`, `--pink`, `--yel`, `--mint` and `--lil`.
4. Set `placesUrl` to `''` (two quote marks with nothing between them), unless you also run your own [Our places](https://github.com/MoHammoudCa/our-places). In that case paste its script link there.
5. Press **Commit changes**. **Don't type your phrase in this file.** The file is public.
6. Open the **Actions** tab and wait for the green tick, usually a minute or two. Your site's address is then under **Settings > Pages**. It looks like `https://your-name.github.io/money/`.

### Step 4. Open it on each phone

1. Open the address, pick your name, type the phrase and press **Connect**. The script creates the tabs in your sheet by itself.
2. Add it to the home screen so it opens like an app. On iPhone, in Safari: **Share > Add to Home Screen**. On Android, in Chrome: **the three dots > Add to Home screen**. An iPhone may ask you to connect once more inside the home screen app.

## If something doesn't work

| What you see | What to do |
|---|---|
| "The sheet answered, but that isn't its secret phrase." | Check the spelling, capitals and spaces against `SECRET` in the script. If you changed the script after deploying it, deploy a new version. |
| "The script needs a phrase of your own" | `SECRET` is still the example, or shorter than 6 characters. Change it and deploy a new version. |
| "That link didn't answer." | The link in `config.js` must end in `/exec`, and "Who has access" must be **Anyone**. |
| A red cross in the Actions tab | Check that Settings > Pages > Source is **GitHub Actions**. Then open the failed run and press **Re-run jobs**. If you just edited `config.js`, look for a missing quote mark. |
| The site shows an old version | Close the app fully and open it again. GitHub can take up to 10 minutes. |

**Changing the script or the phrase later:** in the Apps Script editor use **Deploy > Manage deployments > the pencil > Version: New version > Deploy**. That keeps the same link. A "New deployment" gives you a different link, and the old one keeps working with the old phrase.

## Is my data safe?

- Your data is in your own Google Sheet. Nobody else has a copy, including me.
- The code on GitHub is public, and so is the script's link inside it. The link opens nothing without your phrase, so **the phrase is the lock**. Make it long, and don't reuse one from another account.
- Never write the phrase in the code, in a GitHub issue or in a screenshot. It belongs in two places: the script inside your Google Sheet, and the connect screen on your phone.
- Everyone who has the phrase can read and change everything. There are no separate accounts.
- Your phone remembers it. If you lose a phone, or think someone knows the phrase, change it in the script and deploy a new version (see below). Every phone then has to type the new one.
- Anything else you host on the same `your-name.github.io` address can read what this site saves in your browser, so only put sites you trust there.

## Good to know

You can work in the sheet directly:

- Change an amount, date, place or note, and the app picks it up the next time it opens.
- Add a row with a date, an amount and a category name. Leave Id empty.
- Delete a row, and it disappears from the app.
- Leave the Id and Category id columns alone on existing rows.
- The sheet's **File > Version history** is your undo.

Changes are sent right after you make them, or once there's signal again. The other phone shows them within about 10 seconds while the app is open. If both of you edit the same entry at the same moment, the later save wins.

**Linked to Our places.** If you run both sites, an expense at a place that's on Our places also counts as a visit there. If the phone isn't linked by itself, type the Our places passcode once in Settings > Our places. The visit's id is `m-` plus the expense's id, so editing or deleting the expense updates the visit.

**Saving for something.** Under Goals > Saving for. Putting money in isn't an expense, it's part of what the month saved. When you pay for something out of it, take the amount out there and log the expense as usual. These are kept as `pot:` and `potmove:` rows in the Settings tab; leave those rows alone.

Not built yet: the calendar shows expenses only, and a monthly item can't be edited (stop it and add it again).

## For developers

React and Vite, plain JavaScript, hosted on GitHub Pages. You need Node 22.

```
npm install
VITE_PREVIEW=1 npm run dev   # everything stays in the browser, no sheet needed
npm test                     # names that don't exist, import, month maths, offline queue, places link
npm run test:pages           # builds the site and uses it in Chrome, with a pretend sheet
npm run build
```

- `google/Code.gs` is the script in the sheet. `src/lib/backend-sheets.js` talks to it and keeps the offline queue.
- `src/lib/places.js` is the link to Our places.
- `VITE_SHEET_URL` overrides the link in `config.js` for one build.
- Every push to `main` runs both, then publishes the site (`.github/workflows/deploy.yml`). If a check fails, the last good version stays up.
- The built page has a Content-Security-Policy, set in `vite.config.js`. If you make the app load something from a new address, add it there or the browser will block it.
- Excel files are read with SheetJS 0.20.3, from the `@e965/xlsx` package. The `xlsx` package on npm stopped at 0.18.5, which has known security holes.
- If a personal export and an `expected.json` sit in `src/seed/` (git-ignored), `npm test` checks the import against them too.
