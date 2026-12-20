# Local qualification pilot

We repeated the [five use cases](use-cases.md) on December 19, 2026 with local Qwen2.5 1.5B Instruct. We used the original websites for Munch, Firecrawl and DeepL and the JSON examples for support and browser testing. Each search used `--ai --ai-limit 60 --limit 100 --json`.

| Product | Earlier shortlist | Revised shortlist | Model assessments | Roles held for review by rules |
|---|---:|---:|---:|---:|
| Munch | 14 | 17 | 30 | 45 |
| Firecrawl | 2 | 10 | 12 | 43 |
| DeepL | 12 | 12 | 15 | 206 |
| Intercom | 23 | 30 | 41 | 194 |
| Playwright | 4 | 0 | 0 | 168 |

Shortlists count companies. Assessments count roles. No eligible roles remained pending and no model calls failed. Anduril's board exceeded the download cap in the DeepL and Playwright scans. One outdated directory link was skipped in each of the Munch and Intercom runs.

### What changed

- **Munch** gained contact research opportunities such as Pavago. The model also downgraded Handshake even though the quote assigns lead-list building. Check the review queue for missed work.
- **Firecrawl** recovered a scraping-tools responsibility at [Jobs for Humanity on Himalayas](https://himalayas.app/companies/jobsforlebanon/jobs/scraping-engineer?utm_source=api). The model also downgraded Pontoonglobal, a plausible fit. Teams building crawlers internally may prefer to keep doing so.
- **DeepL** moved Agoda's market strategy language to review. Some regional training and enablement work remains ambiguous.
- **Intercom** moved Supabase's escalations to review and surfaced new written support tasks. Complex financial questions and voice-heavy roles still require judgment.
- **Playwright** had no eligible roles after filtering. All four earlier shortlisted passages explicitly named the product. Review them as potential existing users. The conservative filters can miss potential new users too.

### How to interpret this

The original pilot informed the profile edits and the prompt. Live feeds also changed between runs. This compares two versions of the workflow on overlapping searches. It cannot isolate the effect of the model or establish improved accuracy. Before changing the default, measure both modes on the same unseen postings with independent reviewers labeling assigned work, product fit and whether a sample would be useful.
