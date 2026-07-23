/* ============================================================
   ShepherdOS — Application Logic
   ------------------------------------------------------------
   The flow every render:
     people  →  metrics (engagement, recency, trend)
             →  automation engine (rules → open next steps)
             →  care alerts (who is falling through the cracks)
             →  views (dashboard / pipeline / people / care / automations)
   ============================================================ */

'use strict';

/* ---------------- persistence ---------------- */

function loadPeople() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* corrupted store — fall through to seed */ }
  return JSON.parse(JSON.stringify(PEOPLE));
}

function savePeople() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state.people)); } catch (e) { /* storage full/blocked — demo keeps working in memory */ }
}

const state = {
  people: loadPeople(),
  view: 'dashboard',
  selectedPerson: null,
  filterStage: 'all',
  search: '',
};

/* ---------------- date helpers ---------------- */

const DAY = 86400000;
const today = () => new Date();

function daysBetween(dateStr) {
  return Math.floor((Date.now() - new Date(dateStr + 'T12:00:00').getTime()) / DAY);
}

function fmtDate(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ago(dateStr) {
  const d = daysBetween(dateStr);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}

/* ---------------- metrics engine ----------------
   Engagement score: every event contributes its weight,
   decayed by recency (half-life ≈ 3 weeks). Normalized to 0–100.
   This turns raw activity into one shepherding signal. */

function computeMetrics(p) {
  const now = Date.now();
  let raw = 0;
  let recent28 = 0, prior28 = 0;
  let lastEventDate = p.joined;
  let attendanceCount = 0;

  for (const e of p.events) {
    const ageDays = (now - new Date(e.date + 'T12:00:00').getTime()) / DAY;
    const weight = (EVENT_TYPES[e.type] || { weight: 5 }).weight;
    raw += weight * Math.pow(0.5, ageDays / 21);
    if (ageDays <= 28) recent28 += weight;
    else if (ageDays <= 56) prior28 += weight;
    if (e.date > lastEventDate) lastEventDate = e.date;
    if (e.type === 'attendance') attendanceCount++;
  }

  // 60 decayed points ≈ a fully engaged weekly rhythm → cap at 100
  const engagement = Math.min(100, Math.round((raw / 60) * 100));
  const daysSinceLastEvent = daysBetween(lastEventDate);
  const trend = recent28 - prior28; // positive = warming, negative = cooling

  return {
    engagement,
    daysSinceLastEvent,
    lastEventDate,
    trend,
    attendanceCount,
    daysSinceFirstVisit: daysBetween(p.joined),
    monthsServing: p.serveStart ? Math.floor(daysBetween(p.serveStart) / 30) : 0,
  };
}

/* ---------------- automation engine ---------------- */

function computeNextSteps(p, m) {
  const steps = [];
  for (const rule of AUTOMATION_RULES) {
    if ((p.completedSteps || []).includes(rule.id)) continue;
    if (rule.when(p, m)) {
      steps.push({ ruleId: rule.id, ruleName: rule.name, owner: rule.owner, text: rule.step(p, m) });
    }
  }
  return steps;
}

/* ---------------- care alerts ---------------- */

function careLevel(p, m) {
  if (m.daysSinceLastEvent >= 45) return { level: 'critical', label: 'Falling through the cracks', reason: `No engagement in ${m.daysSinceLastEvent} days` };
  if (m.daysSinceLastEvent >= 21) return { level: 'warning', label: 'Drifting', reason: `Quiet for ${m.daysSinceLastEvent} days` };
  if (m.trend < -15) return { level: 'warning', label: 'Cooling off', reason: 'Engagement dropped sharply vs. last month' };
  return null;
}

/* ---------------- derived snapshot ---------------- */

function snapshot() {
  return state.people.map(p => {
    const m = computeMetrics(p);
    return { p, m, steps: computeNextSteps(p, m), care: careLevel(p, m) };
  });
}

/* ---------------- rendering ---------------- */

const $ = sel => document.querySelector(sel);
const app = () => $('#app');

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function stageBadge(stageId) {
  const s = STAGES.find(x => x.id === stageId);
  return `<span class="badge" style="--badge-color:${s.color}">${s.label}</span>`;
}

function scoreBar(score) {
  const hue = score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low';
  return `<div class="score score-${hue}" title="Engagement ${score}/100">
    <div class="score-fill" style="width:${score}%"></div><span>${score}</span>
  </div>`;
}

function trendArrow(trend) {
  if (trend > 8) return '<span class="trend up" title="Warming — more engaged than last month">▲</span>';
  if (trend < -8) return '<span class="trend down" title="Cooling — less engaged than last month">▼</span>';
  return '<span class="trend flat" title="Steady">—</span>';
}

/* ---- Dashboard ---- */

function renderDashboard(snap) {
  const byStage = Object.fromEntries(STAGES.map(s => [s.id, snap.filter(x => x.p.stage === s.id)]));
  const critical = snap.filter(x => x.care && x.care.level === 'critical');
  const warning = snap.filter(x => x.care && x.care.level === 'warning');
  const openSteps = snap.reduce((n, x) => n + x.steps.length, 0);
  const avgEng = Math.round(snap.reduce((n, x) => n + x.m.engagement, 0) / snap.length);

  const milestoneTotals = MILESTONES.map(ms => ({
    ms, count: snap.filter(x => x.p.milestones.includes(ms.id)).length,
  }));

  return `
  <div class="kpis">
    <div class="kpi"><p class="kpi-num">${snap.length}</p><p class="kpi-label">People in the journey</p></div>
    <div class="kpi"><p class="kpi-num">${avgEng}</p><p class="kpi-label">Avg. engagement score</p></div>
    <div class="kpi kpi-action"><p class="kpi-num">${openSteps}</p><p class="kpi-label">Open next steps</p></div>
    <div class="kpi ${critical.length ? 'kpi-alert' : ''}"><p class="kpi-num">${critical.length + warning.length}</p><p class="kpi-label">Need shepherding attention</p></div>
  </div>

  <div class="panel">
    <h2>The Discipleship Pipeline</h2>
    <p class="panel-sub">Every person is somewhere on this path. The goal is movement, not membership.</p>
    <div class="funnel">
      ${STAGES.map(s => {
        const group = byStage[s.id];
        const pct = Math.round((group.length / snap.length) * 100);
        return `<div class="funnel-stage" data-goto-stage="${s.id}" style="--stage-color:${s.color}">
          <p class="funnel-count">${group.length}</p>
          <p class="funnel-label">${s.label}</p>
          <div class="funnel-bar"><div style="width:${pct}%"></div></div>
          <p class="funnel-desc">${s.desc}</p>
        </div>`;
      }).join('<div class="funnel-arrow">→</div>')}
    </div>
  </div>

  <div class="grid-2col">
    <div class="panel">
      <h2>⚠ Who needs a shepherd this week</h2>
      <p class="panel-sub">Detected automatically — nobody drifts unnoticed.</p>
      ${(critical.length + warning.length) === 0 ? '<p class="empty">Everyone is engaged. Celebrate that.</p>' : ''}
      ${[...critical, ...warning].map(x => `
        <div class="alert-row alert-${x.care.level}" data-person="${x.p.id}">
          <div>
            <strong>${esc(x.p.name)}</strong> ${stageBadge(x.p.stage)}
            <p class="alert-reason">${esc(x.care.reason)} · Shepherd: ${esc(x.p.shepherd)}</p>
          </div>
          <span class="alert-label">${x.care.label}</span>
        </div>`).join('')}
    </div>

    <div class="panel">
      <h2>Discipleship milestones reached</h2>
      <p class="panel-sub">Measuring what matters: spiritual progress, not just attendance.</p>
      ${milestoneTotals.map(({ ms, count }) => `
        <div class="ms-row">
          <span class="ms-label">${ms.label}</span>
          <div class="ms-bar"><div style="width:${Math.round((count / snap.length) * 100)}%"></div></div>
          <span class="ms-count">${count}</span>
        </div>`).join('')}
    </div>
  </div>`;
}

/* ---- Pipeline (kanban) ---- */

function renderPipeline(snap) {
  return `
  <p class="view-intro">Every card shows the system-recommended next step for that person — intentionality built into the journey. Click a card for the full story.</p>
  <div class="kanban">
    ${STAGES.map(s => {
      const group = snap.filter(x => x.p.stage === s.id)
        .sort((a, b) => b.m.engagement - a.m.engagement);
      return `<div class="kanban-col" style="--stage-color:${s.color}">
        <div class="kanban-head"><h3>${s.label}</h3><span class="kanban-count">${group.length}</span></div>
        ${group.map(x => `
          <div class="card ${x.care ? 'card-' + x.care.level : ''}" data-person="${x.p.id}">
            <div class="card-top"><strong>${esc(x.p.name)}</strong>${trendArrow(x.m.trend)}</div>
            ${scoreBar(x.m.engagement)}
            <p class="card-meta">Last seen ${ago(x.m.lastEventDate)}</p>
            ${x.steps[0] ? `<p class="card-step">→ ${esc(x.steps[0].text)}</p>` : '<p class="card-step card-step-none">No open steps</p>'}
          </div>`).join('')}
      </div>`;
    }).join('')}
  </div>`;
}

/* ---- People table ---- */

function renderPeople(snap) {
  const q = state.search.toLowerCase();
  const rows = snap
    .filter(x => state.filterStage === 'all' || x.p.stage === state.filterStage)
    .filter(x => !q || x.p.name.toLowerCase().includes(q))
    .sort((a, b) => a.m.engagement - b.m.engagement);

  return `
  <div class="toolbar">
    <input id="search" type="search" placeholder="Search people…" value="${esc(state.search)}">
    <select id="stage-filter">
      <option value="all">All stages</option>
      ${STAGES.map(s => `<option value="${s.id}" ${state.filterStage === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
    </select>
  </div>
  <div class="table-wrap"><table>
    <thead><tr><th>Name</th><th>Stage</th><th>Engagement</th><th>Trend</th><th>Last seen</th><th>Milestones</th><th>Open steps</th><th>Shepherd</th></tr></thead>
    <tbody>
      ${rows.map(x => `<tr data-person="${x.p.id}" class="${x.care ? 'row-' + x.care.level : ''}">
        <td><strong>${esc(x.p.name)}</strong></td>
        <td>${stageBadge(x.p.stage)}</td>
        <td>${scoreBar(x.m.engagement)}</td>
        <td>${trendArrow(x.m.trend)}</td>
        <td>${ago(x.m.lastEventDate)}</td>
        <td>${x.p.milestones.length}/${MILESTONES.length}</td>
        <td>${x.steps.length ? `<span class="pill">${x.steps.length}</span>` : '—'}</td>
        <td class="muted">${esc(x.p.shepherd)}</td>
      </tr>`).join('')}
    </tbody>
  </table></div>`;
}

/* ---- Care view ---- */

function renderCare(snap) {
  const flagged = snap.filter(x => x.care)
    .sort((a, b) => b.m.daysSinceLastEvent - a.m.daysSinceLastEvent);
  const healthy = snap.length - flagged.length;

  return `
  <p class="view-intro">The system watches every engagement signal so the shepherds can watch the sheep.
  ${healthy} of ${snap.length} people are in a healthy rhythm — these are the ones who aren't.</p>
  ${flagged.length === 0 ? '<div class="panel"><p class="empty">Nobody is flagged right now. 🎉</p></div>' : ''}
  ${flagged.map(x => `
    <div class="panel care-panel care-${x.care.level}" data-person="${x.p.id}">
      <div class="care-head">
        <div><strong class="care-name">${esc(x.p.name)}</strong> ${stageBadge(x.p.stage)}
          <p class="muted">${esc(x.care.reason)} · assigned to ${esc(x.p.shepherd)}</p>
        </div>
        <span class="alert-label">${x.care.label}</span>
      </div>
      ${x.steps.map(s => `<p class="care-step">→ <strong>${esc(s.owner)}:</strong> ${esc(s.text)}</p>`).join('')}
      ${x.p.notes ? `<p class="care-note">📝 ${esc(x.p.notes)}</p>` : ''}
    </div>`).join('')}`;
}

/* ---- Automations view ---- */

function renderAutomations(snap) {
  return `
  <p class="view-intro">These rules run continuously against every person's engagement data.
  When a condition is met, a next step is generated and assigned to a real human — automation that
  <em>prompts</em> shepherding instead of replacing it.</p>
  <div class="rules">
    ${AUTOMATION_RULES.map(r => {
      const firing = snap.filter(x => x.steps.some(s => s.ruleId === r.id));
      return `<div class="panel rule">
        <div class="rule-head">
          <h3>${r.name}</h3>
          ${firing.length ? `<span class="pill">${firing.length} active</span>` : '<span class="pill pill-idle">idle</span>'}
        </div>
        <p class="rule-line"><strong>When:</strong> ${r.trigger}</p>
        <p class="rule-line"><strong>Then:</strong> ${r.action}</p>
        <p class="rule-line"><strong>Assigned to:</strong> ${r.owner}</p>
        ${firing.length ? `<p class="rule-firing">Currently firing for: ${firing.map(x => `<a href="#" data-person="${x.p.id}">${esc(x.p.name)}</a>`).join(', ')}</p>` : ''}
      </div>`;
    }).join('')}
  </div>`;
}

/* ---- Person detail drawer ---- */

function renderPerson(x) {
  const { p, m, steps, care } = x;
  const timeline = [...p.events]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12);

  return `
  <div class="drawer-backdrop" id="drawer-close-zone"></div>
  <aside class="drawer">
    <button class="drawer-close" id="drawer-close">✕</button>
    <h2>${esc(p.name)}</h2>
    <p>${stageBadge(p.stage)} ${care ? `<span class="alert-label alert-label-${care.level}">${care.label}</span>` : ''}</p>
    <div class="drawer-stats">
      <div><p class="kpi-num">${m.engagement}</p><p class="kpi-label">Engagement</p></div>
      <div><p class="kpi-num">${m.daysSinceLastEvent}d</p><p class="kpi-label">Since last touch</p></div>
      <div><p class="kpi-num">${p.milestones.length}/${MILESTONES.length}</p><p class="kpi-label">Milestones</p></div>
    </div>
    <p class="muted">Shepherd: ${esc(p.shepherd)} · First visit ${fmtDate(p.joined)} (${ago(p.joined)})</p>
    ${p.notes ? `<p class="care-note">📝 ${esc(p.notes)}</p>` : ''}

    <h3>Next steps</h3>
    ${steps.length === 0 ? '<p class="empty">No open steps — the system will surface the next one when a rule fires.</p>' : ''}
    ${steps.map(s => `
      <div class="step-row">
        <div><p class="step-text">${esc(s.text)}</p><p class="muted">${esc(s.ruleName)} · ${esc(s.owner)}</p></div>
        <button class="btn-done" data-complete="${s.ruleId}" data-person-id="${p.id}">Mark done</button>
      </div>`).join('')}

    <h3>Discipleship path</h3>
    <div class="path">
      ${MILESTONES.map(ms => `
        <div class="path-item ${p.milestones.includes(ms.id) ? 'done' : ''}">
          <span class="path-dot"></span>${ms.label}
        </div>`).join('')}
    </div>

    <h3>Recent engagement</h3>
    ${timeline.map(e => {
      const t = EVENT_TYPES[e.type] || { label: e.type, icon: '•' };
      return `<p class="tl-row"><span class="tl-date">${fmtDate(e.date)}</span> ${t.icon} ${t.label}${e.note ? ` — <em>${esc(e.note)}</em>` : ''}</p>`;
    }).join('')}

    <h3>Log a touchpoint</h3>
    <div class="log-row">
      <select id="log-type">
        ${Object.entries(EVENT_TYPES).map(([k, v]) => `<option value="${k}">${v.icon} ${v.label}</option>`).join('')}
      </select>
      <button class="btn-done" id="log-add" data-person-id="${p.id}">Log today</button>
    </div>
    ${nextStageOf(p.stage) ? `
    <button class="btn-promote" id="promote" data-person-id="${p.id}">
      Advance to ${STAGES.find(s => s.id === nextStageOf(p.stage)).label} →
    </button>` : ''}
  </aside>`;
}

function nextStageOf(stageId) {
  const i = STAGES.findIndex(s => s.id === stageId);
  return i >= 0 && i < STAGES.length - 1 ? STAGES[i + 1].id : null;
}

/* ---------------- top-level render ---------------- */

const VIEWS = {
  dashboard:   { label: 'Dashboard',   render: renderDashboard },
  pipeline:    { label: 'Pipeline',    render: renderPipeline },
  people:      { label: 'People',      render: renderPeople },
  care:        { label: 'Care Alerts', render: renderCare },
  automations: { label: 'Automations', render: renderAutomations },
};

function render() {
  const snap = snapshot();
  const careCount = snap.filter(x => x.care).length;

  app().innerHTML = `
    <nav class="tabs">
      ${Object.entries(VIEWS).map(([id, v]) => `
        <button class="tab ${state.view === id ? 'active' : ''}" data-view="${id}">
          ${v.label}${id === 'care' && careCount ? ` <span class="tab-badge">${careCount}</span>` : ''}
        </button>`).join('')}
      <button class="tab tab-reset" id="reset-demo" title="Restore original demo data">Reset demo</button>
    </nav>
    <section class="view">${VIEWS[state.view].render(snap)}</section>
    ${state.selectedPerson ? renderPerson(snap.find(x => x.p.id === state.selectedPerson)) : ''}
  `;
  wire(snap);
}

/* ---------------- event wiring ---------------- */

function wire() {
  document.querySelectorAll('[data-view]').forEach(el =>
    el.addEventListener('click', () => { state.view = el.dataset.view; state.selectedPerson = null; render(); }));

  document.querySelectorAll('[data-person]').forEach(el =>
    el.addEventListener('click', (ev) => { ev.preventDefault(); state.selectedPerson = el.dataset.person; render(); }));

  document.querySelectorAll('[data-goto-stage]').forEach(el =>
    el.addEventListener('click', () => { state.view = 'people'; state.filterStage = el.dataset.gotoStage; render(); }));

  const close = () => { state.selectedPerson = null; render(); };
  const closeBtn = $('#drawer-close');
  if (closeBtn) closeBtn.addEventListener('click', close);
  const zone = $('#drawer-close-zone');
  if (zone) zone.addEventListener('click', close);

  const search = $('#search');
  if (search) search.addEventListener('input', () => {
    state.search = search.value;
    const pos = search.selectionStart;
    render();
    const s2 = $('#search'); s2.focus(); s2.setSelectionRange(pos, pos);
  });

  const filter = $('#stage-filter');
  if (filter) filter.addEventListener('change', () => { state.filterStage = filter.value; render(); });

  document.querySelectorAll('[data-complete]').forEach(el =>
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const p = state.people.find(pp => pp.id === el.dataset.personId);
      p.completedSteps = p.completedSteps || [];
      p.completedSteps.push(el.dataset.complete);
      savePeople(); render();
    }));

  const logAdd = $('#log-add');
  if (logAdd) logAdd.addEventListener('click', () => {
    const p = state.people.find(pp => pp.id === logAdd.dataset.personId);
    p.events.push({ type: $('#log-type').value, date: new Date().toISOString().slice(0, 10) });
    savePeople(); render();
  });

  const promote = $('#promote');
  if (promote) promote.addEventListener('click', () => {
    const p = state.people.find(pp => pp.id === promote.dataset.personId);
    const next = nextStageOf(p.stage);
    if (next) {
      p.stage = next;
      if (next === 'volunteer' && !p.serveStart) p.serveStart = new Date().toISOString().slice(0, 10);
      savePeople(); render();
    }
  });

  const reset = $('#reset-demo');
  if (reset) reset.addEventListener('click', () => {
    localStorage.removeItem(STORE_KEY);
    state.people = loadPeople();
    state.selectedPerson = null;
    render();
  });
}

render();
