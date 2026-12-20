# HireMe guide

Use `hireme --help` for current flags. From a checkout after `npm ci`, replace `hireme` with `node bin/hireme.js`. Links to worked examples refer to the full repository.

## Start with a website or a description

A URL scan reads one public HTTPS page and follows public redirects without executing page scripts. Bare domains such as `alpic.ai` use HTTPS. HireMe requests English when available. It extracts short phrases from the title, headings and description and starts searching automatically. The 14 templates are optional. A new business can run a search without adding a template.

If the page is blocked or lacks usable phrases, interactive searches ask once what work you help customers do. Use `--offer` to supply that answer directly. When combined with a URL, the domain identifies your business and the description replaces the page fetch. Watch mode, `--json` and `--yes` never ask questions. Unclear input in these modes produces a short error with a suggested command.

```sh
hireme getharvest.com
hireme use-munch.com --signal evaluating --signal cost_review
hireme gusto.com --offer "payroll processing and benefits administration" --prefer "United States"
hireme --offer "time tracking and invoicing"
hireme example.com --offer "solar panel installation" --source boards
hireme https://www.klientboost.com --profile paid-media --limit 5
```

Use public wording only. Search terms extracted from the page or your description and their local vocabulary alternatives can be sent to YubHub and Himalayas. `--source boards` skips this step. `--query` overrides public discovery terms and leaves matching rules intact. `--profile` explicitly selects a saved template, optionally using the website to refine its focus. A custom search can be saved with `--save-profile mine.json`.

The [local vocabulary](../src/vocabulary.ts) expands common tasks into phrases used by employers. For example, a meeting scheduling search can find a job that assigns calendar management. A small glossary maps selected French, German and Spanish phrases to English. For other wording, supply an English description with `--offer`. Inspect the actual outbound terms in `market.searches` in JSON.

Check `detectedSignals` and `task` in JSON. Phrase extraction and job matching work best in English. A slogan, a broad feature list or a page that needs JavaScript may give weak results. Choose a specific product page or supply the work yourself when that happens.

HTTP 403 means the site declined the page request. Use the domain with `--offer` to skip fetching that page. Job searches still use the public description. The domain helps exclude the seller's own postings.

Use `--prefer` to prioritize a phrase in the title or posting within each commercial category. Repeat it up to ten times. These preferences stay local. A mention anywhere in the posting can boost rank, including company boilerplate. Check `preferredTerms` in JSON. This is a ranking hint, not a location filter.

Each profile can list `focusTerms`, such as integrations or target industries. For URL searches HireMe saves the ones found on the page in `focus`. When two roles have the same commercial category and task priority, shared terms in the posting raise the role's rank, including during selection for local AI review. Check `sharedTerms` in JSON or the shared terms column in CSV. This overlap alone cannot qualify a job.

## Find build or buy decisions

```sh
hireme alpic.ai --signal build_vs_buy
hireme --profile agent-readiness --signal build_vs_buy --json
```

Every profile checks matched jobs for language assigning a decision about building or adopting a solution. The decision can be several paragraphs away from the task. The signal requires a relevant term near the decision itself. To narrow that check, set `intentTerms` in a profile. It defaults to the combined service, direct and related phrases. An empty list turns this check off.

The CLI shows the decision first. In JSON, `commercial.evidence` holds the decision and `evidence` holds the task. Both come from the same posting. A match can involve open source or an internal platform. Verify who decides and whether there is a budget. Rules can miss implicit choices or misread a sentence with several subjects.

When a posting explicitly names a reporting role, `reportingLine.role` and `reportingLine.evidence` identify the possible buyer and the source sentence. Otherwise the CLI uses the profile's suggested buyer. A manager may have no purchasing authority.

Website and description searches use the extracted subjects as `serviceTerms` to check the full posting for a commercial relationship. Templates can define their own terms. Results are ordered by the following signals before task ranking.

| Category | How to interpret it |
|---|---|
| 🟢 Seeking a provider | Explicit search, provider selection or tender. Check whether the invitation covers agencies, freelancers or both. |
| 🟠 Evaluating tools or providers | A team is considering tools or reviewing which ones to keep or replace. |
| 🟠 Considering external solutions | A build or buy decision. No vendor selection is implied. |
| 🟠 Reviewing provider costs | The posting calls for monitoring or reducing relevant spending. A switch is unconfirmed. |
| 🟢 Agency or vendor involvement | The role works with or manages outside help. An incumbent may already cover the need. This does not confirm current spend or a new contract. |
| 🟡 Hiring internally | The posting assigns relevant work without a clear outside-provider signal. |
| ⚪ Check relationship | Ambiguous wording, a possible intermediary or unclear vendor involvement. |
| 🔴 Agency serving clients | Likely client delivery. Separated from prospects into `competitors` in JSON. |

These rules run even with `--ai`. Ambiguous references to an unnamed client, placeholder descriptions and some agency names send roles to `review`. Explicit client delivery can exclude the entire company. Internal creative teams, applicant qualifications and event staffing do not establish external provider demand. Check the quotes before acting. The `commercialCounts` field counts companies before the display limit.

`--wide` searches up to 20 remote pages per term, shows all shortlisted companies and raises the local AI cap to 500 if you also use `--ai`. Override the defaults with `--pages`, `--limit` and `--ai-limit`. A wide scan can take several minutes. `--csv FILE` saves the displayed shortlist locally and won't overwrite an existing file.

## Search beyond the starter list

Each profile includes public role keywords in `queries`. These help find postings. Only the responsibilities in a job description determine whether a company makes the shortlist.

- **Employer discovery** — Data by [YubHub](https://yubhub.co) ([API](https://yubhub.co/api/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). HireMe takes the first page per keyword, extracts Ashby and Greenhouse boards and checks up to 20 additional boards, alternating between queries. It checks every listed role on each selected board, including roles with other titles.
- **Remote discovery** — [Himalayas](https://himalayas.app) supplies remote postings with full descriptions. HireMe checks three pages per keyword by default, drops expired rows and deduplicates results by posting link. See the [API documentation](https://himalayas.app/docs/remote-jobs-api).

```sh
# Discover employers without using any starter boards
hireme --profile prospecting --source market

# Override the search terms and go deeper on remote results
hireme --profile prospecting --query "sales development" --query "GTM engineer" --pages 5 --limit 20

# Only check the starter boards, with no external keyword searches
hireme --profile prospecting --source boards
```

Use one to five terms and 1–20 pages per term. The scan covers a sample of the market. The report keeps the first matching listing per URL. It also collapses matching listings with identical normalized titles and full descriptions of at least 500 normalized characters, even across employer aliases. The JSON field `duplicatePostings` counts these removals before AI review. Total postings scanned can still include copies. Edited copies can slip through and identical boilerplate can hide a distinct role. Check the original listing before acting.

Custom profiles without `queries` and runs with `--boards FILE` default to boards only. Use `--source all` with a profile containing queries, or supply `--query`, to include discovery. Only public role keywords go to the search providers. Keep confidential information out of those fields.

See `examples/use-cases.md` in the source checkout for five tested use cases, false positives and commands to repeat the searches.

## Check the context with local AI

Optional. Use Node.js 22+ and a supported native runtime. Install and run this from a source checkout. The model and runtime belong to that checkout.

```sh
npm run setup:ai
node bin/hireme.js https://victorious.com --ai --ai-limit 60 --limit 10
```

Setup installs the separate runtime in `ai/` and downloads a pinned [Qwen2.5 1.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) model (1.12 GB) into `.hireme/ai/`. The installer verifies its checksum. Inference stays on your computer. The regular job searches still contact public sources. Running without `--ai` needs no model.

For an automatic search with `--ai`, the model can refine the task, sample and matching phrases. HireMe keeps the extracted search if the draft cannot be grounded in the page. Model output never supplies public discovery queries. If the page provides enough context for a local draft but no suitable discovery terms, the draft runs against job boards only. Use `--query` to supply discovery terms in that case. JSON marks accepted drafts as `local-draft` and rules-based searches as `website`.

1. Phrase matching and service-specific provider signals select candidate passages. The model cannot recover postings without a candidate passage.
2. Rules keep explicit exclusions, qualifications and mentions of the product itself in review. A tool mention alone doesn't establish adoption. For related phrases, the quote also needs an action and any configured task signal.
3. After exclusions, clear duties with explicit requests, tool evaluations, build decisions or provider cost reviews keep their rule-based rank. These roles have `status: "decision"` and count toward `qualification.decisions`. They use no model slots. For other candidates, the model sees the task, criteria, title, quote and a short passage on each side. Only a direct label qualifies an assessed role. The source supplies the quote and link.
4. For direct matches, HireMe also searches the entire description for sentences about assessing new solutions. The local model can select one of up to four relevant sentences or abstain. HireMe copies the source sentence verbatim and labels the result `intentSource: "local-ai"` in JSON. Check the quote and context before relying on the interpretation. This pass cannot establish a purchase or identify every existing customer.
5. `--ai-limit` caps roles assessed (30 by default, up to 500). HireMe considers different employers first and reserves roughly every third slot for related work when available. `--limit` controls how many companies you see. Pending or failed roles stay in review. Exit code 2 also covers partial inference failures.

In JSON, inspect `qualification` for role counts and `assessment`, `tools`, `rulePriority` and `status` for each candidate. Status `guarded` means a rule sent the role to review before inference. No classification establishes budget, willingness to buy or an identified buyer. See `examples/qualification.md` in the source checkout for the pilot results and limitations.


## Filter commercial signals

```sh
hireme --profile seo --signal seeking --signal existing --limit 10 --json
```

The filter applies to the highest-ranked role per employer, before the display limit. Repeated signals are alternatives. `commercialCounts` describes classified companies before signal filtering. Zero counts for `build_vs_buy`, `evaluating` and `cost_review` are omitted. These three signals work even without `serviceTerms`. `matchedCompanies` counts eligible results before the display limit. The `review` and `competitors` lists are separate and unfiltered.

## Monitor a search

```sh
hireme watch --profile seo --interval 360
hireme watch --profile seo --once --json
```

The first command runs immediately, then every six hours after a check completes. The default is 24 hours. Choose 60–10,080 minutes. Stop with Ctrl+C. There is no background service. For a scheduled task use the second command from the same directory each time. It checks once and exits. Continuous mode emits one JSON object per line with `--json`. A CSV export requires a single check and a fresh path.

The first check treats each current match as new. Later checks show each newly observed employer and changed primary roles. The key is the employer name ignoring case, then the job URL. A new primary URL or a change to the title, task evidence, category, commercial evidence or extracted reporting line triggers a change. History retains previously seen URLs when a listing disappears or a source fails. It never infers a closure. Only displayed matches are recorded, so `--limit` lets you work through a backlog. Watch defaults to showing all changes.

Watch state is stored as fingerprints under `.hireme/watch/` in the working directory. Search inputs including the resolved profile, boards, keywords, depth, AI settings and filters determine the history file. A changed search can start a new baseline. Run one watcher per search. A running process uses the profile resolved at startup. Restart it to apply website or profile edits. Watch history is separate from cached market responses.

## Automate a report

- `profiles --json` returns the offer name, task and whether additional provider filters are supported.
- `demo --json` returns a real scan of fictional fixtures. It sets `fictional` to true.
- `--json` sends the report to stdout. Use `shortlist[].company`, `title`, `url`, `evidence` and optional `commercial.category` and `commercial.evidence`. Show the commercial quote separately if it differs from the task. Avoid inferring spend from the label.
- In watch mode `watch.matchedCompanies` is the current eligible company count. `watch.changes` and top-level `matchedCompanies` count changes before the limit. Each displayed item carries `change` set to `new` or `changed`.
- Exit 0 means the scan completed. Exit 2 means the JSON is usable with incomplete coverage. Inspect `partial`, `boards[].error`, `market.searches`, `market.directory.searches` and `qualification.failed`. Exit 1 indicates failure. Treat stderr as diagnostic text.

To enable the [agent skill](../skills/hireme/SKILL.md), run `hireme skill codex` or `hireme skill claude` from the target project. The command creates a new project skill directory under `.agents/skills` or `.claude/skills`. Existing directories are preserved. Run `hireme skill` to read the instructions without writing files.

## Make it yours

Save your first profile, edit it and run again without fetching your website. Saving refuses to overwrite an existing file.

```sh
hireme https://victorious.com --save-profile mine.json
hireme --profile mine.json --limit 10 --json > results.json
```

The [built-in profiles](../profiles/) are `agent-readiness`, `prospecting`, `extraction`, `localization`, `seo`, `paid-media`, `design`, `bookkeeping`, `recruitment`, `support`, `video-editing`, `fulfillment`, `payroll` and `web-development`. For a specific market, copy [boards.json](../boards.json) to `targets.json` and add a row per employer with its name, provider and public board slug.

```sh
hireme --profile localization --boards targets.json
```

### Reading the results

- **Shortlist** can include direct task phrases, explicit provider signals or related work promoted by AI. A matching `variants` entry gives the company a more specific sample and ranks it higher within its category. Ties sort by company name.
- **Review** covers related phrases and warnings like “prior experience”. Each employer appears once. JSON includes additional roles and the full review list. Use `--limit` to increase the shortlist size.
- **Coverage** matters. Exit code 2 means a provider or board failed. The remaining results are usable. Outdated directory links (404 or 410) are listed as skipped. Exit code 1 means a configuration or runtime error. Recheck the source before acting. An empty list means no phrases matched the scanned postings.

Matching runs locally. The CLI fetches the website you supply, its redirects, public feeds and enabled search APIs. Search responses are cached in `.hireme/cache/` for reuse within one hour. Old cache files can be deleted at any time. Treat third-party text as untrusted. Keep reports local and follow [Himalayas' API terms](https://himalayas.app/terms) on attribution, expiry and redistribution.

Samples and buyer roles are suggestions. HireMe doesn't look up people, send messages or execute sample code.
