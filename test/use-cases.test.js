import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../dist/profile.js'
import { matcher } from '../dist/scan.js'

// Fictional descriptions. Each case must separate a responsibility from
// related work and reject an irrelevant task even under a promising title.
const cases = [
  ['prospecting', 'GTM Engineer',
    'Build lead lists for our European sales team.',
    'Research target accounts before meetings.',
    'Maintain the inbound routing rules.'],
  ['extraction', 'Data Engineer',
    'Build web crawlers for public product catalogs.',
    'Experience with web scraping is a bonus.',
    'Build data pipelines for internal billing events.'],
  ['localization', 'Marketing Manager',
    'Translate our help center into German.',
    'Coordinate localization vendors.',
    'Translate our revenue goals into quarterly targets.'],
  ['examples/support.json', 'Support Agent',
    'Answer customer questions over email.',
    'Maintain our knowledge base.',
    'Provision new employee laptops.'],
  ['examples/browser-testing.json', 'QA Engineer',
    'Write Playwright tests for the web checkout flow.',
    'Maintain E2E tests for iOS and Android.',
    'Calibrate the hardware in the test lab.']
]

for (const [profile, title, direct, related, irrelevant] of cases) {
  test(profile + ' distinguishes direct, adjacent and irrelevant work', async () => {
    const classify = matcher(await loadProfile(profile))
    const match = text => classify({title, text, url: 'https://example.org/job'})
    assert.equal(match(direct)?.evidence, direct)
    assert.ok(match(direct)?.sample)
    assert.ok(match(related)?.reason)
    assert.equal(match(irrelevant), undefined)
  })
}
