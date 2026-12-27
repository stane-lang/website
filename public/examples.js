// Stane examples/controls at 72b47c128570620be1ce584cc56e4a85b1845e25. Workflow cards show excerpts.
window.STANE_EXAMPLES = {
  "function": "stane \"next\"\nimport finance::{MatchLedger}\n\ntype Args { proposedPence: Int }\ntype Facts { recordedPence: Int, duplicate: Bool }\nenum Reason { Duplicate, InvalidAmount, NeedsApproval }\n\nguard ReviewInvoice(request: Args) {\n    facts ledger: Facts from FinanceRegister\n    use MatchLedger\n    hold if not approved { reason NeedsApproval }\n    permit QueueReview on localQueue once expires 60s\n    audit DecisionRecord\n}",
  "finance": "stane \"next\"\nmodule finance\n\n// Pence. Only a register fact can supply recordedPence.\npub constraint InvoiceAmount {\n    minimum 1\n    maximum 500000\n    must equal recordedPence\n}\n\n// Every application using this guard supplies its own authority.\npub guard MatchLedger {\n    request { proposedPence: Int }\n    facts { recordedPence: Int, duplicate: Bool }\n\n    require not duplicate else Reject(Duplicate)\n    require proposedPence satisfies InvoiceAmount\n        else Reject(InvalidAmount)\n}",
  "tests": "scenario \"One penny over the ledger\" {\n    request new Args { proposedPence: 18451 }\n    facts new Facts { recordedPence: 18450, duplicate: false }\n    approved true\n    expect Reject(InvalidAmount)\n}\n\nscenario \"A matching invoice\" {\n    request new Args { proposedPence: 18450 }\n    facts new Facts { recordedPence: 18450, duplicate: false }\n    approved true\n    expect Apply(QueueReview)\n}\n\nscenario \"The amount matches but approval is missing\" {\n    request new Args { proposedPence: 18450 }\n    facts new Facts { recordedPence: 18450, duplicate: false }\n    approved false\n    expect Hold(NeedsApproval)\n}\n\nscenario \"Duplicate takes precedence over incorrect amount\" {\n    request new Args { proposedPence: 18451 }\n    facts new Facts { recordedPence: 18450, duplicate: true }\n    approved false\n    expect Reject(Duplicate)\n}",
  "work": [
    [
      "One penny changes the decision",
      "A reviewer approves the invoice, but the agent submits £184.51 against a £184.50 ledger entry. Both amounts fall within the £5,000 limit.",
      "MatchLedger checks for duplicates first, then checks the amount against the ledger. The extra penny returns Reject(InvalidAmount). An exact match with approval lets ReviewInvoice propose QueueReview.",
      "finance.stane",
      "pub constraint InvoiceAmount {\n    minimum 1\n    maximum 500000\n    must equal recordedPence\n}\n\npub guard MatchLedger {\n    request { proposedPence: Int }\n    facts { recordedPence: Int, duplicate: Bool }\n\n    require not duplicate else Reject(Duplicate)\n    require proposedPence satisfies InvoiceAmount\n        else Reject(InvalidAmount)\n}",
      "Try the invoice tests",
      "#playground",
      "invoice"
    ],
    [
      "The right fare, the wrong team",
      "An agent submits a £38.40 train fare to OPS. The receipt belongs to FIELD. The expense passes the shared amount check and fails the team check.",
      "ReviewExpense checks the cost centre before the receipt. A missing receipt goes back to a person. A duplicate gets rejected first, even when the receipt is missing.",
      "expenses.stane",
      "guard ReviewExpense(request: Args) {\n    facts receipt: Facts from ExpenseRegister\n    use MatchLedger\n    require nonempty(costCentre) and costCentre is authorisedCentre else Reject(WrongCentre)\n    require receiptSeen else Hold(MissingReceipt)\n    require approved else Hold(NeedsApproval)\n    permit QueueExpense on localQueue once expires 45s\n    audit DecisionRecord\n}",
      "Try the expense tests",
      "#playground",
      "expenses"
    ],
    [
      "A week’s loan, one free day",
      "Someone asks to borrow a laptop for seven days. The policy allows up to 30 days, but the next booking starts tomorrow.",
      "ReserveLaptop holds the request for review. Ask for 31 days and the guard rejects it even when the laptop is free for 60. The order of the checks determines the reason.",
      "equipment.stane",
      "constraint LoanDays {\n    minimum 1\n    maximum 30\n}\n\nguard ReserveLaptop(request: Args) {\n    facts stock: Facts from EquipmentRegister\n    require days satisfies LoanDays else Reject(InvalidDuration)\n    require available and days is at most remainingDays else Hold(AlreadyBooked)\n    require approved else Hold(NeedsApproval)\n    permit Reserve on localQueue once expires 90s\n    audit DecisionRecord\n}",
      "Try the loan tests",
      "#playground",
      "equipment"
    ],
    [
      "Approved for 5%, proposed at 9%",
      "The release team reviewed a rollout to 5% of users. The agent asks for 9%. That’s inside the 10% cap, but it changes what the team approved.",
      "StageRelease checks the build and its test result first. The proposed percentage must then match the reviewed percentage exactly. A successful test only selects StageCanary.",
      "rollout.stane",
      "constraint CanaryPercent {\n    minimum 1\n    maximum 10\n    must equal reviewedPercent\n}\n\nguard StageRelease(request: Args) {\n    facts release: Facts from ReleaseRegister\n    require testsPassed and nonempty(build) and build is reviewedBuild else Reject(UnverifiedBuild)\n    require percent satisfies CanaryPercent else Reject(UnreviewedRollout)\n    require approved else Hold(NeedsApproval)\n    permit StageCanary on localQueue once expires 30s\n    audit DecisionRecord\n}",
      "Try the rollout tests",
      "#playground",
      "rollout"
    ]
  ]
};
