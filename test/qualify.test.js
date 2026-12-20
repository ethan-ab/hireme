import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../dist/profile.js'
import { scan } from '../dist/scan.js'
import { render } from '../dist/cli.js'

async function run(profile, texts, assess, limit = 10, close = async () => {}) {
  const boards = texts.map((_,i) => ['Company ' + i,'ashby','co'+i])
  const jobs = async url => {
    const index = Number(url.split('/co').at(-1))
    return JSON.stringify({jobs:[].concat(texts[index]).map((descriptionPlain,i) => ({
      title: 'Specialist', jobUrl: 'https://example.org/' + index + '/' + i, descriptionPlain
    }))})
  }
  return scan(await loadProfile(profile),boards,10,jobs,undefined,{
    limit, open:async()=>({assess,close})
  })
}

test('related work can qualify with source evidence and a profile-owned demo', async () => {
  const quote = 'Develop and maintain web scraping tools using Scrapy.'
  const report = await run('extraction',['Data team.\n'+quote+'\nPublic pages only.'],async input=>{
    assert.equal(input.before,'Data team.')
    assert.equal(input.after,'Public pages only.')
    assert.equal(input.quote,quote)
    return {label:'direct',evidence:'invented',sample:'invented'}
  })
  assert.equal(report.qualification.promoted,1)
  assert.equal(report.shortlist[0].evidence,quote)
  assert.equal(report.shortlist[0].sample,(await loadProfile('extraction')).sample)
  assert.deepEqual(report.shortlist[0].tools,['Scrapy'])
  assert.doesNotMatch(JSON.stringify(report),/Data team|invented|Public pages only/)
})

test('demotes weak responsibilities and handles multiple roles before grouping',async()=>{
  const report = await run('prospecting',[['Build lead lists.','Identify key contacts with Clay.']],async input=>
    ({label:input.quote.includes('Clay')?'direct':'adjacent'}))
  assert.equal(report.qualification.demoted,1)
  assert.equal(report.shortlist[0].otherRoles[0].priority,0)
  assert.equal(report.shortlist[0].otherRoles[0].sample,undefined)
  assert.match(render(report),/Tools mentioned: Clay/)
})

test('ordinary outreach language is not a tool mention',async()=>{
  const report=await run('prospecting',['Identify key contacts for proactive outreach.'],async()=>({label:'direct'}))
  assert.equal(report.shortlist[0].tools,undefined)
})

test('profile exclusions and same-product mentions override model confidence', async()=>{
  for (const [profile,text] of [
    ['examples/support.json','Respond to support tickets escalated to leadership.'],
    ['examples/support.json','Organize effort against support tickets and maintain the team SLA.'],
    ['examples/support.json','Maintain the knowledge base and handle internal security reviews.'],
    ['examples/support.json','Analyze customer inquiries and develop monthly forecasts.'],
    ['localization','Localize our approach to regional market strategy.'],
    ['examples/browser-testing.json','Maintain Playwright tests for checkout.'],
    ['prospecting','You will not build lead lists.'],
    ['prospecting','Knowledge of how to identify key contacts is a plus.']
  ]) {
    const r=await run(profile,[text],async()=>({label:'direct'}))
    assert.equal(r.matchedCompanies,0,text)
    assert.equal(r.qualification.guarded,1)
    assert.equal(r.qualification.evaluated,0)
  }
})

test('a capped pass reserves review slots and never promotes pending work',async()=>{
  const r=await run('extraction',['Build web crawlers.','Build web scrapers.','Build crawlers.',
    'Maintain web scraping tools.'], async()=>({label:'direct'}),3)
  assert.equal(r.qualification.promoted,1)
  assert.equal(r.qualification.pending,1)
  assert.equal(r.review[0].status,'pending')
  assert.equal(r.review[0].sample,undefined)
})

test('invalid answers and inference failures fail closed and release the runtime',async()=>{
  let closed=false
  const report = await run('prospecting',['Build lead lists.','Identify key contacts.'],async input=>{
    if (input.quote.startsWith('Build')) throw Error('local error')
    return {label:'unknown'}
  },5,async()=>{closed=true})
  assert.equal(closed,true)
  assert.equal(report.qualification.failed,2)
  assert.equal(report.matchedCompanies,0)
  assert.match(render(report),/2 model failures/)
})

test('an employer with the same name as the product is never shortlisted',async()=>{
  const r=await scan({...await loadProfile('extraction'),product:'Firecrawl'},[['firecrawl','ashby','x']],5,
    async()=>JSON.stringify({jobs:[{title:'Engineer',jobUrl:'https://example.org/jobs',descriptionPlain:'Build web scrapers.'}]}))
  assert.equal(r.matchedCompanies,0)
  assert.match(r.review[0].reason,/Employer name/)
})
