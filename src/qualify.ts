import { draftProfile, type Profile } from './profile.js'
import type { Hit } from './scan.js'
import { clean, contains, normalize } from './text.js'
import { commercialRank } from './commercial.js'

export type Input = {
  task: string, criteria?: string, title: string, before: string, quote: string, after: string
}
export type Verdict = { label: 'direct' | 'skill' | 'adjacent' | 'unrelated' }
export type Reviewer = {
  assess: (input: Input) => Promise<Verdict>
  chooseEvaluation?: (input: {task:string, duty:string, passages:string[]}) => Promise<number>
  close: () => Promise<void>
}
export type Qualification = {
  limit: number
  open?: () => Promise<Reviewer>
  progress?: (done: number, total: number) => void
}

async function openLocal(): Promise<Reviewer & {draft:(page:string,topics?:string[])=>Promise<Record<string,string>>}> {
  try {
    const {openReviewer} = await import(new URL('../ai/local.mjs', import.meta.url).href)
    return await openReviewer()
  } catch (error) {
    throw Error('Could not start local AI. Run npm run setup:ai and check that your platform supports the runtime. ' +
      clean((error as Error).message).slice(0,160))
  }
}

export async function draftFromWebsite(product: string, excerpt: string, topics?: string[]) {
  const model = await openLocal()
  try {
    const fields = await model.draft(excerpt,topics)
    // Keep the page-derived search when the model cannot substantiate its draft.
    try { return draftProfile(product,excerpt,fields) }
    catch { return undefined }
  } finally { await model.close() }
}

function inspect(profile: Profile, role: Hit) {
  const text = normalize(role.evidence)
  // Preserve brand capitalization so ordinary words such as "outreach" don't
  // turn into claims about the employer's software.
  const mentions = (profile.tools ?? []).filter(tool =>
    contains(text, tool) && role.evidence.includes(tool))
  if (mentions.length) role.tools = mentions
  const name = normalize(profile.product.replace(/\.(com|dev|io|app|ai)$/i,''))
  if (profile.tools?.some(tool => normalize(tool) === name && contains(text, tool))) {
    return 'Product already mentioned. Verify existing use before pitching.'
  }
  if (role.warning) return 'Check exclusion or qualification: “' + role.warning + '”'
  if (/^(experience|knowledge|expertise|familiarity|proficiency|understanding|hands on experience|you can|you have|skills|nice to have)\b/.test(text)) {
    return 'Describes a qualification. Verify actual responsibilities.'
  }
  const actionable = profile.promotionActions?.length
    ? profile.promotionActions.some(s => contains(text,s)) : action.test(role.evidence)
  if (!role.rulePriority && (!actionable ||
      (profile.promotionSignals?.length && !profile.promotionSignals.some(s => contains(text,s))))) {
    return 'Related work without a specific task signal.'
  }
  if (/\b(not expected to|never required to|will never|does not|won t|no need to|don t|not your job to)\b/.test(text)) {
    return 'Possible negation. Check whether the duty is assigned.'
  }
  if (role.evidence.length > 1200) return 'Long passage. Verify the duty in the posting.'
}

function validate(verdict: Verdict): Verdict {
  if (!verdict || !['direct','skill','adjacent','unrelated'].includes(verdict.label)) {
    throw Error('Invalid model response')
  }
  return {label: verdict.label}
}

const action = /\b(build|develop|collect|configure|maintain|implement|automate|research|manage|respond|answer|resolve|triage|handle|provide|translate|localize|own|identify|design|write|create|deliver|use)\b/i

// Keep AI selection and the final shortlist in the same order. Prefer
// multiple independent hints over a lone mention in company boilerplate.
export function relevance(hit: Hit, priority: number) {
  const intent = hit.commercial ? commercialRank[hit.commercial.category] : 0
  const preference = Math.min(hit.preferredTerms?.length ?? 0, 3)
  return intent * 200 + preference * 40 + priority * 10 + Math.min(hit.sharedTerms?.length ?? 0,5)
}

// Spend the budget across employers first. Mix direct candidates with possible
// misses from the review queue. Never promote unassessed roles in AI mode.
export async function qualify(profile: Profile, companies: {roles: Hit[]}[], options: Qualification) {
  const summary = {model:'Qwen2.5-1.5B-Instruct Q4_K_M', evaluated:0, promoted:0,
    demoted:0, guarded:0, pending:0, failed:0, decisions:0, inferredEvaluations:0}
  const queues: Hit[][] = []
  const score = (r: Hit) => relevance(r,r.rulePriority ?? 0) + (r.passages?.length ? 80 : 0)
  for (const {roles} of companies) {
    const eligible: Hit[] = []
    for (const role of roles) {
      role.rulePriority = role.priority
      role.priority = 0
      const guard = inspect(profile, role)
      if (guard) {
        role.reason = guard
        role.status = 'guarded'
        summary.guarded++
      } else if (role.rulePriority && role.commercial &&
          ['evaluating','build_vs_buy','cost_review','seeking'].includes(role.commercial.category)) {
        // The small model classifies a single duty, not purchasing decisions.
        // Keep independently scoped decisions separate from model verdicts.
        role.status = 'decision'
        role.priority = role.rulePriority
        summary.decisions++
      } else {
        role.status = 'pending'
        role.reason = 'Not assessed within the AI limit'
        eligible.push(role)
        summary.pending++
      }
    }
    if (eligible.length) queues.push(eligible.sort((a,b) => score(b)-score(a)))
  }

  const selected: Hit[] = []
  for (let depth = 0; selected.length < options.limit; depth++) {
    const layer = queues.map(q=>q[depth]).filter(Boolean)
    if (!layer.length) break
    layer.sort((a,b)=>score(b)-score(a))
    const direct = layer.filter(r=>r.rulePriority)
    const related = layer.filter(r=>!r.rulePriority)
    while ((direct.length || related.length) && selected.length < options.limit) {
      const useRelated = !direct.length || (related.length && selected.length % 3 === 2)
      selected.push((useRelated ? related : direct).shift()!)
    }
  }

  if (!selected.length) return summary
  const reviewer = await (options.open ?? openLocal)()
  try {
    for (const [i, role] of selected.entries()) {
      options.progress?.(i+1, selected.length)
      summary.pending--
      try {
        const verdict = validate(await reviewer.assess({
          task: profile.task.slice(0,320), criteria: profile.criteria?.slice(0,400),
          title: role.title.slice(0,180), before: role.neighbors?.[0] ?? '',
          quote: role.evidence, after: role.neighbors?.[1] ?? ''
        }))
        if (verdict.label === 'direct' && role.passages?.length && reviewer.chooseEvaluation) {
          const index = await reviewer.chooseEvaluation({
            task:profile.task.slice(0,320),duty:role.evidence,passages:role.passages.slice()
          })
          // The model can only select a source sentence. Never accept generated evidence.
          if (Number.isInteger(index) && index >= 0 && index < role.passages.length) {
            role.commercial = {category:'evaluating',evidence:role.passages[index]}
            role.intentSource = 'local-ai'
            role.question = 'Which requirements are guiding the evaluation?'
            summary.inferredEvaluations++
          }
        }
        role.assessment = verdict
        role.status = 'assessed'
        summary.evaluated++
        if (verdict.label === 'direct') {
          if (!role.rulePriority) summary.promoted++
          role.priority = role.rulePriority || 1
          role.sample ??= profile.sample ?? profile.nextStep
          role.question ??= profile.question
          delete role.reason
        } else {
          if (role.rulePriority) summary.demoted++
          role.reason = {skill:'AI identified a qualification, not an assignment.',
            adjacent:'AI found related work with insufficient task evidence.',
            unrelated:'AI found a different task or scope.'}[verdict.label]
        }
      } catch {
        role.status = 'failed'
        role.reason = 'AI assessment failed. Check the posting manually.'
        summary.failed++
        if (summary.failed >= 3) break
      }
    }
  } finally { await reviewer.close() }
  return summary
}
