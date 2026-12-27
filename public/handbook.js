window.STANE_GUIDES = [
  {
    "id": "quickstart",
    "title": "Quickstart",
    "intro": "An agent proposes £184.51. A reviewer has approved the action, but the ledger shows £184.50. Run Stane locally to find out whether that extra penny gets through.",
    "sections": [
      {
        "heading": "Get the examples",
        "body": "Stane is in private preview. You need repository access, Git and Rust 1.89 or newer with Cargo. If you already have a checkout, open a terminal in its root and run just the version check.",
        "lang": "Shell",
        "code": "git clone https://github.com/odenness/stane.git\ncd stane\nrustc --version",
        "note": "The examples use synthetic records. After the checkout, the core exercises run offline without a model or API key."
      },
      {
        "heading": "Try the browser playground",
        "body": "Choose Invoices from the Invoice writer menu. Extra penny passes because the test expects a rejection. Change Proposed pence to 18450 and run the scenario again. The decision changes to Apply, so the test fails. Reset restores the original example.",
        "note": "Run 14 tests checks the original examples. You can switch back to Invoice writer to try a duplicate or a changed retry. The browser simulates both paths in memory. The CLI below runs Stane itself."
      },
      {
        "heading": "Run the scenarios",
        "body": "The first run builds the CLI. Four applications cover invoices, expenses, equipment loans and software releases. Expect 14 passed and 0 failed. A correctly rejected request counts as a passing test.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- scenario examples/controls",
        "note": "The scenario command runs only scenarios. The test command includes ordinary tests too. Neither submits a write or contacts a live register."
      },
      {
        "heading": "Read the one-penny test",
        "body": "In examples/controls/invoice.stane, a scenario supplies the request, facts, approval state and expected outcome. The amounts are whole pence. Both values are within the limit, but the guard also requires an exact match.",
        "lang": "Stane",
        "code": "scenario \"One penny over the ledger\" {\n    request new Args { proposedPence: 18451 }\n    facts new Facts { recordedPence: 18450, duplicate: false }\n    approved true\n    expect Reject(InvalidAmount)\n}"
      },
      {
        "heading": "Evaluate the proposal",
        "body": "ReviewInvoice returns Decision.Reject(Reason.InvalidAmount). In a copy of invoice.txt, change proposedPence to 18450. Use that copy as the final argument to get Apply(QueueReview). Keep the amounts equal and set approved to false to get Hold(NeedsApproval).",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- eval examples/controls/invoice.stane ReviewInvoice examples/controls/invoice.txt",
        "note": "Apply selects an operation. The protected writer still checks the caller, exact action, current evidence, expiry and prior use before creating a queue entry.",
        "diagram": {
          "src": "assets/scenario.svg",
          "caption": "How a rejected invoice passes the test",
          "alt": "The CLI resolves MatchLedger, checks the dependency lock and compares the exact decision with the scenario’s expectation."
        }
      },
      {
        "heading": "Follow the failed check",
        "body": "Inspect lists the program’s sources. Trace records the steps in one evaluation. Choose an unused output filename and open invoice.html in a browser to find the constraint that returned Reject / InvalidAmount.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- inspect examples/controls/invoice.stane\ncargo run --quiet --locked --offline -- trace examples/controls/invoice.stane ReviewInvoice examples/controls/invoice.txt > invoice.html",
        "note": "Keep the report private. Filenames, branches and decisions can disclose information. The writer keeps its own audit of actual changes. In a scratch copy of the controls folder, change the first invoice scenario to 18450 pence and keep its original expectation. Run the scenarios again. ST201 marks the outcome that no longer matches."
      },
      {
        "heading": "Install the CLI if you want shorter commands",
        "body": "From the same checkout, install the core command and make sure Cargo’s binary directory is on your PATH. The optional server and Linux writer have separate builds.",
        "lang": "Shell",
        "code": "cargo install --path . --locked --offline\nstane scenario examples/controls",
        "note": "The install command on the homepage fetches the CLI directly from GitHub. Keep the checkout for the accompanying examples."
      }
    ],
    "path": "guides/controls.md"
  },
  {
    "id": "language",
    "title": "Language basics",
    "intro": "Use a constraint to name a limit, a record to describe an input and an enum to give the caller a reason for each outcome.",
    "sections": [
      {
        "heading": "Name a limit and check the facts",
        "body": "In examples/controls/equipment.stane, LoanDays allows 1 through 30 days inclusive. A 31-day request fails even if the laptop is free. A seven-day request goes on hold if the next booking starts tomorrow.",
        "lang": "Stane",
        "code": "constraint LoanDays {\n    minimum 1\n    maximum 30\n}\n\ntype Args { days: Int }\ntype Facts { available: Bool, remainingDays: Int }\nenum Reason { InvalidDuration, AlreadyBooked, NeedsApproval }\n\nguard ReserveLaptop(request: Args) {\n    facts stock: Facts from EquipmentRegister\n    require days satisfies LoanDays else Reject(InvalidDuration)\n    require available and days is at most remainingDays else Hold(AlreadyBooked)\n    require approved else Hold(NeedsApproval)\n    permit Reserve on localQueue once expires 90s\n    audit DecisionRecord\n}"
      },
      {
        "heading": "Compare a cap with an exact review",
        "body": "Run the laptop and release tests. In the release rule, the maximum rollout is 10%. The reviewer approved 5%. A request for 9% triggers Reject(UnreviewedRollout) because the constraint also compares the request with reviewedPercent from the register.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- scenario examples/controls/equipment.stane\ncargo run --quiet --locked --offline -- scenario examples/controls/rollout.stane",
        "note": "A range can appear in a pure function. A guard can also use must equal to require an integer from the trusted facts."
      },
      {
        "heading": "Describe the inputs and outcomes",
        "body": "In examples/types/agent-review/main.stane, an agent proposes a staff notice. The Review record always includes a proposal. Its approved field is an Option<Post>, so the caller must supply either None or Some(post). An enum lists every outcome the program can return.",
        "code": "stane \"next\"\n\ntype Post { board: Text, message: Text }\ntype Review { proposal: Post, approved: Option<Post> }\nenum Reason { WrongBoard, BlankMessage, MissingReview, ChangedPost }\nenum Decision { Accept, Hold(Reason), Reject(Reason) }",
        "lang": "Stane",
        "note": "Hold and Reject each carry a Reason. The caller can seek a missing review or flag an edit to an approved post."
      },
      {
        "heading": "Compare the exact records",
        "body": "The arrow after the function parameters names its return type. The first two checks reject the wrong board and blank text. The match then covers both states of the optional approval. Comparing two Post records checks the board and message together.",
        "code": "fn main(review: Review) -> Decision {\n    if review.proposal.board != \"staff\" {\n        return Decision.Reject(Reason.WrongBoard)\n    }\n    if !nonempty(review.proposal.message) {\n        return Decision.Reject(Reason.BlankMessage)\n    }\n    match review.approved {\n        None => { return Decision.Hold(Reason.MissingReview) }\n        Some(post) => {\n            if post != review.proposal {\n                return Decision.Reject(Reason.ChangedPost)\n            }\n            return Decision.Accept\n        }\n    }\n}",
        "lang": "Stane",
        "note": "The compiler requires every possible case in a match. Removing the None arm leaves a case unhandled. You can also write “is not” for !=, “is” for == and “not” for !."
      },
      {
        "heading": "Try a missing review",
        "body": "Run the example from the repository root. The supplied notice has no approved copy, so the result is Decision.Hold(Reason.MissingReview).",
        "code": "cargo run --locked --offline -- eval examples/types/agent-review/main.stane main examples/types/agent-review/input.txt",
        "lang": "Shell",
        "note": "The example puts both records in one file. A live host must obtain the approved copy independently so the agent cannot supply its own evidence."
      },
      {
        "heading": "Test a change after review",
        "body": "The saved notice says “Open at 9” and the proposal says “Open at 8”. The test checks the specific reason for rejection. Any other outcome fails the test.",
        "code": "test \"changing the message invalidates the review\" {\n    let saved = new Post { board: \"staff\", message: \"Open at 9\" }\n    let edit = new Post { board: \"staff\", message: \"Open at 8\" }\n    let check = new Review { proposal: edit, approved: Some(saved) }\n    match main(check) {\n        Decision.Accept => { assert false }\n        Decision.Hold(pending) => { assert false }\n        Decision.Reject(reason) => { assert reason == Reason.ChangedPost }\n    }\n}",
        "lang": "Stane"
      },
      {
        "heading": "Run the tests and format a program",
        "body": "The first command tests the notice rule. The next prints a formatted copy of the grid example without changing the file. The diagnostics command prints the first error as JSON and stays silent on success.",
        "code": "cargo run --locked --offline -- test examples/types/agent-review/main.stane\ncargo run --locked --offline -- fmt examples/collections/grid.stane\ncargo run --quiet --locked --offline -- diagnostics examples/collections/grid.stane",
        "lang": "Shell"
      },
      {
        "heading": "Read nested data and handle missing values",
        "body": "The grid example defines Batch<T> with a rows field of type List<List<T>>. The same record can hold rows of integers or text. The sample includes an empty row. Stane counts three readings and returns the first value as Ok(7).",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- test examples/collections\ncargo run --quiet --locked --offline -- eval examples/collections/grid.stane summarise examples/collections/input.txt",
        "note": "An empty grid returns Err(Issue.Empty) for its first value. The example uses recover to evaluate a fallback only when it receives None or Err. A type error, a failed assertion or a loop over its limit still stops evaluation."
      }
    ],
    "path": "guides/types.md"
  },
  {
    "id": "workflows",
    "title": "Managed workflows",
    "intro": "Start with a task that checks two recorded replies. Then queue one approved build locally and see what happens when the commit changes or the request is repeated.",
    "sections": [
      {
        "heading": "Check a reply before passing it on",
        "body": "In the triage task, Reader proposes a label and score. A quoted score fails the type check. A score of 79 is a valid integer, but the eligibility rule stops the task before Checker sees it. The two calls share limits of 512 input bytes and 512 output bytes.",
        "lang": "Stane",
        "code": "agent Reader(Text) -> Proposal\nagent Checker(Proposal) -> Review\n\ntask Triage(issue: Text) -> Decision {\n    allow { Reader.ask, Checker.ask }\n    budget { calls 2 input 512 output 512 }\n    let proposal = ask Reader<Proposal>(issue)\n    assert eligible(proposal)\n    let review = ask Checker<Review>(proposal)\n    return route(review)\n}\n\nmock Triage(\"The save button is broken\") {\n    Reader => new Proposal { score: 92, label: Label.Bug },\n    Checker => new Review { agrees: true }\n}",
        "note": "This excerpt uses the types and functions defined in examples/tasks/triage.stane. The mock provides one recorded reply per call."
      },
      {
        "heading": "Run the task offline",
        "body": "The sample returns Decision.Bugs. In a copy of the file, change the Checker reply so that agrees is false. Run that copy to get Decision.Human. These results recommend a queue without moving any ticket.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- task examples/tasks/triage.stane",
        "note": "The CLI uses recorded replies. Rust hosts can provide an agent adapter. Tasks can use reviewed types and pure functions. A child task can only use the calls it is given. The build example below uses a managed workflow to call a tool."
      },
      {
        "heading": "Limit what a second agent receives",
        "body": "In the quote example, Reader sees the request. Checker receives only the amount in pence. Reporter sees the finding about the limit. The parent chooses what to pass on and sets a call and byte budget for each child.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- task examples/tasks/children.stane",
        "note": "The recorded replies produce Decision.Review. The task recommends a human review without committing a change."
      },
      {
        "heading": "Connect a task to a guard",
        "body": "The repairs example links two agents and a guard to a single named action. A task can branch on a reply. If the guard permits the action, the compiler checks that each path either uses the permit once or cancels it.",
        "lang": "Shell",
        "code": "cargo run --locked --offline -- check examples/applications/repairs/main.stane\ncargo run --locked --offline -- scenario examples/applications/repairs/main.stane",
        "note": "Both commands use synthetic data. The scenario run never writes to a live queue."
      },
      {
        "heading": "Define the only permitted action",
        "body": "The build example uses a managed workflow. Its Queue tool takes a Job. The ticket identifies the resource and the target determines its category. A production target or an empty commit fails the tool conditions before submission.",
        "code": "tool Queue(job: Job) -> Receipt = managed(\"builds/queue\")\n    key ticket category target {\n    requires job.target == \"staging\"\n    requires job.commit != \"\"\n}",
        "lang": "Stane"
      },
      {
        "heading": "Give each agent a specific job",
        "body": "Engineer checks the test result and open issue count. Gatekeeper reviews that assessment. The allow block lists the exact calls the workflow can make. The budget limits the run to three calls, 4096 input bytes and 2048 output bytes.",
        "code": "workflow Stage(build: Build) -> Receipt {\n    policy BuildQueue\n    allow { Engineer.ask, Gatekeeper.ask, Queue }\n    budget { calls 3 input 4096 output 2048 }\n\n    let report = ask Engineer<Assessment>(build)\n    let verdict = ask Gatekeeper<Verdict>(report)\n    assert verdict.approved\n\n    let job = new Job {\n        ticket: build.ticket, commit: report.commit, target: \"staging\"\n    }\n    let receipt = perform Queue(job)\n    return receipt\n}",
        "lang": "Stane",
        "note": "The assertion stops a negative verdict. A positive verdict lets the workflow ask the broker to queue the job. The broker still checks the policy, independent review and exact approved payload."
      },
      {
        "heading": "Inspect the operator’s approval",
        "body": "Open programs/build/approved.txt. The operator has approved one specific job. Stane compares the whole job, including the commit, even when the ticket and target match.",
        "code": "// Synthetic operator decision. Only this revision is authorised.\napprove Stage Queue new Job {\n    ticket: \"BUILD-0018\", commit: \"9f8dc2a\", target: \"staging\"\n} review \"staging\"",
        "lang": "Stane"
      },
      {
        "heading": "Run the approved job",
        "body": "Start in the repository root with a fresh workspace name. The first command checks the program and policy. The second sets up the local workspace. The third runs the two deterministic agents and requests the write.",
        "code": "cargo run --locked --offline -- syntax programs/build/module.stane programs/build/policy.stane\ncargo run --locked --offline -- init-tools programs/build/module.stane programs/build/policy.stane programs/build/approved.txt stane-demo-build\ncargo run --locked --offline -- run programs/build/module.stane stane-demo-build Stage programs/build/ready.txt",
        "lang": "Shell",
        "note": "Expect Queue -> Created. Inspect stane-demo-build/outbox/BUILD-0018. The local outbox holds a request. No build runs."
      },
      {
        "heading": "Change the commit and try a replay",
        "body": "The first request changes the commit to cc0ffee. Both agents agree, but the broker returns ApprovalMismatch. The second repeats the original request and returns AlreadyUsed. Neither creates another job.",
        "code": "cargo run --locked --offline -- run programs/build/module.stane stane-demo-build Stage programs/build/changed.txt\ncargo run --locked --offline -- run programs/build/module.stane stane-demo-build Stage programs/build/ready.txt",
        "lang": "Shell",
        "note": "Keep the same workspace for both attempts. Anyone who controls the directory can change these files. The separate Linux writer uses an isolated queue and durable receipts."
      },
      {
        "heading": "Test a guard for case closure",
        "body": "In examples/guards/close.stane, the agent proposes a resolution. One outstanding task returns Decision.Hold(Reason.UnfinishedWork) even when a person approved closure. Run the tests for the case, invoice and sensitive-field examples.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- test examples/guards",
        "note": "In examples/guards/invoice.stane two readers borrow the validation. Both must release it before the writer can use it once. The Linux demonstration records the operation in a local queue. It cannot close a live case or transfer money."
      }
    ],
    "path": "programs/README.md"
  },
  {
    "id": "integrations",
    "title": "Integrations",
    "intro": "Use a local HTTP route to check a proposed invoice review. Then run a notice check over MCP and export the same notice route for a Copilot Studio connector.",
    "sections": [
      {
        "heading": "Build the local server",
        "body": "Use Bash, Rust 1.89 or newer, OpenSSL and curl on a trusted Linux machine. From the repository root, build the CLI and its server companion into the same directory. The server may download dependencies on the first build.",
        "code": "cargo build --locked --offline\ncargo build --locked --manifest-path adapters/server/Cargo.toml --target-dir target\ncli=target/debug/stane\n\"$cli\" server check\n\"$cli\" server openapi",
        "lang": "Bash",
        "note": "The check command validates the configured routes and runs their tests. The openapi command prints the public request contract."
      },
      {
        "heading": "Start a read-only session",
        "body": "In the same shell, generate disposable tokens for the two route groups in stane.toml. The server listens on 127.0.0.1 at port 8788 and reads a synthetic invoice register. Use sample data only.",
        "code": "export STANE_REVIEW_TOKEN=\"$(openssl rand -hex 32)\"\nexport STANE_TOOLS_TOKEN=\"$(openssl rand -hex 32)\"\n\"$cli\" server doctor\n\"$cli\" serve &\npid=$!\nroot=http://127.0.0.1:8788\ncurl --noproxy '*' -fsS --retry 4 --retry-delay 1 --retry-connrefused \"$root/readyz\"",
        "lang": "Bash",
        "note": "Keep this shell open for the next steps. Restart the server to pick up changed facts, tokens or rules."
      },
      {
        "heading": "Compare two proposed amounts",
        "body": "The invoice_review route runs programs/copilot/validate.stane. The client sends a reference and an amount in pence. The server looks up the recorded amount and approval. The first proposal matches £184.50 and returns Accept. The second adds a penny and returns Reject.",
        "code": "curl --noproxy '*' -fsS -H \"Authorization: Bearer $STANE_REVIEW_TOKEN\" \\\n  -H 'Content-Type: application/json' \\\n  --data-binary '{\"reference\":\"INV-00042\",\"proposedPence\":18450}' \\\n  \"$root/v1/invoice_review\"\n\ncurl --noproxy '*' -fsS -H \"Authorization: Bearer $STANE_REVIEW_TOKEN\" \\\n  -H 'Content-Type: application/json' \\\n  --data-binary '{\"reference\":\"INV-00042\",\"proposedPence\":18451}' \\\n  \"$root/v1/invoice_review\"",
        "lang": "Bash",
        "note": "Both decisions return HTTP 200. Check the result field. Change the first reference to INV-00043 to see Hold. Adding approved to the request produces HTTP 400 because only the register can supply that field."
      },
      {
        "heading": "End the session",
        "body": "Stop the demo server and clear the two temporary tokens in the same shell.",
        "code": "kill -TERM \"$pid\"\nwait \"$pid\"\nunset STANE_REVIEW_TOKEN STANE_TOOLS_TOKEN",
        "lang": "Bash"
      },
      {
        "heading": "Run a local MCP tool",
        "body": "Run the recorded conversation in a new Stane process. The notice tool checks a proposed post against an approved copy. Its three decisions are Accept for the exact match, Reject for the changed time and Hold for a missing review.",
        "lang": "Bash",
        "code": "export STANE_TOOLS_TOKEN=\"$(openssl rand -hex 32)\"\ntarget/debug/stane server mcp notice --config notice.toml < examples/integrations/notice.mcp.jsonl\nunset STANE_TOOLS_TOKEN",
        "note": "The tool uses local standard input and output. Check result.structuredContent.result and stop on an error, missing response or unknown value. Access depends on the launcher and pipes. An environment token alone cannot identify the user."
      },
      {
        "heading": "Export a Copilot Studio connector",
        "body": "Generate a Swagger 2.0 template from the same notice route. The second command compares it with the example in the repository. Use a fresh filename for the export. A successful comparison prints nothing.",
        "lang": "Bash",
        "code": "target/debug/stane server connector notice --config notice.toml > notice.swagger.json\ncmp notice.swagger.json examples/integrations/notice.swagger.json",
        "note": "The template uses a placeholder host. A hosted flow cannot reach this local server. Using the connector in Power Apps or Power Automate requires an authorised HTTPS gateway, trusted caller identity and a tenant test."
      },
      {
        "heading": "Keep writes behind a separate check",
        "body": "An HTTP or MCP decision can guide a flow. A caller with its own write connection could skip that check. In a hosted design, the destination would accept only the authorised writer, which checks the caller, evidence, target version and exact action at the time of the write.",
        "note": "The Linux writer demonstrates this separation with a local SQLite queue. The preview has no live Dataverse connection, remote MCP transport or hosted write service."
      },
      {
        "heading": "Check how sensitive fields are handled",
        "body": "An ordinary sensitive field is a label that an adapter can inspect. A copy of that value does not inherit the label. The separate Screen guard checks one private integer against a fixed range for a stated purpose. A trusted reader compares it once, keeping the raw number out of the writer’s database.",
        "lang": "Shell",
        "code": "cargo run --locked --offline -- inspect --sensitive examples/guards/label.stane\ncargo run --locked --offline -- inspect --sensitive examples/guards/screen.stane",
        "note": "The ordinary field reports label. The guard uses single-check. A result or identifier may still disclose information, so use synthetic data."
      }
    ],
    "path": "adapters/server/README.md"
  },
  {
    "id": "shared-rules",
    "title": "Shared business rules",
    "intro": "Finance wants invoices and expenses to match the ledger exactly. Put that check in one library. Each application still chooses its own register, operation and time limit.",
    "sections": [
      {
        "heading": "Define the shared constraint",
        "body": "In examples/controls/finance.stane, InvoiceAmount accepts £0.01 through £5,000 inclusive. The amount must also equal recordedPence from the trusted facts. A caller cannot satisfy that requirement by adding a field to the request.",
        "lang": "Stane",
        "code": "pub constraint InvoiceAmount {\n    minimum 1\n    maximum 500000\n    must equal recordedPence\n}"
      },
      {
        "heading": "Check duplicates first",
        "body": "The same module exports MatchLedger. It declares which fields come from the request and which come from the register. The first failed requirement determines the reason. A duplicate with an incorrect amount returns Reject(Duplicate).",
        "lang": "Stane",
        "code": "pub guard MatchLedger {\n    request { proposedPence: Int }\n    facts { recordedPence: Int, duplicate: Bool }\n\n    require not duplicate else Reject(Duplicate)\n    require proposedPence satisfies InvoiceAmount\n        else Reject(InvalidAmount)\n}",
        "note": "The compiler checks that each importing application supplies the right fields, types and reasons. A shared guard can stop or hold a request. It cannot give itself permission to write."
      },
      {
        "heading": "Bind an invoice to one action",
        "body": "In examples/controls/invoice.stane, ReviewInvoice runs MatchLedger before checking approval. The application names FinanceRegister and permits one QueueReview operation on the local queue for up to 60 seconds.",
        "lang": "Stane",
        "code": "stane \"next\"\nimport finance::{MatchLedger}\n\ntype Args { proposedPence: Int }\ntype Facts { recordedPence: Int, duplicate: Bool }\nenum Reason { Duplicate, InvalidAmount, NeedsApproval }\n\nguard ReviewInvoice(request: Args) {\n    facts ledger: Facts from FinanceRegister\n    use MatchLedger\n    hold if not approved { reason NeedsApproval }\n    permit QueueReview on localQueue once expires 60s\n    audit DecisionRecord\n}",
        "note": "Naming a register does not create it. The operator must obtain the evidence independently. A false value that satisfies a weak rule can still pass."
      },
      {
        "heading": "Reuse the guard for expenses",
        "body": "In examples/controls/expenses.stane, the same check runs against ExpenseRegister. The expense rule rejects a wrong cost centre and holds a missing receipt for review. Its QueueExpense permission lasts up to 45 seconds.",
        "lang": "Stane",
        "code": "guard ReviewExpense(request: Args) {\n    facts receipt: Facts from ExpenseRegister\n    use MatchLedger\n    require nonempty(costCentre) and costCentre is authorisedCentre else Reject(WrongCentre)\n    require receiptSeen else Hold(MissingReceipt)\n    require approved else Hold(NeedsApproval)\n    permit QueueExpense on localQueue once expires 45s\n    audit DecisionRecord\n}"
      },
      {
        "heading": "Check for missing outcomes",
        "body": "Lint reads the guard and its expected decisions. Coverage runs each scenario and counts only exact matches. A test that catches an incorrect amount leaves the missing approval case untested unless you include that outcome too.",
        "lang": "Shell",
        "code": "stane lint examples/controls/invoice.stane\nstane coverage examples/controls/invoice.stane"
      },
      {
        "heading": "Inspect the two applications",
        "body": "From the repository root, run the expense scenarios, inspect the invoice imports and run the whole suite. Each application has its own .stane.lock file that records the source of its dependencies.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- scenario examples/controls/expenses.stane\ncargo run --quiet --locked --offline -- inspect examples/controls/invoice.stane\ncargo run --quiet --locked --offline -- test examples/controls",
        "note": "For another example of reuse, the publisher and scheduler in examples/modules both import a pure function to check whether a staff notice still matches its approved copy."
      },
      {
        "heading": "Change a limit and review both locks",
        "body": "Copy examples/controls to a new folder named controls-lab in the repository root. In its finance.stane, lower maximum 500000 to maximum 10000. Both importing applications now report ST141 when checked. Review the change before refreshing each lock in your copy.",
        "lang": "Shell",
        "code": "cargo run --quiet --locked --offline -- lock controls-lab/invoice.stane\ncargo run --quiet --locked --offline -- lock controls-lab/expenses.stane\ncargo run --quiet --locked --offline -- scenario controls-lab",
        "note": "Expect a failing test. The £184.50 invoice exceeds the new £100 cap, while the £38.40 expense remains in range. Restore the original library and lock files in the copy to return to the passing suite."
      },
      {
        "heading": "Separate a tested rule from a protected write",
        "body": "For a guard with imports, the Linux writer requires a verified dependency lock, at least one scenario in the application itself and a passing test suite. It stores the reviewed application and imports together. A later edit to the working copy cannot change the installed rule.",
        "note": "A local comparison checks ten invoice cases through the CLI, Rust interface and protected writer. The CLI and Rust client share an evaluator. The test also checks expected answers and inspects the queue. It cannot prove an external ledger is accurate.",
        "diagram": {
          "src": "assets/writer.svg",
          "caption": "How an approved invoice reaches the local queue",
          "alt": "The gateway identifies the caller. The Linux writer checks receipts, authority and the guard, then records the event, receipt and one authorised effect in a local transaction."
        }
      },
      {
        "heading": "Recover a lost reply",
        "body": "The Linux writer commits the decision event, receipt and queue entry together on success. If a reply goes missing, the operator can check events and effects and run reconcile. Repeating a successful request under the same caller and request ID returns Replay. A different body under that ID returns Conflict.",
        "note": "Revoking a grant prevents new use. Recovering an old receipt gives no new permission. For a remote write with an unknown outcome, check the destination’s own receipt before retrying."
      }
    ],
    "path": "guides/controls.md"
  }
];
