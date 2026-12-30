// Opens the built site in a real browser, the size of a phone. Uses the Chrome on this computer.
// The pages can only reach the site itself and the stand-ins passed in: everything else is blocked,
// so a test can never touch a real sheet.
import { chromium } from 'playwright-core'
import { preview } from 'vite'

export async function openSite(answers) {
  const server = await preview({ preview: { port: 4390 }, logLevel: 'error' })
  const site = server.resolvedUrls.local[0]
  const path = process.env.CHROME_PATH
  const browser = await chromium.launch(path ? { executablePath: path } : { channel: 'chrome' })
  const crashes = []

  return {
    site,
    // a phone with nothing saved on it yet
    async phone() {
      const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })
      await context.route('**/*', async (route) => {
        const url = route.request().url()
        if (url.startsWith(site)) return route.continue()
        const answer = Object.entries(answers).find(([start]) => url.startsWith(start))?.[1]
        if (!answer) return route.abort()
        await route.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: answer(route.request().postData()) })
      })
      const page = await context.newPage()
      page.setDefaultTimeout(8000)
      page.on('pageerror', (err) => crashes.push(`${page.url()}: ${err.message}`))
      return page
    },
    crashes,
    async close() {
      await browser.close()
      await server.close()
    },
  }
}

// keeps asking until it's true, for things that happen a moment after a tap
export async function until(what, check) {
  for (let i = 0; i < 80; i++) {
    if (await check()) return
    await new Promise((done) => setTimeout(done, 100))
  }
  throw new Error('waited too long: ' + what)
}

// runs named steps in order; if one fails, says which, with any crash the pages reported
export async function run(site, steps) {
  let at = ''
  try {
    for (const [name, step] of Object.entries(steps)) {
      at = name
      await step()
      if (site.crashes.length) throw new Error('a page crashed')
      console.log('ok  ' + name)
    }
  } catch (err) {
    console.error(`\nFAILED: ${at}\n${site.crashes.join('\n')}\n${err.stack}`)
    process.exitCode = 1
  } finally {
    await site.close()
  }
}
