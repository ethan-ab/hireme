import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { download } from './network.js'
import { clean, jobText } from './text.js'
import type { Board } from './scan.js'

type Search = { query: string, pages: number, count: number, more: boolean, skipped: number, error?: string }
type Listing = { company: string, title: string, url: string, text: string, expiresAt: string }
export type Market = { queries: string[], pages: number }

export function marketPlan(terms: string[], pages: number): Market {
  const unique = new Map<string,string>()
  for (const term of terms) {
    const query = clean(term)
    if (!query || query.length > 100) throw Error('Use 1–100 characters per search term.')
    unique.set(query.toLowerCase(), query)
  }
  if (!unique.size || unique.size > 5) throw Error('Provide 1–5 role keywords with --query or profile queries.')
  if (!Number.isInteger(pages) || pages < 1 || pages > 20) throw Error('--pages must be between 1 and 20.')
  return { queries: [...unique.values()], pages }
}

function pageData(raw: string) {
  const page = JSON.parse(raw)
  if (!Array.isArray(page?.jobs) || !Number.isSafeInteger(page.totalCount) ||
      page.totalCount < 0 || !Number.isInteger(page.limit) || page.limit < 1) {
    throw Error('Unexpected Himalayas response')
  }
  return page
}

// Cache successful responses for one hour. Recheck expiry on every read.
function cachedLoader(validate: (raw: string) => unknown, delay: number) {
  let nextRequest = 0
  return async (url: string) => {
    const dir = '.hireme/cache'
    const file = dir + '/' + createHash('sha256').update(url).digest('hex') + '.json'
    try {
      const entry = JSON.parse(await readFile(file, 'utf8'))
      if (Date.now() - entry.savedAt < 3600000 && entry.savedAt <= Date.now()) {
        validate(entry.raw)
        return entry.raw as string
      }
    } catch { /* Missing or unusable cache. */ }
    if (Date.now() < nextRequest) await sleep(nextRequest - Date.now())
    nextRequest = Date.now() + delay
    const raw = await download(url)
    validate(raw)
    try {
      await mkdir(dir, {recursive: true, mode: 0o700})
      const temp = file + '.' + randomUUID()
      await writeFile(temp, JSON.stringify({savedAt: Date.now(), raw}), {flag: 'wx', mode: 0o600})
      await rename(temp, file)
    } catch { /* A read-only working directory should still support discovery. */ }
    return raw
  }
}

function parseListing(row: Record<string, unknown>): Listing | undefined {
  if (!row || typeof row.companyName !== 'string' || !clean(row.companyName) ||
      typeof row.title !== 'string' || !clean(row.title) ||
      typeof row.description !== 'string' || typeof row.applicationLink !== 'string' ||
      typeof row.expiryDate !== 'number' || row.expiryDate * 1000 <= Date.now() ||
      !/^https:\/\/himalayas\.app\/[^\s\\]+$/.test(row.applicationLink)) return
  const text = jobText(row.description)
  if (!text.trim() || !Number.isFinite(new Date(row.expiryDate * 1000).getTime())) return
  return {company: clean(row.companyName), title: clean(row.title), url: row.applicationLink,
    text, expiresAt: new Date(row.expiryDate * 1000).toISOString()}
}

export async function discover(plan: Market, load = cachedLoader(pageData, 1050)) {
  const searches: Search[] = []
  const jobs = new Map<string, Listing>()
  let stopped = false
  for (const query of plan.queries) {
    const search: Search = { query, pages: 0, count: 0, more: false, skipped: 0 }
    searches.push(search)
    if (stopped) {
      search.error = 'Skipped after provider rate limit'
      continue
    }
    try {
      for (let n = 1; n <= plan.pages; n++) {
        const url = 'https://himalayas.app/jobs/api/search?q=' + encodeURIComponent(query) + '&page=' + n
        const data = pageData(await load(url))
        search.pages++
        for (const row of data.jobs) {
          const job = parseListing(row)
          if (!job) { search.skipped++; continue }
          const id = job.url.split(/[?#]/)[0]
          if (jobs.has(id)) continue
          jobs.set(id, job)
          search.count++
        }
        search.more = data.jobs.length >= data.limit && n * data.limit < data.totalCount
        if (!search.more) break
      }
    } catch (e) {
      search.error = clean((e as Error).message).slice(0, 140)
      stopped = search.error.includes('HTTP 429')
    }
  }
  return { searches, jobs: [...jobs.values()] }
}

function directoryPage(raw: string) {
  const jobs = JSON.parse(raw)?.data?.jobs
  if (!Array.isArray(jobs)) throw Error('Unexpected YubHub response')
  return jobs
}

// Only extract board IDs. Never fetch arbitrary URLs from search results.
export function boardFromLink(company: unknown, link: unknown): Board | undefined {
  if (typeof company !== 'string' || !clean(company) || typeof link !== 'string') return
  const ashby = link.match(/^https:\/\/jobs\.ashbyhq\.com\/([\w-]+)\/[\w-]+(?:[/?#]|$)/i)
  if (ashby) return [clean(company), 'ashby', ashby[1]]
  const greenhouse = link.match(/^https:\/\/(?:job-)?boards\.greenhouse\.io\/([\w-]+)\/jobs\/\d+(?:[/?#]|$)/i)
  if (greenhouse) return [clean(company), 'greenhouse', greenhouse[1]]
}

export async function discoverBoards(plan: Market, configured: Board[], load = cachedLoader(directoryPage, 2100)) {
  const searches: { query: string, results: number, error?: string }[] = []
  const groups: Board[][] = []
  for (const query of plan.queries) {
    try {
      const rows = directoryPage(await load('https://api.yubhub.co/search?q=' + encodeURIComponent(query)))
      searches.push({query, results: rows.length})
      const matches: Board[] = []
      for (const row of rows) {
        const board = boardFromLink(row?.company, row?.source_url)
        if (board) matches.push(board)
      }
      groups.push(matches)
    } catch (error) {
      searches.push({query, results: 0, error: clean((error as Error).message).slice(0, 140)})
      if (searches.at(-1)?.error?.includes('HTTP 429')) break
    }
  }
  // Round-robin across terms so a popular first query cannot consume the budget.
  const key = ([,provider,slug]: Board) => provider + '/' + slug.toLowerCase()
  const seen = new Set(configured.map(key))
  const boards: Board[] = []
  while (boards.length < 20 && groups.some(g => g.length)) {
    for (const group of groups) {
      while (group.length && seen.has(key(group[0]))) group.shift()
      const board = group.shift()
      if (!board) continue
      boards.push(board)
      seen.add(key(board))
      if (boards.length === 20) break
    }
  }
  return {boards, searches}
}
