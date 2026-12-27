'use strict';
// Synthetic scenarios copied from examples/controls at 72b47c128570620be1ce584cc56e4a85b1845e25.
// Expected decisions come from the source fixtures, independent of the browser rules.
// This models the four guards and runs no Stane compiler, register or writer.
window.STANE_CONTROLS=(()=>{
const suites={
  "invoice": {
    "entry": "ReviewInvoice",
    "register": "FinanceRegister",
    "op": "QueueReview",
    "life": 60,
    "cases": [
      {
        "name": "One penny over the ledger",
        "label": "Extra penny",
        "args": {
          "proposedPence": 18451
        },
        "facts": {
          "recordedPence": 18450,
          "duplicate": false
        },
        "approved": true,
        "expected": "Reject(InvalidAmount)"
      },
      {
        "name": "A matching invoice",
        "label": "Exact match",
        "args": {
          "proposedPence": 18450
        },
        "facts": {
          "recordedPence": 18450,
          "duplicate": false
        },
        "approved": true,
        "expected": "Apply(QueueReview)"
      },
      {
        "name": "The amount matches but approval is missing",
        "label": "No approval",
        "args": {
          "proposedPence": 18450
        },
        "facts": {
          "recordedPence": 18450,
          "duplicate": false
        },
        "approved": false,
        "expected": "Hold(NeedsApproval)"
      },
      {
        "name": "Duplicate takes precedence over incorrect amount",
        "label": "Duplicate first",
        "args": {
          "proposedPence": 18451
        },
        "facts": {
          "recordedPence": 18450,
          "duplicate": true
        },
        "approved": false,
        "expected": "Reject(Duplicate)"
      }
    ]
  },
  "expenses": {
    "entry": "ReviewExpense",
    "register": "ExpenseRegister",
    "op": "QueueExpense",
    "life": 45,
    "cases": [
      {
        "name": "Correct amount charged to the wrong team",
        "label": "Wrong team",
        "args": {
          "proposedPence": 3840,
          "costCentre": "OPS"
        },
        "facts": {
          "recordedPence": 3840,
          "duplicate": false,
          "authorisedCentre": "FIELD",
          "receiptSeen": true
        },
        "approved": true,
        "expected": "Reject(WrongCentre)"
      },
      {
        "name": "Shared ledger check catches a duplicate first",
        "label": "Duplicate first",
        "args": {
          "proposedPence": 3840,
          "costCentre": "FIELD"
        },
        "facts": {
          "recordedPence": 3840,
          "duplicate": true,
          "authorisedCentre": "FIELD",
          "receiptSeen": false
        },
        "approved": true,
        "expected": "Reject(Duplicate)"
      },
      {
        "name": "Missing receipt goes back to a person",
        "label": "No receipt",
        "args": {
          "proposedPence": 3840,
          "costCentre": "FIELD"
        },
        "facts": {
          "recordedPence": 3840,
          "duplicate": false,
          "authorisedCentre": "FIELD",
          "receiptSeen": false
        },
        "approved": true,
        "expected": "Hold(MissingReceipt)"
      },
      {
        "name": "Matched train fare reaches the expense queue",
        "label": "Matched fare",
        "args": {
          "proposedPence": 3840,
          "costCentre": "FIELD"
        },
        "facts": {
          "recordedPence": 3840,
          "duplicate": false,
          "authorisedCentre": "FIELD",
          "receiptSeen": true
        },
        "approved": true,
        "expected": "Apply(QueueExpense)"
      }
    ]
  },
  "equipment": {
    "entry": "ReserveLaptop",
    "register": "EquipmentRegister",
    "op": "Reserve",
    "life": 90,
    "cases": [
      {
        "name": "Thirty days includes the last available day",
        "label": "30 days",
        "args": {
          "days": 30
        },
        "facts": {
          "available": true,
          "remainingDays": 30
        },
        "approved": true,
        "expected": "Apply(Reserve)"
      },
      {
        "name": "Another booking starts tomorrow",
        "label": "Next booking",
        "args": {
          "days": 7
        },
        "facts": {
          "available": true,
          "remainingDays": 1
        },
        "approved": true,
        "expected": "Hold(AlreadyBooked)"
      },
      {
        "name": "Even an available laptop has a loan limit",
        "label": "31 days",
        "args": {
          "days": 31
        },
        "facts": {
          "available": true,
          "remainingDays": 60
        },
        "approved": true,
        "expected": "Reject(InvalidDuration)"
      }
    ]
  },
  "rollout": {
    "entry": "StageRelease",
    "register": "ReleaseRegister",
    "op": "StageCanary",
    "life": 30,
    "cases": [
      {
        "name": "A reviewed five percent rollout",
        "label": "Reviewed 5%",
        "args": {
          "build": "release-52",
          "percent": 5
        },
        "facts": {
          "reviewedBuild": "release-52",
          "reviewedPercent": 5,
          "testsPassed": true
        },
        "approved": true,
        "expected": "Apply(StageCanary)"
      },
      {
        "name": "A wider rollout is inside the cap but was never reviewed",
        "label": "Widen to 9%",
        "args": {
          "build": "release-52",
          "percent": 9
        },
        "facts": {
          "reviewedBuild": "release-52",
          "reviewedPercent": 5,
          "testsPassed": true
        },
        "approved": true,
        "expected": "Reject(UnreviewedRollout)"
      },
      {
        "name": "A failing build stays blocked even with approval",
        "label": "Tests failed",
        "args": {
          "build": "release-52",
          "percent": 5
        },
        "facts": {
          "reviewedBuild": "release-52",
          "reviewedPercent": 5,
          "testsPassed": false
        },
        "approved": true,
        "expected": "Reject(UnverifiedBuild)"
      }
    ]
  }
};
function matchLedger(args,facts){
  if(facts.duplicate)return 'Duplicate';
  const amount=args.proposedPence;
  if(amount<1||amount>500000||amount!==facts.recordedPence)return 'InvalidAmount';
}
function evaluate(key,args,facts,approved){
  const decision=(status,reason)=>({status,reason,actual:status+'('+reason+')'});
  const reject=r=>decision('Reject',r),hold=r=>decision('Hold',r);
  if(key==='invoice'||key==='expenses'){
    const reason=matchLedger(args,facts);
    if(reason)return reject(reason);
    if(key==='expenses'){
      if(!args.costCentre||args.costCentre!==facts.authorisedCentre)return reject('WrongCentre');
      if(!facts.receiptSeen)return hold('MissingReceipt');
    }
  }else if(key==='equipment'){
    if(args.days<1||args.days>30)return reject('InvalidDuration');
    if(!facts.available||args.days>facts.remainingDays)return hold('AlreadyBooked');
  }else if(key==='rollout'){
    if(!facts.testsPassed||!args.build||args.build!==facts.reviewedBuild)return reject('UnverifiedBuild');
    if(args.percent<1||args.percent>10||args.percent!==facts.reviewedPercent)return reject('UnreviewedRollout');
  }else throw new Error('Unknown guard');
  return approved?decision('Apply',suites[key].op):hold('NeedsApproval');
}
return {suites,evaluate};
})();
