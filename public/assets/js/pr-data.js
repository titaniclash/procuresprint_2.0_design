/* Procuresprint — Purchase requisition sample data (window.PRD). Classic script; reads window.IM (item master) when loaded.
   Visual prototype only: no rules engine. It holds just enough to click through the requester loop of PR workflow v5 (10 Dec 2026):
   - header statuses and line statuses from page 5; the actions each status allows from page 4
   - line sources: Catalog (price, supplier locked) or Non-catalog; a contract is a reference on the line, not a third source (10 Dec call)
   - the approval chain preview from the Decision Matrix "proposed default" rows
   Created and edited PRs are kept in this browser under 'ps-pr-v1'. PRD.reset() restores the samples. */
{
  const KEY = 'ps-pr-v1';
  const TODAY = '2026-12-11';
  const ME = { name: 'Anna R', dept: 'Facilities', manager: 'Karthik Iyer' };
  const ORG = { co: 'MS01 Mindsprint India', porg: 'PO-IN01', dept: 'Facilities', plant: 'CHN1', plantName: 'Chennai', cur: 'INR', shipTo: 'Chennai plant – Gate 2', billTo: 'Mindsprint India – Finance' };
  const PLANT_NAMES = { BLR1: 'Bangalore', CHN1: 'Chennai', CBE2: 'Coimbatore', PNQ1: 'Pune' };

  /* header status -> [tone, icon, state] (state model shared with item master and catalog) */
  const STATUS = {
    Draft: ['', 'edit_note', 'Draft'], Returned: ['danger', 'reply', 'Draft'], Withdrawn: ['', 'undo', 'Draft'],
    'Pending approval': ['warning', 'pending_actions', 'In progress'], 'Clarification requested': ['ai', 'help', 'In progress'],
    Approved: ['success', 'check_circle', 'Completed'], Rejected: ['danger', 'block', 'Completed'], Cancelled: ['', 'cancel', 'Completed'], Closed: ['success', 'task_alt', 'Completed'],
  };
  const LINE_STATUS = {
    'On hold': ['warning', 'hourglass_top'], Open: ['', 'radio_button_unchecked'], 'With buyer': ['info', 'person'], 'In RFx': ['info', 'request_quote'],
    'Tail spend': ['info', 'bolt'], 'PO created': ['success', 'receipt_long'], Blocked: ['danger', 'block'], Closed: ['success', 'task_alt'], Cancelled: ['', 'cancel'],
  };
  const REASONS = ['Wrong cost centre or GL', 'Missing or unclear justification', 'Quantity or price to be checked', 'Quote or document missing', 'Not needed any more', 'Duplicate of another PR', 'Other'];

  /* where an item can be bought from. Catalog = valid catalog line (supplier, price, lead time locked); contract = active contract, used by a buyer contract PO.
     Codes are item master codes (IM). Catalog and contract numbers follow CAT / CTR sample data. */
  const SOURCES = {
    'G-100330': { kind: 'catalog', ref: 'CAT2600012', sup: '3M India', price: 450, lead: 4, moq: 10, charges: [['Freight', 450]] },
    'G-100208': { kind: 'catalog', ref: 'CAT2600008', sup: 'Staples India', price: 285, lead: 2, moq: 5, charges: [] },
    'G-100912': { kind: 'catalog', ref: 'CAT2600003', sup: 'Dell Technologies India', price: 18400, lead: 7, moq: 1, charges: [] },
    'A-200118': { kind: 'catalog', ref: 'CAT2600003', sup: 'Dell Technologies India', price: 98500, lead: 10, moq: 1, charges: [] },
    'G-100551': { kind: 'contract', ref: 'CTR-2002', sup: 'Grainger India', price: 342, lead: 4, moq: 1, charges: [] },
    'A-200140': { kind: 'contract', ref: 'CTR-2011', sup: 'Schneider Electric India', price: 285000, lead: 21, moq: 1, charges: [['Installation', 18000], ['Freight', 6500]] },
  };
  /* non-catalog hints: last PO price and suppliers registered for the category */
  const HINTS = {
    'S-200031': { last: 88000, sups: ['NetCore IT Services'] },
    'G-100412': { last: 410, sups: ['Karam Industries', 'Honeywell Safety India', '3M India'] },
    'G-100330': { last: 470, sups: ['3M India', 'Honeywell Safety India'] },
    'G-100208': { last: 279, sups: ['Staples India', 'Navneet Office Products'] },
    'G-100551': { last: 365, sups: ['SKF India', 'Grainger India'] },
    'G-100912': { last: 19200, sups: ['Dell Technologies India'] },
    'A-200140': { last: 298000, sups: ['Schneider Electric India'] },
  };
  /* AI supplier summary (last 12 months), shown only when the customer has AI */
  const SUP_SUMMARY = {
    'NetCore IT Services': { ontime: 92, rej: 1, trend: 'Stable', pos: 14 }, 'Karam Industries': { ontime: 96, rej: 0, trend: '−3%', pos: 22 },
    'Honeywell Safety India': { ontime: 81, rej: 4, trend: '+6%', pos: 9 }, '3M India': { ontime: 94, rej: 1, trend: 'Stable', pos: 31 },
    'Navneet Office Products': { ontime: 88, rej: 2, trend: '+2%', pos: 12 }, 'SKF India': { ontime: 97, rej: 0, trend: '+1%', pos: 18 },
  };
  const GL = { Goods: '530200 Consumables', Service: '620100 IT repair services', Asset: '210500 Capital work in progress' };
  const CC = ['CC-CHN-FAC · Facilities Chennai', 'CC-CHN-IT · IT Chennai', 'CC-CHN-OPS · Operations Chennai'];
  const SLOC = { CHN1: ['CHN1-STORE · Main store', 'CHN1-MAINT · Maintenance store'], BLR1: ['BLR1-STORE · Main store'], PNQ1: ['PNQ1-STORE · Main store'] };
  const CHARGE_TYPES = ['Freight', 'Installation', 'Loading', 'Other'];

  /* items: the item master when it is loaded, plus one asset extended to Chennai so the asset rules can be shown */
  const EXTRA = [{ code: 'A-200140', desc: 'UPS, ONLINE, 10 KVA, 3 PHASE', type: 'Asset', uom: 'EA', status: 'Active', plants: [{ code: 'CHN1', tax: 'GST 18%' }], assetClass: 'plant', cat: 'Electrical › Power' }];
  const items = () => [...(window.IM ? IM.db().items : []), ...EXTRA];
  const catPath = it => (window.IM && IM.CATS[it.cat]?.path) || it.cat || '';
  /* can the requester buy it at this plant? (BR-P06; shown greyed with the request to raise, AC-P01) */
  const availability = (it, plant) => it.status === 'Blocked' ? { ok: false, why: 'Blocked', act: '' }
    : it.status === 'Inactive' ? { ok: false, why: 'Inactive', act: 'Request activation' }
    : !it.plants.some(p => p.code === plant) ? { ok: false, why: `Not extended to ${PLANT_NAMES[plant] || plant}`, act: 'Request extension' } : { ok: true };

  const line = (it, o = {}) => {
    const s = SOURCES[it.code], h = HINTS[it.code] || {};
    const base = {
      code: it.code, desc: it.desc, type: it.type, uom: it.uom, cat: catPath(it), qty: s?.moq > 1 ? s.moq : 1,
      src: s ? 'Catalog' : 'Non-catalog', ref: s?.ref || '', refKind: s?.kind || '', sup: s?.sup || '', sups: s ? [] : (h.sups || []).slice(0, 1),
      price: s ? s.price : (h.last || 0), lead: s?.lead || 0, moq: s?.moq || 1, charges: s ? s.charges.map(c => [...c]) : [],
      need: addDays(TODAY, Math.max(7, (s?.lead || 0) + 2)), svc: it.type === 'Service' ? [addDays(TODAY, 20), addDays(TODAY, 385)] : null,
      cc: CC[0], gl: GL[it.type] || GL.Goods, tax: it.plants[0]?.tax || 'GST 18%', acct: it.type === 'Asset' ? 'A' : 'K', basis: it.type === 'Service' ? 'Flat amount' : 'Quantity',
      assetClass: it.type === 'Asset' ? 'Plant and machinery' : '', mfr: it.mfr || '', mpn: it.mpn || '', plants: (it.plants || []).map(p => p.code).filter(c => PLANT_NAMES[c]),
      plant: ORG.plant, sloc: '', shipTo: '', billTo: '', recv: '', recvPhone: '', remarks: '', offReason: '', status: 'Open', doc: '', buyer: '', hold: '',
    };
    if (base.src === 'Catalog' && s.kind === 'contract') base.src = 'Non-catalog'; /* a contract line is non-catalog with the contract locked on it */
    return { ...base, ...o };
  };
  const byCode = code => items().find(i => i.code === code);
  const L = (code, o) => { const it = byCode(code); return it ? line(it, o) : null; };

  /* line value: charges count inside the asset cost and as separate lines for goods and services; the PR total includes both (field #12) */
  const lineNet = l => (Number(l.qty) || 0) * (Number(l.price) || 0);
  const lineCharges = l => (l.charges || []).reduce((a, c) => a + (Number(c[1]) || 0), 0);
  const total = pr => pr.lines.filter(l => l.status !== 'Cancelled').reduce((a, l) => a + lineNet(l) + lineCharges(l), 0);
  /* PR type is never picked by the user (BR-P05) */
  const prType = pr => { const s = new Set(pr.lines.map(l => l.src)); return !s.size ? '—' : s.size > 1 ? 'Mixed' : [...s][0]; };

  /* approval chain preview: Decision Matrix "Approval routing (proposed default)". Requester never approves their own PR (BR-P25). */
  const chain = pr => {
    const t = total(pr), type = prType(pr), out = [];
    const who = pr.onBehalf ? `${pr.onBehalf}'s manager` : ME.manager;
    out.push({ role: 'Line manager', who, why: pr.onBehalf ? `Manager of ${pr.onBehalf} (on behalf)` : 'Every PR' });
    if (t > 100000) out.push({ role: 'Cost-centre owner', who: 'Meera Nair', why: 'Total above ₹1,00,000' });
    if (t > 500000) out.push(type === 'Catalog' ? { role: 'Category manager', who: 'Sanjay Pillai', why: 'Catalog PR above ₹5,00,000' } : { role: 'Procurement head', who: 'Rajiv Menon', why: `${type} PR above ₹5,00,000` });
    if (pr.lines.some(l => l.type === 'Asset')) out.push({ role: 'Finance (asset)', who: 'Vikram Sen', why: 'Has an asset line' });
    if (pr.wbs) out.push({ role: 'Project manager', who: 'Sunil Das', why: `Project ${pr.wbs}` });
    if (pr.retro?.on && !out.some(x => x.role === 'Procurement head')) out.push({ role: 'Procurement head', who: 'Rajiv Menon', why: 'Retrospective PR' });
    return out.map((x, i) => ({ ...x, lvl: 'L' + (i + 1) }));
  };

  /* what each header status allows the requester to do (page 4 and page 5) */
  const actions = pr => {
    const converted = pr.lines.some(l => ['In RFx', 'PO created', 'Closed'].includes(l.status));
    return {
      Draft: ['edit', 'cancel'], Returned: ['edit', 'cancel'], Withdrawn: ['edit', 'cancel'],
      'Pending approval': ['withdraw'], 'Clarification requested': ['reply', 'withdraw'],
      Approved: converted ? ['cancel-lines'] : ['edit-approved', 'cancel'], Rejected: ['copy'], Cancelled: ['copy'], Closed: [],
    }[pr.status] || [];
  };

  /* ---------- dates and formatting ---------- */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function addDays(iso, n) { const x = new Date(iso + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  const fd = iso => { if (!iso) return '—'; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d} ${MON[+m - 1]} ${y}`; };
  const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const chip = (tone, label, icon) => `<span class="ps-chip${tone ? ' ps-chip--' + tone : ''}">${icon ? `<span class="ms" aria-hidden="true">${icon}</span>` : ''}${esc(label)}</span>`;
  const statusChip = (pr) => { const s = STATUS[pr.status] || ['', '']; return chip(s[0], pr.status === 'Pending approval' && pr.level ? `Pending approval · ${pr.level}` : pr.status, s[1]); };
  const lineChip = st => { const s = LINE_STATUS[st] || ['', '']; return chip(s[0], st, s[1]); };

  /* ---------- sample PRs (requester Anna R, Facilities, Chennai) ---------- */
  const h = (at, who, action, note) => ({ at, who, action, note: note || '' });
  const pr = o => ({ channel: 'Portal form', by: ME.name, onBehalf: '', wbs: '', retro: { on: false, reason: '' }, org: { ...ORG }, atts: [], history: [], reason: null, level: '', approvals: [], ...o });
  const SAMPLES = () => [
    pr({ id: 'PR26000124', title: 'PPE refill and laptop repair – Chennai', just: 'Monthly PPE refill for the Chennai plant and annual repair cover for field laptops.', prio: 'Medium', status: 'Draft', created: '2026-12-10',
      lines: [L('G-100330', { qty: 50 }), L('S-200031', { qty: 1, price: 88000, sups: ['NetCore IT Services'] }), { ...L('G-100412', { qty: 40 }), code: '', desc: 'Ear defenders, foam, reusable', hold: 'IR26000091', status: 'On hold', price: 0, sups: [] }],
      history: [h('2026-12-10', 'Anna R', 'Draft created', 'Portal form')] }),
    pr({ id: 'PR26000123', title: 'Gloves and laptop repair – Chennai', just: 'Monthly PPE refill and repair of 3 field laptops.', prio: 'High', status: 'Pending approval', level: 'L2', created: '2026-12-08', submitted: '2026-12-09', channel: 'Teams agent',
      lines: [L('G-100330', { qty: 50 }), L('S-200031', { qty: 1, price: 88000, sups: ['NetCore IT Services'] })], atts: [['OEM_quote_laptop_repair.pdf', '412 KB']],
      approvals: [{ state: 'done', at: '2026-12-09', note: 'Approved' }, { state: 'now', due: '2026-12-12' }],
      history: [h('2026-12-08', 'Anna R', 'Draft created', 'Teams agent'), h('2026-12-09', 'Anna R', 'Submitted'), h('2026-12-09', 'Karthik Iyer', 'Approved at L1')] }),
    pr({ id: 'PR26000121', title: 'Copier paper for Q1 – Chennai', just: 'Quarterly paper stock for the Chennai offices.', prio: 'Low', status: 'Returned', created: '2026-12-05', submitted: '2026-12-06',
      lines: [L('G-100208', { qty: 120, cc: CC[1] })], reason: { code: 'Wrong cost centre or GL', text: 'Paper is charged to Facilities, not IT. Change the cost centre and send it again.', by: 'Karthik Iyer', at: '2026-12-08' },
      history: [h('2026-12-05', 'Anna R', 'Draft created'), h('2026-12-06', 'Anna R', 'Submitted'), h('2026-12-08', 'Karthik Iyer', 'Sent back at L1', 'Wrong cost centre or GL')] }),
    pr({ id: 'PR26000119', title: 'Bearings, monitors and safety helmets', just: 'Line 4 gearbox overhaul, two control-room monitors and helmets for the new contract crew.', prio: 'High', status: 'Approved', created: '2026-11-28', submitted: '2026-11-28',
      lines: [L('G-100912', { qty: 2, status: 'PO created', doc: 'PO 4500012345' }), L('G-100551', { qty: 30, status: 'With buyer', buyer: 'Priya S' }), L('G-100412', { qty: 200, sups: ['Karam Industries', 'Honeywell Safety India', '3M India'], status: 'In RFx', doc: 'RFx 1002', buyer: 'Priya S' })],
      approvals: [{ state: 'done', at: '2026-11-29' }, { state: 'done', at: '2026-12-01' }],
      history: [h('2026-11-28', 'Anna R', 'Submitted'), h('2026-11-29', 'Karthik Iyer', 'Approved at L1'), h('2026-12-01', 'Meera Nair', 'Approved at L2'), h('2026-12-01', 'System', 'Line 10 → PO 4500012345'), h('2026-12-02', 'Priya S', 'Line 30 → RFx 1002')] }),
    pr({ id: 'PR26000117', title: 'Online UPS for the server room', just: 'The 6 KVA UPS fails load tests; replace with 10 KVA before the January audit.', prio: 'Critical', status: 'Clarification requested', level: 'L1', created: '2026-12-03', submitted: '2026-12-04', wbs: 'WBS-CHN-2026-04',
      lines: [L('A-200140', { qty: 1 })], approvals: [{ state: 'now', due: '2026-12-11', question: 'Is the old UPS still under AMC? If yes, can the vendor replace the batteries instead?', askedBy: 'Karthik Iyer', at: '2026-12-10' }],
      history: [h('2026-12-04', 'Anna R', 'Submitted'), h('2026-12-10', 'Karthik Iyer', 'Asked for clarification', 'SLA paused')] }),
    pr({ id: 'PR26000115', title: 'Monitors for the planning team', just: 'Two extra screens for the planning desks.', prio: 'Medium', status: 'Withdrawn', created: '2026-12-01', submitted: '2026-12-02',
      lines: [L('G-100912', { qty: 4 })], reason: { code: 'Quantity or price to be checked', text: 'Need 2, not 4.', by: 'Anna R', at: '2026-12-03' },
      history: [h('2026-12-02', 'Anna R', 'Submitted'), h('2026-12-03', 'Anna R', 'Withdrawn', 'Quantity or price to be checked')] }),
    pr({ id: 'PR26000112', title: 'Laptop repair – annual cover', just: 'Annual repair cover for 12 laptops.', prio: 'Medium', status: 'Rejected', created: '2026-11-20', submitted: '2026-11-21',
      lines: [L('S-200031', { qty: 1, price: 125000, sups: ['NetCore IT Services'] })], reason: { code: 'Duplicate of another PR', text: 'IT already raised this under PR26000098.', by: 'Meera Nair', at: '2026-11-24' },
      approvals: [{ state: 'done', at: '2026-11-22' }, { state: 'rejected', at: '2026-11-24' }],
      history: [h('2026-11-21', 'Anna R', 'Submitted'), h('2026-11-22', 'Karthik Iyer', 'Approved at L1'), h('2026-11-24', 'Meera Nair', 'Rejected at L2', 'Duplicate of another PR')] }),
    pr({ id: 'PR26000110', title: 'Nitrile gloves – November', just: 'Monthly PPE refill.', prio: 'Medium', status: 'Closed', created: '2026-11-04', submitted: '2026-11-04',
      lines: [L('G-100330', { qty: 40, status: 'Closed', doc: 'PO 4500011980' })], approvals: [{ state: 'done', at: '2026-11-05' }],
      history: [h('2026-11-04', 'Anna R', 'Submitted'), h('2026-11-05', 'Karthik Iyer', 'Approved at L1'), h('2026-11-05', 'System', 'Line 10 → PO 4500011980'), h('2026-11-12', 'System', 'Goods received; PR closed')] }),
    pr({ id: 'PR26000108', title: 'Visitor chairs', just: 'Reception refit.', prio: 'Low', status: 'Cancelled', created: '2026-11-02',
      lines: [L('G-100208', { qty: 10 })], reason: { code: 'Not needed any more', text: 'Refit postponed to next year.', by: 'Anna R', at: '2026-11-03' },
      history: [h('2026-11-02', 'Anna R', 'Draft created'), h('2026-11-03', 'Anna R', 'Cancelled', 'Not needed any more')] }),
  ].map(p => { p.lines = p.lines.filter(Boolean).map((l, i) => ({ ...l, n: (i + 1) * 10 })); return p; });

  let db;
  const load = () => { try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch { /* storage unavailable */ } return { prs: SAMPLES(), seq: 124 }; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage unavailable */ } };
  const reset = () => { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } db = { prs: SAMPLES(), seq: 124 }; save(); };
  db = load();
  const get = id => db.prs.find(p => p.id === id);
  const put = p => { const i = db.prs.findIndex(x => x.id === p.id); if (i < 0) db.prs.unshift(p); else db.prs[i] = p; save(); return p; };
  /* PR number on create (10 Dec call): PR + YY + 6 digits */
  const next = () => { db.seq += 1; save(); return 'PR26' + String(db.seq).padStart(6, '0'); };
  const blank = () => pr({ id: next(), title: '', just: '', prio: 'Medium', status: 'Draft', created: TODAY, lines: [], history: [h(TODAY, ME.name, 'Draft created', 'Portal form')] });

  window.PRD = { db: () => db, get, put, next, blank, reset, save, TODAY, ME, ORG, PLANT_NAMES, STATUS, LINE_STATUS, REASONS, SOURCES, HINTS, SUP_SUMMARY, GL, CC, SLOC, CHARGE_TYPES,
    items, byCode, availability, line, L, catPath, lineNet, lineCharges, total, prType, chain, actions, addDays, fd, inr, esc, chip, statusChip, lineChip, h, AI: true };
}
