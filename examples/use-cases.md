# Five ways to test HireMe

## What the pilot found

On December 19, 2026, five product profiles returned **55 product–company matches across 52 distinct employer names**. Treat these as leads to investigate. The pilot assessed job responsibilities and possible demonstrations. It did not measure buying intent or verify buyers.

| Product and task | Started from | Postings scanned | Shortlist | Outside starter list | Review |
|---|---|---:|---:|---:|---:|
| Munch · source B2B contacts | URL | 6,174 | 14 | 7 | 22 |
| Firecrawl · extract web data | URL | 4,072 | 2 | 1 | 40 |
| DeepL · localize content | URL | 7,785 | 12 | 10 | 57 |
| Intercom · handle support requests | [Custom profile](support.json) | 5,424 | 23 | 22 | 55 |
| Playwright · automate browser tests | [Revised custom profile](browser-testing.json) | 5,549 | 4 | 4 | 120 |

The searches overlap. The posting counts cannot be added to estimate market size. Employer counts use case-insensitive names. Intercom and Playwright had no automatic URL match. The support results had the most volume, while the prospecting examples provided more specific inputs for a demo.

## What to show a prospect

| Product | Evidence to investigate | Sample to prepare | Check before investing |
|---|---|---|---|
| Munch | [Echelon](https://jobs.ashbyhq.com/echelon/ea75f54e-8346-4b7f-93e2-3a6200ffb6f5) needs CFO verification in Clay. | Three CFO records with source links and verification dates in a Clay-ready CSV. | Get examples of target accounts. The CFOs are Echelon's prospects. |
| Firecrawl | [ElevenLabs](https://jobs.ashbyhq.com/ElevenLabs/a89a7892-3d9d-40ab-a3f1-1c6ed1f7b84f) is building its own web crawling systems. | Extract five public pages into one schema and flag missing fields. | Ask which subset the team would outsource. A team building its own infrastructure may have little reason to buy. |
| DeepL | [Duolingo](https://careers.duolingo.com/jobs/8990927002?gh_jid=8990927002) needs campaigns adapted for Korea. | Prepare a Korean headline and call to action, with a glossary for a native reviewer. | Confirm whether the team needs translation, creative adaptation, or both. |
| Intercom | [Truecaller](https://job-boards.greenhouse.io/truecaller/jobs/8108146) handles questions and complaints across several channels. | Use a public help article to draft a routine answer and a separate handoff for a private account issue. | Confirm the volume of repeat questions. |
| Playwright | [Avaya on Himalayas](https://himalayas.app/companies/avaya/jobs/test-automation-engineering-lead-virtual-us?utm_source=api) explicitly names Playwright in its automation work. | Supply a small browser test and failure trace for a sample app. | This signals existing adoption. It may suit a testing service or extension better than a first-time pitch. |

## Where the shortlist went wrong

- **Too broad.** [Agoda](https://job-boards.greenhouse.io/agoda/jobs/8497362) discusses adapting a market strategy. Its matched sentence doesn't establish translation work. [Supabase](https://jobs.ashbyhq.com/supabase/1775ca5d-5357-4ceb-bf76-7158f3d82dfe) discusses leadership escalations, a poor example for routine ticket automation.
- **Too narrow.** [Jobs for Humanity on Himalayas](https://himalayas.app/companies/jobsforlebanon/jobs/scraping-engineer?utm_source=api) explicitly asks for development and maintenance of scraping tools but landed in review. Its verb combination was absent from the direct phrases.
- **Context missing.** The original browser test found two companies. One matched sentence described native mobile testing. Moving generic end-to-end testing into review and adding browser-specific wording yielded four companies. All four mentioned Playwright. A second search using QA engineer, SDET and automation tester found two of the same four and zero new shortlisted employers. This was tuning on observed data, so it cannot establish improved accuracy.

**Next experiment:** Compare the original matcher with a second pass that reads nearby sentences and distinguishes explicit tasks, existing tool usage and weak matches. Freeze both versions before reviewing new employers. Ask founders which matches warrant preparing a sample.

## Reproduce the checks

From the project root after `npm ci`, run the offline suite and five live searches. Each command prints up to 30 companies. Add `--json` for full role evidence and coverage details.

```sh
npm test
node bin/hireme.js https://use-munch.com --yes --limit 30
node bin/hireme.js https://www.firecrawl.dev --yes --limit 30
node bin/hireme.js https://www.deepl.com --yes --limit 30
node bin/hireme.js --profile examples/support.json --limit 30
node bin/hireme.js --profile examples/browser-testing.json --limit 30
node bin/hireme.js --profile examples/browser-testing.json --source market --query "QA engineer" --query SDET --query "automation tester"
```

The [offline cases](../test/use-cases.test.js) check one direct responsibility, one related task and one irrelevant task per profile. For the live pilot, check the selected profile, inspect the first five results or all if fewer, and sample the review queue. Every returned company should have evidence and a source link. Every shortlisted company should have a sample suggestion. These structural checks passed. The manual review above is qualitative.

The live scans used the starter boards, employer discovery with data by [YubHub](https://yubhub.co) and remote listings from [Himalayas](https://himalayas.app). Results change as postings expire. The Anduril feed exceeded the 24 MiB response limit for DeepL and Playwright, producing partial reports with exit code 2. A stale directory link was skipped in each of the Munch and Intercom runs.
