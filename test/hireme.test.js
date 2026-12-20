import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { loadProfile, readJson, recipes, suggest, validateProfile } from '../dist/profile.js'
import { publicUrl } from '../dist/network.js'
import { boardsFrom, matcher, parseJobs, scan } from '../dist/scan.js'
import { render } from '../dist/cli.js'

const profiles = await Promise.all(recipes.map(loadProfile))
const [munch, web, translation] = ['prospecting','extraction','localization'].map(name=>profiles[recipes.indexOf(name)])
const job = (text, id=1) => ({title: 'Analyst', text, url: 'https://example.org/' + id})
const posting = (descriptionPlain, id) => ({title: 'Analyst', descriptionPlain, jobUrl: job('',id).url})
const boards = boardsFrom([['First','ashby','first'], ['Second','greenhouse','second']])

test('website signals ignore scripts, ties and unknown products', () => {
  const page = '<title>Munch · Home</title><meta name="description" content="Find buyers"><script>translation api</script>'
  const result = suggest(page, 'use-munch.com', profiles)
  assert.equal(result.product,'Munch')
  assert.equal(profiles[result.choice.index],munch)
  assert.equal(suggest('Translation API or web scraping', 'example.org', profiles).choice,undefined)
  assert.equal(suggest('A faster way to work', 'example.org', profiles).choice,undefined)
  assert.equal(profiles[suggest('<h1>Web scraping API</h1>', 'example.org', profiles).choice.index],web)
  assert.equal(profiles[suggest('<h1>Translation API</h1>', 'example.org', profiles).choice.index],translation)
})

test('all eight historical excerpts retain their original bucket and evidence', async () => {
  const sample = await readJson('prototype/sample.json')
  for (const bucket of ['shortlist', 'review']) {
    for (const row of sample[bucket]) {
      const match = matcher(munch)(job(row.evidence))
      assert.equal(match.evidence, row.evidence)
      assert.equal(Boolean(match.reason), bucket === 'review')
    }
  }
})

test('task match preserves punctuation, prioritizes context and flags qualifications', () => {
  const match = matcher(munch)
  const hit = match(job('Prospecting tools. Build lead lists. Source decision-makers for CFO campaigns.'))
  assert.match(hit.sample, /CFO/)
  assert.equal(hit.evidence,'Source decision-makers for CFO campaigns.')
  assert.ok(match(job('Not responsible for sourcing contacts and accounts.')).reason)
  assert.ok(match(job('Prior experience with prospecting tools.')).reason)
  assert.equal(match(job('Rebuild lead lists.')),undefined)
  assert.equal(match({...job('Manage inbound requests.'), title:'GTM Engineer'}),undefined)
})

test('second and third profiles separate literal tasks from ambiguous language', () => {
  assert.ok(matcher(translation)(job('Localize global campaigns for Korean audiences.')).sample)
  assert.equal(matcher(translation)(job('Translate our capacity roadmap into equipment demand.')), undefined)
  assert.ok(matcher(web)(job('Own the crawling systems that source data.')).sample)
  assert.equal(matcher(web)(job('Write SQL for data extraction.')), undefined)
})

test('escaped Greenhouse markup retains text and bullet boundaries', () => {
  const raw = JSON.stringify({jobs:[{title:'BDR',absolute_url:job('').url,
    content:'&lt;li&gt;Build&lt;/li&gt;&lt;li&gt;lead lists&lt;/li&gt;&lt;p&gt;Sales &amp;amp; marketing&lt;/p&gt;'}]})
  const [parsed] = parseJobs(raw)
  assert.match(parsed.text,/Sales & marketing/)
  assert.equal(matcher(munch)(parsed),undefined)
})

test('group by employer, deduplicate links, skip unlisted roles, rank before limiting',async () => {
  const data = [
    posting('Build lead lists.',1), posting('Build lead lists.',1),
    posting('Research target accounts.',2), {...posting('Build lead lists.',3),isListed:false}
  ]
  const load = async url => JSON.stringify({jobs:url.includes('ashby') ? data : [posting('Build lead lists with Clay.',4)]})
  const all = await scan(munch,boards,5,load)
  assert.equal(all.postings,3)
  assert.equal(all.shortlist[1].otherRoles.length,1)
  assert.equal(all.review.length,0)
  const limited = await scan(munch,boards,1,load)
  assert.equal(limited.matchedCompanies,2)
  assert.deepEqual(limited.shortlist.map(r=>r.company),['Second'])
})

test('unavailable feeds are distinct from an empty search', async () => {
  const partial = await scan(munch,boards,5,async url => url.includes('ashby') ? '{"jobs":[]}' : '{}')
  assert.match(render(partial),/Incomplete coverage: Second/)
  assert.equal(partial.postings,0)
  const failed = await scan(munch,boards,5,async()=>{throw Error('offline')})
  assert.match(render(failed),/No boards available/)
})

test('invalid inputs fail before network requests', async () => {
  for (const url of ['http://example.org','https://127.0.0.1','https://localhost','https://user@example.org']) {
    assert.throws(()=>publicUrl(url))
  }
  assert.throws(()=>boardsFrom([['a','ashby','../foo']]))
  assert.throws(()=>boardsFrom([...boards,...boards]))
  assert.throws(()=>validateProfile({...munch,direct:['']}))
  assert.ok(await loadProfile('prototype/munch.json'))
  const cli = spawnSync(process.execPath,['bin/hireme.js','--profile','prospecting','--limit','0'],{encoding:'utf8'})
  assert.equal(cli.status,1)
  assert.match(cli.stderr,/positive integer/)
})
