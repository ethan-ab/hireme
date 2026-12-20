import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { boardFromLink, discover, discoverBoards, marketPlan } from '../dist/market.js'
import { loadProfile } from '../dist/profile.js'
import { parseJobs, scan } from '../dist/scan.js'
import { render } from '../dist/cli.js'

const plan = marketPlan(['sales development', 'GTM engineer'], 3)
const posting = {
  title: 'Analyst', companyName: 'Acme', description: '<p>Build lead lists.</p>',
  expiryDate: Math.floor(Date.now()/1000) + 3600,
  applicationLink: 'https://himalayas.app/companies/acme/jobs/analyst?utm_source=api'
}
const result = (jobs, totalCount=jobs.length, limit=20) => JSON.stringify({jobs, totalCount, limit})
const directory = rows => JSON.stringify({data: {jobs: rows}})
const entry = (company,slug) => ({company, source_url: 'https://jobs.ashbyhq.com/' + slug + '/job-id'})

test('queries are unique, bounded, and never silently sent from a custom profile without terms', () => {
  assert.deepEqual(marketPlan(['  Web Scraping  ', 'web scraping'], 1).queries, ['web scraping'])
  assert.throws(()=>marketPlan([],2))
  assert.equal(marketPlan(['test'],20).pages,20)
  assert.throws(()=>marketPlan(['test'],21))
  assert.throws(()=>marketPlan(['a','b','c','d','e','f'],1))
  const cli = spawnSync(process.execPath,['bin/hireme.js','--profile','prototype/munch.json','--source','market'],{encoding:'utf8'})
  assert.equal(cli.status,1)
  assert.match(cli.stderr,/--query/)
})

test('remote search paginates, skips expired and invalid jobs, keeps the credited URL and deduplicates',async () => {
  const calls = []
  const {jobs, searches} = await discover(plan, async url => {
    calls.push(url)
    if (calls.length === 1) return result([posting,{...posting,expiryDate:1}],4,2)
    return result([{...posting,applicationLink:posting.applicationLink.split('?')[0]},
      {...posting,applicationLink:'https://example.com/'}])
  })
  assert.equal(calls.length,3)
  assert.match(calls[1],/sales%20development&page=2/)
  assert.equal(jobs.length,1)
  assert.equal(jobs[0].url,posting.applicationLink)
  assert.equal(searches[0].skipped,2)
  assert.equal(searches[1].count,0)
})

test('rate limit stops subsequent requests and retains earlier pages', async () => {
  let n=0
  const {jobs,searches} = await discover(plan, async () => {
    if (++n===1) return result([posting],2,1)
    throw Error('HTTP 429 from himalayas.app')
  })
  assert.equal(n,2)
  assert.equal(jobs.length,1)
  assert.match(searches[1].error,/Skipped/)
})

test('directory only accepts supported board links, balances queries and respects the cap',async () => {
  assert.equal(boardFromLink('Bad','https://jobs.ashbyhq.com.example.org/test/42'),undefined)
  assert.equal(boardFromLink('Bad','https://jobs.ashbyhq.com/../42'),undefined)
  assert.deepEqual(boardFromLink('Acme','https://job-boards.greenhouse.io/acme/jobs/123'),['Acme','greenhouse','acme'])
  const {boards} = await discoverBoards(plan, [['Existing','ashby','slug0']], async url =>
    directory(url.includes('GTM') ? [entry('Other','other')] :
      Array.from({length:30},(_,i)=>entry('Company ' + i,'slug' + i))))
  assert.equal(boards.length,20)
  assert.equal(boards[1][0],'Other')
  assert.ok(!boards.some(b=>b[2]==='slug0'))
})

test('cross-source grouping, evidence, coverage and stale discovered boards',async () => {
  const profile = await loadProfile('prospecting')
  const r = await scan(profile,[['Seed','ashby','seed']],10,async url=>{
    if (url.includes('yubhub')) return directory([entry('Acme','acme'),entry('Expired','expired')])
    if (url.includes('himalayas')) return result([posting])
    if (url.endsWith('expired')) throw Error('HTTP 404 from api.ashbyhq.com')
    if (url.endsWith('seed')) return result([])
    return result([{title:'GTM Engineer',descriptionPlain:'Build lead lists with Clay.', jobUrl:'https://example.org/a'}])
  },plan)
  assert.equal(r.matchedCompanies,1)
  assert.equal(r.postings,2)
  assert.equal(r.shortlist[0].otherRoles[0].source,'Himalayas')
  assert.equal(r.shortlist[0].evidence,'Build lead lists with Clay.')
  assert.deepEqual(r.market.additionalCompanies,['Acme'])
  assert.match(render(r),/Data by YubHub/)
  assert.match(render(r),/Skipped outdated directory links: Expired/)
})

test('source failures stay visible without losing board results',async () => {
  const r = await scan(await loadProfile('prospecting'),[['Seed','ashby','seed']],10,async url=>{
    if (url.endsWith('seed')) return result([{title:'Sales',descriptionPlain:'Build lead lists.',jobUrl:'https://example.org/b'}])
    return '{}'
  },plan)
  assert.equal(r.shortlist[0].company,'Seed')
  assert.match(render(r),/Unexpected Himalayas/)
  assert.match(render(r),/Unexpected YubHub/)
})

test('legacy Greenhouse links use official HTTPS permalinks', () => {
  const raw = result([{id:42,title:'Job',content:'<p>Build lead lists</p>',absolute_url:'http://example.org/job'}])
  assert.equal(parseJobs(raw,['Example','greenhouse','example'])[0].url,'https://job-boards.greenhouse.io/example/jobs/42')
})
