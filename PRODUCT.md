# HireMe · Pilot plan

The [local CLI](README.md) supports editable profiles, repeat searches, JSON output and project skills. The pilot targets below still need user testing.

## 1. Executive summary

Founders selling B2B software can spend hours reading vacancies and still have no idea what to show a company. HireMe should answer one question in five minutes. **Which team could I help this week, and what could I show them?**

Start with founders who can demonstrate one task using public data. Give them a short list of companies, an exact quote for each, and a specific sample to prepare or one missing detail to ask for. Keep the first run free and local.

### Proposed pilot targets

| Measure | Target |
| --- | --- |
| Time to value | At least 4 of 5 founders save one company within five minutes of starting, including setup. |
| Relevance | Founders would contact at least 70% of the companies shown across their first five recommendations each. Report the total shown and all empty runs. |
| Evidence | Every recommendation links to a posting and quotes a responsibility found in the captured text. |
| Follow-through | At least 3 of 5 founders actually prepare one sample within 48 hours. |

These are decisions for a small pilot. No conversion rate has been measured.

## 2. User experience and functionality

### As a founder, I want to describe one task so I can start without learning a query language.

- Offer one starter collection of public company boards for B2B software, showing its size and last check date. Let users supply their own list.
- Start with a working example. Ask what the product does, which job phrases signal that work, what to exclude and what sample the founder can make. Save an editable profile.
- A website or a short public description supplies the search terms. Ask a single question only when the website is unclear or unavailable. Named templates remain optional.

### As a founder, I want to judge each company quickly so I can decide where to spend time.

- Show up to five distinct companies. Put explicit tasks with enough detail for a sample first. Group multiple roles at the same employer and keep ambiguous matches separate.
- Show company, role, source, exact sentence, matched task and a suggested sample. Label interpretation separately from the quote. Include one missing input when the sample would require guesswork.
- Show successful boards, failed boards and postings checked. If nothing qualifies, show the coverage and offer to change the task or list. Never fill empty slots with weak matches.

### As a contributor, I want to add my product without changing the engine.

- Accept a JSON profile and a Markdown example containing a positive case, a near miss and a sample deliverable. Use the same command for every product.
- Test the format with a second product outside prospecting before designing a plugin API.

**Out of scope for the first release** — accounts, dashboard, global job index, contact enrichment, automatic outreach, hosted scheduling and running contributor code.

## 3. AI system requirements

Keep the current phrase matcher as the baseline. All four saved shortlist entries were GTM Engineer roles mentioning Clay. The first experiment should test whether matching responsibilities adds value beyond searching that title.

1. Freeze the prospecting profile. Use unseen employers and include other job titles. Compare the top five distinct companies from task matching with the first five from a GTM Engineer title search on the same boards, using a fixed employer order to break ties.
2. Hide which method found each result. Have the founder label the combined set for explicit task, willingness to contact and sample feasibility. Inspect 20 randomly selected unmatched postings for missed tasks, or all if fewer. Record useful companies unique to each method.
3. If both lists are sparse, expand employer coverage first. If good opportunities are missed because of wording, test an optional model on a fresh set. Compare useful companies per five reviewed, time and cost against the rules. Retain the model only if it yields more useful companies at equal review effort with every quote verified.

For model-assisted matching, request the task, supporting sentence and missing inputs. Reject any quote absent from the normalized posting text. Treat site and job content as untrusted data. Keep tools disabled during classification.

## 4. Technical specifications

The [TypeScript CLI](src/cli.ts) reads a profile and board list, fetches public postings, deduplicates by URL, matches sentences, groups by employer and renders a text or JSON report.

| Need | Smallest addition |
| --- | --- |
| First useful search | Maintain a curated board list independently of the product profile. Let contributors fix stale entries. |
| Repeated searches | Store fingerprints locally. Show new and changed evidence. Never infer closure from missing results. |
| Broader discovery | Search YubHub for employer boards and Himalayas for remote roles. Measure additional companies worth investigating. |
| Buyer context | Suggest a buyer role and a question that helps verify the scope. Leave contact research to the user. |

Keep profiles and reports local. Only the role keywords in `queries` go to the two discovery providers. Use `--source boards` to skip them. Keep the core workflow free of paid services and API keys. A failed provider must leave the shortlist usable.

## 5. Risks and roadmap

| Stage | Ship | Decision before expanding |
| --- | --- | --- |
| Local MVP | Guided profile, starter boards, grouped report, local agent skill, MIT license | Can a founder run it without help? |
| Pilot | Fresh employers, manually prepared [sample briefs](examples/munch.md) | Do founders pick companies and make samples? Record why they skip each result. |
| Next | Address the most common reason founders stopped | Check whether users can distinguish existing work from a new contract request. Test the value of returning for a second scan. |

The biggest risk is confusing a hiring requirement with a purchase decision. A named tool may already solve the problem. Show how a sample fits the team's workflow and leave the commercial judgment to the founder.
