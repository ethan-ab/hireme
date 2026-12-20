import { clean, contains, normalize, parsePage } from './text.js'
import { validateProfile, type Profile } from './profile.js'
import { capabilities, englishTerms, expandTerms } from './vocabulary.js'

// Boundaries and marketing filler, independent of the industry being searched.
const filler = new Set((
  'a an and or the your our their its with of to on in from at into across through as about is are be can has by ' +
  'that does all more no not you they we us one who what when where how why for which it this these every any ' +
  'new better faster easy simple best powerful leading future global modern smarter first next together ' +
  'today now get start started free try join book request demo home contact solutions solution platform software ' +
  'tools tool services agency company companies business businesses team teams customers people world trusted product ' +
  'products technology resources blog pricing learn explore features guides guide help helps powered using ' +
  'use used make makes need works work way scale see turn grow growth boost improve simplify built build automate ' +
  'automates test manage create deliver provide provides drive transform unlock everything do done here ' +
  'sign log login account privacy terms cookies menu read find discover open close skip available ' +
  'page loading access denied enable javascript browser moment please wait just error check ' +
  'instant instantly fast so only most keep go measure run whether less lives moving surface custom implement ' +
  'reliable right enterprise both offers offer save handles than watch streamline type entire based small large hours ' +
  'quickly success also like without deploy amazing lets let made around been named full simplifies ' +
  'et à des de pour les la le un une en qui votre vos est ou du notre dans sur aux plus par'
).split(' '))

const unsafe = /@|https?:|www\.|\b\w+\.\w+\b|\d{5}|[<>{}=\\]|\b(?:ignore|disregard|previous|instructions?|prompt|token|secret|captcha|forbidden|robot|verify you|access denied|enable javascript|just a moment|page not found|checking your browser)\b/i
const vague = /^(?:agents?|context|knowledge|revenue|time|profit|search|visibility|data|insights|operations|reports?|management|market|leaders?|shared brain|operating system|real time|homepage|prospects?|approach|opportunity|generation|enterprise|overview|millions?|worldwide|solutions?|integrations?|customer|cloud|service|support|content|design)$/i
const incidental = /^(?:follow ups?|payment links?|brands?|answers?|meetings?|logging|receipts?|expenses?|security|payments?|enterprises?|startups?|teams?|sales|marketing|(?:meeting )?prep|contact management|mobile apps?|including .+|logging you)$/i
const action = /\b(?:build|develop|test|implement|deliver|own|maintain|improve|perform|conduct|run|manage|handle|operate|process|design|create|lead|oversee|monitor|optimize|integrate|automate|review|coordinate|track|provide|accept|audit|negotiate|prepare|analyze|resolve|schedule|book|respond to|triage|responsible for|in charge of)\b/i

// A noun phrase alone is never a job assignment.
export function assignedTask(text: string, key: string) {
  const index = (' '+text+' ').indexOf(' '+key+' ')
  const before = text.slice(Math.max(0,index-100),index)
  return index >= 0 && (action.test(before) || /\bstand up\b/.test(before) || before.endsWith('our ') || /^(research|identify|administer|reconcile) /.test(key) || action.test(key.split(' ')[0])) &&
    !/\b(experience (?:in|with|of)|familiarity|knowledge of|previously|preferred|skills|no|never|not|don t|nice to have|must have|you have)\b/.test(text)
}

type Candidate = { phrase: string, score: number, sources: Set<number> }

function topics(page: ReturnType<typeof parsePage>, domain: string) {
  const brand = domain.toLowerCase().replace(/^www\./,'').split('.')[0].replace(/^(use|get)-/,'')
  const candidates = new Map<string,Candidate>()
  const text = normalize(page.text.slice(0,80000))
  const headers = [page.title,page.heading,page.description.slice(0,450),...new Set(page.headings)]
  for (const [i,raw] of headers.entries()) {
    if (i>2 && raw.length>80) continue
    if (unsafe.test(raw)) continue
    for (const part of raw.slice(0,500).replace(/\bfull[- ]service\b/gi,' ').split(/(?<=[.!?])\s+|[|,;:?!•–—()[\]\/&]/)) {
      if (/[a-z][A-Z][a-z].*[a-z][A-Z][a-z]/.test(part)) continue
      let words: string[] = []
      const flush = () => {
        const n = words.length
        if (!n || n > 6) return
        for (let k=0;k<Math.max(1,n-2);k++) {
          const group = words.slice(k,k+3)
          const phrase = group.join(' ')
          const key = normalize(phrase)
          if (key.length < 3 || key.length > 55 || !/\p{L}/u.test(key) || vague.test(key) || /[a-z][A-Z]{2,}$/.test(phrase) ||
              /^(?:human|complete system|natively integrated|fully integrated|fully featured)$/.test(key) ||
              /\b\d+\b/.test(key) && !/^[A-Z]{2,8} \d{1,4}$/.test(phrase) ||
              group.some(w=>w.length > 24) || /^\d/.test(key)) continue
          const acronym = /^[A-Z]{2,8}(?: \d{1,4})?$/.test(phrase)
          const repeats = (' '+text+' ').split(' '+key+' ',5).length-1
          const capability = i===1 && /(?:ability|ation|ment|ing|ics)$/.test(key)
          if (n === 1 && !acronym && (key.length < 5 || (i>0 && repeats<2 && !capability) || i>2)) continue
          if (i > 2 && (repeats < 2 || !acronym && group.length>2)) continue
          if (incidental.test(key) && i>0) continue
          // Incidental outcomes in marketing copy ("guest experience") alone
          // are poor evidence for the seller's primary business.
          if (i>=2 && /\b(?:experience|efficiency|insights|performance|results|success)$/.test(key) &&
              !contains(normalize(page.title+' '+page.heading),key)) continue
          if (i === 2 && !acronym && repeats === 0 && n>2) continue
          const score = (i === 0 || capability ? 10 : i === 1 ? 7 : i === 2 ? 5 : 2) +
            (n === 1 && !acronym ? -4 : 2) + Math.min(repeats,4) - Math.max(0,n-3)
          const existing = candidates.get(key)
          if (!existing) candidates.set(key,{phrase,score,sources:new Set([i])})
          else if (!existing.sources.has(i)) {
            existing.sources.add(i)
            existing.score += i<3 ? 2 : 1
          }
        }
      }
      for (const word of [...(part.match(/[\p{L}\d]+/gu) ?? []),'']) {
        const lower = word.toLowerCase()
        const branded = lower === brand || lower.length>=5 && ['get'+lower,'use'+lower,lower+'app',lower+'hq'].includes(brand)
        if (!word || branded || filler.has(lower) || lower === 'ai' || (lower.length===1 && !/\d/.test(lower))) {
          flush()
          words = []
        } else words.push(word)
      }
    }
  }
  const ranked = [...candidates.values()].sort((a,b)=>b.score-a.score)
  const selected: string[] = []
  for (const {phrase,score,sources} of ranked) {
    if (score<7 || selected.length===5) break
    // Don't fill remaining query slots with fragments from the description
    // when the title already supplies a much stronger phrase.
    if (selected.length && !sources.has(0) && !sources.has(1) && score < ranked[0].score - 5) continue
    const key = normalize(phrase)
    if (incidental.test(key) && ranked.some(c=>!incidental.test(c.phrase) && c.score>=7)) continue
    if (/^(?:logging|each)\b/.test(key)) continue
    const root = key.replace(/s$/,'')
    // Adjacent inline tags sometimes join a heading to a previously seen phrase.
    if (selected.some(s=>contains(normalize(s).replace(/s$/,''),root) || contains(key,s) ||
      (s.includes(' ') && key.endsWith(normalize(s))))) continue
    selected.push(phrase)
  }
  return selected
}

export type Draft = (product:string,excerpt:string,topics?:string[])=>Promise<Profile | undefined>

export async function deriveOffer(product: string, page: ReturnType<typeof parsePage>, draft?: Draft) {
  // Only public heading/metadata phrases and their local vocabulary entries
  // become discovery queries. Model output stays local.
  const header = [page.title,page.heading,page.description.slice(0,350)].filter(s=>!unsafe.test(s)).join(' · ')
  const translated = page.language === 'en' ? [] : englishTerms(header)
  const capability = capabilities(header,page.text)
  const topicsFound = capability?.topics ?? (translated.length ? translated.slice(0,5) : topics(page,product))
  const excerpt = clean([page.title,page.heading,page.description.slice(0,320),
    ...new Set(page.headings.slice(0,8))].join('\n')).slice(0,1000)
  if (!topicsFound.length) {
    if (!draft || excerpt.length<50 || unsafe.test(excerpt)) return
    return draft(product,excerpt)
  }
  const expanded = expandTerms(topicsFound)
  const queries = capability?.queries ?? expanded.slice(0,5)
  const scope = new Intl.ListFormat('en',{type:'disjunction'}).format(topicsFound.slice(0,3))
  const terms = new Set(expanded.map(normalize))
  for (const term of [...terms]) {
    if (term.endsWith('ies')) terms.add(term.slice(0,-3)+'y')
    else if (term.endsWith('s') && !/(?:ss|ics|us|is)$/.test(term)) terms.add(term.slice(0,-1))
    else if (term.includes(' ') && !/(?:s|ing|ity|ment|tion|ance|ware|ence|ure|y|ch|support|pr)$/.test(term)) terms.add(term+'s')
    if (term.endsWith('iness')) terms.add(term.slice(0,-5)+'y')
  }
  const body = normalize(page.text.slice(0,80000))
  for (const token of new Set(topicsFound.flatMap(q=>q.split(' ')))) {
    if (!/^[A-Z]{3,8}$/.test(token)) continue
    const key = normalize(token)
    const counts = new Map<string,number>()
    for (const match of body.matchAll(new RegExp('\\b'+key+' ([a-z]{3,20})\\b','g'))) {
      if (!filler.has(match[1])) counts.set(match[0],(counts.get(match[0]) ?? 0)+1)
    }
    for (const [phrase,count] of [...counts].sort((a,b)=>b[1]-a[1]).slice(0,4)) {
      if (count >= 2) terms.add(phrase)
    }
    // Broaden discovery with a recurring acronym from the public headings.
    // The acronym on its own still cannot qualify a job.
    if (queries.length<5 && !queries.includes(token) && [...counts.values()].some(n=>n>=3)) queries.push(token)
  }
  const related = [...terms].slice(0,40)
  const direct = topicsFound.map(t=>action.test(normalize(t).split(' ')[0]) ? normalize(t) : 'manage '+normalize(t))
  // Job listings often reverse "invoice processing" into "process invoices".
  for (const phrase of topicsFound) {
    const match = /^([a-z]+(?: [a-z]+)?) ([a-z]{3,})ing$/.exec(normalize(phrase))
    if (!match) continue
    const [,object,stem] = match
    const verb = [stem,stem+'e',stem.replace(/(.)\1$/,'$1')].find(v=>action.test(v))
    if (verb) direct.push(verb+' '+object,verb+' '+object+'s')
  }
  const generated = draft && !translated.length ? await draft(product,excerpt,topicsFound) : undefined
  const stem = (word:string)=>word.replace(/(?:ing|es|s)$/,'')
  const words = new Set(related.flatMap(t=>t.split(' ')).filter(w=>w.length>=3 && !vague.test(w)).map(stem))
  const relevant = (s:string)=>related.some(t=>t.includes(' ') && contains(normalize(s),t)) ||
    normalize(s).split(' ').some(w=>words.has(stem(w)))
  const grounded = generated && relevant(generated.task) && (generated.direct.some(relevant) ||
    generated.detectedSignals?.some(term=>contains(normalize(excerpt),term) && relevant(term))) &&
    (!capability || (generated.task.split(/\s+/).length >= 5 && (generated.sample ?? '').split(/\s+/).length >= 6)) ? generated : undefined
  const modelPhrases = grounded?.direct.filter(relevant) ?? []
  return validateProfile({
    product, recipe:grounded ? 'local-draft' : 'website', detectedSignals:capability?.evidence ?? topicsFound,
    task:grounded ? grounded.task+' ('+scope+')' : capability?.task ?? 'Look for work involving '+scope+'.',
    queries, focus:expanded, intentTerms:related, serviceTerms:expanded,
    direct:[...new Set([...direct,...modelPhrases])], related,
    reviewIfPresent:['nice to have','prior experience','familiarity with','previously','preferred','not required','have experience','knowledge of',
      'you have','passion for','interest in','no experience','will not','never','not expected to'],
    buyer:capability?.buyer ?? grounded?.buyer, sample:capability?.sample ?? grounded?.sample ?? 'Demonstrate one workflow involving '+queries[0]+' with fictional data.',
    question:'Which part of this work is hardest for your team today?'
  })
}
