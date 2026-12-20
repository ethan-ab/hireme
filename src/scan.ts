import { createHash } from 'node:crypto'
import { clean, contains, jobText, normalize } from './text.js'
import { download } from './network.js'
import { discover, discoverBoards, type Market } from './market.js'
import type { Profile } from './profile.js'
import { qualify, relevance, type Qualification, type Verdict } from './qualify.js'
import { assignedTask } from './offer.js'
import { buildDecision, commercial, evaluationPassages, intermediaryEvidence, supplierDecision, type Commercial } from './commercial.js'

export type Board = [string, 'ashby' | 'greenhouse', string]
type Job = { title: string, url: string, text: string }
export type Hit = Omit<Job, 'text'> & {
  evidence: string, phrase: string, reason?: string,
  sample?: string, question?: string, priority: number,
  source?: string, expiresAt?: string
  status?: 'assessed' | 'pending' | 'guarded' | 'failed' | 'decision'
  rulePriority?: number, warning?: string, neighbors?: [string,string]
  assessment?: Verdict, tools?: string[]
  passages?: string[]
  intentSource?: 'local-ai'
  sharedTerms?: string[]
  preferredTerms?: string[]
  commercial?: Commercial
  reportingLine?: { role: string, evidence: string }
}

export function boardsFrom(data: unknown): Board[] {
  if (!Array.isArray(data) || !data.length || !data.every(row =>
    Array.isArray(row) && row.length === 3 && row.every(v => typeof v === 'string' && clean(v)) &&
    ['ashby', 'greenhouse'].includes(row[1]) && /^[a-z0-9_-]+$/i.test(row[2]))) {
    throw Error('Expected a nonempty board list like [["Company","ashby","company"]].')
  }
  const ids = data.map(([,provider,slug]) => provider + '/' + slug.toLowerCase())
  if (new Set(ids).size < ids.length) throw Error('Duplicate job board in list.')
  return data
}

export function endpoint([, provider, slug]: Board) {
  return provider === 'ashby' ? 'https://api.ashbyhq.com/posting-api/job-board/' + slug
    : 'https://boards-api.greenhouse.io/v1/boards/' + slug + '/jobs?content=true'
}

export function parseJobs(raw: string, board?: Board): Job[] {
  const data = JSON.parse(raw)
  if (!Array.isArray(data?.jobs)) throw Error('No jobs array')
  const jobs: Job[] = []
  for (const row of data.jobs) {
    if (row?.isListed === false) continue
    let url = row?.jobUrl || row?.absolute_url
    if (board?.[1] === 'greenhouse' && typeof url === 'string' && url.startsWith('http://') &&
        Number.isSafeInteger(row?.id) && row.id > 0) {
      url = 'https://job-boards.greenhouse.io/' + board[2] + '/jobs/' + row.id
    }
    const text = row?.descriptionPlain || jobText(row?.content || row?.descriptionHtml || '')
    if (typeof url !== 'string' || !/^https:\/\/[^\s]+$/i.test(url) ||
        typeof row?.title !== 'string' || typeof text !== 'string' || !text.trim()) {
      throw Error('Missing posting title, HTTPS link or description')
    }
    const link = new URL(url)
    if (link.username || link.password) throw Error('Invalid posting link')
    jobs.push({ title: clean(row.title), url: link.href, text })
  }
  return jobs
}

// A reporting line is a lead to investigate, never proof of buying authority.
function reportingLine(lines: string[]) {
  for (const evidence of lines) {
    const role = /^(?:[-•] )?(?:you(?: will|['’]ll)?|this role|this position) reports? (?:directly )?to (?:the |our )?((?:head|director|vp|vice president|chief|cto|ceo|cpo|cmo)\b[\w &/-]{0,70})[.!]?$/i.exec(evidence)?.[1]
    if (role && !/\b(?:and|who|while|working|based|will)\b/i.test(role)) return {role,evidence}
  }
}

export function matcher(profile: Profile, context = false) {
  const compile = (list: string[]) => list.map(phrase => ({phrase, key: ' ' + normalize(phrase) + ' '}))
  const direct = compile(profile.direct), related = compile(profile.related)
  const automatic = profile.recipe === 'website' || profile.recipe === 'local-draft'
  const prospecting = automatic && profile.focus?.includes('B2B prospecting')
  const intentTerms = profile.intentTerms ?? [...(profile.serviceTerms ?? []), ...profile.direct, ...profile.related]
  const warnings = compile([...profile.reviewIfPresent, 'experience with', 'experience in',
    'prior experience', 'proven track record', 'previously', 'ability to', 'not responsible',
    'not required', 'no longer', 'will not', 'do not', 'nice to have', 'years of experience',
    'skills to', 'experience building', 'must have experience', 'proven ability',
    'currently enrolled', 'degree in', 'pursuing a degree', 'years of prior experience'])
  return ({title, url, text}: Job): Hit | undefined => {
    if (prospecting && !/\b(?:outbound|sales development|gtm|go.to.market|lead generation|prospecting|target accounts?|sales operations|revenue operations|crm|pipeline generation|sales intelligence)\b/i.test(title+' '+text)) return
    let best: Hit | undefined
    const lines = text.split(/\n|(?<=[.!?])\s+/).map(clean).filter(Boolean)
    let bestIndex = -1
    for (const [index, evidence] of lines.entries()) {
      const sentence = ' ' + normalize(evidence) + ' '
      const match = ({key}: {key: string}) => sentence.includes(key) &&
        (!automatic || key !== ' geo ' || /\bGEO\b/.test(evidence) && !/\bgeo(?:graph|[- ](?:location|target|region|market|data|specific|based|fenc))/i.test(evidence))
      const exact = direct.find(match)
      const found = exact || related.find(match)
      if (!found) continue
      const strong = exact || (automatic && assignedTask(sentence.trim(),found.key.trim()))
      const warning = /^(?:job title|position|role)\s*:/i.test(evidence)
        ? {phrase:'job heading'} : warnings.find(match)
        ?? (automatic && /\b(?:server intake|allowlisting|for our clients|before clients ask|you can build|have hands on|sales demos|conduct demonstrations|block and govern)\b/.test(sentence)
          ? {phrase:'verify responsibility and end user'} : undefined)
      const base = {title, url, evidence, phrase: found.phrase}
      if (warning || !strong) {
        if (!best || (context && !best.priority && best.warning && !warning)) {
          best = {...base, priority: 0, warning: warning?.phrase, reason: warning ? 'Check context around “' + warning.phrase + '”' : 'Related work only'}
          bestIndex = index
        }
        continue
      }
      const variant = profile.variants?.find(v => contains(sentence, v.when))
      // Prefer a concrete deliverable to a passing mention elsewhere in the job.
      const before = sentence.slice(0,sentence.indexOf(found.key))
      const owns = /\b(?:build|own|develop|test|implement|maintain|ship|deploy|design|stand up|automate|manage|create|run|scale|improve|launch|operate)(?: \w+){0,4}$/.test(before)
      const delivery = /\b(?:our|production|customer facing|customer use|agent facing|verification|for developers|developer journey|for external|internal external|launch|deploy|owned by|in production)\b/.test(sentence)
      const multiple = automatic && related.some(item=>item.key!==found.key && match(item))
      const priority = automatic && (delivery || multiple) ? 3 :
        variant || (automatic && found.phrase.includes(' ') && (exact || owns)) ? 2 : 1
      if (!best || priority > best.priority) {
        bestIndex = index
        best = {...base, priority, sample: variant?.sample || profile.sample || profile.nextStep,
          question: variant?.question || profile.question}
      }
    }
    if (profile.serviceTerms?.length && (best || /agenc|vendor|freelanc|consultanc|provider|partner|rfp|proposals?|tender|external recruiter|search firm/i.test(text))) {
      const signal = commercial(lines, profile.serviceTerms, best?.evidence ?? '')
      if (!best?.priority && (signal.category === 'seeking' ||
          (signal.category === 'existing' && profile.serviceTerms.some(s => contains(normalize(signal.evidence),s))))) {
        bestIndex = lines.findIndex(line => line.includes(signal.evidence))
        const seeking = signal.category === 'seeking'
        best = {title, url, evidence:signal.evidence, phrase:seeking ? 'provider search' : 'provider relationship', priority:2,
          sample:profile.sample ?? profile.nextStep, question:seeking ? 'What is the selection process and scope?' :
            'Which work is outside the current provider’s scope?'}
      }
      if (best) best.commercial = signal
    }
    const intermediary = best && (intermediaryEvidence(lines) || /\[(?:products?\/services?|company name|insert company)\]/i.test(text))
    if (best && intermediary) {
      best.warning = best.reason = 'Possible intermediary or incomplete listing. Confirm the end employer.'
      best.priority = 0
      delete best.sample
      delete best.question
    }
    if (best && !intermediary && !best.warning && best.commercial?.category !== 'competitor' &&
        best.commercial?.category !== 'seeking') {
      const decision = buildDecision(lines,intentTerms) ?? supplierDecision(lines,intentTerms,best.evidence)
      if (decision) {
        best.commercial = decision
        if (!best.priority && decision.category !== 'build_vs_buy' &&
            intentTerms.some(t=>contains(normalize(decision.evidence),t))) {
          bestIndex = lines.findIndex(line=>line.includes(decision.evidence))
          best.evidence = decision.evidence
          best.priority = 1
          best.sample = profile.sample ?? profile.nextStep
        }
        best.question = decision.category === 'cost_review' ? 'How do you compare cost per usable result across providers?' :
          decision.category === 'evaluating' ? 'What would a new provider need to improve over the current setup?' : best.question
      }
    }
    if (best) best.reportingLine = reportingLine(lines)
    if (best && (profile.focus?.length || profile.prefer?.length)) {
      const description = normalize(title+' '+text)
      const preferred = profile.prefer?.filter(term=>contains(description,term)) ?? []
      if (preferred.length) best.preferredTerms = preferred
      const shared = [...new Set([...preferred,...(profile.focus ?? []).filter(term => contains(description,term))])]
      if (shared.length) best.sharedTerms = shared
    }
    if (context && best) {
      best.neighbors = [lines[bestIndex-1]?.slice(-320) ?? '',lines[bestIndex+1]?.slice(0,320) ?? '']
      if (!best.warning && intentTerms.length && (!best.commercial || ['internal','unclear','existing'].includes(best.commercial.category))) {
        best.passages = evaluationPassages(lines,intentTerms,best.evidence)
      }
    }
    return best
  }
}

export async function scan(profile: Profile, boards: Board[], limit: number,
  load: (url: string) => Promise<string> = download, market?: Market, ai?: Qualification) {
  const classify = matcher(profile, Boolean(ai))
  // Match syndicated copies across feeds, without merging companies just
  // because they share a title, an excerpt, or a short template.
  const fingerprints = new WeakMap<Hit,string>()
  function remember(job: Job, hit: Hit) {
    if (job.text.length >= 500) {
      const body = normalize(job.text)
      if (body.length >= 500) fingerprints.set(hit,createHash('sha256')
        .update(normalize(job.title)+'\n'+body).digest('hex'))
    }
    return hit
  }
  const results: {company: string, hits: Hit[], count: number, error?: string, stale?: boolean}[] = []
  async function worker(queue: IterableIterator<[number, Board]>, offset = 0) {
    for (const [i, board] of queue) {
      const company = clean(board[0])
      try {
        const jobs = parseJobs(await load(endpoint(board)), board)
        const seen = new Set<string>(), hits: Hit[] = []
        for (const job of jobs) {
          if (seen.has(job.url)) continue
          seen.add(job.url)
          const hit = classify(job)
          if (hit) hits.push(remember(job,{...hit, source: board[1]}))
        }
        results[offset + i] = {company, hits, count: seen.size}
      } catch (error) {
        const message = clean((error as Error).message).slice(0, 140)
        const stale = offset + i >= boards.length && /^HTTP (404|410) /.test(message)
        results[offset + i] = {company, hits: [], count: 0, ...(stale ? {stale} : {error: message})}
      }
    }
  }
  function runBatch(batch: Board[], offset: number) {
    const queue = batch.entries()
    return Promise.all(Array.from({length: Math.min(4, batch.length)}, () => worker(queue, offset)))
  }
  const marketLoad = load === download ? undefined : load
  const remote = market && discover(market, marketLoad)
  const [directory] = await Promise.all([
    market && discoverBoards(market, boards, marketLoad), runBatch(boards, 0)
  ])
  const [discovery] = await Promise.all([remote, directory && runBatch(directory.boards, boards.length)])
  const companies = new Map<string, {company: string, roles: Hit[]}>()
  const seen = new Set<string>()
  const copies = new Set<string>()
  let duplicatePostings = 0
  function add(company: string, hit: Hit) {
    const fingerprint = fingerprints.get(hit)
    if (seen.has(hit.url) || (fingerprint && copies.has(fingerprint))) {
      duplicatePostings++
      return
    }
    if (fingerprint) copies.add(fingerprint)
    seen.add(hit.url)
    const key = company.toLowerCase()
    if (!companies.has(key)) companies.set(key, {company, roles: []})
    companies.get(key)!.roles.push(hit)
  }
  for (const {company, hits} of results) for (const hit of hits) add(company, hit)
  for (const job of discovery?.jobs ?? []) {
    const hit = classify(job)
    if (hit) add(job.company, remember(job,{...hit, source: 'Himalayas', expiresAt: job.expiresAt}))
  }
  const candidates = [...companies.values()]
  const productName = normalize(profile.product.replace(/\.(com|dev|io|app|ai)$/i,''))
  for (const candidate of candidates) {
    const self = normalize(candidate.company) === productName
    const possibleBroker = profile.serviceTerms?.length && /\b(?:agencies|staffing solutions|recruitment partners|recruitment agency|staffing agency|recruitment$)\b/i.test(candidate.company)
    if (!self && !possibleBroker) continue
    for (const role of candidate.roles) {
      role.reason = self ? 'Employer name matches the product being sold.' : 'Possible agency or intermediary. Confirm the end employer.'
      role.warning = role.reason
      role.priority = 0
      delete role.sample
      delete role.question
    }
  }
  const competitors = candidates.filter(c=>c.roles.some(r=>r.commercial?.category === 'competitor'))
    .map(({company,roles}) => {
      const role = roles.find(r=>r.commercial?.category === 'competitor')!
      return {company,title:role.title,url:role.url,source:role.source,evidence:role.commercial!.evidence}
    })
  const excluded = new Set(competitors.map(c=>c.company))
  const buyers = candidates.filter(c=>!excluded.has(c.company))
  const qualification = ai && await qualify(profile, buyers, ai)
  const rank = (hit: Hit) => hit.priority ? relevance(hit,hit.priority) :
    hit.status === 'assessed' ? 2 : hit.status === 'guarded' ? 1 : 0
  const grouped = buyers.map(({company, roles}) => {
    for (const role of roles) {
      delete role.neighbors
      delete role.passages
      if (ai && !role.priority) {
        delete role.sample
        delete role.question
      }
    }
    const [main, ...otherRoles] = roles.sort((a, b) => rank(b) - rank(a))
    return { company, ...main, otherRoles }
  }).sort((a,b) => rank(b) - rank(a) || a.company.localeCompare(b.company))
  const direct = grouped.filter(g => g.priority > 0)
  const counts: Partial<Record<Commercial['category'],number>> = profile.serviceTerms?.length ?
    {seeking:0,existing:0,internal:0,unclear:0,competitor:competitors.length} : {}
  for (const {commercial} of direct) {
    if (commercial) counts[commercial.category] = (counts[commercial.category] ?? 0) + 1
  }
  const commercialCounts = Object.keys(counts).length ? counts : undefined
  const configured = new Set(boards.map(b => clean(b[0]).toLowerCase()))
  return {
    product: profile.product, task: profile.task, suggestedBuyer: profile.buyer,
    recipe: profile.recipe, detectedSignals: profile.detectedSignals, focus: profile.focus,
    checkedAt: new Date().toISOString(), qualification, commercialCounts, competitors, duplicatePostings,
    boards: results.map(({company, count, error, stale}, i) => ({company, count, error, stale,
      discoveredBy: i >= boards.length ? 'YubHub' : undefined})),
    market: discovery && directory && {
      directory: { credit: 'Data by YubHub (https://yubhub.co)', searches: directory.searches,
        boards: directory.boards },
      source: 'Himalayas', url: 'https://himalayas.app', searches: discovery.searches,
      postings: discovery.jobs.length,
      employers: new Set(discovery.jobs.map(j => j.company.toLowerCase())).size,
      additionalCompanies: direct.filter(g => !configured.has(g.company.toLowerCase())).map(g => g.company)
    },
    postings: results.reduce((sum, r) => sum + r.count, 0) + (discovery?.jobs.length ?? 0),
    matchedCompanies: direct.length,
    shortlist: direct.slice(0, limit), review: grouped.filter(g => !g.priority)
  }
}

export type Report = Awaited<ReturnType<typeof scan>>
