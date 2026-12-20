import { readFile } from 'node:fs/promises'
import { readdirSync } from 'node:fs'
import { clean, contains, normalize, parsePage } from './text.js'

export type Profile = {
  recipe?: string
  detectedSignals?: string[]
  focusTerms?: string[]
  focus?: string[]
  prefer?: string[]
  product: string
  task: string
  criteria?: string
  promotionSignals?: string[]
  promotionActions?: string[]
  tools?: string[]
  signals?: string[]
  serviceTerms?: string[]
  intentTerms?: string[]
  queries?: string[]
  direct: string[]
  related: string[]
  reviewIfPresent: string[]
  buyer?: string
  sample?: string
  nextStep?: string
  question?: string
  variants?: {when: string, sample: string, question?: string}[]
}

export async function readJson(path: string | URL) {
  return JSON.parse(await readFile(path, 'utf8'))
}

export function validateProfile(p: Profile): Profile {
  const valid = (s: unknown) => typeof s === 'string' && normalize(s).length > 0
  if (!p || ![p.product, p.task, p.sample || p.nextStep].every(valid) ||
      ![p.direct, p.related, p.reviewIfPresent, p.signals ?? [], p.queries ?? [], p.tools ?? [], p.promotionSignals ?? [], p.promotionActions ?? [], p.serviceTerms ?? [], p.intentTerms ?? [], p.focusTerms ?? [], p.focus ?? [], p.prefer ?? []].every(a => Array.isArray(a) && a.every(valid)) ||
      !p.direct.length || ![p.buyer, p.question, p.criteria].every(s => s === undefined || valid(s)) ||
      (p.variants !== undefined && (!Array.isArray(p.variants) ||
        !p.variants.every(v => v && valid(v.when) && valid(v.sample) && (v.question === undefined || valid(v.question)))))) {
    throw Error('Invalid profile. Copy profiles/seo.json and keep at least one direct phrase.')
  }
  return p
}

export const recipes = readdirSync(new URL('../profiles/', import.meta.url))
  .filter(name => /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(name))
  .map(name => name.slice(0,-5)).sort()

export async function loadProfile(name: string) {
  const file = recipes.includes(name) ? new URL('../profiles/' + name + '.json', import.meta.url) : name
  return validateProfile(await readJson(file))
}

// Model text must never select a URL, a file or a public discovery query.
export function draftProfile(product: string, page: string, fields: Record<string,string>): Profile {
  const {evidence,task,phrase1,phrase2,phrase3,buyer,sample} = fields
  const direct = [...new Set([phrase1,phrase2,phrase3].map(normalize))]
    .filter(p=>p.includes(' ') && p.length <= 80 && !p.endsWith(' and develop'))
  const body = normalize(page)
  const signal = [evidence,...direct].find(phrase =>
    normalize(phrase).length >= 5 && normalize(phrase) !== 'unknown' &&
    !contains(normalize(product),phrase) && contains(body,phrase))
  if (!direct.length || !signal || normalize(buyer) === normalize(product) ||
      [task,buyer,sample,signal].some(s=>s.length>240 || /https?:|@/i.test(s))) {
    throw Error('Could not ground a draft in website text. Choose --profile NAME or a JSON file.')
  }
  return validateProfile({product, recipe:'local-draft', detectedSignals:[clean(signal)],
    task:clean(task), direct, related:[clean(signal)], reviewIfPresent:[], buyer:clean(buyer), sample:clean(sample)})
}

export function suggest(html: string, domain: string, profiles: Profile[]) {
  const page = parsePage(html)
  const title = normalize(page.title)
  const header = normalize(page.title + ' ' + page.description + ' ' + page.heading)
  const body = normalize(page.text)
  const ranked = profiles.map((profile, index) => {
    const signals = (profile.signals || []).filter(s => contains(body, s) || contains(header, s))
    const focus = (profile.focusTerms ?? []).filter(s => contains(body,s) || contains(header,s))
    let score = signals.reduce((n, s) => n + (contains(title,s) ? 6 : contains(header, s) ? 3 : 1), 0)
    // Distinguish an agency's services from generic outcomes such as lead generation.
    const agency = /\b(agency|consultancy|consultants|seo services|marketing services)\b/.test(header)
    if (profile.serviceTerms?.includes('SEO')) {
      const seo = /\b(seo|search engine optimi[sz]ation|organic search)\b/
      if (agency && seo.test(header + ' ' + body)) {
        score += seo.test(header) ? 5 : 1
        if (!signals.length) signals.push('SEO / agency')
      } else if (!signals.some(s => contains(header,s)) && signals.length < 2) score = 0
    } else if (signals.length === 1 && signals[0] === 'lead generation' &&
        !contains(normalize(page.title + ' ' + page.description),'lead generation')) {
      score = 0
    } else if (score === 1 && ['recruitment services','PPC','Google Ads','Facebook Ads','paid social','paid search','ad spend',
        'graphic design','bookkeeping','service client','support client','executive search','web platform for'].includes(signals[0])) {
      score = 0
    }
    return { index, signals, focus, score }
  }).sort((a, b) => b.score - a.score)
  const first = ranked[0]
  const brand = page.title.split(/\s+[|·—–-]\s+/).find(s => {
    const slug = normalize(s)
    return slug && [slug.replaceAll(' ',''), 'use-' + slug, 'get-' + slug].includes(domain.split('.')[0])
  })
  return {
    product: clean(brand || domain),
    excerpt: clean(page.title + ' ' + page.description.slice(0,400) + ' ' + page.text.slice(0,2200)).slice(0,1800),
    ranked,
    description: (page.description || page.heading || page.title).split(/(?<=\.) /)[0].slice(0, 180),
    choice: first && first.score > (ranked[1]?.score || 0) ? first : undefined
  }
}
