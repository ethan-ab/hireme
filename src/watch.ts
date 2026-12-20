import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Report } from './scan.js'

type Match = Report['shortlist'][number]
type Snapshot = { version: 1, seen: Record<string, Record<string,string>> }

function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

async function load(path: string): Promise<Snapshot> {
  let raw: string
  try { raw = await readFile(path,'utf8') }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {version:1,seen:{}}
    throw error
  }
  const snapshot = JSON.parse(raw)
  if (snapshot?.version !== 1 || !snapshot.seen || typeof snapshot.seen !== 'object' ||
      Array.isArray(snapshot.seen)) throw Error('Invalid watch history in '+path)
  return snapshot
}

// Keep previously seen jobs across outages. Only acknowledge results actually
// shown, so a display limit never silently consumes the rest of the queue.
export async function changes(search: unknown, matches: Match[], limit: number, dir = '.hireme/watch') {
  const path = join(dir,digest(search)+'.json')
  const state = await load(path)
  const shortlist: (Match & {change:'new'|'changed'})[] = []
  let total = 0
  for (const match of matches) {
    const key = digest(match.company.toLowerCase())
    const jobs = state.seen[key]
    const url = digest(match.url)
    const signature = digest([match.title,match.evidence,match.commercial?.category,match.commercial?.evidence,
      ...(match.reportingLine ? [match.reportingLine.evidence] : [])])
    if (jobs?.[url] === signature) continue
    total++
    if (shortlist.length >= limit) continue
    shortlist.push({...match,change:jobs ? 'changed' : 'new'})
    state.seen[key] = {...jobs,[url]:signature}
  }
  async function save() {
    if (!shortlist.length) return
    await mkdir(dir,{recursive:true,mode:0o700})
    const temp = path+'.'+randomUUID()
    await writeFile(temp,JSON.stringify(state),{flag:'wx',mode:0o600})
    await rename(temp,path)
  }
  return {shortlist,total,save}
}
