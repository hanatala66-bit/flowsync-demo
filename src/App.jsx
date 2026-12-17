import { useEffect, useMemo, useState } from 'react';
import {
  applyRecommendation,
  calculateFinancials,
  calculateMetrics,
  createInitialState,
  DOORS,
  findDockConflicts,
  formatNumber,
  formatSar,
  getRecommendations,
  getRiskLevel,
  rejectRecommendation,
  STORAGE_KEY,
  TIME_SLOTS,
} from './model.js';

const NAV_ITEMS = [
  { id: 'tower', label: 'Control Tower', icon: '◫', group: 'OPERATIONS' },
  { id: 'dock', label: 'Dock Schedule', icon: '▦', group: 'OPERATIONS' },
  { id: 'workforce', label: 'Workforce Planner', icon: '♙', group: 'OPERATIONS' },
  { id: 'detention', label: 'Detention Warning', icon: '◷', group: 'OPERATIONS' },
  { id: 'suppliers', label: 'Supplier Scorecard', icon: '◇', group: 'INTELLIGENCE' },
  { id: 'financial', label: 'Financial Impact', icon: '⌁', group: 'INTELLIGENCE' },
  { id: 'recommendations', label: 'Recommendations', icon: '✳', group: 'INTELLIGENCE' },
];

const SCREEN_COPY = {
  tower: ['Control Tower', 'Inbound activity, capacity and cost signals in one place.'],
  dock: ['Dock Schedule', 'Move bookings between doors and time slots. Conflicts are flagged as you edit.'],
  workforce: ['Workforce Planner', 'Compare shift demand with available associates and modeled overtime.'],
  detention: ['Detention Warning', 'Free-time countdowns and estimated 24-hour charge exposure.'],
  suppliers: ['Supplier Scorecard', 'Compare discrepancy rates, reporting and recent sample trends.'],
  financial: ['Financial Impact', 'Illustrative savings, ROI and payback scenarios in SAR.'],
  recommendations: ['Recommendations', 'Rule-based actions derived from the current sample model.'],
};

function readSavedState() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return { state: createInitialState(), error: '' };
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.containers) || !Array.isArray(parsed.shifts)) {
      return { state: createInitialState(), error: 'Saved data was invalid. Sample data is loaded instead.' };
    }
    return { state: parsed, error: '' };
  } catch {
    return { state: createInitialState(), error: 'Saved data could not be read. Changes may not persist in this browser.' };
  }
}

function App() {
  const [initial] = useState(readSavedState);
  const [state, setState] = useState(initial.state);
  const [screen, setScreen] = useState('tower');
  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('flowsync-407-theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [elapsedMinutes, setElapsedMinutes] = useState(0);
  const [storageMessage, setStorageMessage] = useState(initial.error);
  const [toast, setToast] = useState('');
  const metrics = useMemo(() => calculateMetrics(state, elapsedMinutes), [state, elapsedMinutes]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('flowsync-407-theme', theme);
    } catch {
      setStorageMessage('Theme preference could not be saved in this browser.');
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setStorageMessage('');
    } catch {
      setStorageMessage('Changes could not be saved in this browser. Check local storage availability.');
    }
  }, [state]);

  useEffect(() => {
    const timer = window.setInterval(() => setElapsedMinutes((minutes) => minutes + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const updateContainer = (id, field, value) => {
    setState((current) => ({
      ...current,
      containers: current.containers.map((container) => container.id === id
        ? { ...container, [field]: value }
        : container),
    }));
  };

  const updateStaff = (id, amount) => {
    setState((current) => ({
      ...current,
      shifts: current.shifts.map((shift) => shift.id === id
        ? { ...shift, available: Math.max(0, Math.min(60, shift.available + amount)) }
        : shift),
    }));
  };

  const startDemo = () => {
    setState({ ...createInitialState(), demoActive: true });
    setElapsedMinutes(0);
    setScreen('tower');
  };

  const resetData = () => {
    setState(createInitialState());
    setElapsedMinutes(0);
    setScreen('tower');
    setToast('Sample data reset.');
  };

  const handleApply = (id) => {
    setState((current) => applyRecommendation(current, id));
    setToast('Recommendation applied. Shared KPIs and financial estimates recalculated.');
  };

  const handleReject = (id) => {
    setState((current) => rejectRecommendation(current, id));
    setToast('Recommendation rejected.');
  };

  const selected = NAV_ITEMS.find((item) => item.id === screen) ?? NAV_ITEMS[0];
  const conflicts = findDockConflicts(state);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${state.mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">F<span>.</span></div>
          <div className="brand-copy">FlowSync<small>INBOUND CONTROL</small></div>
          <span className="brand-number">407</span>
        </div>
        <div className="site-switcher"><span className="site-pulse" /><span><b>Northstar Harbor</b><small>Distribution center · 407</small></span><span className="site-chevron">⌄</span></div>
        <nav className="side-nav" aria-label="Main navigation">
          {['OPERATIONS', 'INTELLIGENCE'].map((group) => (
            <div className="nav-group" key={group}>
              <div className="nav-caption">{group}</div>
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`nav-link ${screen === item.id ? 'active' : ''}`}
                  onClick={() => {
                    setScreen(item.id);
                    setState((current) => ({ ...current, mobileNavOpen: false }));
                  }}
                  aria-current={screen === item.id ? 'page' : undefined}
                >
                  <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                  {item.id === 'recommendations' && getRecommendations(state).length > 0 && (
                    <span className="nav-count">{getRecommendations(state).length}</span>
                  )}
                  {item.id === 'dock' && metrics.conflictCount > 0 && <span className="nav-risk-dot" />}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="model-status"><span className="model-status-dot" /><span><b>Local model active</b><small>Saved in this browser</small></span></div>
          <div className="sidebar-foot">FlowSync 407 <span>·</span> Demo environment</div>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <button
            type="button"
            className="mobile-menu icon-button"
            aria-label="Open navigation"
            onClick={() => setState((current) => ({ ...current, mobileNavOpen: !current.mobileNavOpen }))}
          >☰</button>
          <div className="breadcrumbs"><span>Northstar Harbor</span><b>/</b><strong>{selected.label}</strong></div>
          <div className="topbar-actions">
            <span className="sample-pill" aria-label="Sample data · simulated" title="Sample data · simulated"><i /> SAMPLE DATA · SIMULATED</span>
            <button type="button" className="icon-button theme-toggle" onClick={() => setTheme((value) => value === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title="Switch theme">
              {theme === 'dark' ? '☼' : '◐'}
            </button>
            <button type="button" className="button button-quiet reset-button" onClick={resetData}>Reset</button>
            <button type="button" className="button button-primary demo-button" onClick={startDemo}><span>▶</span> Start demo</button>
          </div>
        </header>

        <div className="content">
          {storageMessage && <div className="storage-message" role="status">{storageMessage}</div>}
          {toast && <div className="toast-message" role="status">{toast}</div>}
          <div className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-bar" /> FLOW LOGISTICS <span className="eyebrow-dot">·</span> INBOUND OPERATIONS</div><h1>{SCREEN_COPY[screen][0]}</h1><p>{SCREEN_COPY[screen][1]}</p></div>
            <div className="heading-date"><span className="heading-date-icon">◷</span><span><b>Peak-day sample</b><small>Shift snapshot · 06:00–22:00</small></span></div>
          </div>

          {state.demoActive && (
            <DemoGuide
              screen={screen}
              applied={state.applied.length > 0}
              onNavigate={setScreen}
            />
          )}

          {screen === 'tower' && <ControlTower state={state} metrics={metrics} conflicts={conflicts} onNavigate={setScreen} />}
          {screen === 'dock' && <DockSchedule state={state} conflicts={conflicts} updateContainer={updateContainer} />}
          {screen === 'workforce' && <WorkforcePlanner state={state} metrics={metrics} updateStaff={updateStaff} />}
          {screen === 'detention' && <DetentionWarning state={state} elapsedMinutes={elapsedMinutes} />}
          {screen === 'suppliers' && <SupplierScorecard state={state} />}
          {screen === 'financial' && <FinancialImpact state={state} />}
          {screen === 'recommendations' && <Recommendations state={state} onApply={handleApply} onReject={handleReject} />}

          <footer className="page-footer"><span>FlowSync 407 <i>·</i> Front-end prototype</span><span>Sample data: invented names, values and outcomes. No live WMS, ERP, carrier or payroll connections.</span></footer>
        </div>
      </main>
    </div>
  );
}

function DemoGuide({ screen, applied, onNavigate }) {
  const complete = applied;
  const step = complete ? 4 : screen === 'dock' ? 2 : screen === 'recommendations' ? 3 : 1;
  return (
    <section className={`demo-guide ${complete ? 'demo-complete' : ''}`} aria-label="Guided demo steps">
      <div className="demo-guide-icon">{complete ? '✓' : '▶'}</div>
      <div className="demo-guide-copy">
        <strong>{complete ? 'Recommendation applied · compare the modeled result' : `Guided demo · Step ${step} of 4`}</strong>
        <p>{complete
          ? 'The booking and shared metrics have updated. View baseline versus current modeled savings.'
          : screen === 'dock'
            ? 'Peak-day problem: two arrivals share D02 at 10:00. Review the rule-based option next.'
            : screen === 'recommendations'
              ? 'The door overlap is confirmed. Apply the dock rebalance to update the same data model.'
              : 'Peak-day sample loaded with a door overlap and early-shift capacity gap.'}</p>
      </div>
      <div className="demo-guide-actions">
        {!complete && screen !== 'recommendations' && (
          <button type="button" className="button button-primary button-small" onClick={() => onNavigate(screen === 'tower' ? 'dock' : 'recommendations')}>
            {screen === 'tower' ? 'Inspect dock clash' : 'Review recommendation'} <span>→</span>
          </button>
        )}
        {complete && <button type="button" className="button button-primary button-small" onClick={() => onNavigate('financial')}>Compare savings <span>→</span></button>}
      </div>
      <div className="demo-steps" aria-label={`Step ${step} of 4`}>
        {[1, 2, 3, 4].map((number) => <i key={number} className={number <= step ? 'step-done' : ''} />)}
      </div>
    </section>
  );
}

function ControlTower({ state, metrics, conflicts, onNavigate }) {
  const riskContainers = state.containers.filter((container) => getRiskLevel(container.minutesUntilFree) !== 'green').slice(0, 3);
  const volume = [5, 7, 6, 9, 8, 12, state.containers.length];
  return (
    <>
      <section className="tower-hero">
        <div className="tower-hero-copy">
          <div className="hero-kicker"><span className="live-indicator" /> OPERATIONAL SNAPSHOT <span className="hero-separator">/</span> SAMPLE PEAK DAY</div>
          <h2>Every arrival.<br /><span>One clear picture.</span></h2>
          <p>Spot dock pressure, staffing gaps and free-time risk before they become cost.</p>
          <div className="hero-meta"><span><i className="meta-teal" /> {metrics.arrivals} inbound loads</span><span><i className="meta-amber" /> {metrics.conflictCount} booking conflict</span></div>
        </div>
        <DockIllustration containers={state.containers} conflicts={conflicts} />
      </section>

      <section className="kpi-grid" aria-label="Key performance indicators">
        <MetricCard title="Inbound loads" value={metrics.arrivals} suffix="" icon="↘" note="Scheduled for sample day" tone="teal" />
        <MetricCard title="Dock conflicts" value={metrics.conflictCount} suffix="" icon="▦" note={metrics.conflictCount ? 'Bookings need attention' : 'No overlapping bookings'} tone={metrics.conflictCount ? 'amber' : 'teal'} />
        <MetricCard title="Early shift gap" value={metrics.staffingGap} suffix=" staff" icon="♙" note={`${formatNumber(metrics.overtimeHours, 1)} modeled OT hours`} tone={metrics.staffingGap ? 'amber' : 'teal'} decimals={0} />
        <MetricCard title="24h detention exposure" value={metrics.detentionExposure} prefix="SAR " suffix="" icon="◷" note={`${metrics.atRisk} loads at free-time risk`} tone={metrics.atRisk ? 'red' : 'teal'} />
      </section>

      <div className="section-title-row"><div><span className="section-kicker">SHIFT COMMAND</span><h2>Today at a glance</h2></div><span className="data-note"><i /> Sample data · browser-calculated</span></div>
      <section className="dashboard-grid">
        <article className="panel volume-panel">
          <PanelHeading kicker="INBOUND PULSE" title="Arrivals by day" trailing="LAST 7 SAMPLE DAYS" />
          <VolumeChart values={volume} />
          <div className="chart-labels">{['M', 'T', 'W', 'T', 'F', 'S', 'Today'].map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}</div>
          <div className="chart-summary"><span><i className="legend-dot teal-dot" /> Containers</span><strong>{metrics.arrivals} due today</strong></div>
        </article>
        <article className="panel staffing-panel">
          <PanelHeading kicker="LABOR CAPACITY" title="Demand vs. available" trailing="PEAK SHIFT" />
          <div className="staffing-bars">
            {state.shifts.map((shift) => {
              const max = Math.max(shift.demand, shift.available, 1);
              return <div className="staffing-bar-row" key={shift.id}>
                <span>{shift.label.replace(' shift', '')}</span>
                <div className="bar-track"><i className="bar-demand" style={{ width: `${shift.demand / max * 100}%` }} /><i className={`bar-available ${shift.available < shift.demand ? 'bar-short' : ''}`} style={{ width: `${shift.available / max * 100}%` }} /></div>
                <b>{shift.available}<small>/{shift.demand}</small></b>
              </div>;
            })}
          </div>
          <div className="chart-summary"><span><i className="legend-dot teal-dot" /> Available <i className="legend-dot neutral-dot" /> Demand</span><strong>{metrics.staffingGap ? `${metrics.staffingGap} short` : 'Covered'}</strong></div>
        </article>
        <article className="panel alerts-panel">
          <PanelHeading kicker="ATTENTION QUEUE" title="Today's alerts" trailing={`${conflicts.length + riskContainers.length + (metrics.staffingGap ? 1 : 0)} ITEMS`} />
          <div className="alert-list">
            {conflicts.length > 0 && <AlertRow tone="amber" icon="▦" title={`${conflicts[0].door} booking overlap`} description={`${conflicts[0].slot} · ${conflicts[0].containers.map((item) => item.id).join(' / ')}`} onClick={() => onNavigate('dock')} />}
            {metrics.staffingGap > 0 && <AlertRow tone="amber" icon="♙" title="Early shift below demand" description={`${metrics.staffingGap} associates short · overtime modeled`} onClick={() => onNavigate('workforce')} />}
            {riskContainers.map((container) => <AlertRow key={container.id} tone={getRiskLevel(container.minutesUntilFree)} icon="◷" title={`${container.id} nearing free-time limit`} description={`${container.supplier} · ${formatCountdown(container.minutesUntilFree)}`} onClick={() => onNavigate('detention')} />)}
            {!conflicts.length && !metrics.staffingGap && !riskContainers.length && <div className="empty-alerts">No active sample alerts.</div>}
          </div>
        </article>
        <article className="panel action-panel">
          <PanelHeading kicker="DECISION SUPPORT" title="Recommended next" trailing="RULE-BASED" />
          {getRecommendations(state).length > 0 ? getRecommendations(state).slice(0, 2).map((recommendation) => (
            <button type="button" className="quick-recommendation" key={recommendation.id} onClick={() => onNavigate('recommendations')}>
              <span className={`priority-mark priority-${recommendation.priority.toLowerCase()}`} />
              <span><b>{recommendation.title}</b><small>{recommendation.impact}</small></span><span className="quick-arrow">→</span>
            </button>
          )) : <div className="empty-recommendations"><span>✓</span> Current sample rules are addressed. Edit data to surface new recommendations.</div>}
          <button type="button" className="text-link" onClick={() => onNavigate('recommendations')}>Open recommendation center <span>→</span></button>
        </article>
      </section>
    </>
  );
}

function DockIllustration({ containers, conflicts }) {
  const conflictDoors = new Set(conflicts.map((item) => item.door));
  return (
    <div className="dock-illustration" aria-label="Top-down sample dock layout with inbound trucks">
      <div className="dock-grid-label"><span>YARD VIEW</span><span>DOCK LINE A <i>·</i> 4 DOORS</span></div>
      <div className="yard-road"><span className="road-dashes" /><span className="road-label">INBOUND LANE</span></div>
      <div className="dock-building"><div className="building-roof"><span>NORTHSTAR HARBOR</span><span>INBOUND RECEIVING</span></div>
        <div className="dock-doors">{DOORS.map((door) => {
          const loads = containers.filter((container) => container.door === door);
          const load = loads[0];
          const tone = loads.length > 1 ? 'risk-amber' : load?.status === 'waiting' ? 'risk-red' : 'truck-teal';
          return <div className={`dock-door ${conflictDoors.has(door) ? 'door-conflict' : ''}`} key={door}>
            <span className="door-label">{door}</span><div className="door-opening" />
            {load && <div className={`truck-icon ${tone}`} title={`${load.id} · ${load.status}`}><div className="truck-cab" /><span>{load.id.slice(-2)}</span><i /><i /></div>}
            <span className="door-status">{loads.length > 1 ? 'CLASH' : load ? load.status.toUpperCase() : 'OPEN'}</span>
          </div>;
        })}</div>
      </div>
      <div className="yard-caption"><span><i className="legend-dot teal-dot" /> Scheduled</span><span><i className="legend-dot amber-dot" /> Overlap</span><span><i className="legend-dot red-dot" /> Waiting risk</span></div>
    </div>
  );
}

function MetricCard({ title, value, prefix = '', suffix = '', icon, note, tone, decimals = 0 }) {
  return <article className="metric-card"><div className="metric-top"><span className={`metric-icon metric-${tone}`}>{icon}</span><span className="metric-sample">SAMPLE</span></div>
    <div className="metric-label">{title}</div><div className="metric-value">{prefix}<CountUp value={value} decimals={decimals} />{suffix}</div><div className="metric-note"><span className={`note-dot ${tone}`} />{note}</div>
  </article>;
}

function CountUp({ value, decimals = 0 }) {
  const [displayValue, setDisplayValue] = useState(0);
  useEffect(() => {
    let frame;
    const start = performance.now();
    const duration = 620;
    const animate = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setDisplayValue(value * eased);
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{formatNumber(displayValue, decimals)}</>;
}

function VolumeChart({ values }) {
  const max = Math.max(...values);
  return <div className="volume-chart"><svg viewBox="0 0 540 150" role="img" aria-label="Sample inbound volume chart for the last seven days">
    <line x1="0" x2="540" y1="125" y2="125" className="chart-baseline" />
    <line x1="0" x2="540" y1="77" y2="77" className="chart-gridline" />
    <line x1="0" x2="540" y1="29" y2="29" className="chart-gridline" />
    {values.map((value, index) => {
      const height = 94 * value / max;
      return <g key={index}><rect x={index * 74 + 18} y={125 - height} width="35" height={height} rx="4" className={index === values.length - 1 ? 'chart-bar chart-bar-current' : 'chart-bar'} />
        {index === values.length - 1 && <text x={index * 74 + 35} y={118 - height} textAnchor="middle" className="chart-value">{value}</text>}</g>;
    })}
  </svg></div>;
}

function DockSchedule({ state, conflicts, updateContainer }) {
  const clashIds = new Set(conflicts.flatMap((conflict) => conflict.containers.map((container) => container.id)));
  return (
    <>
      <section className="panel dock-summary">
        <div><span className="section-kicker">YARD VIEW · TOP DOWN</span><h2>Four receiving doors</h2><p>Choose a door and slot on any load. The schedule and conflict flags update immediately.</p></div>
        <DockIllustration containers={state.containers} conflicts={conflicts} />
      </section>
      <div className="section-title-row"><div><span className="section-kicker">APPOINTMENT BOARD</span><h2>Inbound bookings</h2></div><span className="data-note">{conflicts.length ? `${conflicts.length} clash${conflicts.length === 1 ? '' : 'es'} detected` : 'No clashes detected'}</span></div>
      {conflicts.length > 0 && <div className="inline-alert alert-amber"><span>!</span><div><b>Door conflict detected</b><small>{conflicts.map((conflict) => `${conflict.door} · ${conflict.slot}: ${conflict.containers.map((container) => container.id).join(' and ')}`).join(' · ')}</small></div></div>}
      <section className="panel table-panel">
        <div className="table-scroll"><table className="data-table dock-table">
          <thead><tr><th>Container</th><th>Supplier</th><th>Current status</th><th>Door</th><th>Time slot</th><th>Schedule check</th></tr></thead>
          <tbody>{state.containers.map((container) => <tr key={container.id} className={clashIds.has(container.id) ? 'row-conflict' : ''}>
            <td><b className="mono">{container.id}</b></td><td>{container.supplier}</td><td><span className={`status-tag status-${container.status}`}>{container.status}</span></td>
            <td><label className="select-wrap"><span className="sr-only">Door for {container.id}</span><select value={container.door} onChange={(event) => updateContainer(container.id, 'door', event.target.value)}>{DOORS.map((door) => <option key={door} value={door}>{door}</option>)}</select><i>⌄</i></label></td>
            <td><label className="select-wrap"><span className="sr-only">Time slot for {container.id}</span><select value={container.slot} onChange={(event) => updateContainer(container.id, 'slot', event.target.value)}>{TIME_SLOTS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}</select><i>⌄</i></label></td>
            <td>{clashIds.has(container.id) ? <span className="risk-label risk-amber-text"><i /> Conflict</span> : <span className="risk-label risk-green-text"><i /> Clear</span>}</td>
          </tr>)}</tbody>
        </table></div>
        <div className="table-footnote">All bookings shown are fabricated sample records. Assignments are saved in this browser.</div>
      </section>
      <div className="two-column-note"><InfoCard kicker="HOW CLASHES WORK" title="Same door + same slot" body="A conflict is raised when two or more sample containers use the same receiving door and time. Assign one load to another open door or slot to clear it." /><InfoCard kicker="SCHEDULE CONTROLS" title="Local edits only" body="Changes update the shared sample model in real time; they are not sent to a warehouse or carrier system." /></div>
    </>
  );
}

function WorkforcePlanner({ state, metrics, updateStaff }) {
  const max = Math.max(...state.shifts.flatMap((shift) => [shift.demand, shift.available]), 1);
  return (
    <>
      <section className="workforce-summary-grid">
        <MetricCard title="Demand today" value={state.shifts.reduce((sum, shift) => sum + shift.demand, 0)} suffix=" associates" icon="♙" note="Across three sample shifts" tone="teal" />
        <MetricCard title="Available" value={state.shifts.reduce((sum, shift) => sum + shift.available, 0)} suffix=" associates" icon="✓" note={`${state.reserveStaff} in flexible reserve`} tone="teal" />
        <MetricCard title="Modeled overtime" value={metrics.overtimeHours} suffix=" h" icon="◷" note={`${formatSar(state.assumptions.overtimeSarPerHour)}/hour sample rate`} tone={metrics.overtimeHours ? 'amber' : 'teal'} decimals={1} />
      </section>
      <section className="panel workforce-panel">
        <PanelHeading kicker="SHIFT COVERAGE" title="Demand vs. available staff" trailing="SAMPLE HEADCOUNT" />
        <div className="workforce-legend"><span><i className="legend-dot neutral-dot" /> Demand</span><span><i className="legend-dot teal-dot" /> Available</span></div>
        <div className="shift-list">{state.shifts.map((shift) => {
          const gap = Math.max(0, shift.demand - shift.available);
          return <div className="shift-row" key={shift.id}>
            <div className="shift-name"><b>{shift.label}</b><small>{shift.window}</small></div>
            <div className="shift-chart"><div className="shift-track"><i className="shift-demand" style={{ width: `${shift.demand / max * 100}%` }} /><i className={`shift-available ${gap ? 'understaffed' : ''}`} style={{ width: `${shift.available / max * 100}%` }} /></div><div className="shift-values"><span>Demand <b>{shift.demand}</b></span><span>Available <b>{shift.available}</b></span></div></div>
            <div className="shift-adjust"><button type="button" aria-label={`Remove one associate from ${shift.label}`} onClick={() => updateStaff(shift.id, -1)}>−</button><span>{shift.available}</span><button type="button" aria-label={`Add one associate to ${shift.label}`} onClick={() => updateStaff(shift.id, 1)}>+</button></div>
            <div className={`shift-gap ${gap ? 'gap-open' : ''}`}>{gap ? `${gap} short` : 'Covered'}</div>
          </div>;
        })}</div>
        <div className="staffing-foot"><span>Flexible reserve</span><b>{state.reserveStaff} associates</b><small>Use the staffing recommendation to move reserve associates into the early shift.</small></div>
      </section>
      <div className="inline-alert alert-neutral"><span>i</span><div><b>Overtime is a model estimate</b><small>Each uncovered associate adds {formatNumber(state.assumptions.overtimeHoursPerShortAssociate, 1)} sample overtime hours. No payroll or shift roster is connected.</small></div></div>
    </>
  );
}

function DetentionWarning({ state, elapsedMinutes }) {
  return (
    <>
      <section className="detention-intro panel"><div className="detention-intro-icon">◷</div><div><span className="section-kicker">FREE-TIME WATCH</span><h2>Act before the clock runs out.</h2><p>Countdowns tick locally while this page is open. Charges are estimates for the next 24 hours, not carrier invoices.</p></div><span className="forecast-badge">24H FORECAST</span></section>
      <div className="section-title-row"><div><span className="section-kicker">CONTAINER EXPOSURE</span><h2>Free-time countdown</h2></div><span className="data-note">{state.containers.length} sample containers</span></div>
      <section className="detention-grid">{state.containers.map((container) => {
        const remaining = Math.max(0, container.minutesUntilFree - elapsedMinutes);
        const risk = getRiskLevel(remaining);
        const exposure = Math.max(0, 24 - remaining / 60) * container.detentionRate;
        return <article className={`detention-card risk-border-${risk}`} key={container.id}>
          <div className="detention-card-top"><b className="mono">{container.id}</b><span className={`risk-chip risk-${risk}`}><i />{risk === 'red' ? 'URGENT' : risk === 'amber' ? 'WATCH' : 'ON TRACK'}</span></div>
          <div className="detention-supplier">{container.supplier}</div>
          <div className="countdown-wrap"><span className="countdown-icon">◷</span><div className="countdown">{formatCountdown(remaining)}</div><small>until free-time expires</small></div>
          <div className="detention-card-bottom"><span>Door {container.door} <i>·</i> {container.slot}</span><span>Est. 24h charge</span></div>
          <div className="detention-charge">{formatSar(exposure)}<small> at {formatSar(container.detentionRate)}/hour</small></div>
        </article>;
      })}</section>
      <p className="disclaimer-line">Sample model: estimated exposure = remaining billable hours in a 24-hour window × sample hourly rate. Actual free-time terms and charges vary by carrier.</p>
    </>
  );
}

function SupplierScorecard({ state }) {
  const ranked = state.suppliers.map((supplier) => ({
    ...supplier,
    rate: supplier.containers ? supplier.discrepancies / supplier.containers : 0,
    reporting: supplier.discrepancies ? supplier.reported / supplier.discrepancies : 0,
  })).sort((a, b) => b.rate - a.rate);
  return (
    <>
      <section className="supplier-highlight-grid">
        <div className="panel supplier-callout"><span className="section-kicker">HIGHEST SAMPLE RATE</span><b>{ranked[0]?.name}</b><strong>{formatNumber((ranked[0]?.rate ?? 0) * 100, 1)}<small>%</small></strong><span>discrepancies per sample container</span></div>
        <div className="panel supplier-callout"><span className="section-kicker">BEST REPORTING RATE</span><b>{[...ranked].sort((a, b) => b.reporting - a.reporting)[0]?.name}</b><strong>{formatNumber(Math.max(...ranked.map((supplier) => supplier.reporting)) * 100, 0)}<small>%</small></strong><span>sample cases reported by supplier</span></div>
        <div className="panel supplier-callout"><span className="section-kicker">SAMPLE RECORDS</span><b>Across all suppliers</b><strong>{formatNumber(state.suppliers.reduce((sum, supplier) => sum + supplier.discrepancies, 0))}<small> cases</small></strong><span>fabricated discrepancy entries</span></div>
      </section>
      <section className="panel table-panel scorecard-panel">
        <PanelHeading kicker="QUALITY RANKING" title="Supplier discrepancy scorecard" trailing="HIGHEST RATE FIRST" />
        <div className="table-scroll"><table className="data-table supplier-table">
          <thead><tr><th>Rank · supplier</th><th>Containers</th><th>Cases</th><th>Cases / container</th><th>Reporting</th><th>4-week trend</th><th>Direction</th></tr></thead>
          <tbody>{ranked.map((supplier, index) => <tr key={supplier.name}>
            <td><span className="rank-number">{String(index + 1).padStart(2, '0')}</span><b>{supplier.name}</b></td><td>{supplier.containers}</td><td>{supplier.discrepancies}</td>
            <td><span className={`rate-pill ${supplier.rate >= 0.4 ? 'rate-high' : 'rate-low'}`}>{formatNumber(supplier.rate, 2)}</span></td>
            <td>{formatNumber(supplier.reporting * 100, 0)}%</td><td><TrendChart values={supplier.trend} /></td>
            <td><span className={`trend-label ${supplier.rate > supplier.previousRate ? 'trend-up' : 'trend-down'}`}>{supplier.rate > supplier.previousRate ? '↑ Rising' : '↓ Improving'}</span></td>
          </tr>)}</tbody>
        </table></div>
        <div className="table-footnote">All supplier names, volumes and discrepancy histories are invented sample data; trends are illustrative only.</div>
      </section>
      <section className="panel trend-panel"><PanelHeading kicker="TREND KEY" title="How to read this scorecard" trailing="SAMPLE DATA" /><div className="trend-explainer"><span className="trend-up">↑ Rising</span><p>Current cases per container exceed the invented prior-period rate.</p><span className="trend-down">↓ Improving</span><p>Current cases per container are below the invented prior-period rate.</p></div></section>
    </>
  );
}

function TrendChart({ values }) {
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => `${index * 22 + 3},${30 - value / max * 24}`).join(' ');
  return <svg className="trend-chart" viewBox="0 0 72 34" role="img" aria-label={`Four-week sample trend: ${values.join(', ')}`}><polyline points={points} /><circle cx={69} cy={30 - values.at(-1) / max * 24} r="2.5" /></svg>;
}

function FinancialImpact({ state }) {
  const current = calculateFinancials(state);
  const expected = current.scenarios[1];
  const baselineMetrics = calculateMetrics(createInitialState());
  const currentMetrics = calculateMetrics(state);
  return (
    <>
      <section className="financial-hero panel">
        <div className="financial-hero-main"><span className="section-kicker">EXPECTED SCENARIO · YEAR ONE</span><h2>{formatSar(expected.net)}</h2><p>Modeled net impact after implementation and annual support costs.</p><span className={`financial-roi ${expected.roi >= 0 ? 'roi-positive' : 'roi-negative'}`}>{formatNumber(expected.roi, 1)}% ROI <i>·</i> {expected.paybackMonths === null ? 'No payback modeled' : `${formatNumber(expected.paybackMonths, 1)} mo. payback`}</span></div>
        <div className="financial-hero-side"><span>Projected annual savings</span><b>{formatSar(current.annualSavings)}</b><small>{formatSar(currentMetrics.dailySavings, 0)} per modeled operating day</small><span className="annualized-note">Annualized over {state.assumptions.operatingDaysPerYear} sample days</span></div>
      </section>
      <div className="section-title-row"><div><span className="section-kicker">DEMO OUTCOME</span><h2>Before and after</h2></div><span className="data-note">Calculated from the shared sample model</span></div>
      <section className="before-after-grid">
        <article className="panel comparison-card"><div className="comparison-title"><span>BEFORE · SAMPLE BASELINE</span><i>01</i></div><div className="comparison-value">{formatSar(baselineMetrics.dailySavings)}<small> modeled savings / day</small></div><div className="comparison-facts"><span>{baselineMetrics.conflictCount} dock clash</span><span>{formatNumber(baselineMetrics.overtimeHours, 1)} OT hours</span><span>{formatSar(baselineMetrics.operatingExposure)} daily exposure</span></div></article>
        <div className="comparison-arrow">→</div>
        <article className="panel comparison-card comparison-after"><div className="comparison-title"><span>AFTER · CURRENT MODEL</span><i>02</i></div><div className="comparison-value">{formatSar(currentMetrics.dailySavings)}<small> modeled savings / day</small></div><div className="comparison-facts"><span>{currentMetrics.conflictCount} dock clash</span><span>{formatNumber(currentMetrics.overtimeHours, 1)} OT hours</span><span>{formatSar(currentMetrics.operatingExposure)} daily exposure</span></div></article>
      </section>
      <section className="panel scenario-panel"><PanelHeading kicker="SENSITIVITY ANALYSIS" title="Three modeled scenarios" trailing="SAR · YEAR ONE" />
        <div className="scenario-grid">{current.scenarios.map((scenario, index) => <article className={`scenario-card ${index === 1 ? 'scenario-featured' : ''}`} key={scenario.name}>
          <div className="scenario-heading"><span>{scenario.name}</span>{index === 1 && <i>EXPECTED</i>}</div><p>{scenario.note} · {formatNumber(scenario.factor * 100, 0)}% savings realization</p>
          <div className="scenario-row"><span>Annual benefit</span><b>{formatSar(scenario.benefit)}</b></div>
          <div className="scenario-row"><span>Year-one cost</span><b>− {formatSar(current.yearOneCost)}</b></div>
          <div className="scenario-net"><span>Net impact</span><b className={scenario.net >= 0 ? 'net-positive' : 'net-negative'}>{formatSar(scenario.net)}</b></div>
          <div className="scenario-footer"><span>ROI {formatNumber(scenario.roi, 1)}%</span><span>{scenario.paybackMonths === null ? 'No payback' : `${formatNumber(scenario.paybackMonths, 1)} mo payback`}</span></div>
        </article>)}</div>
      </section>
      <section className="panel assumptions-panel"><PanelHeading kicker="MODEL INPUTS" title="Visible assumptions" trailing="SAMPLE DATA" />
        <div className="assumptions-list"><div><span>Detention rate</span><b>{formatSar(state.assumptions.detentionSarPerHour)} / hour</b></div><div><span>Overtime rate</span><b>{formatSar(state.assumptions.overtimeSarPerHour)} / hour</b></div><div><span>Implementation cost</span><b>{formatSar(state.assumptions.implementationSar)}</b></div><div><span>Annual support</span><b>{formatSar(state.assumptions.supportSarPerYear)}</b></div><div><span>Operating days</span><b>{state.assumptions.operatingDaysPerYear} / year</b></div></div>
        <p className="financial-disclaimer">Illustrative browser calculations only. Savings are estimated from changes versus the sample baseline, then annualized. Scenario multipliers and all costs are invented; this is not a forecast, quote or actual result.</p>
      </section>
    </>
  );
}

function Recommendations({ state, onApply, onReject }) {
  const recommendations = getRecommendations(state);
  const reviewed = [...state.applied.map((id) => ({ id, status: 'Applied' })), ...state.rejected.map((id) => ({ id, status: 'Rejected' }))];
  const titles = {
    'dock-rebalance': 'Separate overlapping dock arrivals',
    'staff-peak': 'Move flexible associates into the early shift',
  };
  return (
    <>
      <section className="recommendation-intro panel"><div className="recommendation-orb">✳</div><div><span className="section-kicker">LOCAL RULE ENGINE</span><h2>Small actions, visible impact.</h2><p>Rules read the current schedule and shift coverage. Applying an action updates the shared data model; no external system is contacted.</p></div><span className="rules-count">{recommendations.length} OPEN</span></section>
      {recommendations.length > 0 ? <section className="recommendation-grid">
        {recommendations.map((recommendation, index) => <article className="recommendation-card panel" key={recommendation.id}>
          <div className="recommendation-card-top"><span className={`priority-pill priority-${recommendation.priority.toLowerCase()}`}>{recommendation.priority} priority</span><span className="recommendation-id">RULE 0{index + 1}</span></div>
          <h3>{recommendation.title}</h3><div className="recommendation-reason"><span className="reason-icon">◎</span><div><b>Why it surfaced</b><p>{recommendation.reason}</p></div></div>
          <div className="recommendation-action"><span className="action-icon">↗</span><div><b>Suggested action</b><p>{recommendation.action}</p></div></div>
          <div className="recommendation-impact"><span>MODELED IMPACT</span><b>{recommendation.impact}</b></div>
          <div className="recommendation-buttons"><button type="button" className="button button-primary" onClick={() => onApply(recommendation.id)}>Apply recommendation <span>→</span></button><button type="button" className="button button-quiet" onClick={() => onReject(recommendation.id)}>Reject</button></div>
        </article>)}
      </section> : <div className="panel no-recommendations"><span>✓</span><h3>No open recommendations</h3><p>All current sample rules have been reviewed. Changing the dock schedule or staffing may surface another recommendation.</p></div>}
      {reviewed.length > 0 && <section className="panel reviewed-panel"><PanelHeading kicker="DECISION LOG" title="Reviewed actions" trailing="SAVED LOCALLY" /><div className="reviewed-list">{reviewed.map((item) => <div key={`${item.id}-${item.status}`}><span className={`reviewed-status ${item.status.toLowerCase()}`}>{item.status === 'Applied' ? '✓' : '×'}</span><b>{titles[item.id] ?? item.id}</b><span>{item.status}</span></div>)}</div></section>}
    </>
  );
}

function PanelHeading({ kicker, title, trailing }) {
  return <div className="panel-heading"><div><span className="section-kicker">{kicker}</span><h3>{title}</h3></div>{trailing && <span className="panel-trailing">{trailing}</span>}</div>;
}

function AlertRow({ tone, icon, title, description, onClick }) {
  return <button type="button" className="alert-row" onClick={onClick}><span className={`alert-icon alert-${tone}`}>{icon}</span><span className="alert-copy"><b>{title}</b><small>{description}</small></span><span className="alert-arrow">→</span></button>;
}

function InfoCard({ kicker, title, body }) {
  return <article className="panel info-card"><span className="section-kicker">{kicker}</span><h3>{title}</h3><p>{body}</p></article>;
}

function formatCountdown(minutes) {
  if (minutes <= 0) return '00h 00m';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}h ${String(Math.floor(minutes % 60)).padStart(2, '0')}m`;
}

export default App;
