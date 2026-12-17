import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRecommendation,
  calculateFinancials,
  calculateMetrics,
  createInitialState,
  findDockConflicts,
  getOvertimeHours,
} from './model.js';

test('sample day exposes one dock clash and a measurable staffing gap', () => {
  const state = createInitialState();
  const metrics = calculateMetrics(state);

  assert.equal(metrics.arrivals, 8);
  assert.equal(metrics.conflictCount, 1);
  assert.equal(metrics.staffingGap, 3);
  assert.equal(metrics.overtimeHours, 7.5);
  assert.ok(metrics.detentionExposure > 0);
});

test('applying dock recommendation moves a booking and lowers modeled exposure', () => {
  const state = createInitialState();
  const before = calculateMetrics(state);
  const updated = applyRecommendation(state, 'dock-rebalance');
  const after = calculateMetrics(updated);

  assert.equal(findDockConflicts(updated).length, 0);
  assert.equal(after.conflictCount, 0);
  assert.ok(after.dailySavings > before.dailySavings);
  assert.deepEqual(state.applied, []);
});

test('applying staffing recommendation uses reserve staff and reduces overtime', () => {
  const state = createInitialState();
  const updated = applyRecommendation(state, 'staff-peak');

  assert.equal(updated.reserveStaff, 1);
  assert.equal(getOvertimeHours(updated), 0);
  assert.ok(calculateMetrics(updated).dailySavings > 0);
});

test('financial scenarios are derived from the same model state', () => {
  const state = applyRecommendation(createInitialState(), 'dock-rebalance');
  const financials = calculateFinancials(state);

  assert.equal(financials.scenarios.length, 3);
  assert.ok(financials.annualSavings > 0);
  assert.equal(financials.scenarios[1].name, 'Expected');
  assert.equal(financials.scenarios[1].benefit, financials.annualSavings);
});
