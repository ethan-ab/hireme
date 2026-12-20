import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const temp = mkdtempSync(join(tmpdir(),'hireme-pack-'))
const npm = (...args) => execFileSync(process.execPath,[process.env.npm_execpath,...args],{encoding:'utf8'})
try {
  const result = JSON.parse(npm('pack','--json','--silent','--pack-destination',temp))
  // npm 12 keys the result by package name; older versions return an array.
  const [pack] = Object.values(result)
  const files = pack.files.map(entry=>entry.path)
  const expected = ['bin/hireme.js','boards.json','package.json','README.md','LICENSE','CONTRIBUTING.md',
    'skills/hireme/SKILL.md','skills/hireme/agents/openai.yaml','docs/demo.gif','docs/demo.png',
    'docs/hireme.svg','docs/guide.md',
    'ai/package.json','ai/package-lock.json','ai/setup.mjs','ai/local.mjs',
    ...readdirSync('profiles').filter(p=>p.endsWith('.json')).map(p=>'profiles/'+p),
    ...readdirSync('src').filter(p=>p.endsWith('.ts')).map(p=>'dist/'+p.replace(/\.ts$/,'.js'))]
  assert.deepEqual(files.sort(),expected.sort(),'Inspect missing or unexpected release files')
  const archive = join(temp,pack.filename)
  npm('install','--prefix',temp,'--ignore-scripts','--no-audit','--no-fund','--prefer-offline',archive)
  const run = (...args) => execFileSync(process.execPath,
    [join(temp,'node_modules',pack.name,'bin/hireme.js'),...args],{cwd:temp,encoding:'utf8'})
  assert.equal(run('--version').trim(),'hireme '+pack.version)
  assert.equal(JSON.parse(run('demo','--json')).commercialCounts.seeking,1)
  assert.ok(JSON.parse(run('profiles','--json')).some(p=>p.name==='seo'))
  for (const [agent,parent] of [['codex','.agents'],['claude','.claude']]) {
    run('skill',agent)
    assert.equal(readFileSync(join(temp,parent,'skills/hireme/SKILL.md'),'utf8'),readFileSync('skills/hireme/SKILL.md','utf8'))
  }
  mkdirSync('release',{recursive:true})
  copyFileSync(archive,join('release',pack.filename))
  console.log('Verified '+files.length+' package files, installed CLI, demo, profiles and skills. Saved release/'+pack.filename)
} finally {
  rmSync(temp,{recursive:true,force:true})
}
