import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'

const source = new URL('../skills/hireme/',import.meta.url)

export async function skill(target?: string) {
  if (!target) return readFile(new URL('SKILL.md',source),'utf8')
  if (!['claude','codex'].includes(target)) throw Error('Use hireme skill [codex|claude].')
  const parent = join(target === 'codex' ? '.agents' : '.claude','skills')
  const dir = join(parent,'hireme')
  await mkdir(parent,{recursive:true})
  await mkdir(dir)
  await copyFile(new URL('SKILL.md',source),join(dir,'SKILL.md'),constants.COPYFILE_EXCL)
  if (target === 'codex') {
    await mkdir(join(dir,'agents'))
    await copyFile(new URL('agents/openai.yaml',source),join(dir,'agents','openai.yaml'),constants.COPYFILE_EXCL)
  }
  return 'Installed the project skill in '+dir
}
