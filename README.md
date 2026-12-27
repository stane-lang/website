# Stane website

[Website](https://stane-lang.github.io/website/) · [Playground](https://stane-lang.github.io/website/#playground) · [Quickstart](https://stane-lang.github.io/website/#docs/quickstart) · [Language source](https://github.com/stane-lang/stane)

Stane is a programming language for humans to control AI agents. This repository contains the public website, five guides and an interactive playground. The compiler and runtime are available as an experimental open-source preview.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/homepage-dark.jpg">
  <img alt="Stane homepage with a glowing stone above the headline ‘Write the rules. Guard every tool call.’, a copyable command and links to the playground and docs." src="docs/images/homepage-light.jpg" width="100%">
</picture>

Try the one-penny test. Open the playground, choose **Invoices** and select **Extra penny**. The agent proposes £184.51 against a ledger entry of £184.50. The guard rejects it even with approval. Change the proposal to 18450 pence to see the decision change.

## Run locally

From the repository root, start a static web server with Python 3.

```sh
python -m http.server 8080 --bind 127.0.0.1
```

Open [localhost](http://127.0.0.1:8080/). No build, package installation, API key or model access is required. GitHub Pages publishes the root of `main`. Keep `index.html` beside the `public/` directory. Relative asset paths and hash routes support the `/website/` project URL.

## What the playground does

The browser simulates guard decisions and a local invoice writer in JavaScript. Receipts and events stay in memory. Use synthetic records only. The playground neither runs the Rust compiler nor invokes a live tool.

Run the website’s regression tests with Node.js 20 or newer.

```sh
node --test
```

## Source map

| Path | Purpose |
| --- | --- |
| `index.html` and `public/home.css` | Homepage, navigation and animated Stane mark |
| `public/landscape.js` | Highland contours and logo replay |
| `public/style.css` | Shared styles, playground and documentation |
| `public/site.js` | Navigation, theme transitions, copy controls and the guide reader |
| `public/handbook.js` | Guides and code excerpts |
| `public/controls.js` | Synthetic scenarios, expected outcomes and guard logic |
| `public/guard.js` | Invoice writer simulation, animation and playground interactions |
| `public/assets/` | Artwork, diagrams, icons, fonts and their notices |

## Check the rule examples

Use the exercise menu to switch between the writer and four sets of guard scenarios. **Run 14 tests** checks the original inputs and expected operations or reasons. Select a log entry to inspect it. An edited example keeps its original expectation. A test passes if the decision matches that expectation, even when a request is refused. Scenario tests have no effect on the writer queue.

Clone the [Stane language repository](https://github.com/stane-lang/stane) and run the reference tests from its root with Rust 1.89 or newer.

```sh
cargo run --quiet --locked --offline -- scenario examples/controls
cargo run --quiet --locked --offline -- test examples/controls
```

| Application | Scenarios | Register | Permitted operation | Expiry |
|---|---|---|---|---|
| Invoice | 4 | FinanceRegister | QueueReview | 60s |
| Expense | 4 | ExpenseRegister | QueueExpense | 45s |
| Equipment | 3 | EquipmentRegister | Reserve | 90s |
| Rollout | 3 | ReleaseRegister | StageCanary | 30s |

Recheck the fixtures and guard logic in `controls.js` when updating the examples or finance library. The website models the decision rules in JavaScript. It does not load the compiler or submit a write. Refresh the corresponding source excerpts in `handbook.js` when the language changes.

## Invoice writer demonstration

The browser simulates the writer. The public CLI evaluates the proposal. Compare the playground with [invoice.stane](https://github.com/stane-lang/stane/blob/main/examples/controls/invoice.stane) and [finance.stane](https://github.com/stane-lang/stane/blob/main/examples/controls/finance.stane) when the language changes.

| Scenario | Final result | Reviews in session |
|---|---|---|
| Approved | Created | 1 |
| Send twice | Replay of original receipt | 1 |
| Alter retry | Conflict | 1 |
| Swap ID | AlreadyUsed | 1 |
| Duplicate | Reject with Duplicate | 0 |
| Extra penny | Reject with InvalidAmount | 0 |
| Fake approval | Invalid with Malformed | 0 |
| No approval | Hold with NeedsApproval | 0 |

Select Focus to open a dedicated view. Escape returns to the page with the same session. Use Request to edit the input and the trusted register, or Packet to inspect the agent message and the normalised input. On narrow screens, Scenarios returns to presets and the decision log.

Each preset starts fresh. A manual submission reuses the current session. For each of the four request formats, reset and send once, send the same request again, increase the amount under the same ID and then try a new ID. The queue must never exceed one entry. Expired evidence on a fresh request must return Stale. A rejected well-formed request gets a receipt. A malformed envelope does not. Replaying the last animation creates no new event.

## Licence and artwork

The website code and its documentation are [MIT licensed](LICENSE). The Stane name, logos and original artwork are reserved. See [Branding and third-party notices](BRANDING.md) for the scope and the Inter and Lucide licences.

Before sharing changes, run the tests, check the light and dark themes at mobile and desktop sizes, and scan for accidental secrets.

```sh
gitleaks dir --redact .
gitleaks git --redact --log-opts="--all" .
```
