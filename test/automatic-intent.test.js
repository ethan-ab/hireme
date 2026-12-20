import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePage } from '../dist/text.js'
import { deriveOffer } from '../dist/offer.js'
import { matcher, scan } from '../dist/scan.js'
import { render, shortlistCsv } from '../dist/cli.js'

const derive = html=>deriveOffer('unrelated.example',parsePage(html))
const sales = await derive('<title>Find buyers with your agent</title>'+
  '<meta name="description" content="Find people to contact through one MCP server and API.">'+
  '<span>Search</span><span>Build target accounts</span><span>Details</span><span>Find contact details</span>')
const payroll = await derive('<title>Online HR services | Payroll, benefits and more</title>')
const duty = 'Build lead lists and enrichment workflows for outbound sales.'
const selection = 'Decide what to keep, replace or buy for CRM, enrichment, and attribution.'
const cost = 'Monitor enrichment usage, API costs, vendor overlap and cost per enriched record.'
const job = text=>({title:'GTM Engineer',url:'https://example.org/job',text})

test('corroborated tasks beat delivery channels without a domain or saved template',async()=>{
  assert.equal(sales.recipe,'website')
  assert.ok(sales.detectedSignals.includes('find contact details'))
  assert.ok(sales.queries.includes('GTM engineer'))
  assert.ok(!sales.queries.some(q=>/MCP|API/i.test(q)))
  assert.equal(matcher(sales)(job('Build and maintain our API and MCP server.')),undefined)
  assert.equal(matcher(sales)({...job('Manage data enrichment for security alerts.'),title:'Security engineer'}),undefined)
  assert.ok(matcher(payroll)(job('Run payroll for employees.')).priority)
  assert.equal(matcher(payroll)(job('Deliver a benefits presentation.')),undefined)
  const other = await derive('<title>Contract review</title><p>Find buyers and target accounts</p>')
  assert.ok(!other.queries.includes('GTM engineer'))
})

test('payroll provider delivery and job placement do not outrank end employers',()=>{
  const match=matcher(payroll)
  const role='Manage payroll vendors and process payroll.'
  assert.equal(match(job(role+' Our HR platform supports global teams. Help our clients and their employees.')).commercial.category,'competitor')
  assert.equal(match(job('Our team at our client is growing. '+role)).priority,0)
  assert.equal(match(job(role+' Our HR platform has a payroll module.')).commercial.category,'existing')
})

test('local preferences break ties within signals without creating matches',async()=>{
  const boards=['Alpha','Beta','Gamma','Zulu'].map(name=>[name,'ashby',name])
  const descriptions={
    Alpha:'Build lead lists for outbound campaigns. Our offices are in Europe.',
    Beta:'Find new business across Europe and Asia.',
    Gamma:'Build lead lists for outbound campaigns. '+selection.replace('enrichment','contact enrichment'),
    Zulu:'Build lead lists for outbound campaigns in Europe and Asia.'
  }
  const load=async url=>JSON.stringify({jobs:[{title:'GTM Engineer',jobUrl:url,
    descriptionPlain:descriptions[url.split('/').pop()]}]})
  const report=await scan({...sales,prefer:['Europe','Asia']},boards,5,load)
  assert.deepEqual(report.shortlist.map(h=>h.company),['Gamma','Zulu','Alpha'])
  assert.deepEqual(report.shortlist[1].preferredTerms,['Europe','Asia'])
})

test('tool and cost decisions survive separate bullets, with independent duty evidence',()=>{
  const match=matcher(sales)
  for (const [decision,category] of [[selection,'evaluating'],[cost,'cost_review'],
    ['Evaluate, integrate, and maintain our tool stack (enrichment providers, CRM).','evaluating']]) {
    const hit=match(job([duty,'Collaborate with our marketing team.',decision].join('\n')))
    assert.equal(hit.evidence,duty)
    assert.deepEqual(hit.commercial,{category,evidence:decision})
  }
  const standalone='Compare payroll software vendors.'
  assert.equal(matcher(payroll)(job(standalone)).commercial.category,'evaluating')
})

test('related costs, qualifications and unrelated purchase decisions are not buyer evidence',()=>{
  const match=matcher(payroll)
  for (const line of ['Evaluate payroll accuracy and improve internal controls.',
    'Assess impacts and coordinate implementation with payroll vendors.',
    'Review payroll processing and manage software costs.',
    'Evaluate other tools and maintain payroll systems.',
    'Prior experience evaluating payroll providers.',
    'We will not evaluate payroll software.',
    'Advise customers on how to evaluate payroll providers.',
    'Should we replace payroll software?',
    'Evaluate payroll providers for our clients.']) {
    const hit=match(job('Run payroll for employees.\n'+line))
    assert.ok(!['evaluating','cost_review'].includes(hit.commercial.category),line)
  }
})

test('decisions rank above ordinary tasks without consuming or fabricating a model verdict',async()=>{
  const boards=['Alpha','Beta','Zulu'].map(name=>[name,'ashby',name])
  const load=async url=>JSON.stringify({jobs:[{title:'GTM Engineer',jobUrl:url,
    descriptionPlain:duty+'\n'+(url.endsWith('Zulu')?selection:url.endsWith('Beta')?cost:'')}]})
  const ai={limit:1,open:async()=>({assess:async()=>({label:'adjacent'}),close:async()=>{}})}
  const report=await scan(sales,boards,2,load,undefined,ai)
  assert.deepEqual(report.shortlist.map(h=>h.company),['Zulu','Beta'])
  assert.equal(report.qualification.decisions,2)
  assert.equal(report.qualification.evaluated,1)
  assert.equal(report.shortlist[0].status,'decision')
  assert.equal(report.shortlist[0].assessment,undefined)
  assert.equal(report.commercialCounts.evaluating,1)
  assert.equal(report.commercialCounts.cost_review,1)
  for (const evidence of [duty,selection,cost]) {
    assert.ok(render(report).includes(evidence))
    assert.ok(shortlistCsv(report).includes(evidence))
  }
})
