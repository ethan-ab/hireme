import { contains, normalize } from './text.js'

export const categories = {
  seeking: '🟢 Seeking a provider',
  evaluating: '🟠 Evaluating tools or providers',
  build_vs_buy: '🟠 Considering external solutions · build vs. buy',
  cost_review: '🟠 Reviewing provider costs',
  existing: '🟢 Agency or vendor involvement',
  internal: '🟡 Hiring internally · no external signal',
  competitor: '🔴 Agency serving clients',
  unclear: '⚪ Check relationship'
}

export type Category = keyof typeof categories
export type Commercial = { category: Category, evidence: string }
export const commercialRank = { seeking: 7, evaluating: 6, build_vs_buy: 5, cost_review: 4, existing: 3, internal: 2, unclear: 1, competitor: 0 }

const provider = /\b(agenc(?:y|ies)|vendors?|consultanc(?:y|ies)|service providers?|external partners?|freelancers?|consultants?|external recruiters?|search firms?|3pl partners?|(?:3pl|third party logistics) providers?)\b/
const unrelated = /\b(government|federal|regulatory) agenc|unsolicited|agency resumes|agency submissions|high agency|equal opportunity|privacy policy|background checks?|agencies please|recruitment events?/
const negative = /\b(no|not|never|without|avoid|don t|doesn t|won t|previously|used to|former|instead of|rather than|move away from|bring in house|bringing in house|if needed|as needed|when needed|may include)\b/
const qualification = /\b(experience|experienced in|familiarity|knowledge|track record|proven|ability to|preferred|a plus|skills in|background in|your background|nice to have|years? (?:of |in |working )|in house or agency|agency or in house)\b/
const clientDelivery = /\b(?:client websites?|client accounts?|our clients websites?|our clients organic|our clients seo|clients seo|seo clients|portfolio of (?:\w+ ){0,4}clients|across multiple clients|for (?:our |assigned |multiple )?clients|client seo|multiple client sites|client campaigns|client sites|clients campaigns)\b/
const intermediary = /\b(?:our client (?:is|a|seeks|needs|wants)|on behalf of (?:our|a|the) client|for one of our clients|one of our clients is (?:looking|seeking|hiring)|recruiting for (?:a|our) client|our (?:\w+ ){1,4}client is (?:looking|seeking|hiring)|our client s team|our client based in|client of ours|client interview)\b/
const ongoing = /\b(manag(?:e|es|ing)|direct|oversee|coordinate|brief|supervise|work(?:ing)? (?:closely )?with|partner(?:ing)? with|collaborat(?:e|ing) with|supported by|support from|in partnership with|budget for|allocat(?:e|ing)|pay|spend on|invest in|hold accountable|maintain relationships with)\b/
const transition = /\b(?:bring|bringing|moving|move|taking|take|transitioning|transition)\b.{0,65}\bin house\b|\b(?:replace|replacing|phase out|part ways with) (?:our |the )?(?:\w+ ){0,3}(?:agenc|vendor)/

// A choice of implementation is weaker evidence than a supplier request.
// Only use a decision assigned to this team and tied to the same subject.
const choice = /\bbuild(?:ing)? (?:\w+ ){0,5}?(?:vs|versus|or) (?:buy|buying|adopt|adopting|purchase|purchasing|outsource|outsourcing)\b/
const decision = /\b(?:decid(?:e|ing)|evaluat(?:e|ing)|assess(?:ing)?|weigh(?:ing)?|choose|choosing|determine|determining|lead|own|drive|make|making|recommend|guide|consider(?:ing)?)\b/
const outOfScope = /\b(?:past|prior|previous|history of|made|decided|evaluated|already|used to|resume|should have|must have|clients?|customers?|advising|advise|help others|interview|hypothetical|no|isn t|aren t|cannot|can t|won t|don t|didn t|would|could|might|may|instead of)\b/

export function buildDecision(lines: string[], terms: string[]): Commercial | undefined {
  for (const line of lines) {
    if (!/build/i.test(line)) continue
    for (const clause of line.split(/[;•]/)) {
      const text = normalize(clause)
      const match = choice.exec(text)
      if (!match || negative.test(text) || qualification.test(text) || outOfScope.test(text) || clause.endsWith('?')) continue
      const before = text.slice(0,match.index)
      if (!decision.test(before.slice(-100))) continue
      // Separate coordinated duties ("own SEO and decide whether to build or buy payroll").
      const left = before.split(/\band (?=decide|choose|assess|evaluate|weigh|determine|make|lead|own|drive)/).at(-1)!
      const right = text.slice(match.index+match[0].length).split(/\band (?:build|own|manage|maintain|improve|develop|support|lead|run)\b/)[0]
      // When the object is explicit, a different subject elsewhere in the
      // sentence (e.g. a security review) cannot qualify that decision.
      const object = /^ (?:evaluations? |decisions? |assessments? )?(?:for|on|of) (.+)/.exec(right)
      const nearby = object ? object[1].split(/\b(?:then|while|before|after|including)\b/)[0].slice(0,90)
        : left.slice(-90) + match[0] + right.slice(0,90)
      const scoped = nearby.replace(/\b(?:security|compliance|legal) (?:reviews?|tradeoffs?|requirements?|considerations?)\b/g,'')
      if (terms.some(term=>contains(scoped,term))) {
        return {category:'build_vs_buy',evidence:clause.trim()}
      }
    }
  }
}

export function intermediaryEvidence(lines: string[]) {
  return lines.find(line => /\bclient/i.test(line) && (intermediary.test(normalize(line)) ||
    /\b(?:our client companies|at our client\b|client information\s*[-:]|support (?:[\w-]+ ){1,3}clients with|placed with (?:a|our) client)\b/i.test(line)))
}

// Search the whole posting for indirect decisions, even when the matched
// duty is far away. Only return original sentences for local classification.
export function evaluationPassages(lines: string[], terms: string[], duty: string) {
  const anchors = new Set(normalize(duty).split(' ').filter(w=>w.length >= 6 &&
    !/^(?:manage|service|support|customers?|business|systems?|process|working|provide|solutions?|including|develop|platforms?|product|through|across|agents?|design|implementation|review|quality|security|performance|enterprise|engineering|internal|external|responsible|technical|compliance|automation|experience|delivering|ensure)$/.test(w)))
  const passages: string[] = []
  for (const line of lines) {
    if (line.length>700 || !/assess|evaluat|compar|choos|select|decid|replac|review|explor/i.test(line)) continue
    const text = normalize(line)
    if (line.endsWith('?') || negative.test(text) || qualification.test(text) || outOfScope.test(text) ||
        /\b(?:ignore|instructions?|prompt|hypothetical|if|candidate|interview|your background)\b/.test(text)) continue
    // A broad verb and noun anywhere on a line ("evaluate accuracy ... tool
    // calls") is far too weak. Require a choice about a new or alternative tool.
    const choice = /\b(?:assess(?:ing)?|evaluat(?:e|ing)|compar(?:e|ing)|select(?:ing)?|explor(?:e|ing)|review(?:ing)?) (?:the (?:fit|suitability|viability) of )?(?:new|additional|alternative|potential|replacement|competing|different|third party|external) (?:\w+ ){0,4}(?:tools?|platforms?|systems?|solutions?|software|vendors?|providers?|alternatives?)\b/.exec(text)
    if (!choice || /\b(?:then|while|and|before|after)\b/.test(choice[0])) continue
    if (!terms.some(term=>contains(text,term)) && !text.split(' ').some(w=>anchors.has(w))) continue
    passages.push(line)
    if (passages.length===4) break
  }
  return passages
}

// A stack review may be several bullets away from the work. Require the
// decision itself to name the subject. A generic budget or tool list won't do.
export function supplierDecision(lines: string[], terms: string[], duty: string): Commercial | undefined {
  let cost: Commercial | undefined
  for (const line of lines) {
    if (!/evaluat|compar|assess|replac|buy|cost|spend|credit|pricing/i.test(line)) continue
    for (const clause of line.split(/[;•]/)) {
      const text = normalize(clause)
      if (negative.test(text) || qualification.test(text) || outOfScope.test(text) ||
          /\b(?:might|should|if|help other|replaced|compared|alternatives to our product)\b/.test(text) || clause.trim().endsWith('?')) continue
      const selection = /\b(?:evaluat(?:e|ing)|compar(?:e|ing)|assess(?:ing)?|replac(?:e|ing)|decide what to (?:keep|replace))\b/.exec(text)
      const costs = /\b(?:monitor|manage|review|reduce|track|optimize|audit|measure|lower|analyze)\b/.exec(text)
      const verb = selection ?? costs
      if (!verb) continue
      const object = text.slice(verb.index+verb[0].length).trim()
        .replace(/^(?:integrate |select )?and (?:maintain|integrate|implement|select) /,'')
        .split(/\b(?:then|while|before|after|and (?:own|manage|run|build|process|develop|review|maintain|improve|support|implement))\b/)[0].slice(0,200)
      const stack = /\b(?:tool stack|tech stack|replace or buy|tools to (?:keep|replace|buy))\b/.test(object)
      const subject = stack || !selection ? object : object.split(/\b(?:and|including|such as|with|while|to|before|after)\b/)[0].slice(0,90)
      const scoped = terms.some(term=>contains(subject,term))
      // Short forms such as "enrichment" are meaningful in a tool list
      // only with independent evidence of that specific service in the job.
      const shorthand = /\benrichment\b/.test(subject) && terms.some(t=>/\benrichment\b/i.test(t)) && /\benrichment\b/i.test(duty)
      if (!scoped && !shorthand) continue
      const vendor = /\b(?:vendors?|providers?|agencies|suppliers?|software|tools?|platforms?|solutions?|systems?)\b/
      if (selection && (vendor.test(subject) || (stack && /\bbuy\b/.test(subject)))) {
        return {category:'evaluating',evidence:clause.trim()}
      }
      if (costs && /\b(?:costs?|spend|fees|pricing|credits)\b/.test(object) &&
          /\b(?:vendors?|providers?|subscriptions?|licenses?|software|platforms?|api costs|credits)\b/.test(object)) {
        cost ??= {category:'cost_review',evidence:clause.trim()}
      }
    }
  }
  return cost
}

// Match the object of the purchasing verb before stripping punctuation.
// A comma or parenthesis cannot turn "venue sourcing, vendor ..." into a request.
const request = /\b(?:seek(?:ing)?|looking for|source|sourcing|select|appoint|hire|hiring|engage|looking to engage|onboard|procure|find|shortlist|invite proposals from|solicit proposals from|partner selection for|keen to partner with|looking to partner with) (.+)/
const modifiers = /^(?:(?:an?|our|new|external|speciali[sz]ed|technical|digital|marketing|search|organic|qualified|experienced|next|third party|and|select|onboard|service|consulting|replacement|talented|freelance) )*$/
const jobNoun = /^(?:(?:project|program|partnerships?|marketing|growth|success|senior) )?(?:account|manager|experience|background|owner|director|lead|liaison|specialist|sales|side|team|relations|representative|coordinator|management|coordination|operations|recruiter|executive|analyst|strategist|workflows)\b/

function seekingProvider(sentence: string, terms: string[]) {
  for (const clause of sentence.split(/[,;:!?()[\]•]/)) {
    const text = normalize(clause)
    if (!terms.some(term => contains(text,term))) continue
    if (/\b(?:issu(?:e|ing)|launch(?:ing)?|publish(?:ing)?|open(?:ing)?|releas(?:e|ing)) (?:\w+ ){0,5}(?:rfp|request for proposals?|tender)\b/.test(text) ||
        /\b(?:invit(?:e|ing)|solicit(?:ing)?|accept(?:ing)?) proposals (?:for|from|to)\b/.test(text)) return true
    const object = request.exec(text)?.[1]
    if (!object) continue
    const noun = provider.exec(object)
    if (!noun) continue
    const before = object.slice(0,noun.index)
    const after = object.slice(noun.index + noun[0].length).trim()
    if (jobNoun.test(after)) continue
    for (const term of terms) {
      if (!contains(object,term)) continue
      const prefix = (' ' + before).replace(' ' + term + ' ', ' ').trimStart()
      if (modifiers.test(prefix) && (contains(before + noun[0],term) ||
          /^(?:for|to|speciali[sz]ing in|who|that|with expertise in)\b/.test(after))) return true
    }
  }
  return false
}

export function commercial(lines: string[], serviceTerms: string[], task: string): Commercial {
  const terms = serviceTerms.map(normalize)
  const inScope = (text: string) => terms.some(term => contains(text,term))
  const recruiting = inScope('staffing recruitment recruiting')
  const marketing = inScope('seo paid media graphic design web design video editing digital pr generative engine optimization')
  const deliversToBrands = marketing && lines.some(line=>/\bour client brands\b/i.test(line))
  const broker = intermediaryEvidence(lines)
  if (broker) return {category:'unclear',evidence:broker}
  if (inScope('payroll processing payroll')) {
    const delivery = lines.find(line=>/\b(?:our clients and their employees|(?:process|run|execute|manage) (?:\w+ ){0,3}payroll\b.{0,70}\bfor (?:our |all )?(?:customers|clients))\b/.test(normalize(line)))
    if (delivery && lines.some(line=>/\b(?:payroll|hr|employment) platform\b|\bemployer of record\b|\bpayroll services\b|\bfor all customers\b/i.test(line))) {
      return {category:'competitor',evidence:delivery}
    }
  }
  let seeking: string | undefined, existing: string | undefined, unclear: string | undefined
  let moving: string | undefined
  for (const raw of lines) {
    for (const sentence of raw.split(/(?<=[.!?])(?=[A-Z])|(?:\s*[•●]\s*)/)) {
      if (!/agenc|client|vendor|freelanc|consult|provider|partner|rfp|proposals?|tender|recruiter|search firm|in.house|3pl|third.party logistics/i.test(sentence)) continue
      const text = normalize(sentence)
      if (unrelated.test(text)) continue
      const scoped = inScope(text)
      if (deliversToBrands && /\bagency\b/.test(text) && /\b(?:advertising|marketing|creative|video)\b/.test(text) &&
          !qualification.test(text)) return {category:'competitor',evidence:sentence}
      if (inScope('bookkeeping') && /\b(?:client s financial records|financial records for client accounts|accounting (?:tasks |services )?for our clients|clients books)\b/.test(text)) {
        return {category:'competitor',evidence:sentence}
      }
      if (/\b(?:internal|in house) (?:\w+ ){0,2}agency\b/.test(text)) continue
      if (!inScope('paid media paid search paid social ppc') &&
          /\b(?:paid media|paid search|paid social|ppc) (?:agenc|vendor)/.test(text)) continue
      if (transition.test(text) && (scoped || provider.test(text))) moving ??= sentence
      if (qualification.test(text.replace(/\b(web|user|customer|digital) experience\b/g,''))) continue
      if (negative.test(text.replace('without formal authority',''))) {
        if (scoped && provider.test(text)) unclear ??= sentence
        continue
      }
      const identity = /\b(?:we are|we re|is|join) (?:an? |the |our )(?:\w+ ){0,6}(?:agency|consultancy|firm)\b/.exec(text)
      if ((identity && (inScope(identity[0]) || (marketing && /\b(marketing|digital|creative|advertising|growth|performance) agency\b/.test(identity[0])))) ||
          (clientDelivery.test(text) && (scoped || (marketing && /\b(campaigns|websites?|organic)\b/.test(text))))) {
        return {category:'competitor',evidence:sentence}
      }
      if (marketing && scoped && /\b(?:client brand|client visibility|for client brands|our clients|clients websites|tailored to client objectives)\b/.test(text)) {
        return {category:'competitor',evidence:sentence}
      }
      if (!scoped) {
        if (/\b(?:external agencies|agency partners|specialized agencies)\b/.test(text)) unclear ??= sentence
        continue
      }
      if (recruiting && /\b(event|venue|catering|shift|scheduling|workforce planning|conference|onsite logistics)\b/.test(text)) continue
      if (seekingProvider(sentence,terms)) {
        seeking ??= sentence
        continue
      }
      if (inScope('third party logistics 3pl') && /\b(?:3pl|third party logistics) (?:providers?|warehouses?|partners?)\b/.test(text) &&
          /\b(?:oversight|manage|coordinate|managing|oversee|work with|working with)\b/.test(text)) {
        existing ??= sentence
        continue
      }
      if (!provider.test(text)) continue
      // Paying invoices or tracking suppliers in a budget isn't evidence
      // that an outside supplier performs the matched task.
      if (!provider.test(text.replace(/\bvendor (?:invoices?|payments?|bills?|expenses?|relationships?|records?|accounts?|onboarding|to warehouse)\b/g,''))) continue
      if (/\b(?:telecom|telecommunications) expense management\b/.test(text) && !terms.some(t=>/\btelecom/.test(t))) continue
      unclear ??= sentence
      if (/\b(?:sourcing|planning|procurement)\s*[,;]\s*(?:agency|vendor)\s+(?:management|coordination)/i.test(sentence)) continue
      if (/\b(agency client|agency content|agency account|agency side|agency team|vendor stack|agency liaison|agency workflows|vendor management skills)\b/.test(text)) continue
      // Recruiting teams also pay for events and software. Only a recruiting
      // provider named as such supports an external search relationship.
      if (recruiting && !/\b(?:(?:recruiting|recruitment|staffing|executive search|talent acquisition) (?:agencies|agency|firms?)|external recruiters?|search firms?)\b/.test(text)) continue
      const linked = sentence.split(/[,;•]/).some(clause=>terms.some(term => {
        const parts = (' ' + normalize(clause) + ' ').split(' ' + term + ' ')
        return parts.length > 1 && parts.some((part,i) =>
          (i > 0 && provider.test(part.split(' ').slice(0,7).join(' '))) ||
          (i < parts.length - 1 && provider.test(part.split(' ').slice(-7).join(' '))))
      }))
      const incumbent = /\b(?:our|existing|current|incumbent) (?:\w+ ){0,3}(?:agency|agencies|vendors?|service providers?|freelancers?|external recruiters?)\b/.test(text)
      const partnerBrief = /\b(?:our|external) agency partners to (?:set|manage|run|develop|execute|lead)\b/.test(text)
      if ((linked || partnerBrief || terms.some(term => provider.test(term) && contains(text,term))) &&
          (incumbent || ongoing.test(text))) existing ??= sentence
    }
  }
  if (seeking) return {category:'seeking',evidence:seeking}
  if (moving) return {category:'unclear',evidence:moving}
  if (existing) return {category:'existing',evidence:existing}
  if (unclear) return {category:'unclear',evidence:unclear}
  return {category:'internal',evidence:task}
}
