# Munch · Find new contacts for an outbound team

Pair this guide with the [matching rules](../profiles/prospecting.json). The CLI suggests a sample from the matched sentence. You prepare the actual deliverable.

## What counts?

| Posting excerpt | Decision | Reason |
| --- | --- | --- |
| “Build target account and contact lists by segment.” | Shortlist | The team needs new contacts. |
| “Help deliver our BDRs’ prospecting tools.” | Review | The team may only need tooling support. |
| “Prior experience building dashboards is a plus.” | Skip | No sourcing responsibility. |

These are illustrative tests. A harder case is “You are not responsible for sourcing contacts and accounts.” The current rules route it to review. A human should reject it.

## From a match to a sample

The [saved Echelon match](../prototype/sample.json) names Clay, contact sourcing and CFO verification. That suggests a simple demonstration. Give the team a few verified rows they could import into their existing workflow.

**First check the brief.** Which companies belong on the list? Is the team interested in sitting CFOs or recent appointments? If the posting leaves the criteria open, ask for one example of a qualifying account before spending credits.

**Then prepare three rows.** For a recent appointment, verify the effective date against the company's announcement. Record what you checked. Here's a fictional row showing the format.

```csv
company,contact,role,effective_date,source,checked_on
Example Software,Alex Example,CFO,2026-12-01,https://example.org/announcement,2026-12-19
```

**Keep the two searches separate.** A CFO in this file is a prospect for Echelon. The potential buyer for Munch is whoever owns outbound data at Echelon. The posting doesn't identify that person.

## Adapt it

Try the same approach for a translation tool. Match “localize our help center into German,” reject “German fluency preferred,” and demonstrate the result with one public help article translated into German. If a second product can do this with a profile and a short guide, keep the contribution format that simple.
