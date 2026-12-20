import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
import { changes } from '../dist/watch.js'
import { demo } from '../dist/demo.js'
import { loadProfile, recipes, suggest } from '../dist/profile.js'
import { marketPlan } from '../dist/market.js'
import { matcher } from '../dist/scan.js'
import { commercial } from '../dist/commercial.js'

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(),'hireme-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}

function run(cwd,...args) {
  return spawnSync(process.execPath,[resolve('bin/hireme.js'),...args],{cwd,encoding:'utf8',timeout:10000})
}

test('demo uses the matcher and labels fictional results in JSON and CSV',t=>{
  const dir = workspace(t)
  const cmd = run(dir,'demo','--json','--csv','examples.csv')
  assert.equal(cmd.status,0,cmd.stderr)
  const r = JSON.parse(cmd.stdout)
  assert.equal(r.fictional,true)
  assert.equal(r.partial,false)
  assert.deepEqual(r.shortlist.map(h=>h.commercial.category),['seeking','existing','internal'])
  assert.deepEqual(r.competitors.map(h=>h.company),['Iris Creative'])
  assert.match(readFileSync(join(dir,'examples.csv'),'utf8'),/"yes"/)
  const filtered = JSON.parse(run(dir,'demo','--signal','existing','--signal','internal','--limit','1','--json').stdout)
  assert.equal(filtered.matchedCompanies,2)
  assert.equal(filtered.shortlist.length,1)
  assert.equal(filtered.shortlist[0].commercial.category,'existing')
  assert.equal(run(dir,'demo','--signal','all').status,1)
  assert.equal(run(dir,'--profile','support','--signal','seeking').status,1)
})

test('the text demo separates an active request from existing help and shows the right sample',t=>{
  const dir = workspace(t)
  const all = run(dir,'demo').stdout
  for (const name of ['Pine & Loom','Cedar Bikes','Finch Maps','Iris Creative']) assert.ok(all.includes(name))
  const show = run(dir,'demo','--signal','seeking')
  assert.equal(show.status,0,show.stderr)
  const result = JSON.parse(run(dir,'demo','--signal','seeking','--json').stdout)
  const [hit] = result.shortlist
  for (const detail of [hit.company,hit.title,hit.commercial.evidence,hit.sample,hit.question]) {
    assert.ok(show.stdout.includes(detail),detail)
  }
  assert.match(hit.sample,/migration/)
  assert.doesNotMatch(show.stdout,/Cedar Bikes|Finch Maps|Iris Creative|\x1b/)
  const empty = run(dir,'demo','--signal','unclear')
  assert.match(empty.stdout,/No fictional listings/)
})

test('watch keeps history between invocations, queues undisplayed matches and isolates searches',t=>{
  const dir = workspace(t)
  const check = (...args)=>JSON.parse(run(dir,'watch','demo','--once','--json',...args).stdout)
  const first = check('--limit','1')
  assert.equal(first.watch.changes,3)
  assert.equal(first.shortlist[0].change,'new')
  assert.equal(check().shortlist.length,2)
  assert.equal(check().shortlist.length,0)
  assert.equal(check('--signal','seeking').shortlist.length,1)
  assert.equal(run(dir,'watch','demo','--interval','1').status,1)
  assert.equal(run(dir,'watch','demo','--once','--interval','60').status,1)
})

test('a failed export cannot consume pending notifications',t=>{
  const dir = workspace(t)
  writeFileSync(join(dir,'exists.csv'),'user data')
  assert.equal(run(dir,'watch','demo','--once','--csv','exists.csv').status,1)
  assert.equal(readFileSync(join(dir,'exists.csv'),'utf8'),'user data')
  assert.equal(JSON.parse(run(dir,'watch','demo','--once','--json').stdout).watch.changes,3)
})

test('watch survives gaps, catches changed evidence and does not store raw postings',async t=>{
  const dir = workspace(t)
  const [a] = (await demo()).shortlist
  const compare = hits=>changes('test',hits,10,dir)
  await (await compare([a])).save()
  await (await compare([])).save()
  assert.equal((await compare([a])).total,0)
  const changed = await compare([{...a,evidence:'New scope'}])
  assert.equal(changed.shortlist[0].change,'changed')
  await changed.save()
  assert.equal((await compare([{...a,evidence:'New scope'}])).total,0)
  const history=readFileSync(join(dir,readdirSync(dir)[0]),'utf8')
  assert.doesNotMatch(history,/Pine|New scope|https/)
})

test('project skills install locally and refuse to overwrite edits',t=>{
  const dir = workspace(t)
  for (const [agent,parent] of [['codex','.agents'],['claude','.claude']]) {
    const file = join(dir,parent,'skills/hireme/SKILL.md')
    assert.equal(run(dir,'skill',agent).status,0)
    assert.equal(readFileSync(file,'utf8').trim(),run(dir,'skill').stdout.trim())
    writeFileSync(file,'local changes')
    assert.equal(run(dir,'skill',agent).status,1)
    assert.equal(readFileSync(file,'utf8'),'local changes')
  }
})

test('all community profiles are discoverable, valid and can match their own direct duties',async t=>{
  const files = readdirSync('profiles').filter(p=>p.endsWith('.json')).sort()
  assert.deepEqual(files,recipes.map(name=>name+'.json').sort())
  const index = JSON.parse(run(workspace(t),'profiles','--json').stdout)
  assert.deepEqual(index.map(p=>p.name),recipes)
  for (const name of recipes) {
    const profile = await loadProfile(name)
    marketPlan(profile.queries,1)
    assert.ok(profile.signals.length,name)
    const match = matcher(profile)
    assert.ok(profile.direct.some(text=>match({text,title:'Team',url:'https://example.org'})?.priority),name)
  }
})

test('headline identifies a video seller, prior skills stay in review and client work is excluded',async()=>{
  const profiles = await Promise.all(recipes.map(loadProfile))
  const result = suggest('<title>Studio</title><h1>Video editing services</h1><p>Our paid social work</p>','studio.example',profiles)
  assert.equal(recipes[result.choice.index],'video-editing')
  const match = text=>matcher(profiles[result.choice.index])({title:'Editor',url:'https://example.org',text})
  assert.ok(match('Edit raw footage into short campaign clips.').priority)
  assert.equal(match('Experience with video editing is preferred.').priority,0)
  assert.equal(match('Provide video editing for our clients.').commercial.category,'competitor')
  assert.equal(match('Our advertising agency supports our client brands. Edit raw footage.').commercial.category,'competitor')
  assert.equal(match('One of our clients is hiring. Edit raw footage.').priority,0)
  assert.equal(match('Edit raw footage. Final round includes a client interview.').priority,0)
})

test('tenders require buyer-side language and job functions are not provider requests',async()=>{
  const {serviceTerms}=await loadProfile('seo')
  const category = line=>commercial([line],serviceTerms,'').category
  for (const line of ['We are accepting proposals for SEO services.','We are hiring an SEO agency.','We are issuing an RFP for SEO.']) {
    assert.equal(category(line),'seeking',line)
  }
  for (const line of ['Submit proposals in response to SEO RFPs.','We are looking for an SEO agency project manager.',
    'Manage SEO sourcing, vendor coordination and events.']) {
    assert.ok(['internal','unclear'].includes(category(line)),line)
  }
})
