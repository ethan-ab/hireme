import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile, recipes, suggest, validateProfile } from '../dist/profile.js'
import { matcher, scan } from '../dist/scan.js'
import { render, shortlistCsv } from '../dist/cli.js'

const offer = await loadProfile('agent-readiness')
const task = 'Maintain our MCP server for third-party assistants.'
const decision = 'Decide where to build versus adopt, and define what “agent-ready” means for our product.'
const manager = 'You will report to the Head of Engineering for Apps.'
const job = text=>({title:'Engineering Manager',url:'https://example.org/job',text})
const match = matcher(offer)

test('agent readiness is detected from the offer, independent of domain',async()=>{
  const profiles = await Promise.all(recipes.map(loadProfile))
  const website = suggest('<title>Test agent readiness and build MCP apps</title>','example.org',profiles)
  assert.equal(recipes[website.choice.index],'agent-readiness')
  assert.throws(()=>validateProfile({...offer,intentTerms:'MCP'}))
})

test('a later decision and reporting line survive separately from the duty',async()=>{
  for (const p of [offer,await loadProfile('examples/alpic.json')]) {
    const text = [manager,task,'Manage our development budget.','Plan the next release.',decision].join('\n')
    const hit = matcher(p)(job(text))
    assert.equal(hit.evidence,task)
    assert.deepEqual(hit.commercial,{category:'build_vs_buy',evidence:decision})
    assert.deepEqual(hit.reportingLine,{role:'Head of Engineering for Apps',evidence:manager})
    assert.ok(text.includes(hit.commercial.evidence))
  }
})

test('recognizes explicit build choices in either order without creating a task match',()=>{
  for (const line of ['Own build-vs-buy decisions for MCP hosting.',
    'Evaluate whether to build an MCP gateway or buy one.',
    'For agent readiness, choose whether to build or adopt a solution.']) {
    assert.equal(match(job(line+'\n'+task)).commercial.evidence,line)
  }
  assert.equal(match(job('Decide whether to build or buy payroll software.')),undefined)
})

test('no external decision from prior skills, unrelated work, negation, or customers',()=>{
  for (const line of [
    'Prior experience making build vs buy decisions for MCP.',
    'We will not evaluate build vs buy for MCP.',
    'We already decided to build or buy MCP tooling.',
    'Advise customers on how to decide whether to build or buy MCP tools.',
    'You may decide whether to build or buy MCP tooling.',
    'Should we build or buy an MCP server?',
    'Decide whether to build or buy payroll software.',
    'Own MCP and decide whether to build or buy payroll software.',
    'Decide whether to build or buy payroll software and maintain MCP tools.',
    'We are hiring for MCP. Own build vs buy decisions for payroll.',
    'Evaluate new MCP protocols. Vendors integrate with our platform.'
  ]) assert.equal(match(job(task+'\n'+line)).commercial,undefined,line)
  assert.equal(match(job('Experience with our MCP server.\n'+decision)).priority,0)
  assert.equal(match(job(task+'\nOur client is hiring.\n'+decision)).priority,0)
  assert.equal(match(job(task+'\nThe Head of Sales reports to you.')).reportingLine,undefined)
})

test('service offers keep supplier requests and competitor exclusions ahead of a decision',async()=>{
  const seo = matcher(await loadProfile('seo'))
  const base = 'Own technical SEO. Decide whether to build or buy SEO tooling. '
  assert.equal(seo(job(base)).commercial.category,'build_vs_buy')
  assert.equal(seo(job(base+'We are seeking an SEO agency.')).commercial.category,'seeking')
  assert.equal(seo(job(base+'We are an SEO agency.')).commercial.category,'competitor')
})

test('decision ranks before display and AI limits, with separate evidence in text and CSV',async()=>{
  const boards = [['Alpha','ashby','first'],['Zulu','ashby','second']]
  const load = async url=>{
    const texts = url.endsWith('first') ? [task] : [task,[manager,task,decision].join('\n')]
    return JSON.stringify({jobs:texts.map((descriptionPlain,i)=>({
      descriptionPlain,title:'Engineer',jobUrl:url+'/'+i
    }))})
  }
  const ai = {limit:1,open:async()=>({assess:async()=>({label:'direct'}),close:async()=>{}})}
  for (const review of [undefined,ai]) {
    const report = await scan(offer,boards,1,load,undefined,review)
    const [hit] = report.shortlist
    assert.equal(hit.company,'Zulu')
    assert.equal(hit.otherRoles[0].commercial,undefined)
    assert.equal(report.commercialCounts.build_vs_buy,1)
    const terminal = render(report)
    assert.ok(terminal.indexOf(decision)<terminal.indexOf(task))
    for (const detail of [decision,task,hit.url,offer.sample,hit.reportingLine.role]) {
      assert.ok(terminal.includes(detail),detail)
      assert.ok(shortlistCsv(report).includes(detail),detail)
    }
    assert.ok(shortlistCsv(report).includes(manager))
    assert.doesNotMatch(terminal,/undefined|Seeking a provider/)
  }
})
