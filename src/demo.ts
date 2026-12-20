import { loadProfile } from './profile.js'
import { scan, type Board, type Report } from './scan.js'
import type { Category } from './commercial.js'

// The listings are fictional. Use the same matcher and grouping as a live search.
const fixtures = [
  ['Pine & Loom', 'Growth lead', 'We’re looking for an SEO agency to help migrate our site. Own technical SEO throughout the migration.'],
  ['Cedar Bikes', 'Head of growth', 'Manage our existing SEO agency and review monthly reporting.'],
  ['Finch Maps', 'SEO specialist', 'Own technical SEO for our product pages.'],
  ['Iris Creative', 'SEO strategist', 'Manage technical SEO for our clients.']
]

export async function demo() {
  const boards: Board[] = fixtures.map(([name],i)=>[name,'ashby','fixture'+i])
  const load = async (url: string) => {
    const i = Number(url.split('fixture').at(-1))
    const [,title,descriptionPlain] = fixtures[i]
    return JSON.stringify({jobs:[{title,descriptionPlain,jobUrl:'https://example.org/jobs/'+i}]})
  }
  const result = await scan(await loadProfile('seo'), boards, fixtures.length, load)
  return {...result,fictional:true}
}

const labels: Record<Category, [string,number]> = {
  seeking: ['Seeking a provider',92],
  evaluating: ['Evaluating providers',93],
  cost_review: ['Reviewing costs',93],
  build_vs_buy: ['Build vs. buy',93],
  existing: ['Uses an agency',96],
  internal: ['Hiring internally',93],
  unclear: ['Check relationship',90],
  competitor: ['Competitor · excluded',91]
}

export function renderDemo(report: Report & {signals?: string[]}, color = process.stdout.isTTY && !process.env.NO_COLOR) {
  const paint = (code:number, text:string) => color ? '\x1b['+code+'m'+text+'\x1b[0m' : text
  const lines = [paint(95,report.product)+'  /  '+report.postings+' fictional postings  /  offline']
  function row(company:string, category:Category, evidence:string) {
    const [label,code] = labels[category]
    lines.push('',paint(code,'●')+'  '+paint(1,company.padEnd(19))+paint(code,label),
      '   “'+evidence+'”')
  }
  for (const hit of report.shortlist) {
    const signal = hit.commercial!
    row(hit.company,signal.category,signal.evidence)
  }
  if (!report.signals) {
    for (const hit of report.competitors) row(hit.company,'competitor',hit.evidence)
  }
  const [first] = report.shortlist
  if (!first) lines.push('', 'No fictional listings match this filter.')
  else if (report.shortlist.length === 1) {
    lines.push('',paint(95,'   Role'), '   '+first.title)
    if (first.sample) lines.push('',paint(95,'   Suggested sample'), '   '+first.sample)
    if (first.question) lines.push('',paint(95,'   Ask '+first.company), '   '+first.question)
  } else if (first.question) lines.push('',paint(95,'Ask '+first.company)+'  '+first.question)
  return lines.join('\n')
}
