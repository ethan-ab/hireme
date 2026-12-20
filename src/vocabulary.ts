import { contains, normalize } from './text.js'

// Public search vocabulary, shared across websites. Only these literals and
// extracted heading terms can be sent to a discovery provider automatically.
const translations: [string, string][] = [
  ['service client', 'customer service'], ['support client', 'customer support'],
  ['assistance clientèle', 'customer support'], ['centre de contact', 'contact center'],
  ['prise de rendez vous', 'meeting scheduling'], ['gestion des agendas', 'calendar management'],
  ['notes de frais', 'expense reports'], ['gestion des dépenses', 'expense management'],
  ['préparation de commandes', 'order fulfillment'], ['gestion des stocks', 'inventory management'],
  ['gestion des contrats', 'contract management'], ['suivi du temps', 'time tracking'],
  ['référencement naturel', 'search engine optimization'], ['facturation', 'invoicing'],
  ['gestion de la paie', 'payroll'], ['gestion de projet', 'project management'],
  ['observabilité', 'observability'], ['surveillance cloud', 'cloud monitoring'],
  ['atención al cliente', 'customer service'], ['servicio al cliente', 'customer service'],
  ['gestión de gastos', 'expense management'], ['gestión de contratos', 'contract management'],
  ['kundenservice', 'customer service'], ['terminplanung', 'meeting scheduling'],
  ['vertragsmanagement', 'contract management'], ['zeiterfassung', 'time tracking']
]

export function englishTerms(header: string) {
  const text = normalize(header)
  return [...new Set(translations.filter(([source])=>contains(text,source)).map(([,target])=>target))]
}

// Use phrases with the same object of work. Broad words like "follow up"
// and "security" would let other job functions qualify independently.
const synonyms = [
  ['find buyers','find prospects','B2B prospecting','lead lists','prospect lists','contact sourcing','sourcing contacts','account and contact research','research target accounts','identify decision makers','identify key decision makers','account and contact lists'],
  ['contact enrichment','data enrichment','enrichment providers','enrichment vendors','waterfall enrichment','enrichment workflows','enrichment APIs'],
  ['payroll processing','process payroll','run payroll','payroll cycles','payroll reconciliation','payroll providers','payroll vendors','payroll software','payroll systems'],
  ['benefits administration','administer benefits','benefits providers','benefits vendors'],
  ['MCP apps','MCP app','MCP server','MCP servers','ChatGPT apps','ChatGPT app'],
  ['meeting scheduling','calendar management','schedule meetings','book meetings','appointment scheduling'],
  ['order fulfillment','ecommerce fulfillment','third party logistics','3PL','fulfillment operations'],
  ['customer service','customer support','support tickets','customer inquiries','support requests'],
  ['expense management','expense reports','expense reimbursement','expense reporting','employee expenses'],
  ['cloud monitoring','infrastructure monitoring','application monitoring'],
  ['observability','observability tools','observability platform'],
  ['generative engine optimization','answer engine optimization','AI search','answer engines','LLM visibility'],
  ['contract management','contract lifecycle management','contract administration'],
  ['invoice processing','process invoices','invoice reconciliation'],
  ['time tracking','track time','timesheet management']
]

// Require a public headline or description and a second independent cue.
// Only fixed vocabulary goes into discovery, never arbitrary body text.
export function capabilities(header: string, page: string) {
  const intro = normalize(header)
  const body = normalize(page.slice(0,80000).replace(/(\p{Ll})(\p{Lu})/gu,'$1 $2'))
  const corroborate = (phrases:string[]) => phrases.find(p=>contains(body,p) || contains(intro,p))
  const buyers = /\b(find buyers|find prospects|b2b prospecting|sales intelligence|people to contact)\b/.exec(intro)
  const accounts = corroborate(['target accounts','buyer personas','contact database','find contact details','prospect lists'])
  if (buyers && accounts) {
    const enrichment = corroborate(['contact enrichment','find contact details','email and phone','enrichment'])
    return {
      evidence: [...new Set([buyers[0],accounts,...(enrichment ? [enrichment] : [])])],
      topics: ['B2B prospecting', ...(enrichment ? ['contact enrichment'] : [])],
      queries: ['GTM engineer','sales development','lead generation','business development representative'],
      task: 'Find target accounts and identify the right people to contact' + (enrichment ? ' with their contact details.' : '.'),
      sample: 'Compare coverage on ten target accounts. Show new contacts, duplicates and verification dates.',
      buyer: 'Revenue operations or sales development lead'
    }
  }
  if (/\bpayroll\b/.test(intro) && /\b(payroll processing|process payroll|payroll software|payroll services|hr|benefits)\b/.test(intro)) {
    const benefits = /\bbenefits\b/.test(intro)
    return {
      evidence: ['payroll', ...(benefits ? ['benefits'] : [])],
      topics: ['payroll processing', ...(benefits ? ['benefits administration'] : [])],
      queries: ['payroll processing','payroll manager','payroll specialist',...(benefits ? ['benefits administration'] : [])],
      task: benefits ? 'Process payroll and administer employee benefits.' : 'Process and reconcile payroll.',
      sample: 'Reconcile a fictional pay run and flag missing deductions before approval.',
      buyer: 'Payroll or people operations lead'
    }
  }
  const integration = corroborate(['MCP apps','MCP app','MCP server'])
  if (/\bagent readiness\b/.test(intro) && integration) {
    return {
      evidence: ['agent readiness',integration],
      topics: ['agent readiness','MCP apps'],
      queries: ['agent readiness','MCP apps','MCP server','MCP'],
      task: 'Build and test MCP apps and servers for AI assistants.',
      sample: 'Test one workflow across two assistants and compare tool discovery and completion.',
      buyer: 'Developer platform or product engineering lead'
    }
  }
}

export function expandTerms(subjects: string[]) {
  const keys = new Set(subjects.map(normalize))
  const families = synonyms.filter(group=>group.some(term=>keys.has(normalize(term))))
  const terms = new Map(subjects.map(term=>[normalize(term),term]))
  for (const group of families) {
    for (const term of group) if (!terms.has(normalize(term))) terms.set(normalize(term),term)
  }
  return [...terms.values()]
}
