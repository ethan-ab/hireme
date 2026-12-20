import { lookup } from 'node:dns/promises'
import { get } from 'node:https'
import ipaddr from 'ipaddr.js'

export function publicUrl(input: string) {
  const url = new URL(input)
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !url.hostname.includes('.') || url.hostname.startsWith('[') || ipaddr.isValid(url.hostname)) {
    throw Error('Use a public HTTPS domain without credentials or a custom port.')
  }
  return url
}

// Pin the checked DNS answer for this request, also on redirects.
export async function download(input: string, site = false, redirects = 0): Promise<string> {
  const url = publicUrl(input)
  const signal = AbortSignal.timeout(18000)
  const addresses = await lookup(url.hostname, { all: true })
  const address = addresses.find(a => ipaddr.process(a.address).range() === 'unicast')
  if (!address) throw Error('No public address for ' + url.hostname)
  const response = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
    get(url, {
      signal, agent: false, family: address.family,
      lookup: (_host, _opts, done) => done(null, address.address, address.family),
      headers: { 'User-Agent': 'HireMe/0.1', Accept: site ? 'text/html' : 'application/json',
        ...(site ? {'Accept-Language':'en'} : {}) }
    }, resolve).on('error', reject)
  })
  const status = response.statusCode || 0
  if (status !== 200) {
    response.destroy()
    const location = response.headers.location
    if (site && redirects < 4 && location && [301,302,303,307,308].includes(status)) {
      return download(new URL(location, url).href, true, redirects + 1)
    }
    throw Error('HTTP ' + status + ' from ' + url.hostname)
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of response) {
    size += chunk.length
    if (size > (site ? 5 : 24) * 1024 * 1024) throw Error('Response too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}
