<h1 align="center">
  <img src="docs/hireme.svg" width="230" alt="HireMe">
</h1>

<p align="center">
  <strong>Find sales leads in job posts.</strong><br>
  Give HireMe your website. See which companies are comparing tools like yours, looking for an agency, or hiring in-house. Get the exact quote and a link to the job.
</p>

<p align="center">
  Free, open-source CLI · No account, API key or AI setup required
</p>

## Quickstart

**If you sold CRM software, who would you call?** Try HubSpot’s website, then swap in your own domain.

```sh
npx -y hireme-local@latest hubspot.com --signal evaluating
```

HireMe scanned **5,089 job posts** and found **91 companies** with relevant work. Just **one** matched the `evaluating` filter:

> **[Handshake · GTM Engineer](https://jobs.ashbyhq.com/handshake/fe9f2b1d-8d8f-49d9-bebc-9268f4d9b5da)**
>
> “Choose the stack: audit the tools and data flows we use today, then decide **what to keep, replace or buy** for CRM, enrichment, sequencing, dialing, marketing automation and attribution.”

A job that mentions CRM might just require experience using one. This role includes deciding whether to replace it.

**What to ask:** What would a new provider need to improve over the current setup?

<sub>Requires Node.js 20.19+ and npm. Example from Dec 20, 2026, across 45 employer boards and remote listings. Results change as jobs expire. Remove <code>--signal evaluating</code> to see other matches.</sub>

[Offline demo](#offline-demo) · [Examples](#examples) · [AI agents](#ai-agents) · [CLI guide](docs/guide.md) · [MIT](LICENSE)

## Offline demo

Four job posts mention SEO. Only one asks for an agency. Run the demo with fictional listings to see the difference:

```sh
npx -y hireme-local@latest demo
```

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/demo.png">
    <img src="docs/demo.gif" width="760" alt="Four fictional SEO jobs: Pine &amp; Loom wants an agency, Cedar Bikes has one, Finch Maps is hiring in-house, and Iris Creative is a competitor.">
  </picture>
  <br>
  <sub><a href="docs/demo.png">Still image</a> · Add <code>--signal seeking</code> to keep only Pine &amp; Loom.</sub>
</p>

## Examples

**Which teams are evaluating prospecting tools?**

```sh
npx -y hireme-local@latest clay.com --profile prospecting --signal evaluating
```

**Who’s explicitly asking for an SEO provider?**

```sh
npx -y hireme-local@latest --profile seo --signal seeking
```

An empty shortlist is possible. [LangChain’s Web Lead posting](https://jobs.ashbyhq.com/langchain/960828f4-45ed-4925-97ad-28384c4311cc) says “working in close partnership with our SEO agency and content team.” That’s an `existing` relationship, not a request for a new agency.

**What if my homepage doesn’t explain what I sell?**

```sh
npx -y hireme-local@latest --offer "time tracking and invoicing" --limit 5
```

[Five worked examples](https://github.com/ethan-ab/hireme/blob/main/examples/use-cases.md) cover Munch, Firecrawl, DeepL, Intercom and Playwright, including false positives and missed matches.

<details>
<summary><strong>All signals and what they mean</strong></summary>

| Signal | Evidence in the posting |
| --- | --- |
| `seeking` | The company explicitly wants a provider or invites proposals. |
| `evaluating` | A team is comparing tools or deciding what to keep or replace. |
| `build_vs_buy` | A team is weighing an internal build against an existing solution. |
| `cost_review` | Someone will monitor or reduce vendor costs. |
| `existing` | An outside provider is already involved. |
| `internal` | The work is assigned to an employee. |
| `unclear` | The relationship needs a closer look. |

Likely competitors are listed separately. A job description can show who owns a task without proving budget, purchasing authority or a deal. Check the original quote before acting.

</details>

## AI agents

Give this to an agent with shell access:

> Run `npx -y hireme-local@latest hubspot.com --signal evaluating --json`. For each match, quote the decision, link to the job and suggest one sample to show the team. If no one is evaluating tools, say so. Flag any gaps in coverage. Don’t contact anyone.

For repeat use, [install the CLI](#install-the-cli) and run `hireme skill codex` or `hireme skill claude` in your project. [Read the skill](skills/hireme/SKILL.md) · [JSON output](docs/guide.md#automate-a-report).

## How it works

1. HireMe reads the title, headings and description of one public page. Use `--offer` to supply the work yourself. English works best.
2. It searches public Ashby and Greenhouse boards and sends short search phrases to [YubHub](https://yubhub.co) and [Himalayas](https://himalayas.app). Use `--source boards` to skip keyword discovery.
3. Local rules group jobs by employer and surface the relevant quotes. Suggested buyers, samples and questions are hypotheses. [Local AI](docs/guide.md#check-the-context-with-local-ai) is optional. HireMe never sends outreach.

## Install the CLI

<details>
<summary><strong>Global install, CSV export and watch mode</strong></summary>

The npm package is [`hireme-local`](https://www.npmjs.com/package/hireme-local). The executable is `hireme`. The npm package named `hireme` is unrelated.

```sh
npm install --global hireme-local
hireme profiles
hireme --profile seo --signal seeking --signal existing --csv leads.csv
hireme watch --profile bookkeeping --interval 360
```

[Watch mode](docs/guide.md#monitor-a-search) saves a local baseline, then shows new employers and changes to their strongest match. Press Ctrl+C to stop, or use `--once` for one incremental check.

</details>

<details>
<summary><strong>Run from a source checkout</strong></summary>

From the repository root:

```sh
npm ci
npm run demo -- --signal seeking
```

Use `node bin/hireme.js` in place of `npx -y hireme-local@latest` in the examples above.

</details>

## Contributing

Found a misleading match? Share a fictional sentence and the label you expected. To add a service, start with the [video editing profile](profiles/video-editing.json) and a test. HireMe discovers new profiles automatically.

[Contributing](CONTRIBUTING.md) · [Full guide](docs/guide.md) · [MIT license](LICENSE)
