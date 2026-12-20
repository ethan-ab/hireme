# Contribute to HireMe

A useful contribution is one sentence that exposes a bad match. Open a match report with the offer, a fictionalized sentence, the current result and what you expected. Keep private leads, exports, tokens and real contact data out of issues and commits.

## Improve automatic searches

Start with a fictional page and a job description in [the website tests](test/offer.test.js). Include an unrelated job with similar wording. Automatic searches should work without a catalog entry.

## Add an optional template

1. Copy [video-editing.json](profiles/video-editing.json) into `profiles/` with a lowercase, hyphenated filename. The CLI discovers JSON files at startup.
2. Describe one task and a sample that can be shown with public or fictional data. Keep `product` generic. Pick one to five public role keywords in `queries`.
3. Put website phrases in `signals`, actual duties in `direct`, weaker hints in `related` and warnings in `reviewIfPresent`. Optional `focusTerms` break ties when the same phrase appears on both sides.
4. Include `serviceTerms` only if a provider relationship is relevant. Check an external request, an incumbent, an internal duty and delivery for clients. Do not rank requirements about past experience as active purchasing.
5. Add a fictional positive case and a tempting false positive. See [the video example](test/release.test.js) and [task tests](test/use-cases.test.js). Update the list in the guide if the catalog changes.

## Check the change

```sh
npm ci
npm test
npm run check:package
```

The suite compiles TypeScript and runs without job feeds or model downloads. The package check creates a tarball, inspects its contents and installs it into a temporary directory. npm may need the package registry for dependencies. The archive is saved in the ignored `release/` directory. No publishing is performed.

To update the animation and static preview, run `npm run build` and then `python3 scripts/demo.py` with Pillow and Menlo or DejaVu Sans Mono installed. The renderer captures the output of `hireme demo` and `hireme demo --signal seeking`. Check both scenes at README width before committing.

## Review a matching change

Use the same set of employers when comparing two versions. Check both the quoted responsibility and the relationship to the employer. Count companies worth researching separately from explicit provider requests. Report missing sources, false positives and sample size. Use synthetic data for committed fixtures. Keep live job exports local.

## Publish a stable release

Publish a GitHub Release from the intended commit with a new stable tag such as `v0.1.2`. The release workflow sets the version from the tag in its temporary checkout, runs tests and package checks on Node 20.19, 22 and 24, then publishes the verified Node 24 archive to npm as `hireme-local`. It uses npm trusted publishing for `ethan-ab/hireme` and `publish.yml`; no npm token is needed. The workflow does not commit version changes back to the branch.

Pushes, tags alone, draft releases and releases marked as prereleases do not publish. Never reuse a published version. Check the Actions run and verify `npx -y hireme-local@latest --version` after npm finishes processing.
