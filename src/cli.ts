import { parseArgs } from 'node:util'
import { createInterface } from 'node:readline/promises'
import { writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { download, publicUrl } from './network.js'
import { loadProfile, readJson, recipes, suggest, type Profile } from './profile.js'
import { deriveOffer } from './offer.js'
import { boardsFrom, scan, type Report } from './scan.js'
import { clean, parsePage } from './text.js'
import { marketPlan } from './market.js'
import { categories } from './commercial.js'
import { draftFromWebsite } from './qualify.js'
import { demo, renderDemo } from './demo.js'
import { changes } from './watch.js'
import { skill } from './skill.js'

const help = [
  'HireMe · Find companies hiring for work your product can help with.',
  '',
  '  hireme demo                         offline example with fictional listings',
  '  hireme profiles                     list optional templates',
  '  hireme skill [codex|claude]          print instructions or install in this project',
  '  hireme watch --profile seo --once   show new and changed matches once',
  '  hireme alpic.ai --signal build_vs_buy',
  '  hireme https://victorious.com',
  '  hireme --offer "contract review and renewal tracking"',
  '  hireme --profile prospecting --json',
  '  hireme --profile prospecting --source market --query "sales development"',
  '  hireme --profile mine.json --boards targets.json',
  '',
  '  --offer TEXT          describe your work in public terms instead of reading a website',
  '  --profile NAME|FILE   explicitly choose a template or saved search',
  '  --signal TYPE         evaluating, build_vs_buy, cost_review, seeking, existing, internal or unclear',
  '  --once                watch once, preserving local history for the next run',
  '  --interval MINUTES    repeat watch every 60–10080 minutes (default: 1440)',
  '  --boards FILE         employer list (default: bundled boards.json)',
  '  --source MODE         all, boards or market (YubHub + Himalayas)',
  '  --query TERM          override market keywords, repeat up to 5 times',
  '  --prefer TERM         prioritize matching job text within each signal (local, repeatable)',
  '  --pages N             Himalayas pages per keyword, 1–20 (default: 3)',
  '  --wide                20 pages per keyword, all matches, up to 500 AI checks if enabled',
  '  --save-profile FILE   write a reusable profile without overwriting a file',
  '  --limit N             maximum shortlisted companies (default: 20)',
  '  --ai                  refine your task and assess roles with local AI',
  '  --ai-limit N          maximum roles to assess (default: 30, max: 500)',
  '  --yes, -y             never ask for clarification',
  '  --json                machine-readable report (one JSON line per watch check)',
  '  --csv FILE            save the displayed shortlist as a local CSV',
  '  --version, -v         show the installed version',
  '  --help, -h            show this help'
].join('\n')

async function automaticOffer(input: string | undefined, offer: string | undefined, interactive: boolean, selected?: string, ai = false) {
  const url = input ? publicUrl(/^[\w.-]+\.[a-z]{2,}(?:\/|$)/i.test(input) ? 'https://' + input : input) : undefined
  const domain = url?.hostname.replace(/^www\./, '') ?? 'Your offer'
  const draft = ai ? draftFromWebsite : undefined
  let reason = 'The page did not describe the work clearly enough.'
  if (url && offer === undefined) {
    let html: string | undefined
    try {
      html = await download(url.href, true)
    } catch (error) {
      const message = clean((error as Error).message)
      reason = message.startsWith('HTTP 403 ') ?
        domain + ' refused HireMe’s website request (HTTP 403). Job boards have not been searched yet.' :
        'Could not read the website (' + message + ').'
    }
    if (selected) {
      if (!html) throw Error(reason + ' Run with --profile alone to skip the website.')
      const profile = await loadProfile(selected)
      const site = suggest(html, domain, [profile])
      const match = site.ranked[0]
      return {...profile, product:site.product, recipe:recipes.includes(selected) ? selected : profile.recipe,
        detectedSignals:match.signals, focus:[...new Set([...(profile.focus ?? []), ...match.focus])]}
    }
    if (html) {
      const result = await deriveOffer(domain,parsePage(html),draft)
      if (result) return result
    }
  }
  if (interactive && offer === undefined) {
    const rl = createInterface({input: process.stdin, output: process.stderr})
    try {
      console.error(reason)
      offer = await rl.question('What work do you help customers do? Use public keywords only. ')
    } finally { rl.close() }
  }
  if (offer !== undefined) {
    const result = await deriveOffer(domain,{title:clean(offer),heading:'',headings:[],description:'',text:offer,language:undefined},draft)
    if (result) return result
    reason = 'Could not identify specific work in the description.'
  }
  throw Error(reason + ' Use --offer with a short public description, for example --offer "payroll processing".')
}

export function shortlistCsv(report: Report) {
  const rows = [
    ['Company','Commercial signal','Job title','Commercial evidence','Task evidence','Suggested sample',
      'Question','Buyer hypothesis','Source','Posting URL','Checked','Discovery credit','Shared terms','Change','Fictional','Reporting line'],
    ...report.shortlist.map(h => [
      h.company, h.commercial ? categories[h.commercial.category] : '', h.title,
      h.commercial?.category === 'internal' ? '' : h.commercial?.evidence ?? '', h.evidence,
      h.sample ?? '', h.question ?? '', h.reportingLine?.role ?? report.suggestedBuyer ?? '', h.source ?? '', h.url,
      report.checkedAt, report.market?.directory.credit ?? '', h.sharedTerms?.join(', ') ?? '',
      'change' in h ? String(h.change) : '', 'fictional' in report && report.fictional ? 'yes' : '', h.reportingLine?.evidence ?? ''
    ])
  ]
  const cell = (value:string) => {
    const text = clean(value)
    const safe = /^[=+@-]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"','""') + '"'
  }
  return '\uFEFF' + rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
}

type DisplayReport = Report & {
  watch?: {changes:number,matchedCompanies:number}
  signals?: string[]
}

export function render(report: DisplayReport) {
  const failed = report.boards.filter(b => b.error)
  const stale = report.boards.filter(b => b.stale)
  const market = report.market
  const ai = report.qualification
  const lines = [
    '\nHireMe / ' + report.product, report.task,
    report.postings.toLocaleString('en-US') + ' postings scanned · ' + report.matchedCompanies +
      (report.matchedCompanies === 1 ? ' company' : ' companies') + ' matched · ' + report.review.length + ' to review'
  ]
  const counts = report.commercialCounts
  if (report.duplicatePostings) lines.push('Duplicate matches removed · ' + report.duplicatePostings)
  if (report.recipe === 'local-draft' || report.recipe === 'website') {
    lines.push('Detected terms · ' + report.detectedSignals?.join(', '))
    if (report.recipe === 'local-draft' && !market) lines.push('Local draft · boards only. Use --query to include market search.')
  }
  if (report.watch) lines.push('Watch · '+report.watch.changes+' new or changed out of '+report.watch.matchedCompanies+' matches')
  if (report.signals) lines.push('Showing signals · '+report.signals.join(', '))
  if (counts && !report.watch && Object.keys(counts).length > 1) {
    if (report.signals) lines.push('All signals before filtering')
    for (const k of Object.keys(categories) as (keyof typeof categories)[]) {
      if (counts[k] !== undefined) lines.push(categories[k] + ': ' + counts[k])
    }
  }
  if (report.shortlist.length < report.matchedCompanies) lines.push('Showing ' + report.shortlist.length + ' of ' +
    report.matchedCompanies + ' · use --limit ' + report.matchedCompanies + ' for all')
  if (ai) {
    lines.push('Local AI · ' + ai.evaluated + ' roles assessed · ' + ai.promoted + ' promoted · ' +
      ai.demoted + ' downgraded · ' + ai.guarded + ' flagged by rules · ' + ai.pending + ' pending')
    if (ai.failed) lines.push('Incomplete assessment: ' + ai.failed + ' model failures')
    if (ai.decisions) lines.push('Commercial signals retained by rules, outside AI review · ' + ai.decisions)
  }
  const coverage: string[] = []
  if (report.boards.length) coverage.push((report.boards.length - failed.length - stale.length) + '/' + report.boards.length + ' employer boards')
  if (stale.length) lines.push('Skipped outdated directory links: ' + stale.map(b => b.company).join(', '))
  if (failed.length) lines.push('Incomplete coverage: ' + failed.map(b => b.company + ' (' + b.error + ')').join(', '))
  if (market) {
    coverage.push(market.directory.boards.length + ' discovered boards · ' + market.directory.credit)
    coverage.push('Himalayas · ' + market.url + ' · ' + market.postings + ' remote postings across ' + market.employers + ' employers')
    coverage.push('Searched: ' + market.searches.map(s => s.query).join(', '))
    for (const search of [...market.searches, ...market.directory.searches]) {
      if (search.error) lines.push('Incomplete coverage: ' + search.query + ' (' + search.error + ')')
    }
    if (!report.signals && report.boards.some(b => !b.discoveredBy) && market.additionalCompanies.length) {
      coverage.push('Beyond your boards (' + market.additionalCompanies.length + '): ' +
        market.additionalCompanies.slice(0, 5).join(', ') + ' · see --limit ' + report.matchedCompanies)
    }
  }
  report.shortlist.forEach((hit,i) => {
    const change = 'change' in hit ? '[' + hit.change + '] ' : ''
    const signal = hit.commercial
    lines.push('', String(i+1).padStart(2,'0') + '  ' + change + hit.company, '    ' + hit.title, '')
    if (signal) lines.push('    ' + categories[signal.category] + (hit.intentSource === 'local-ai' ? ' · local AI interpretation' : ''), '    “' + signal.evidence + '”')
    if (signal?.evidence !== hit.evidence) lines.push('    Task · “' + hit.evidence + '”')
    if (hit.sample) lines.push('', '    Opportunity', '    ' + hit.sample)
    const buyer = hit.reportingLine?.role ?? report.suggestedBuyer
    if (buyer) lines.push('    Possible buyer · ' + buyer + (hit.reportingLine ? ' (reporting manager)' : ' (profile suggestion)'))
    if (hit.question) lines.push('    Ask · ' + hit.question)
    lines.push('    Source ↗ ' + hit.url)
    if (hit.assessment) lines.push('    Task fit: ' + (hit.rulePriority ? 'direct duty' : 'moved from review') +
      ' · matched “' + hit.phrase + '”')
    if (hit.tools) lines.push('    Tools mentioned: ' + hit.tools.join(', '))
    if (hit.sharedTerms?.length) lines.push('    Shared terms: ' + hit.sharedTerms.join(', '))
    if (hit.otherRoles.length) lines.push('    Additional roles in JSON: ' + hit.otherRoles.length)
  })
  if (!report.shortlist.length) lines.push(failed.length + stale.length === report.boards.length && !market?.searches.some(s => s.pages)
    ? '\nNo boards available. Check connectivity and enabled sources.'
    : report.watch ? '\nNo new or changed matches in the sources checked.'
    : report.signals ? '\nNo shortlisted companies matched the selected signals.'
    : ai ? '\nNo assessed matches qualified. Check the review list and assessment coverage.'
    : '\nNo direct matches. Try different role keywords, task phrases or boards.')
  if (report.review.length && !report.watch && !report.signals) {
    lines.push('\nReview separately · use --json for all evidence and roles')
    for (const r of report.review.slice(0,5)) lines.push('  ' + r.company + ' · ' + r.title + ' · ' + r.reason + '\n  ' + r.url)
  }
  if (report.competitors.length && !report.watch) {
    lines.push('\n🔴 Likely client-service firms excluded · use --json for all evidence')
    for (const h of report.competitors.slice(0,5)) lines.push('  ' + h.company + ' · ' + h.title + '\n  ' + h.url)
  }
  if (coverage.length) lines.push('', ...coverage)
  return lines.join('\n').replace(/[^\S\n]+$/gm, '').replace(/[^\P{Cc}\n]|\p{Cf}/gu, ' ')
}

export async function main() {
  const {values, positionals} = parseArgs({allowPositionals: true, options: {
    help: {type: 'boolean', short: 'h'}, version: {type:'boolean',short:'v'},
    json: {type: 'boolean'}, yes: {type: 'boolean', short: 'y'},
    profile: {type: 'string'}, offer: {type:'string'}, boards: {type: 'string'}, limit: {type: 'string'},
    source: {type: 'string'}, query: {type: 'string', multiple: true}, pages: {type: 'string'}, wide: {type:'boolean'},
    ai: {type:'boolean'}, 'ai-limit': {type:'string'}, prefer:{type:'string',multiple:true},
    'save-profile': {type: 'string'}, csv:{type:'string'},
    signal:{type:'string',multiple:true}, once:{type:'boolean'}, interval:{type:'string'}
  }})
  if (values.version) return console.log('hireme '+(await readJson(new URL('../package.json',import.meta.url))).version)
  if (values.help || (!positionals.length && !values.profile && values.offer === undefined)) return console.log(help)
  const watching = positionals[0] === 'watch'
  if (watching) positionals.shift()
  if (!watching && (values.once || values.interval !== undefined)) throw Error('Use --once or --interval with watch.')
  if (values.once && values.interval !== undefined) throw Error('Choose --once or --interval.')
  const minutes = Number(values.interval ?? 1440)
  if (!Number.isInteger(minutes) || minutes < 60 || minutes > 10080) throw Error('--interval must be 60–10080 minutes.')
  if (watching && !values.once && values.csv) throw Error('Use --once for a single CSV export.')
  if (positionals[0] === 'skill' || positionals[0] === 'profiles') {
    const listing = positionals[0] === 'profiles'
    if (watching || positionals.length > (listing ? 1 : 2) ||
        Object.keys(values).some(key=>key !== 'json' || !listing)) throw Error('Use hireme profiles [--json] or hireme skill [codex|claude].')
    if (!listing) return console.log(await skill(positionals[1]))
    const offers = await Promise.all(recipes.map(async name=>{
      const {task,serviceTerms} = await loadProfile(name)
      return {name,task,commercial:Boolean(serviceTerms?.length)}
    }))
    return console.log(values.json ? JSON.stringify(offers,null,2) :
      offers.map(o=>o.name.padEnd(18)+o.task+(o.commercial ? ' [signals]' : '')).join('\n'))
  }
  const offline = positionals[0] === 'demo'
  if (offline && Object.keys(values).some(k=>!['limit','json','csv','signal','once','interval','yes'].includes(k))) {
    throw Error('Demo uses fictional SEO listings. Omit website and live scan options.')
  }
  if (values.offer !== undefined && values.profile) throw Error('Choose either --offer or --profile.')
  if (!positionals.length && !values.profile && values.offer === undefined) throw Error('Supply a URL, --offer, --profile or demo.')
  if (positionals.length > 1) throw Error('Supply at most one URL.')
  const limit = Number(values.limit ?? (values.wide || watching ? Number.MAX_SAFE_INTEGER : 20))
  const signals = values.signal && [...new Set(values.signal)].sort()
  const filters = Object.keys(categories).filter(k=>k !== 'competitor')
  if (signals?.some(s=>!filters.includes(s))) throw Error('Use --signal ' + filters.join(', ') + '.')
  const aiLimit = Number(values['ai-limit'] ?? (values.wide ? 500 : 30))
  if (values['ai-limit'] !== undefined && !values.ai) throw Error('Use --ai with --ai-limit.')
  if (!Number.isInteger(aiLimit) || aiLimit < 1 || aiLimit > 500) throw Error('--ai-limit must be between 1 and 500.')
  if (!Number.isSafeInteger(limit) || limit < 1) throw Error('--limit must be a positive integer.')
  if (values.source && !['all','market','boards'].includes(values.source)) throw Error('Use --source all, market or boards.')
  if (values.source === 'market' && values.boards) throw Error('Use --source all to include --boards.')
  const interactive = Boolean(process.stdin.isTTY && process.stderr.isTTY && !values.json && !values.yes)
  const profile: Profile = offline ? await loadProfile('seo') : !positionals.length && values.profile ?
    await loadProfile(values.profile) : await automaticOffer(positionals[0],values.offer,interactive && !watching,values.profile,values.ai)
  if (values.prefer) {
    const terms = [...new Set(values.prefer.map(clean))]
    if (terms.length>10 || terms.some(t=>t.length>100 || !/[\p{L}\p{N}]/u.test(t))) throw Error('Use up to 10 --prefer terms of 1–100 characters.')
    profile.prefer = terms
  }
  if (signals?.some(s=>!['build_vs_buy','evaluating','cost_review'].includes(s)) && !profile.serviceTerms?.length) throw Error('This profile supports --signal build_vs_buy, evaluating or cost_review. See hireme profiles.')
  const terms = values.query ?? profile.queries ?? []
  const source = offline ? 'boards' : values.source ?? (values.query || (!values.boards && terms.length) ? 'all' : 'boards')
  if (source === 'boards' && (values.query || values.pages)) throw Error('Use --source all or market with --query or --pages.')
  const boards = offline || source === 'market' ? [] : boardsFrom(await readJson(values.boards ?? new URL('../boards.json', import.meta.url)))
  const market = source === 'boards' ? undefined : marketPlan(terms, Number(values.pages ?? (values.wide ? 20 : 3)))
  if (market) profile.queries = market.queries
  if (values['save-profile']) {
    await writeFile(values['save-profile'], JSON.stringify(profile, null, 2) + '\n', {flag: 'wx', mode: 0o600})
  }
  if (!values.json) {
    if (profile.recipe === 'website' || profile.recipe === 'local-draft') console.error(profile.product + ' · ' + profile.task)
    if (boards.length) console.error('Checking ' + boards.length + ' public job boards…')
    if (market) console.error('Searching YubHub and Himalayas for ' + market.queries.join(', ') + '…')
  }
  const ai = values.ai ? {limit:aiLimit, progress: values.json ? undefined :
    (done:number, total:number) => console.error('Assessing role ' + done + '/' + total + ' locally…')} : undefined
  const search = {offline,site:positionals[0],profile,boards,market,aiLimit:ai?.limit,signals}
  do {
    const result = offline ? await demo() : await scan(profile, boards, Number.MAX_SAFE_INTEGER, undefined, market, ai)
    const partial = Boolean(result.qualification?.failed || result.boards.some(b => b.error) ||
      result.market?.searches.some(s => s.error) || result.market?.directory.searches.some(s => s.error))
    const matches = signals ? result.shortlist.filter(h=>h.commercial && signals.includes(h.commercial.category)) : result.shortlist
    const diff = watching ? await changes(search,matches,limit) : undefined
    const report = {...result,partial,signals,
      matchedCompanies:diff?.total ?? matches.length,
      shortlist:diff?.shortlist ?? matches.slice(0,limit),
      watch:diff && {changes:diff.total,matchedCompanies:matches.length}}
    if (values.csv) await writeFile(values.csv,shortlistCsv(report),{flag:'wx',mode:0o600})
    if (values.json) console.log(JSON.stringify(report,null,watching ? undefined : 2))
    else if (offline && !watching) console.log(renderDemo(report))
    else console.log((offline ? 'Fictional demo · ' : '') + render(report))
    await diff?.save()
    process.exitCode = partial ? 2 : 0
    if (!watching || values.once) break
    if (!values.json) console.error('Next check in '+minutes+' minutes. Press Ctrl+C to stop.')
    await sleep(minutes*60_000)
  } while (true)
}
