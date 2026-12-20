import test from 'node:test'
import assert from 'node:assert/strict'
import { draftProfile, loadProfile, recipes, suggest } from '../dist/profile.js'
import { commercial } from '../dist/commercial.js'
import { matcher, scan } from '../dist/scan.js'
import { shortlistCsv } from '../dist/cli.js'

const profiles = await Promise.all(recipes.map(loadProfile))
const profile = name => profiles[recipes.indexOf(name)]
const classify = (name,...lines) => commercial(lines,profile(name).serviceTerms,'').category

test('new offers are recognized by page text and have usable public searches',()=>{
  for (const [name,headline,body] of [
    ['design','Creative agency for B2B teams','Paid social'],
    ['paid-media','Performance marketing agency','SEO agency and PPC'],
    ['bookkeeping','A dedicated bookkeeper for your startup'],
    ['recruitment','Staffing solutions for retailers'],
    ['support','Plateforme de service client'],
    ['fulfillment','Ecommerce fulfillment at scale'],
    ['payroll','Global payroll software'],
    ['web-development','No-code website builder']
  ]) {
    const result = suggest('<title>'+headline+'</title>'+(body ?? ''),'unknown.example',profiles)
    assert.equal(recipes[result.choice?.index],name)
    assert.ok(profile(name).queries.length)
  }
})

test('a local draft needs evidence beyond a brand and never invents search queries',()=>{
  const fields = {evidence:'invoice automation',task:'Process invoices',buyer:'CFO',
    phrase1:'process invoices',phrase2:'review invoices',phrase3:'extract line items',
    sample:'Check a mock invoice.',queries:['send this text']}
  const draft = draftProfile('Ledger','Ledger offers invoice automation',fields)
  assert.equal(draft.recipe,'local-draft')
  assert.equal(draft.queries,undefined)
  assert.throws(()=>draftProfile('Ledger','Ledger',{...fields,evidence:'Ledger'}))
  assert.throws(()=>draftProfile('Ledger','Manage expenses',fields))
})

for (const [name,service] of [['seo','SEO'],['paid-media','paid media'],['bookkeeping','bookkeeping'],
  ['design','graphic design'],['recruitment','recruitment'],['web-development','web development'],
  ['fulfillment','fulfillment'],['payroll','payroll']]) {
  test(name+' distinguishes purchases, incumbents, internal hires and competitors',()=>{
    assert.equal(classify(name,'We are looking for a '+service+' agency to support our team.'),'seeking')
    assert.equal(classify(name,'Manage our existing '+service+' agency and its monthly budget.'),'existing')
    assert.equal(classify(name,'You will run '+service+' in-house for our own business.'),'internal')
    assert.equal(classify(name,'We deliver '+service+' for our clients.'),'competitor')
  })
}

test('staffing, qualifications and unrelated vendors do not imply a provider search',()=>{
  for (const line of ['2+ years in technical recruiting or sourcing (agency or in-house).',
    'Manage venue sourcing, vendor coordination, catering and staffing.',
    'Manage suppliers, staffing plans and event-day logistics.',
    'Coordinate recruiting, our vendors and HR operations.',
    'Work with recruiting vendors on maintenance and contract operations.',
    'We do not accept unsolicited submissions from recruitment agencies.',
    'We have a global client portfolio across finance and technology.']) {
    assert.ok(['internal','unclear'].includes(classify('recruitment',line)),line)
  }
  assert.equal(classify('recruitment','We are seeking a staffing agency for engineering hires.'),'seeking')
  assert.equal(classify('recruitment','Work with external recruiters to fill vacancies.'),'existing')
  assert.equal(classify('paid-media','Three years buying paid media, in-house or agency.'),'internal')
  assert.equal(classify('paid-media','Manage our paid media agency.','Bring paid media in-house.'),'unclear')
  assert.equal(classify('bookkeeping','Manage a portfolio of small-business clients and their monthly bookkeeping.'),'competitor')
  assert.notEqual(classify('seo','Manage SEO sourcing, vendor coordination and events.'),'seeking')
  assert.equal(classify('design','Join our internal creative agency.'),'internal')
  assert.equal(classify('bookkeeping','Maintain financial records for client accounts.'),'competitor')
  assert.equal(classify('seo','Manage SEO and work with a paid media agency.'),'internal')
  assert.equal(matcher(profile('design'))({text:'Job Title: Graphic Design Intern',url:'https://example.org',title:'Designer'}).priority,0)
})

test('an anonymous end employer stays in review even with an optimistic model',async()=>{
  const report = await scan(profile('bookkeeping'),[['Staff','ashby','a']],5,async()=>JSON.stringify({
    jobs:[{title:'Bookkeeper',descriptionPlain:'Our client is hiring. Reconcile bank statements.',jobUrl:'https://example.org/a'}]
  }),undefined,{limit:1,open:async()=>{throw Error('Should never run')}})
  assert.equal(report.shortlist.length,0)
  assert.equal(report.review[0].status,'guarded')
  assert.equal(report.review[0].commercial.category,'unclear')
})

test('shared terms break ties across employers but never qualify a role on their own',async()=>{
  const p = profile('extraction')
  const boards = [['A','ashby','a'],['B','ashby','b'],['C','ashby','c']]
  const load = async url=>JSON.stringify({jobs:[{title:'Data',jobUrl:url,
    descriptionPlain:({a:'Build web crawlers with Scrapy.',b:'Build web crawlers for pricing data.',c:'Review pricing data.'})[url.at(-1)]}]})
  for (const [term,company] of [['Scrapy','A'],['pricing data','B']]) {
    const {focus} = suggest('<title>Web scraping API</title>'+term,'example.org',[p]).choice
    const result = await scan({...p,focus},boards,5,load)
    assert.equal(result.shortlist.length,2)
    assert.equal(result.shortlist[0].company,company)
    assert.deepEqual(result.shortlist[0].sharedTerms,[term])
    assert.ok(shortlistCsv(result).includes(term))
  }
  assert.equal(matcher(p)({title:'Sales',text:'Scrapy',url:'https://example.org'}),undefined)
})
