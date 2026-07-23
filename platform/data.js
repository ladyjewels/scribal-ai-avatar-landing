/* ============================================================
   ShepherdOS — Data Model & Seed Data
   ------------------------------------------------------------
   Stages:      guest → partner → volunteer → leader
   Milestones:  the discipleship path each person walks
   Events:      engagement signals (attendance, group, serve,
                give, class, conversation)
   All seed dates are generated relative to "today" so the
   demo always looks live.
   ============================================================ */

const STAGES = [
  { id: 'guest',     label: 'Guest',     color: '#8f6626', desc: 'First-time & returning guests' },
  { id: 'partner',   label: 'Partner',   color: '#3b6fb8', desc: 'Committed members & regular attenders' },
  { id: 'volunteer', label: 'Volunteer', color: '#3b8f5c', desc: 'Serving on a team' },
  { id: 'leader',    label: 'Leader',    color: '#7c3bb8', desc: 'Leading people & ministries' },
];

const MILESTONES = [
  { id: 'first_visit',      label: 'First Visit',            stage: 'guest' },
  { id: 'connect_card',     label: 'Connect Card Completed', stage: 'guest' },
  { id: 'salvation',        label: 'Salvation Decision',     stage: 'guest' },
  { id: 'baptism',          label: 'Baptism',                stage: 'partner' },
  { id: 'growth_track',     label: 'Growth Track Completed', stage: 'partner' },
  { id: 'membership',       label: 'Partnership Covenant',   stage: 'partner' },
  { id: 'small_group',      label: 'Joined a Small Group',   stage: 'partner' },
  { id: 'gifts_assessment', label: 'Spiritual Gifts Assessment', stage: 'volunteer' },
  { id: 'team_placement',   label: 'Placed on a Serve Team', stage: 'volunteer' },
  { id: 'leader_training',  label: 'Leadership Training',    stage: 'leader' },
  { id: 'leading',          label: 'Leading a Team or Group', stage: 'leader' },
];

const EVENT_TYPES = {
  attendance:   { label: 'Attended Service',  weight: 10, icon: '⛪' },
  group:        { label: 'Small Group',       weight: 14, icon: '👥' },
  serve:        { label: 'Served on Team',    weight: 14, icon: '🤝' },
  give:         { label: 'Gave',              weight: 8,  icon: '💛' },
  class:        { label: 'Class / Training',  weight: 12, icon: '📖' },
  conversation: { label: 'Pastoral Touch',    weight: 6,  icon: '💬' },
};

/* ---- Automation rules -------------------------------------
   Each rule is evaluated per person. When `when(p, m)` is true
   and no open step with the same ruleId exists, a next step is
   generated and assigned. This is the "nervous system": signals
   in, shepherding actions out.  ---------------------------- */

const AUTOMATION_RULES = [
  {
    id: 'welcome_48h',
    name: '48-Hour Guest Welcome',
    trigger: 'New first-time guest',
    action: 'Send personal welcome text + gift card within 48 hours',
    owner: 'Connections Team',
    when: (p, m) => p.stage === 'guest' && m.daysSinceFirstVisit <= 7 && !p.milestones.includes('connect_card'),
    step: (p) => `Welcome ${p.name.split(' ')[0]} — personal text + coffee gift within 48h of first visit`,
  },
  {
    id: 'second_visit_invite',
    name: 'Second-Visit Lunch Invite',
    trigger: 'Guest attends 2+ times',
    action: 'Invite to Newcomers Lunch with lead pastor',
    owner: 'Connections Team',
    when: (p, m) => p.stage === 'guest' && m.attendanceCount >= 2,
    step: (p) => `Invite ${p.name.split(' ')[0]} to next Newcomers Lunch — they're coming back`,
  },
  {
    id: 'growth_track_invite',
    name: 'Growth Track Invitation',
    trigger: 'Attends 4+ times, no Growth Track',
    action: 'Personal invite to Growth Track from a pastor',
    owner: 'Discipleship Pastor',
    when: (p, m) => m.attendanceCount >= 4 && !p.milestones.includes('growth_track'),
    step: (p) => `Personally invite ${p.name.split(' ')[0]} to Growth Track — attendance shows they're ready`,
  },
  {
    id: 'baptism_follow_up',
    name: 'Salvation → Baptism Path',
    trigger: 'Salvation decision, not yet baptized',
    action: 'Schedule baptism conversation',
    owner: 'Discipleship Pastor',
    when: (p) => p.milestones.includes('salvation') && !p.milestones.includes('baptism'),
    step: (p) => `Schedule baptism conversation with ${p.name.split(' ')[0]} — decision made, next step is water`,
  },
  {
    id: 'group_connect',
    name: 'Get Them Into Community',
    trigger: 'Partner with no small group',
    action: 'Match to a small group by season of life',
    owner: 'Groups Director',
    when: (p) => (p.stage === 'partner' || p.stage === 'volunteer') && !p.milestones.includes('small_group'),
    step: (p) => `Match ${p.name.split(' ')[0]} to a small group — connected people stay, isolated people drift`,
  },
  {
    id: 'serve_invite',
    name: 'Gifts → Team Placement',
    trigger: 'Completed gifts assessment, not serving',
    action: 'Place on a serve team matching their gifts',
    owner: 'Serve Team Coordinator',
    when: (p) => p.milestones.includes('gifts_assessment') && !p.milestones.includes('team_placement'),
    step: (p) => `Place ${p.name.split(' ')[0]} on a team that fits their assessment results`,
  },
  {
    id: 'leadership_pipeline',
    name: 'Leadership Pipeline Invite',
    trigger: 'Serving 6+ months with high engagement',
    action: 'Invite into leadership training cohort',
    owner: 'Executive Pastor',
    when: (p, m) => p.stage === 'volunteer' && m.monthsServing >= 6 && m.engagement >= 70 && !p.milestones.includes('leader_training'),
    step: (p) => `Invite ${p.name.split(' ')[0]} to the next leadership cohort — faithful, engaged, ready for more`,
  },
  {
    id: 'reengage_drifting',
    name: 'Re-Engage the Drifting',
    trigger: 'No engagement in 21+ days',
    action: 'Personal call from their shepherd — not a mass email',
    owner: 'Assigned Shepherd',
    when: (p, m) => m.daysSinceLastEvent >= 21 && m.daysSinceLastEvent < 45,
    step: (p, m) => `Call ${p.name.split(' ')[0]} — quiet for ${m.daysSinceLastEvent} days. Check in, don't check up.`,
  },
  {
    id: 'lost_sheep',
    name: 'Leave the 99',
    trigger: 'No engagement in 45+ days',
    action: 'Pastoral visit or personal meeting',
    owner: 'Campus Pastor',
    when: (p, m) => m.daysSinceLastEvent >= 45,
    step: (p, m) => `${p.name.split(' ')[0]} has been gone ${m.daysSinceLastEvent} days — schedule a visit or coffee this week`,
  },
];

/* ---- Seed people ------------------------------------------ */

function daysAgo(n) {
  const d = new Date(Date.now() - n * 86400000);
  return d.toISOString().slice(0, 10);
}

/* attendance pattern helper: `count` weekly attendance events,
   the most recent one `startDaysAgo` days back */
function weekly(count, startDaysAgo, gapEvery = 0) {
  const evts = [];
  for (let i = 0; i < count; i++) {
    if (gapEvery && i % gapEvery === gapEvery - 1) continue;
    evts.push({ type: 'attendance', date: daysAgo(startDaysAgo + i * 7) });
  }
  return evts;
}

const PEOPLE = [
  // ---- Guests ----
  {
    id: 'p01', name: 'Maya Thompson', stage: 'guest', shepherd: 'Pastor Denise',
    joined: daysAgo(4), milestones: ['first_visit'],
    events: [{ type: 'attendance', date: daysAgo(4) }],
    notes: 'First visit last Sunday. Came with a coworker. Two kids in elementary.',
  },
  {
    id: 'p02', name: 'James Okafor', stage: 'guest', shepherd: 'Pastor Denise',
    joined: daysAgo(18), milestones: ['first_visit', 'connect_card'],
    events: [
      { type: 'attendance', date: daysAgo(18) },
      { type: 'attendance', date: daysAgo(11) },
      { type: 'attendance', date: daysAgo(4) },
    ],
    notes: 'Three visits in a row. Asked about mens ministry at the info desk.',
  },
  {
    id: 'p03', name: 'Sofia Ramirez', stage: 'guest', shepherd: 'Pastor Denise',
    joined: daysAgo(32), milestones: ['first_visit', 'connect_card', 'salvation'],
    events: [
      { type: 'attendance', date: daysAgo(32) },
      { type: 'attendance', date: daysAgo(25) },
      { type: 'conversation', date: daysAgo(25), note: 'Responded to altar call — salvation decision!' },
      { type: 'attendance', date: daysAgo(11) },
      { type: 'attendance', date: daysAgo(4) },
    ],
    notes: 'Salvation decision two weeks ago. Hungry to grow. Not yet baptized.',
  },
  {
    id: 'p04', name: 'Derrick Hall', stage: 'guest', shepherd: 'Pastor Denise',
    joined: daysAgo(60), milestones: ['first_visit'],
    events: [
      { type: 'attendance', date: daysAgo(60) },
      { type: 'attendance', date: daysAgo(53) },
    ],
    notes: 'Visited twice in June, has not returned. Was invited by his sister.',
  },

  // ---- Partners ----
  {
    id: 'p05', name: 'Angela Wright', stage: 'partner', shepherd: 'Pastor Marcus',
    joined: daysAgo(210), milestones: ['first_visit', 'connect_card', 'salvation', 'baptism', 'growth_track', 'membership', 'small_group'],
    events: [
      ...weekly(8, 4), { type: 'group', date: daysAgo(9) }, { type: 'group', date: daysAgo(23) },
      { type: 'give', date: daysAgo(12) }, { type: 'give', date: daysAgo(42) },
    ],
    notes: 'Faithful and consistent. Mentioned interest in womens ministry.',
  },
  {
    id: 'p06', name: 'Tony Nguyen', stage: 'partner', shepherd: 'Pastor Marcus',
    joined: daysAgo(150), milestones: ['first_visit', 'connect_card', 'baptism', 'growth_track', 'membership'],
    events: [
      { type: 'attendance', date: daysAgo(5) }, { type: 'attendance', date: daysAgo(19) },
      { type: 'attendance', date: daysAgo(33) }, { type: 'give', date: daysAgo(19) },
    ],
    notes: 'Attends every other week. Completed Growth Track but never joined a group.',
  },
  {
    id: 'p07', name: 'Keisha Boyd', stage: 'partner', shepherd: 'Pastor Marcus',
    joined: daysAgo(300), milestones: ['first_visit', 'connect_card', 'salvation', 'baptism', 'growth_track', 'membership', 'small_group', 'gifts_assessment'],
    events: [
      ...weekly(6, 3), { type: 'group', date: daysAgo(10) }, { type: 'group', date: daysAgo(24) },
      { type: 'class', date: daysAgo(17), note: 'Completed spiritual gifts assessment' },
      { type: 'give', date: daysAgo(3) },
    ],
    notes: 'Gifts assessment says teaching + hospitality. Ready for team placement.',
  },
  {
    id: 'p08', name: 'Robert Chen', stage: 'partner', shepherd: 'Pastor Marcus',
    joined: daysAgo(400), milestones: ['first_visit', 'connect_card', 'baptism', 'membership', 'small_group'],
    events: [
      { type: 'attendance', date: daysAgo(28) }, { type: 'group', date: daysAgo(31) },
      { type: 'attendance', date: daysAgo(42) }, { type: 'give', date: daysAgo(35) },
    ],
    notes: 'Was consistent for a year. Nothing in the last four weeks. New job may have changed his schedule.',
  },
  {
    id: 'p09', name: 'Latoya Simmons', stage: 'partner', shepherd: 'Pastor Marcus',
    joined: daysAgo(120), milestones: ['first_visit', 'connect_card', 'salvation', 'growth_track', 'small_group'],
    events: [
      ...weekly(5, 6), { type: 'group', date: daysAgo(13) },
      { type: 'conversation', date: daysAgo(20), note: 'Asked about baptism dates' },
    ],
    notes: 'Saved in March, in a group, asking about baptism. Strike while the iron is hot.',
  },
  {
    id: 'p10', name: 'Frank DeLuca', stage: 'partner', shepherd: 'Pastor Marcus',
    joined: daysAgo(500), milestones: ['first_visit', 'connect_card', 'baptism', 'membership'],
    events: [
      { type: 'attendance', date: daysAgo(52) }, { type: 'give', date: daysAgo(60) },
    ],
    notes: 'Long-time member gone quiet since late May. Wife had surgery in the spring.',
  },

  // ---- Volunteers ----
  {
    id: 'p11', name: 'Grace Adeyemi', stage: 'volunteer', shepherd: 'Pastor Renee',
    joined: daysAgo(420), serveStart: daysAgo(270),
    milestones: ['first_visit', 'connect_card', 'salvation', 'baptism', 'growth_track', 'membership', 'small_group', 'gifts_assessment', 'team_placement'],
    events: [
      ...weekly(8, 2), { type: 'serve', date: daysAgo(2) }, { type: 'serve', date: daysAgo(9) },
      { type: 'serve', date: daysAgo(16) }, { type: 'group', date: daysAgo(11) },
      { type: 'give', date: daysAgo(6) },
    ],
    notes: 'Kids ministry every week for 9 months. Team members naturally follow her lead.',
  },
  {
    id: 'p12', name: 'Marcus Bell', stage: 'volunteer', shepherd: 'Pastor Renee',
    joined: daysAgo(380), serveStart: daysAgo(240),
    milestones: ['first_visit', 'connect_card', 'baptism', 'growth_track', 'membership', 'small_group', 'gifts_assessment', 'team_placement'],
    events: [
      ...weekly(7, 5), { type: 'serve', date: daysAgo(5) }, { type: 'serve', date: daysAgo(19) },
      { type: 'group', date: daysAgo(12) }, { type: 'give', date: daysAgo(15) },
    ],
    notes: 'Parking team, 8 months. Reliable, high-capacity, asks great questions.',
  },
  {
    id: 'p13', name: 'Priya Patel', stage: 'volunteer', shepherd: 'Pastor Renee',
    joined: daysAgo(200), serveStart: daysAgo(80),
    milestones: ['first_visit', 'connect_card', 'growth_track', 'membership', 'gifts_assessment', 'team_placement'],
    events: [
      ...weekly(6, 4), { type: 'serve', date: daysAgo(4) }, { type: 'serve', date: daysAgo(18) },
      { type: 'give', date: daysAgo(8) },
    ],
    notes: 'Worship team, 3 months in. Serving but not in a small group yet.',
  },
  {
    id: 'p14', name: 'Sam Kowalski', stage: 'volunteer', shepherd: 'Pastor Renee',
    joined: daysAgo(600), serveStart: daysAgo(400),
    milestones: ['first_visit', 'connect_card', 'baptism', 'growth_track', 'membership', 'small_group', 'gifts_assessment', 'team_placement'],
    events: [
      { type: 'serve', date: daysAgo(23) }, { type: 'attendance', date: daysAgo(23) },
      { type: 'attendance', date: daysAgo(37) }, { type: 'serve', date: daysAgo(37) },
    ],
    notes: 'Tech team over a year. Serving every other week lately — used to be weekly. Worth a conversation.',
  },

  // ---- Leaders ----
  {
    id: 'p15', name: 'Denise Carter', stage: 'leader', shepherd: 'Pastor Will',
    joined: daysAgo(900), serveStart: daysAgo(700),
    milestones: ['first_visit', 'connect_card', 'salvation', 'baptism', 'growth_track', 'membership', 'small_group', 'gifts_assessment', 'team_placement', 'leader_training', 'leading'],
    events: [
      ...weekly(8, 3), { type: 'serve', date: daysAgo(3) }, { type: 'group', date: daysAgo(10) },
      { type: 'class', date: daysAgo(24), note: 'Led leadership huddle' }, { type: 'give', date: daysAgo(5) },
    ],
    notes: 'Leads two small groups. Raising up two apprentice leaders.',
  },
  {
    id: 'p16', name: 'Andre Johnson', stage: 'leader', shepherd: 'Pastor Will',
    joined: daysAgo(1100), serveStart: daysAgo(900),
    milestones: ['first_visit', 'connect_card', 'baptism', 'growth_track', 'membership', 'small_group', 'gifts_assessment', 'team_placement', 'leader_training', 'leading'],
    events: [
      ...weekly(7, 4), { type: 'serve', date: daysAgo(4) }, { type: 'serve', date: daysAgo(11) },
      { type: 'group', date: daysAgo(8) }, { type: 'give', date: daysAgo(12) },
    ],
    notes: 'Serve team lead — ushers & greeters. Consistent multiplier.',
  },
  {
    id: 'p17', name: 'Rachel Kim', stage: 'leader', shepherd: 'Pastor Will',
    joined: daysAgo(800), serveStart: daysAgo(600),
    milestones: ['first_visit', 'connect_card', 'salvation', 'baptism', 'growth_track', 'membership', 'small_group', 'gifts_assessment', 'team_placement', 'leader_training', 'leading'],
    events: [
      { type: 'attendance', date: daysAgo(26) }, { type: 'group', date: daysAgo(26) },
      { type: 'serve', date: daysAgo(40) },
    ],
    notes: 'Group leader showing signs of burnout — engagement dropped sharply since June. Needs care, not another task.',
  },
];

/* localStorage persistence key */
const STORE_KEY = 'shepherdos.people.v1';
