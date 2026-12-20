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

export function expandTerms(subjects: string[]) {
  const keys = new Set(subjects.map(normalize))
  const families = synonyms.filter(group=>group.some(term=>keys.has(normalize(term))))
  const terms = new Map(subjects.map(term=>[normalize(term),term]))
  for (const group of families) {
    for (const term of group) if (!terms.has(normalize(term))) terms.set(normalize(term),term)
  }
  return [...terms.values()]
}
