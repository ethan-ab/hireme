import { Parser } from 'htmlparser2'
import { decodeHTML } from 'entities'

export function clean(text: string) {
  return text.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim()
}

export function normalize(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function contains(normalized: string, phrase: string) {
  const key = normalize(phrase)
  return key !== '' && (' ' + normalized + ' ').includes(' ' + key + ' ')
}

// Keep block boundaries so adjacent bullets cannot form a new matching phrase.
export function parsePage(html: string) {
  const blocks = new Set(['p', 'li', 'br', 'div', 'section', 'h1', 'h2', 'h3', 'h4', 'title', 'nav', 'header', 'footer'])
  const hidden = new Set(['style', 'script', 'svg', 'template', 'noscript'])
  const headings: string[] = []
  let language: string | undefined
  let subheading = ''
  let inSubheading = false
  let skip = 0, inTitle = false, inHeading = false, title = '', heading = '', description = '', text = ''
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === 'html') language = attrs.lang?.toLowerCase().split(/[-_]/)[0]
      if (hidden.has(name)) skip++
      if (skip) return
      if (blocks.has(name)) text += '\n'
      if (name === 'title') inTitle = true
      if (name === 'h1' && !heading) inHeading = true
      if (name === 'h2' || name === 'h3') {
        inSubheading = true
        subheading = ''
      }
      if (name === 'meta' && ['description', 'og:title', 'og:description'].includes(attrs.name || attrs.property)) {
        description += ' ' + (attrs.content || '')
      }
    },
    ontext(value) {
      if (skip) return
      if (inTitle) title += value
      if (inHeading) heading += value
      if (inSubheading) subheading += value
      text += value
    },
    onclosetag(name) {
      if (hidden.has(name)) skip--
      if (skip) return
      if (name === 'title') inTitle = false
      if (name === 'h1') inHeading = false
      if (name === 'h2' || name === 'h3') {
        if (headings.length < 60 && clean(subheading)) headings.push(clean(subheading))
        inSubheading = false
      }
      if (blocks.has(name)) text += '\n'
    }
  })
  parser.end(html)
  return { title: clean(title), heading: clean(heading), description: clean(description), headings, text, language }
}

export function jobText(content: string) {
  // Greenhouse often returns a whole HTML fragment escaped once more.
  const html = /&lt;\/?(?:p|div|ul|li|br|h\d|strong|span)\b/i.test(content) && !/<\w/.test(content)
    ? decodeHTML(content) : content
  return parsePage(html).text
}
