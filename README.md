<h1 align="center">
  <img src="docs/hireme.svg" width="310" alt="HireMe">
</h1>

<p align="center">
  <strong>Find companies hiring for work you sell.</strong><br>
  A free CLI that turns public job postings into a shortlist with quotes and source links.
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> &nbsp;·&nbsp;
  <a href="#examples">Examples</a> &nbsp;·&nbsp;
  <a href="#ai-agents">AI agents</a> &nbsp;·&nbsp;
  <a href="docs/guide.md">Guide</a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contribute</a> &nbsp;·&nbsp;
  <a href="LICENSE">MIT</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/demo.png">
    <img src="docs/demo.gif" width="820" alt="HireMe reviews four fictional job postings. Filtering for active requests leaves Pine &amp; Loom, which wants an SEO agency for a site migration.">
  </picture>
  <br>
  <sub>Four fictional postings. One company asking for an agency. &nbsp; <a href="docs/demo.png">Still image</a></sub>
</p>

## Quickstart

With Node.js 20.19+ and npm, try the [published CLI](https://www.npmjs.com/package/hireme-local) without cloning the repository:

```sh
npx -y hireme-local@latest demo
npx -y hireme-local@latest https://victorious.com --limit 5
```

To run the offline demo from a source checkout instead, start in the repository root:

```sh
npm ci
npm run demo
npm run demo -- --signal seeking
```

The last command leaves **Pine & Loom** on the shortlist. They need help moving their site. HireMe suggests a sample you could send them and a question about timing.

For a **live search**, give HireMe a website. It reads the public page, extracts the work you sell and starts searching. No account, API key or AI setup required.

```sh
node bin/hireme.js https://victorious.com --limit 5
node bin/hireme.js use-munch.com --signal evaluating --signal cost_review
node bin/hireme.js alpic.ai --signal build_vs_buy
node bin/hireme.js gusto.com --offer "payroll processing and benefits administration" --prefer "United States"
```

Check the detected terms. HireMe expands common phrases into the wording used in job descriptions, including a small French, German and Spanish glossary. If a site is vague, blocked or covers multiple products, use `--offer` to describe the work in English. HireMe sends short search phrases to public job services. Use `--source boards` to skip keyword discovery.

<details>
<summary><strong>Install the <code>hireme</code> command</strong></summary>

Install the published package globally:

```sh
npm install --global hireme-local
hireme --version
```

The package is `hireme-local`, but the command is `hireme`. The public npm package named `hireme` belongs to a different project.

</details>

## Examples

Use `node bin/hireme.js` in place of `hireme` if you're working from the checkout.

```sh
# List optional templates for repeatable searches
hireme profiles

# Pick one offer on a multi-service website
hireme https://www.klientboost.com --profile paid-media

# Include existing agency relationships and export the evidence
hireme --profile seo --signal seeking --signal existing --csv leads.csv

# Check now, then every six hours until you press Ctrl+C
hireme watch --profile bookkeeping --interval 360
```

[Watch mode](docs/guide.md#monitor-a-search) remembers the first results locally. Later checks show new employers and changes to their strongest matching job. Use `--once` for one incremental check.

### Read the evidence

HireMe looks through the posting for a decision about the work you sell. When it finds one, you see that quote first, the task that matched your offer, and a link to the original job. The suggested opportunity and possible buyer are hypotheses.

| Signal | What the posting says |
| --- | --- |
| 🟢 `seeking` | The company wants a provider or is inviting proposals. |
| 🟠 `evaluating` | A team is comparing tools or deciding which providers to keep or replace. |
| 🟠 `build_vs_buy` | The team is weighing building a solution against adopting one. A purchase is unconfirmed. |
| 🟠 `cost_review` | Someone is responsible for monitoring or reducing relevant vendor costs. |
| 🟢 `existing` | The team works with outside help. A new contract is uncertain. |
| 🟡 `internal` | Someone will do the work in-house. |
| ⚪ `unclear` | The relationship needs a closer look. |
| 🔴 `competitor` | The employer appears to serve its own clients. HireMe lists it separately. |

Automatic website searches check for both build decisions and outside providers. Saved templates marked `[signals]` support the same filters. Check the original posting before assuming a budget or a buying decision.

## AI agents

Install the [HireMe skill](skills/hireme/SKILL.md) in the project where your agent works.

```sh
hireme skill codex    # Codex
hireme skill claude   # Claude Code
```

> Use HireMe to find companies asking for an SEO agency. Quote each request and link to the job. If nobody is asking, say so.

Any agent with shell access can also use [JSON output](docs/guide.md#automate-a-report) directly.

```sh
hireme --profile seo --signal seeking --json
```

## How it works

1. **Identify the work.** HireMe builds a search from the website's title, description and headings. You can also supply a short description or explicitly choose a saved template.
2. **Find the evidence.** It checks public Ashby and Greenhouse boards, [YubHub](https://yubhub.co) and [Himalayas](https://himalayas.app). Use `--source boards` to skip keyword discovery.
3. **Review the shortlist.** Local rules group jobs by employer and surface the original wording, a sample to prepare and a question to ask. [Local AI](docs/guide.md#check-the-context-with-local-ai) is optional. HireMe sends no outreach.

## Contributing

Caught a misleading match? Share a fictional sentence and the label you expected. To add a service, start with the [video editing profile](profiles/video-editing.json) and a test. HireMe discovers new profiles automatically.

[Contribution guide](CONTRIBUTING.md) · [Full CLI guide](docs/guide.md) · [MIT license](LICENSE)
