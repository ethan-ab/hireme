import test from 'node:test'
import assert from 'node:assert/strict'
import { commercial } from '../dist/commercial.js'
import { recipes, loadProfile, suggest } from '../dist/profile.js'
import { scan } from '../dist/scan.js'
import { render, shortlistCsv } from '../dist/cli.js'

const profiles = await Promise.all(recipes.map(loadProfile))
const seo = await loadProfile('seo')
const classify = (...lines) => commercial(lines,seo.serviceTerms,'Own technical SEO.').category

test('agency positioning outweighs incidental lead generation, with no domain lookup table',()=>{
  for (const [title,body] of [
    ['Organic growth agency','Lead generation and SEO audits'],
    ['Website services','Technical SEO services from an SEO agency.'],
    ['Digital marketing agency','Lead generation · Technical SEO'],
    ['Full-service digital agency','We started with SEO foundations.']
  ]) {
    const s = suggest('<title>'+title+'</title><p>'+body+'</p>','unknown.example',profiles)
    assert.equal(recipes[s.choice?.index],'seo')
  }
  assert.equal(suggest('<h1>Lead generation</h1>', 'unknown.example',profiles).choice,undefined)
  assert.equal(suggest('<title>Hiring agency</title><p>Recruitment services</p>', 'unknown.example',profiles).choice,undefined)
})

test('distinguishes vendor search, incumbent, internal role and competing agency',()=>{
  assert.equal(classify('We are looking for an SEO agency to run our next migration.'),'seeking')
  assert.equal(classify('Issue an RFP for technical SEO services.'),'seeking')
  assert.equal(classify('Manage our SEO agency and review monthly reporting.'),'existing')
  assert.equal(classify('Oversee SEO vendors within the approved budget.'),'existing')
  assert.equal(classify('We are hiring an SEO manager.'),'internal')
  assert.equal(classify('We are a B2B marketing agency.','Own technical SEO.'),'competitor')
  assert.equal(classify('Manage technical SEO for our clients.'),'competitor')
  assert.equal(classify('We are an SEO agency.','Find a new SEO agency.'),'competitor')
  assert.equal(classify('We work with our SEO agency.','Select a new SEO agency.'),'seeking')
})

test('qualifications, ambiguous third parties and boilerplate do not imply agency spending',()=>{
  for (const line of ['Our client is looking for an SEO agency.',
    'We do not plan to hire an SEO agency.', 'No agencies please.',
    'Past experience managing SEO agencies.', 'Manage the PPC agency.',
    'Manage agency partners executing paid search.',
    'We are hiring an SEO agency account manager.', 'Comfort with SEO agency workflows.',
    'Manage our SEO reporting using Ahrefs.', 'We want high agency in our SEO lead.',
    'Experience working in a digital marketing agency.',
    'Coordinate with agency content managers on SEO tools.']) {
    assert.ok(['internal','unclear'].includes(classify(line)),line)
  }
})

test('commercial evidence from the whole posting survives grouping and sorting, rivals stay separate',async()=>{
  const texts = [
    'Own technical SEO.',
    'We are a digital agency. Manage technical SEO for clients.',
    'Manage technical SEO. Work with our SEO agency.',
    'We are seeking an SEO agency for a website migration.',
    'Own technical SEO. Work alongside external agencies.'
  ]
  const boards = texts.map((_,i)=>['Office '+i, 'ashby', 'c'+i])
  const report = await scan(seo,boards,20,async url=>{
    const i=Number(url.at(-1))
    return JSON.stringify({jobs:[{title:'=example,"SEO"',descriptionPlain:texts[i],jobUrl:'https://example.org/'+i}]})
  })
  assert.deepEqual(report.commercialCounts,{seeking:1,existing:1,internal:1,unclear:1,competitor:1})
  assert.deepEqual(report.shortlist.map(h=>h.company),['Office 3','Office 2','Office 0','Office 4'])
  assert.equal(report.shortlist[1].commercial.evidence,'Work with our SEO agency.')
  assert.equal(report.competitors[0].company,'Office 1')
  assert.match(render(report),/🟢 Seeking a provider: 1/)
  assert.match(shortlistCsv(report),/"'=example,""SEO"""/)
  assert.doesNotMatch(shortlistCsv(report),/Office 1/)
})
