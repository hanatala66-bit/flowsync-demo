import sampleData from './sampleData.json' with { type: 'json' };

export const DOORS = ['D01', 'D02', 'D03', 'D04'];
export const TIME_SLOTS = ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];
export const STORAGE_KEY = 'flowsync-407-demo-state';

export function createInitialState() {
  return structuredClone(sampleData);
}

export function findDockConflicts(state) {
  const assignments = new Map();
  for (const container of state.containers) {
    const key = `${container.door}|${container.slot}`;
    assignments.set(key, [...(assignments.get(key) ?? []), container]);
  }
  return [...assignments.entries()]
    .filter(([, containers]) => containers.length > 1)
    .map(([key, containers]) => {
      const [door, slot] = key.split('|');
      return { door, slot, containers };
    });
}

export function getOvertimeHours(state) {
  const shortage = state.shifts.reduce((sum, shift) => sum + Math.max(0, shift.demand - shift.available), 0);
  return shortage * state.assumptions.overtimeHoursPerShortAssociate;
}

export function getDetentionExposure(state, elapsedMinutes = 0) {
  return state.containers.reduce((sum, container) => {
    const hoursBeforeFreeTime = Math.max(0, container.minutesUntilFree - elapsedMinutes) / 60;
    const billableHoursInForecast = Math.max(0, 24 - hoursBeforeFreeTime);
    return sum + billableHoursInForecast * container.detentionRate;
  }, 0);
}

export function getRiskLevel(minutesUntilFree) {
  if (minutesUntilFree <= 240) return 'red';
  if (minutesUntilFree <= 480) return 'amber';
  return 'green';
}

function getOperatingExposure(state) {
  return getDetentionExposure(state)
    + getOvertimeHours(state) * state.assumptions.overtimeSarPerHour;
}

export function calculateMetrics(state, elapsedMinutes = 0) {
  const conflicts = findDockConflicts(state);
  const baselineExposure = getOperatingExposure(sampleData);
  const currentExposure = getDetentionExposure(state, elapsedMinutes)
    + getOvertimeHours(state) * state.assumptions.overtimeSarPerHour;
  const staffingGap = state.shifts.reduce((sum, shift) => sum + Math.max(0, shift.demand - shift.available), 0);
  const atRisk = state.containers.filter((container) => getRiskLevel(container.minutesUntilFree - elapsedMinutes) !== 'green').length;
  return {
    arrivals: state.containers.length,
    conflictCount: conflicts.reduce((sum, conflict) => sum + conflict.containers.length - 1, 0),
    conflicts,
    staffingGap,
    overtimeHours: getOvertimeHours(state),
    atRisk,
    detentionExposure: getDetentionExposure(state, elapsedMinutes),
    operatingExposure: currentExposure,
    dailySavings: Math.max(0, baselineExposure - currentExposure),
  };
}

export function calculateFinancials(state) {
  const metrics = calculateMetrics(state);
  const { assumptions } = state;
  const annualSavings = metrics.dailySavings * assumptions.operatingDaysPerYear;
  const yearOneCost = assumptions.implementationSar + assumptions.supportSarPerYear;
  const scenarios = [
    { name: 'Conservative', factor: 0.55, note: 'Lower adoption' },
    { name: 'Expected', factor: 1, note: 'Current model' },
    { name: 'Stretch', factor: 1.35, note: 'Higher adoption' },
  ].map((scenario) => {
    const benefit = annualSavings * scenario.factor;
    return {
      ...scenario,
      benefit,
      net: benefit - yearOneCost,
      roi: yearOneCost === 0 ? 0 : ((benefit - yearOneCost) / yearOneCost) * 100,
      paybackMonths: benefit > assumptions.supportSarPerYear
        ? assumptions.implementationSar / (benefit - assumptions.supportSarPerYear) * 12
        : null,
    };
  });
  return { annualSavings, yearOneCost, scenarios };
}

export function getRecommendations(state) {
  const metrics = calculateMetrics(state);
  const recommendations = [];
  const dockConflict = metrics.conflicts.find((conflict) => DOORS.some((door) => (
    !state.containers.some((container) => container.door === door && container.slot === conflict.slot)
  )));
  if (dockConflict && !state.applied.includes('dock-rebalance') && !state.rejected.includes('dock-rebalance')) {
    recommendations.push({
      id: 'dock-rebalance',
      title: `Separate the overlapping ${dockConflict.door} arrivals`,
      reason: `${dockConflict.containers.length - 1} booking overlap${dockConflict.containers.length === 2 ? '' : 's'} at ${dockConflict.door} · ${dockConflict.slot}. A second open door can receive one container.`,
      impact: `Up to SAR ${formatNumber(state.assumptions.queueHoursAvoided * state.assumptions.detentionSarPerHour)} per day in modeled detention exposure`,
      action: 'Move one arrival to an unoccupied door at the same time.',
      priority: 'High',
    });
  }
  const earlyShift = state.shifts.find((shift) => shift.id === 'early');
  const earlyGap = earlyShift ? Math.max(0, earlyShift.demand - earlyShift.available) : 0;
  if (earlyGap > 0 && state.reserveStaff > 0 && !state.applied.includes('staff-peak') && !state.rejected.includes('staff-peak')) {
    const moveCount = Math.min(earlyGap, state.reserveStaff);
    recommendations.push({
      id: 'staff-peak',
      title: 'Move flexible associates into the early shift',
      reason: `${earlyGap} associate${earlyGap === 1 ? '' : 's'} short against early-shift demand; ${state.reserveStaff} flexible associates are available.`,
      impact: `Up to SAR ${formatNumber(moveCount * state.assumptions.overtimeHoursPerShortAssociate * state.assumptions.overtimeSarPerHour)} per day in modeled overtime`,
      action: `Reassign ${moveCount} flexible associate${moveCount === 1 ? '' : 's'} to the early shift.`,
      priority: 'Medium',
    });
  }
  return recommendations;
}

export function applyRecommendation(state, id) {
  const next = structuredClone(state);
  if (id === 'dock-rebalance') {
    const conflict = findDockConflicts(next).find((item) => DOORS.some((door) => (
      !next.containers.some((container) => container.door === door && container.slot === item.slot)
    )));
    if (!conflict) return next;
    const moved = conflict.containers.at(-1);
    const openDoor = DOORS.find((door) => !next.containers.some(
      (container) => container.id !== moved.id && container.door === door && container.slot === moved.slot,
    ));
    if (!openDoor) return next;
    moved.door = openDoor;
    moved.minutesUntilFree += next.assumptions.queueHoursAvoided * 60;
  } else if (id === 'staff-peak') {
    const earlyShift = next.shifts.find((shift) => shift.id === 'early');
    if (!earlyShift || next.reserveStaff <= 0) return next;
    const reassigned = Math.min(Math.max(0, earlyShift.demand - earlyShift.available), next.reserveStaff);
    earlyShift.available += reassigned;
    next.reserveStaff -= reassigned;
  } else {
    return next;
  }
  next.applied = [...new Set([...next.applied, id])];
  next.rejected = next.rejected.filter((rejectedId) => rejectedId !== id);
  return next;
}

export function rejectRecommendation(state, id) {
  return { ...state, rejected: [...new Set([...state.rejected, id])] };
}

export function formatNumber(value, digits = 0) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

export function formatSar(value, digits = 0) {
  return `SAR ${formatNumber(value, digits)}`;
}
