# sudhanshu1402.github.io

[![Deploy](https://github.com/sudhanshu1402/sudhanshu1402.github.io/actions/workflows/deploy.yml/badge.svg)](https://github.com/sudhanshu1402/sudhanshu1402.github.io/actions/workflows/deploy.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[My portfolio](https://sudhanshu1402.github.io/) runs on GitHub Pages with plain HTML, CSS and JavaScript.

![Home page with the keel recovery demo](assets/screens/home.png)

## Try the recovery demo

Click **Crash worker** after the simulated charge. Reload the tab, then click **Restart**. The counter shows one charge and one shipment. **Reset** starts a fresh example.

The browser simulates the workflow locally and uses session storage when available. No payment or order leaves the page. [The recovery test in keel](https://github.com/sudhanshu1402/keel/blob/1221c142d94919275a99a623e8c5dcb0840f7895/tests/recovery.test.ts#L43-L81) exercises the actual runtime.

## Project demos

Use **Try demo** beside any package or reference build. Each simulation links to the test behind it. The controls run locally on sample data. They never execute commands, send messages, make model calls or write to a database.

A link such as [receipts](https://sudhanshu1402.github.io/#demo/receipts) opens its example directly. The route comes from the project ID in `scenarios.js`. Each project has its own controls, from changing an identity group to editing an answer key. `demos.js` manages the dialog and navigation.

## Projects

![Keel, receipts and nocap with links to source and npm](assets/screens/featured.png)

The page includes three open-source packages, examples of backend work and five reference implementations with links to source and design notes.

![Searchable archive with a category selector](assets/screens/archive.png)

The archive reads entries without a `tier` from `projects_data.js`. It derives categories and counts from the data. Search and filtering run locally.

## Run locally

Run `python3 -m http.server 8000` from the repository root, then visit `http://localhost:8000`. The theme follows the system until a visitor chooses a theme.

## Checks and publishing

Run `node --test scripts/*.test.mjs` for the local interaction tests. Run `node scripts/check-links.mjs` to check project destinations and external links. Some sites block scripted requests, so check reported failures in a browser too.

The Pages workflow publishes the repository on a push to the default branch. The link checker runs separately. The screenshot helper is in `scripts/make-screens.sh`.

## Also see

- [System Design Portal](https://sudhanshu1402.github.io/system-design-portal/) for the architecture write-ups the cards link to.
- [macOS Edition](https://sudhanshu1402.github.io/legacy-macos-portfolio/), the older portfolio as a fake desktop (source in `legacy-macos-portfolio/`).
- [GitHub profile](https://github.com/sudhanshu1402).

## License

MIT, see [LICENSE](LICENSE).
