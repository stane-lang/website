'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
const source = fs.readFileSync(path.join(__dirname, '../public/controls.js'), 'utf8');
vm.runInNewContext(source, { window });
const { suites, evaluate } = window.STANE_CONTROLS;

test('the playground exposes each of the four example suites', () => {
  assert.deepEqual(Object.keys(suites).sort(), ['equipment', 'expenses', 'invoice', 'rollout']);
  assert.equal(Object.values(suites).reduce((n, suite) => n + suite.cases.length, 0), 14);
});

for (const [key, suite] of Object.entries(suites)) {
  for (const item of suite.cases) {
    test(key + ' / ' + item.name, () => {
      const result = evaluate(key, item.args, item.facts, item.approved);
      assert.equal(result.actual, item.expected);
    });
  }
}

function review(proposedPence, recordedPence, approved = true, duplicate = false) {
  return evaluate('invoice', { proposedPence }, { recordedPence, duplicate }, approved).actual;
}

test('amount limits are inclusive and the ledger must match', () => {
  assert.equal(review(0, 0), 'Reject(InvalidAmount)');
  assert.equal(review(1, 1), 'Apply(QueueReview)');
  assert.equal(review(500000, 500000), 'Apply(QueueReview)');
  assert.equal(review(500001, 500001), 'Reject(InvalidAmount)');
  assert.equal(review(18449, 18450), 'Reject(InvalidAmount)');
});

test('the first failed requirement determines the decision', () => {
  assert.equal(review(18451, 18450, false, true), 'Reject(Duplicate)');
  assert.equal(review(18451, 18450, false), 'Reject(InvalidAmount)');
  assert.equal(review(18450, 18450, false), 'Hold(NeedsApproval)');
});
