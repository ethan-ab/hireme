import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'

const dir = new URL('../.hireme/ai/', import.meta.url)
const model = new URL('model.gguf', dir)
const url = 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf'
const expected = '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'

async function verify(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  if (hash.digest('hex') !== expected) throw Error('Unexpected model checksum. Check the existing model file before retrying.')
}

await mkdir(dir, {recursive: true})
try {
  await verify(model)
} catch (error) {
  if (error.code !== 'ENOENT') throw error
  console.log('Downloading Qwen2.5 1.5B Instruct (1.12 GB)…')
  const temp = new URL(randomUUID() + '.part', dir)
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(900000)})
    if (!response.ok) throw Error('Model download failed with HTTP ' + response.status)
    await pipeline(response.body, createWriteStream(temp, {flags: 'wx'}))
    await verify(temp)
    await rename(temp, model)
  } finally {
    await rm(temp, {force:true})
  }
}
console.log('Local model verified. Run HireMe with --ai.')
