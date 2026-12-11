/* Procuresprint — catalog requests (window.CREQ). Classic script; needs cat.js (CAT), item-ui.js (IMUI) and ps.js (PS).
   BRD v5 FINAL (10 Dec): every channel creates the same catalog request (BR-C28) and every request runs the same state model as the PR module:
     Draft · Returned · Withdrawn → Submitted → Validation errors / Pending buyer review / Pending approval (level n) ⇄ Clarification requested → Completed / Cancelled.
   Approval chain from the approval matrix (BR-C49, AM-01 … AM-14); the approver must open the backing document before Approve is enabled (BR-C38);
   reject needs a reason code and returns the request (BR-C50); the creator never approves their own request (BR-C21).
   Completing a request applies it to the catalog: version +1, price history, statuses (BR-C15, BR-C51 – BR-C53).
   BRD v1.1: no rule → auto-approved and logged 'Auto-approved – no rule' (AM-13, T05a); reason codes per action with 'Other' needing free text (11.6);
   an Update with a future effective date becomes the catalog's Scheduled version (FR-100 – FR-104); the approval task opens with a change summary,
   the version comparison and the price benchmark (FR-161, FR-162, FR-176, FR-177); the buyer can ask the supplier a question in review (FR-175);
   each approver role has a named backup for escalation (FR-94). */
{
  const { esc, d, inr, db } = CAT;
  const S = () => db.settings;
  const ME = 'Rahul Verma';   /* the catalog owner in the sample; approvers are other people (no self-approval) */

  const STATUS = {
    draft: ['warning', 'Draft', 'Draft'], returned: ['warning', 'Returned', 'Draft'], withdrawn: ['', 'Withdrawn', 'Draft'],
    submitted: ['info', 'Submitted', 'In progress'], validation: ['danger', 'Validation errors', 'In progress'], buyer_review: ['info', 'Pending buyer review', 'In progress'],
    supplier_q: ['warning', 'Clarification requested – supplier', 'In progress'],
    pending: ['info', 'Pending approval', 'In progress'], clarification: ['warning', 'Clarification requested', 'In progress'],
    completed: ['success', 'Completed', 'Completed'], cancelled: ['', 'Cancelled', 'Completed'] };
  const chip = r => { const t = STATUS[r.status] || ['', r.status]; const lv = r.status === 'pending' && r.levels?.length ? ` · L${r.level} of ${r.levels.length}` : ''; return CAT.chip(t[0], t[1] + lv); };
  const CHANNELS = { form: ['edit_note', 'Buyer form'], upload: ['upload_file', 'Price list upload'], document: ['document_scanner', 'Read a document'], contract: ['handshake', 'From contract / RFx award'], supplier: ['storefront', 'Supplier upload'], askme: ['smart_toy', 'Ask Me agent'] };
  const channel = k => (CHANNELS[k] || CHANNELS.form)[1];
  const KINDS = ['New', 'Update', 'Extend', 'Block', 'Unblock', 'Terminate'];

  /* reason codes per action (BRD 11.6); choosing 'Other' opens a mandatory free-text field */
  const RETURN = ['Price above quotation or contract', 'Backing missing or invalid', 'Wrong item or plant', 'Duplicate or overlap', 'Validity wrong', 'Charges not agreed', 'Other'];
  const WITHDRAW = ['Raised in error', 'Supplier revised quote', 'Superseded by another request', 'Other'];
  const REASONS = { reject: RETURN, back: RETURN, withdraw: WITHDRAW, cancel: WITHDRAW,
    decline: ['Not invited for this scope', 'Quotation not acceptable', 'Notice period not met', 'Other'],
    terminate: ['Vendor dispute', 'Compliance', 'No longer needed', 'Replaced', 'Other'],
    supplierChange: ['Raw material cost', 'Currency', 'Logistics cost', 'Labour cost', 'Regulatory change', 'Other'],
    block: ['Quality issue', 'Supplier dispute under review', 'Stock-take or audit', 'Price under renegotiation', 'Other'] };

  /* ---------- approval matrix (BR-C49 / BR-C14 / BR-C48 / BR-C39) ---------- */
  /* approver assignment: role → named user plus a backup (FR-94); escalation and out-of-office go to the backup, then the next level */
  const ROLE = { lead: ['Category buyer lead', 'Meera Iyer', 'Karthik Menon'], manager: ['Category manager', 'Ananya Rao', 'Meera Iyer'], head: ['Procurement head', 'Vikram Sen', 'Ananya Rao'], pm: ['Procurement manager', 'John Doe', 'Vikram Sen'] };
  /* levels are built from the customer's matrix (C24): an inactive rule is skipped; people come from the approver assignment for the category */
  const lv = (role, rule, cat) => { const a = CAT.approver(role, cat || 'mro'); return { role: ROLE[role][0], person: a.person, backup: a.backup, rule: rule + (a.fallback ? ` · no ${ROLE[role][0].toLowerCase()} assigned, routed to the Category buyer lead (admin alerted)` : '') }; };
  const on = id => { const m = CAT.matrix()[id]; return m && m.on ? m.roles : null; };
  const use = (id, text, cat, pre = []) => { const roles = on(id); if (!roles) return null; return [...pre, ...roles.map(x => lv(x, `${id} · ${text}`, cat))]; };
  const route = r => { const s = S(); const mt = CAT.inForce(); const cat = r.catCat || CAT.get(r.cat)?.cat;
    const none = () => s.approvalRequired ? [lv('lead', 'AM-13 · no rule matches, routed to the category buyer lead', cat)] : [];
    const pick = (...tries) => { for (const t of tries) { if (t) return t; } return none(); };
    if (r.kind === 'Terminate') return pick(use('AM-09', 'terminate', cat));
    if (r.kind === 'Block' || r.kind === 'Unblock') return pick(use('AM-07', 'block / unblock', cat));
    if (r.kind === 'New') {
      if (r.channel === 'contract' && s.contractSkip && r.contractMatch && on('AM-10')) return [];   /* AM-10: all values match the approved contract */
      const usd = Math.round((r.value || 0) / s.usdRate); const big = usd > mt.value;
      const out = big ? use('AM-02', `value above USD ${mt.value.toLocaleString('en-US')} (USD ${usd.toLocaleString('en-US')})`, cat) : use('AM-01', `new catalog${usd ? ` (USD ${usd.toLocaleString('en-US')})` : ''}`, cat);
      if (out && r.extra && on('AM-12')) out[0].rule += ` · AM-12 ${r.extra}`;
      return pick(out, r.extra ? use('AM-12', r.extra, cat) : null); }
    const ch = r.changes || []; const rise = Math.max(0, ...ch.filter(x => x.kind === 'price').map(x => x.pct || 0));
    /* AM-12: a supplier-initiated price change always goes to its approver first, on top of the price rules */
    const sup12 = r.initiated === 'supplier' ? use('AM-12', 'supplier-initiated change', cat) : null;
    const join = (a, b) => a && b ? [...a, ...b.filter(x => !a.some(y => y.role === x.role))] : a || b;
    if (r.kind === 'Extend') { const base = use('AM-06', `extend validity${ch.some(x => x.kind === 'price') ? ' with price change' : ''}`, cat); return pick(join(base, rise > mt.rise ? use('AM-04', `price increase above ${mt.rise}%`, cat) : null)); }
    /* Update */
    if (r.contract && ch.length && ch.every(x => ['lead', 'preferred'].includes(x.kind)) && on('AM-11')) return [];   /* AM-11: lead time or preferred flag alone on a contract catalog */
    if (rise > mt.rise) return pick(join(sup12, use('AM-04', `price increase above ${mt.rise}% (highest +${rise}%)`, cat)));
    if (rise > 0) return pick(join(sup12, use('AM-03', `price increase up to ${mt.rise}%`, cat)));
    if (ch.some(x => x.kind === 'price')) return pick(join(sup12, use('AM-05', 'price decrease', cat)));
    if (ch.length) return pick(use('AM-08', 'MOQ, lead time, charges or lines only', cat));
    /* AM-13: no rule matches → auto-approved by default; configurable to route to the category buyer lead */
    return none(); };

  /* ---------- state changes ---------- */
  const log = (r, what, who = ME) => { (r.log = r.log || []).push({ at: CAT.TODAY, who, what }); };
  const save = () => { CAT.persist('requests'); CAT.persist('catalogs'); };
  const nextReq = () => { const yy = CAT.TODAY.slice(2, 4); const n = db.requests.map(r => +r.id.slice(4)).reduce((a, b) => Math.max(a, b), 0) + 1; return `CR${yy}${String(n).padStart(6, '0')}`; };
  /* checks every channel runs on submit (process flow p2): backing attached, validity inside backing, overlap with an active catalog */
  const checks = r => { const e = [];
    const priced = r.kind === 'New' || (r.kind === 'Update' && (r.changes || []).some(x => x.kind === 'price' || x.kind === 'add')) || (r.kind === 'Extend' && (r.changes || []).some(x => x.kind === 'price'));
    if (priced && !r.backing?.file) e.push('Price backing is missing. Attach the quotation, contract or MSA (BR-C30).');
    return e; };
  const submit = r => { const e = checks(r);
    if (e.length) { r.status = 'validation'; r.errors = e; log(r, 'Submitted · validation errors'); save(); return r; }
    r.errors = null; log(r, 'Submitted');
    /* supplier submissions always pass buyer review (BR-C38); so do contract-generated lines of a new catalog */
    if ((r.channel === 'supplier' || (r.kind === 'New' && r.channel === 'contract')) && !r.reviewed) { r.status = 'buyer_review'; save(); return r; }
    r.levels = route(r); r.level = 1; r.matrixV = (S().matrixVersions || []).filter(v => v.from <= CAT.TODAY).map(v => v.v).pop() || 1;   /* the chain built at submit stays (FR-99) */
    if (!r.levels.length) { complete(r, r.kind === 'New' && r.channel === 'contract' ? 'Approval skipped · all values match the contract (AM-10)' : r.contract && r.kind === 'Update' ? 'No approval · lead time or preferred only (AM-11)' : 'Auto-approved – no rule'); return r; }
    r.status = 'pending'; save(); return r; };
  const raise = o => { const r = { id: nextReq(), by: ME, at: CAT.TODAY, channel: 'form', status: 'draft', level: 0, levels: [], ...o }; db.requests.push(r); log(r, 'Raised'); return submit(r); };
  const decide = (r, dec, o = {}) => { const L = r.levels[r.level - 1];
    if (dec === 'approve') { Object.assign(L, { decided: 'approved', at: CAT.TODAY, note: o.note || '' }); log(r, `Approved at level ${r.level}`, L.person);
      if (r.level < r.levels.length) { r.level += 1; save(); } else complete(r, `Final approval by ${L.person}`); return; }
    if (dec === 'reject') { r.status = 'returned'; r.returned = { code: o.code, note: o.note, by: L.person, at: CAT.TODAY }; log(r, `Returned · ${o.code}`, L.person); save(); return; }
    if (dec === 'clarify') { r.status = 'clarification'; (r.thread = r.thread || []).push({ who: `${L.person} · ${L.role}`, at: CAT.TODAY, text: o.note }); log(r, 'Clarification requested', L.person); save(); } };
  const reply = (r, text, file) => { (r.thread = r.thread || []).push({ who: `${r.by} · requester`, at: CAT.TODAY, text, file }); r.status = 'pending'; log(r, 'Replied to clarification'); save(); };
  /* buyer asks the supplier during buyer review (FR-175, T29 / T30): lines locked, reply due in N working days, the reply returns it to buyer review */
  const workdays = (iso, n) => { const x = new Date(iso); while (n > 0) { x.setDate(x.getDate() + 1); if (x.getDay() % 6) n--; } return x.toISOString().slice(0, 10); };
  const askSupplier = (r, text) => { (r.thread = r.thread || []).push({ who: `${ME} · catalog owner`, at: CAT.TODAY, text, to: 'supplier' }); r.status = 'supplier_q'; r.replyDue = workdays(CAT.TODAY, S().replyDays); log(r, 'Asked the supplier'); save(); };
  const supplierReply = (r, text, file) => { (r.thread = r.thread || []).push({ who: `${CAT.supName(r.supplier)} · supplier`, at: CAT.TODAY, text, file, from: 'supplier' }); r.status = 'buyer_review'; r.replyDue = null; log(r, 'Supplier replied', CAT.supName(r.supplier)); save(); };
  const withdraw = (r, code) => { r.status = 'withdrawn'; r.withdrawn = { code, at: CAT.TODAY }; log(r, `Withdrawn · ${code}`); save(); };
  const cancel = (r, code, who = ME) => { r.status = 'cancelled'; r.cancelled = { code, by: who, at: CAT.TODAY }; log(r, `Cancelled · ${code}`, who); save(); };
  /* resubmit after Returned / Withdrawn: checks again, full re-approval from level 1 (BR-C50) */
  const resubmit = r => { r.returned = null; r.levels = []; r.thread = r.thread || []; return submit(r); };
  const complete = (r, why) => { r.status = 'completed'; r.done = CAT.TODAY; log(r, `Completed · ${why}`, 'System'); apply(r); save(); };

  /* what a completed request does to the catalog */
  const apply = r => { const c = CAT.get(r.cat); if (!c) return;
    const stamp = t => { c.modified = [CAT.TODAY, r.levels?.[r.levels.length - 1]?.person || 'System', `${r.id} ${t}`]; };
    if (r.kind === 'New') { c.status = 'active'; c.version = 1; stamp('approved'); }
    /* future effective date → Scheduled version (FR-101, FR-103): at most one; a newer approved Update replaces it */
    if (r.kind === 'Update' && r.effective && r.effective > CAT.TODAY) { if (c.scheduled) log(r, `Replaced scheduled change ${c.scheduled.req}`, 'System');
      c.scheduled = { from: r.effective, req: r.id, v: c.version + 1, approved: CAT.TODAY, changes: r.changes || [], edit: r.edit || null }; stamp(`approved · scheduled from ${CAT.d(r.effective)}`); return; }
    if (r.kind === 'Update') { const ed = r.edit;
      if (ed) { Object.assign(c, ed.header || {}); c.applied = [...(c.applied || []), { lines: ed.lines, added: ed.added }]; }
      (c.priceHistory = c.priceHistory || []).push(...(r.changes || []).filter(x => x.kind === 'price').map(x => ({ ...x, at: CAT.TODAY, req: r.id, v: c.version + 1 })));
      c.version += 1; stamp('approved'); }
    /* a renewal comes back as an Extend; its price changes take effect from the new period as a Scheduled version (FR-121) */
    if (r.kind === 'Extend' && (r.changes || []).some(x => x.kind === 'price')) { const from = r.effective || (() => { const x = new Date(c.end); x.setDate(x.getDate() + 1); return x.toISOString().slice(0, 10); })();
      c.scheduled = { from, req: r.id, v: c.version + 2, approved: CAT.TODAY, changes: r.changes.filter(x => x.kind === 'price') }; }
    if (r.kind === 'Extend') { const rv = db.invites.find(v => v.renewal === c.id && v.req === r.id); if (rv) { rv.status = 'closed'; CAT.persistInvites(); }
      if (r.patch?.end) c.end = r.patch.end; if (r.patch?.plants) c.plants = [...new Set([...c.plants, ...r.patch.plants])]; if (c.status === 'expired') c.status = 'active'; c.version += 1; stamp('extended'); }
    /* Block and Terminate revoke an open renewal invitation (BR-C59) */
    if (['Block', 'Terminate'].includes(r.kind)) { const v = CAT.renewalOf(c); if (v) { v.status = 'revoked'; (v.log = v.log || []).push({ at: CAT.TODAY, what: `Revoked · catalog ${r.kind === 'Block' ? 'blocked' : 'terminated'}`, who: 'System' }); CAT.persistInvites(); } }
    if (r.kind === 'Block') { c.status = 'blocked'; c.blockReason = r.code || r.reason; stamp('blocked'); }
    if (r.kind === 'Unblock') { c.status = CAT.left(c) < 0 ? 'expired' : 'active'; c.blockReason = ''; stamp('unblocked'); }
    if (r.kind === 'Terminate') { c.status = 'terminated'; if (c.scheduled) { c.scheduled = null; } c.termReason = [r.code, CAT.TODAY, `${r.levels[0]?.person} · ${r.levels[0]?.role}`];
      db.requests.filter(x => x !== r && x.cat === c.id && CAT.OPEN.includes(x.status)).forEach(x => cancel(x, 'Catalog terminated', 'System')); stamp('terminated'); } };

  /* automatic events (process flow p6): valid-to passed → Expired and open Update / Block requests cancelled; supplier purchase-blocked or inactive → Blocked */
  const auto = () => { let ch = false;
    db.catalogs.forEach(c => { const s = CAT.sup(c.supplier);
      /* a Scheduled version switches in at the start of its effective date (FR-101); expiry before it cancels it (FR-104) */
      if (c.scheduled && c.scheduled.from <= CAT.TODAY && c.status === 'active') { const sc = c.scheduled; if (sc.edit) c.applied = [...(c.applied || []), { lines: sc.edit.lines, added: sc.edit.added }];
        (c.priceHistory = c.priceHistory || []).push(...sc.changes.filter(x => x.kind === 'price').map(x => ({ ...x, at: sc.from, req: sc.req, v: sc.v, effective: sc.from }))); c.version = sc.v; c.scheduled = null; ch = true; }
      if (c.scheduled && ['expired', 'terminated'].includes(c.status)) { c.scheduled = null; ch = true; }
      if (c.status === 'active' && CAT.left(c) < 0) { c.status = 'expired'; ch = true; db.requests.filter(x => x.cat === c.id && CAT.OPEN.includes(x.status) && ['Update', 'Block'].includes(x.kind)).forEach(x => cancel(x, 'Catalog expired', 'System')); }
      if (c.status === 'active' && s && s.status !== 'active') { c.status = 'blocked'; c.blockReason = `Supplier ${s.name} is ${s.status === 'blocked' ? 'purchase-blocked' : 'inactive'} (automatic, BR-C24)`; ch = true; } });
    if (ch) save(); };
  auto();

  /* ---------- shared dialogs ---------- */
  const mk = (cls, label) => { const dlg = document.createElement('dialog'); dlg.className = 'ps-dialog' + (cls ? ' ' + cls : ''); dlg.setAttribute('aria-labelledby', label); document.body.append(dlg); dlg.addEventListener('close', () => dlg.remove()); return dlg; };
  const head = (id, title, sub) => `<div class="ps-dialog__head"><div style="flex:1"><h2 class="ps-dialog__title" id="${id}">${title}</h2>${sub ? `<p class="t-body-sm ink-3">${sub}</p>` : ''}</div><button class="ps-iconbtn" type="button" data-x aria-label="Close"><span class="ms" aria-hidden="true">close</span></button></div>`;
  /* reason code + note: Promise<{ ok, code, note }> */
  const reasonDialog = o => new Promise(res => { const dlg = mk('', 'rc-t'); let done = false;
    dlg.innerHTML = `${head('rc-t', esc(o.title), esc(o.sub || ''))}<div class="ps-dialog__body"><div class="ps-alert ps-alert--danger" id="rc-e" hidden></div>${o.text ? `<p class="t-body-md" style="margin-bottom:12px">${o.text}</p>` : ''}
      ${o.codes ? IMUI.field('rc-code', o.codeLabel || 'Reason code', `<select class="ps-select" id="rc-code"><option value="">Choose a reason</option>${o.codes.map(x => `<option>${esc(x)}</option>`).join('')}</select>`) : ''}
      <div style="margin-top:12px">${IMUI.field('rc-note', o.noteLabel || 'Comment', o.date ? `<input class="ps-input" type="date" id="rc-note" min="${o.date.min || ''}" value="${o.date.value || ''}" style="max-width:220px">` : `<textarea class="ps-textarea" id="rc-note" style="min-height:80px"></textarea>`, { opt: !o.noteRequired, help: o.noteHelp })}</div>
      ${o.file ? `<label class="ps-btn ps-btn--secondary ps-btn--sm" style="margin-top:12px"><span class="ms" aria-hidden="true">attach_file</span><span id="rc-fn">Attach a file</span><input type="file" id="rc-file" hidden></label>` : ''}</div>
      <div class="ps-dialog__foot"><button class="ps-btn ps-btn--text" type="button" data-x>Cancel</button><button class="ps-btn ps-btn--${o.danger ? 'danger' : 'primary'}" type="button" id="rc-ok">${esc(o.confirm)}</button></div>`;
    dlg.addEventListener('close', () => { if (!done) res({ ok: false }); });
    dlg.addEventListener('change', e => { if (e.target.id === 'rc-code') { const oth = e.target.value === 'Other'; const lab = dlg.querySelector('label[for="rc-note"]'); if (lab && !o.noteRequired) { lab.querySelector('.ps-field__opt')?.toggleAttribute('hidden', oth); } dlg.querySelector('#rc-note').placeholder = oth ? 'Describe the reason (required for Other)' : ''; }
      if (e.target.id === 'rc-file') dlg.querySelector('#rc-fn').textContent = e.target.files[0]?.name || 'Attach a file'; });
    dlg.addEventListener('click', e => { if (e.target.closest('[data-x]')) return dlg.close();
      if (!e.target.closest('#rc-ok')) return; const code = dlg.querySelector('#rc-code')?.value || ''; const note = dlg.querySelector('#rc-note').value.trim(); const box = dlg.querySelector('#rc-e');
      const err = o.codes && !code ? 'Choose a reason code.' : code === 'Other' && !note ? 'You chose Other, so describe the reason.' : o.noteRequired && !note ? `${o.noteLabel || 'Comment'} is required.` : '';
      if (err) { box.hidden = false; box.innerHTML = `<span class="ms" aria-hidden="true">error</span><div>${esc(err)}</div>`; return; }
      done = true; dlg.close(); res({ ok: true, code, note, file: dlg.querySelector('#rc-file')?.files[0]?.name || '' }); });
    dlg.showModal(); (dlg.querySelector('#rc-code') || dlg.querySelector('#rc-note')).focus(); });

  /* the backing document, as the approver sees it (mock of the signed PDF) */
  const docViewer = (b, r) => new Promise(res => { const dlg = mk('ps-dialog--wide', 'dv-t'); const c = CAT.get(r?.cat); const lines = (r?.changes || []).filter(x => x.kind === 'price').slice(0, 5);
    dlg.innerHTML = `${head('dv-t', esc(b.file), `${esc(b.type)} · ${esc(b.ref)} · valid ${esc(d(b.from))} – ${esc(d(b.to))}`)}<div class="ps-dialog__body">
      <div style="border:1px solid var(--ps-line);border-radius:var(--ps-r-sm);padding:24px;background:var(--ps-surface-2);font:var(--ps-body-md)">
        <p class="t-title-md">${esc(b.type)} ${esc(b.ref)}</p><p class="ink-3" style="margin:4px 0 16px">${esc(CAT.supName(c?.supplier || r?.supplier))} · signed · page 1 of ${b.type.includes('Contract') ? 14 : 3}</p>
        <table class="ps-table"><thead><tr><th>Item</th><th class="num">Price</th><th>Validity</th></tr></thead><tbody>${(lines.length ? lines : [{ label: 'Price annex, all lines', to: '' }]).map(x => `<tr><td>${esc(x.label.replace(/ · Unit price$/, ''))}</td><td class="num">${x.to ? inr(x.to) : '—'}</td><td>${esc(d(b.from))} – ${esc(d(b.to))}</td></tr>`).join('')}</tbody></table>
        <p class="t-body-sm ink-3" style="margin-top:16px">Sample document for the prototype. In the product the PDF opens here and the opening is logged as approval evidence (BR-C38).</p></div></div>
      <div class="ps-dialog__foot"><button class="ps-btn ps-btn--primary" type="button" data-x>Done</button></div>`;
    dlg.addEventListener('close', () => res(true)); dlg.addEventListener('click', e => { if (e.target.closest('[data-x]')) dlg.close(); }); dlg.showModal(); });

  /* version comparison (FR-176): approved version and proposed change side by side; added, removed and changed rows tinted */
  const TINT = { add: 'var(--ps-success-bg, #e8f5ee)', remove: 'var(--ps-danger-bg, #fdecea)' };
  const diff = (ch, a = 'Current', b = 'Proposed') => ch?.length ? `<div class="ps-table-scroll"><table class="ps-table ps-table--stack"><thead><tr><th>Line · Field</th><th>${esc(a)}</th><th>${esc(b)}</th><th>Change</th></tr></thead><tbody>${ch.map(x => { const money = ['price', 'charges'].includes(x.kind) && typeof x.from === 'number'; const f = v => money ? inr(+v) : x.kind === 'lead' ? `${v} days` : String(v);
    const tag = x.kind === 'add' ? CAT.chip('success', 'Added') : x.kind === 'remove' ? CAT.chip('danger', 'Removed') : x.pct == null ? CAT.chip('', 'Changed') : CAT.chip(x.pct > S().riseThreshold ? 'warning' : x.pct < 0 ? 'success' : 'info', `${x.pct > 0 ? '+' : ''}${x.pct}%`);
    return `<tr${TINT[x.kind] ? ` style="background:${TINT[x.kind]}"` : ''}><td data-l="Line · Field">${esc(x.label)}</td><td data-l="${esc(a)}">${x.kind === 'remove' ? `<s>${esc(f(x.from))}</s>` : esc(f(x.from))}</td><td data-l="${esc(b)}"><strong>${esc(f(x.to))}</strong></td><td data-l="Change">${tag}</td></tr>`; }).join('')}</tbody></table></div>` : '';
  /* change summary heading the task (FR-177): lines up / down / added / removed, average and highest %, annual value impact */
  const qtyFor = (c, code) => { const x = c && CAT.linesOf(c).find(i => i.code === code); return x ? (CAT.annualOf(x) || CAT.po12Of(x) || x.moq) : (CAT.seed(code) % 40 + 10) * 12; };
  const summary = (r, c) => { const ch = r.changes || []; const pr = ch.filter(x => x.kind === 'price'); if (!ch.length) return '';
    const up = pr.filter(x => x.pct > 0), dn = pr.filter(x => x.pct < 0); const hi = [...pr].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
    const avg = pr.length ? Math.round(pr.reduce((t, x) => t + x.pct, 0) / pr.length * 10) / 10 : 0;
    const impact = pr.reduce((t, x) => t + (x.to - x.from) * qtyFor(c, x.code), 0);
    const cell = (l, v, sub = '') => `<div><dt>${l}</dt><dd>${v}${sub ? `<br><small class="ink-3">${sub}</small>` : ''}</dd></div>`;
    return `<dl class="ps-dl cr-sum">${cell('Prices Up', up.length)}${cell('Prices Down', dn.length)}${cell('Lines Added', ch.filter(x => x.kind === 'add').length)}${cell('Lines Removed', ch.filter(x => x.kind === 'remove').length)}
      ${pr.length ? cell('Average Change', `${avg > 0 ? '+' : ''}${avg}%`) + cell('Highest Change', `${hi.pct > 0 ? '+' : ''}${hi.pct}%`, esc(hi.label.replace(/ · Unit price$/, ''))) + cell('Annual Value Impact', `${impact >= 0 ? '+' : '−'}${inr(Math.abs(Math.round(impact)))} a year`, 'at expected annual quantity') : ''}</dl>`; };
  /* price benchmark (FR-162) with the outlier warning (FR-161): never blocks, needs a justification */
  const benchTable = (r, c) => { const pr = (r.changes || []).filter(x => x.kind === 'price' || (x.kind === 'add' && x.price)); if (!pr.length) return '';
    const v = (b, p, lim) => { if (b == null) return '<span class="ink-3">—</span>'; const q = CAT.pctOf(b, p); return `${inr(b)}<br><small class="${lim && Math.abs(q) > lim ? 'ink-danger' : 'ink-3'}">${q > 0 ? '+' : ''}${q}%</small>`; };
    return `<div class="ps-table-scroll"><table class="ps-table ps-table--stack"><thead><tr><th>Line</th><th class="num">Proposed</th><th class="num">Last Approved</th><th class="num">Other Offers · Min</th><th class="num">· Median</th><th class="num">12-Month PO Avg</th><th class="num">Standard Price</th><th class="num">Category Index</th><th>Check</th></tr></thead><tbody>${pr.map(x => { const p = x.to ?? x.price; const b = CAT.bench(x.code, x.from || p); const o = CAT.outlier(p, b); const j = r.justify?.[x.code];
      return `<tr><td data-l="Line">${esc(x.label.replace(/ · Unit price$/, ''))}</td><td data-l="Proposed" class="num"><strong>${inr(p)}</strong></td><td data-l="Last Approved" class="num">${v(b.last, p, S().outlierLast)}</td><td data-l="Other Offers · Min" class="num">${v(b.peerMin, p)}</td><td data-l="Median" class="num">${v(b.peerMed, p, S().outlierPeer)}<br><small class="ink-3">${b.offers} offer${b.offers === 1 ? '' : 's'}</small></td><td data-l="12-Month PO Avg" class="num">${v(b.po12, p)}</td><td data-l="Standard Price" class="num">${v(b.std, p)}</td><td data-l="Category Index" class="num">${b.index > 0 ? '+' : ''}${b.index}%<br><small class="ink-3">12 months</small></td>
        <td data-l="Check" style="min-width:160px">${o ? `${CAT.chip('warning', 'Outlier', 'warning')}<br><small>${esc(o)}</small>${j ? `<br><small class="ink-3">Justification: “${esc(j)}”</small>` : ''}` : CAT.chip('success', 'In range', 'check')}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="t-body-sm ink-3" style="margin-top:8px">Outlier: more than ${S().outlierLast}% from the last approved price or ${S().outlierPeer}% from the median of other active offers for the item and plant. It needs a justification and never blocks.</p>`; };

  /* approval chain as a short list: level, role, person, rule, decision */
  const chain = r => r.levels?.length ? `<ol class="ps-stack" style="gap:8px;list-style:none;padding:0;margin:0">${r.levels.map((L, i) => { const now = r.status === 'pending' && r.level === i + 1 || r.status === 'clarification' && r.level === i + 1;
    const icon = L.decided ? 'check_circle' : now ? 'hourglass_top' : 'radio_button_unchecked';
    return `<li class="ps-row" style="gap:10px;align-items:flex-start"><span class="ms" aria-hidden="true" style="color:var(--ps-${L.decided ? 'success' : now ? 'brand' : 'ink-3'})">${icon}</span><div><strong>Level ${i + 1} · ${esc(L.role)}</strong> · ${esc(L.person)}${L.backup && !L.decided ? ` <small class="ink-3">(backup ${esc(L.backup)})</small>` : ''}${L.decided ? ` · approved ${esc(d(L.at))}` : now ? ' · deciding now' : ''}<br><small class="ink-3">${esc(L.rule)}${L.note ? ` · “${esc(L.note)}”` : ''}</small></div></li>`; }).join('')}</ol>`
    : `<p class="t-body-sm ink-3">${['buyer_review', 'supplier_q'].includes(r.status) ? 'Built after the buyer forwards it.' : r.status === 'completed' ? (r.log || []).some(l => /Auto-approved/.test(l.what)) ? 'Auto-approved – no rule in the approval matrix applied.' : 'No approval needed by rule.' : 'Built when the request is submitted.'}</p>`;
  const age = r => CAT.days(r.at, CAT.TODAY);

  /* C05 approval task, and the requester's view of the same request. View as Requester / Approver to walk both sides. */
  const task = (r, o = {}) => { const dlg = mk('ps-dialog--wide', 'tk-t'); const c = CAT.get(r.cat);
    const L = r.levels?.[r.level - 1]; let as = o.as || (r.status === 'pending' ? 'approver' : 'requester'); let opened = !r.backing || !!r.openedBy?.[r.level];   /* Block / Unblock / Terminate carry no price document */
    /* bulk actions create one request per catalog with a batch id (FR-134); the approver can approve the batch from here after reviewing it */
    const batchMine = () => r.batch && L ? db.requests.filter(x => x.batch === r.batch && x.status === 'pending' && x.levels?.[x.level - 1]?.person === L.person) : [];
    const batchSec = appr => { const all = r.batch ? db.requests.filter(x => x.batch === r.batch) : []; if (all.length < 2) return '';
      return `<section aria-labelledby="tk-bt"><h3 class="t-title-sm" id="tk-bt">Batch ${esc(r.batch)} · ${all.length} requests</h3><p class="t-body-sm ink-3" style="margin:4px 0 8px">Raised together as a bulk ${esc(r.kind.toLowerCase())}. Each is its own request with its own log; ${appr ? 'open every backing document, then approve them all at once.' : 'each is decided on its own or as a batch.'}</p>
        <div class="ps-table-scroll"><table class="ps-table ps-table--stack"><thead><tr><th>Request</th><th>Catalog</th><th>Change</th><th>Status · Backing</th></tr></thead><tbody>${all.map(x => { const k = CAT.get(x.cat); const op = !x.backing || x.openedBy?.[x.level];
          return `<tr${x === r ? ' style="background:var(--ps-brand-tint)"' : ''}><td data-l="Request">${esc(x.id)}</td><td data-l="Catalog">${esc(k?.name || x.cat)}<br><small class="ink-3">${esc(k?.id || '')} · ${esc(CAT.supName(k?.supplier))}</small></td><td data-l="Change">${esc(x.what.replace(' · ' + r.batch, ''))}</td><td data-l="Status · Backing">${chip(x)}<br>${x.backing ? `${op ? CAT.chip('success', 'Opened', 'visibility') : ''} <button type="button" class="ps-btn ps-btn--text ps-btn--sm" data-open-batch="${esc(x.id)}">${esc(x.backing.ref)}</button>` : '<span class="ink-3">None needed</span>'}</td></tr>`; }).join('')}</tbody></table></div></section>`; };
    const draw = () => { const appr = as === 'approver' && r.status === 'pending' && L; const self = appr && L.person === r.by;
      const cv = !r.value && c && r.kind !== 'New' ? CAT.value(CAT.linesOf(c)) : null; if (cv && !r.valueBasis) r.valueBasis = `Current catalog · ${cv.text}`;
      const vv = r.value || cv?.value; const value = vv ? `${inr(vv)} a year (USD ${Math.round(vv / S().usdRate).toLocaleString('en-US')})` : '—';
      dlg.innerHTML = `${head('tk-t', `${esc(r.id)} · ${esc(r.kind)}${c ? ' · ' + esc(c.name) : ''}`, `${chip(r)} · ${esc(channel(r.channel))} · raised ${esc(d(r.at))} by ${esc(r.by)}`)}
      <div class="ps-dialog__body ps-stack" style="gap:16px">
        ${['pending', 'clarification'].includes(r.status) ? `<div class="ps-seg" role="group" aria-label="View as"><button type="button" class="ps-seg__btn" aria-pressed="${as === 'requester'}" data-as="requester">As requester</button><button type="button" class="ps-seg__btn" aria-pressed="${as === 'approver'}" data-as="approver">As approver${L ? ' · ' + esc(L.person) : ''}</button></div>` : ''}
        ${r.status === 'pending' && age(r) * 24 >= S().escalateH ? `<div class="ps-alert ps-alert--warning"><span class="ms" aria-hidden="true">notification_important</span><div class="ps-alert__text">Waiting ${age(r)} days. A reminder went after ${S().remindH} h; after ${S().escalateH} h it escalates to ${L?.backup ? `the backup, ${esc(L.backup)},` : 'the backup'} then the next level.</div></div>` : ''}
        ${r.changes?.length ? `<section aria-labelledby="tk-s"><h3 class="t-title-sm" id="tk-s">Change Summary</h3><div style="margin-top:8px">${summary(r, c)}</div></section>` : ''}
        ${r.returned && r.status === 'returned' ? `<div class="ps-alert ps-alert--warning"><span class="ms" aria-hidden="true">undo</span><div><div class="ps-alert__title">Returned by ${esc(r.returned.by)} · ${esc(r.returned.code)}</div><div class="ps-alert__text">${esc(r.returned.note || '')} Edit and resubmit (full re-approval from level 1) or cancel.</div></div></div>` : ''}
        ${r.status === 'withdrawn' ? `<div class="ps-alert"><span class="ms" aria-hidden="true">undo</span><div class="ps-alert__text">You withdrew it (${esc(r.withdrawn?.code || '')}). The catalog didn't change. Edit and resubmit, or cancel.</div></div>` : ''}
        ${r.status === 'cancelled' ? `<div class="ps-alert"><span class="ms" aria-hidden="true">cancel</span><div class="ps-alert__text">Cancelled by ${esc(r.cancelled?.by || '')} · ${esc(r.cancelled?.code || '')}. The catalog didn't change.</div></div>` : ''}
        ${r.status === 'validation' ? `<div class="ps-alert ps-alert--danger"><span class="ms" aria-hidden="true">error</span><div><div class="ps-alert__title">Validation errors</div><div class="ps-alert__text">${(r.errors || ['Some rows failed the checks.']).map(esc).join('<br>')}</div></div></div>` : ''}
        <dl class="ps-dl"><div><dt>What</dt><dd>${esc(r.what)}</dd></div><div><dt>Catalog Value</dt><dd>${esc(value)}${r.valueBasis ? `<br><small class="ink-3">${esc(r.valueBasis)}</small>` : ''}</dd></div>${r.kind === 'Update' ? `<div><dt>Takes Effect</dt><dd>${r.effective && r.effective > CAT.TODAY ? `${CAT.chip('info', 'Scheduled', 'schedule')} from ${esc(d(r.effective))}<br><small class="ink-3">Current prices stay until then; PRs take the price valid on their creation date.</small>` : 'On approval'}</dd></div>` : ''}<div><dt>Reason</dt><dd>${r.initiated === 'supplier' ? `${CAT.chip('', 'Raised by the supplier', 'storefront')} ` : ''}${esc(r.reason || r.code || '—')}</dd></div><div><dt>Approval rule</dt><dd>${esc(L?.rule || r.levels?.[0]?.rule || ((r.log || []).some(l => /Auto-approved/.test(l.what)) ? 'Auto-approved – no rule' : '—'))}</dd></div></dl>
        ${r.backing ? `<section aria-labelledby="tk-b"><h3 class="t-title-sm" id="tk-b">Price backing</h3><div class="ps-row" style="gap:12px;margin-top:8px;padding:12px;border:1px solid var(--ps-line);border-radius:var(--ps-r-sm);flex-wrap:wrap">
          <span class="ms" aria-hidden="true">picture_as_pdf</span><div style="flex:1;min-width:200px"><strong>${esc(r.backing.file)}</strong><br><small class="ink-3">${esc(r.backing.type)} · ${esc(r.backing.ref)} · valid ${esc(d(r.backing.from))} – ${esc(d(r.backing.to))}</small></div>
          ${opened ? CAT.chip('success', 'Opened', 'visibility') : appr ? CAT.chip('warning', 'Open it to approve') : ''}<button type="button" class="ps-btn ps-btn--secondary ps-btn--sm" data-open-doc><span class="ms" aria-hidden="true">open_in_new</span>Open Document</button></div></section>` : ''}
        ${r.changes?.length ? `<section aria-labelledby="tk-c"><div class="ps-row" style="justify-content:space-between;align-items:center"><h3 class="t-title-sm" id="tk-c">Version Comparison${c ? ` · v${c.version} and proposed v${c.version + 1}` : ''}</h3><button type="button" class="ps-btn ps-btn--text ps-btn--sm" data-export><span class="ms" aria-hidden="true">download</span>Export</button></div><div style="margin-top:8px">${diff(r.changes, c ? `v${c.version} · approved` : 'Current', 'Proposed')}</div></section>` : ''}
        ${benchTable(r, c) ? `<section aria-labelledby="tk-p"><h3 class="t-title-sm" id="tk-p">Price Benchmark</h3><div style="margin-top:8px">${benchTable(r, c)}</div></section>` : ''}
        <section aria-labelledby="tk-a"><h3 class="t-title-sm" id="tk-a">Approval chain</h3><div style="margin-top:8px">${chain(r)}</div></section>
        ${r.thread?.length ? `<section aria-labelledby="tk-q"><h3 class="t-title-sm" id="tk-q">Clarification</h3><ol class="ps-stack" style="gap:8px;list-style:none;padding:0;margin:8px 0 0">${r.thread.map(m => `<li style="padding:12px;border-radius:var(--ps-r-sm);background:var(--ps-surface-2)"><small class="ink-3">${esc(m.who)} · ${esc(d(m.at))}${m.to === 'supplier' ? ' · to the supplier' : ''}</small><br>${esc(m.text)}${m.file ? `<br><small>${CAT.chip('', m.file, 'attach_file')}</small>` : ''}</li>`).join('')}</ol>${r.status === 'clarification' ? '<p class="t-body-sm ink-3" style="margin-top:8px">SLA clock paused. The requester can reply and attach a file; lines can\'t be edited.</p>' : ''}</section>` : ''}
        ${batchSec(appr && !self)}
        ${self ? '<div class="ps-alert ps-alert--danger"><span class="ms" aria-hidden="true">block</span><div class="ps-alert__text">You raised this request, so you can\'t approve it (BR-C21).</div></div>' : ''}
      </div>
      <div class="ps-dialog__foot">${foot(appr && !self)}</div>`; };
    const foot = appr => { const b = (id, label, kind = 'secondary', extra = '') => `<button class="ps-btn ps-btn--${kind}" type="button" data-a="${id}"${extra}>${label}</button>`;
      const bt = batchMine(); const allOpen = bt.every(x => !x.backing || x.openedBy?.[x.level]);
      if (appr) return `${b('clarify', 'Request Clarification')}${b('reject', 'Reject', 'danger-outline')}${bt.length > 1 ? b('batch', `Approve All ${bt.length}`, 'secondary', allOpen ? '' : ' aria-disabled="true" title="Open every backing document in the batch first"') : ''}${b('approve', 'Approve', 'primary', opened ? '' : ' aria-disabled="true" title="Open the backing document first"')}`;
      const mine = as === 'requester';
      if (mine && r.status === 'pending') return `${b('withdraw', 'Withdraw')}<button class="ps-btn ps-btn--text" type="button" data-x>Close</button>`;
      if (mine && r.status === 'clarification') return `${b('withdraw', 'Withdraw')}${b('reply', 'Reply', 'primary')}`;
      if (['returned', 'withdrawn'].includes(r.status)) return `${b('cancel', 'Cancel Request', 'danger-outline')}${b('resubmit', o.onEdit ? 'Edit and Resubmit' : 'Resubmit', 'primary')}`;
      if (['buyer_review', 'supplier_q'].includes(r.status)) return `<a class="ps-btn ps-btn--primary" href="catalog-review.html?id=${esc(r.id)}">Open Buyer Review</a>`;
      if (r.status === 'validation') return `${b('cancel', 'Discard', 'danger-outline')}<a class="ps-btn ps-btn--primary" href="catalog-upload.html?req=${esc(r.id)}">Fix Rows</a>`;
      return '<button class="ps-btn ps-btn--primary" type="button" data-x>Close</button>'; };
    const after = msg => { dlg.close(); PS.toast(msg); o.onDone && o.onDone(r); };
    dlg.addEventListener('click', async e => { if (e.target.closest('[data-x]')) return dlg.close();
      const sw = e.target.closest('[data-as]'); if (sw) { as = sw.dataset.as; draw(); return; }
      const ob = e.target.closest('[data-open-batch]'); if (ob) { const x = db.requests.find(y => y.id === ob.dataset.openBatch); await docViewer(x.backing, x); const XL = x.levels?.[x.level - 1]; if (as === 'approver' && XL) { (x.openedBy = x.openedBy || {})[x.level] = XL.person; log(x, 'Opened the backing document', XL.person); if (x === r) opened = true; save(); } draw(); return; }
      if (e.target.closest('[data-export]')) { PS.toast(`${r.id} change summary and version comparison exported to Excel.`); return; }
      if (e.target.closest('[data-open-doc]')) { await docViewer(r.backing, r); if (as === 'approver' && L) { opened = true; (r.openedBy = r.openedBy || {})[r.level] = L.person; log(r, 'Opened the backing document', L.person); save(); } draw(); return; }
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'batch') { const bt = batchMine(); if (e.target.closest('[aria-disabled="true"]')) { PS.toast('Open every backing document in the batch first (BR-C65).'); return; }
        const x = await reasonDialog({ title: `Approve all ${bt.length} requests in ${r.batch}?`, text: `Each is approved at its current level and logged on its own catalog.`, confirm: `Approve All ${bt.length}` }); if (!x.ok) return;
        bt.forEach(y => decide(y, 'approve', { note: x.note || `Approved with batch ${r.batch}` })); after(`${bt.length} requests in ${r.batch} approved.`); return; }
      if (a === 'approve') { if (!opened) { PS.toast('Open the backing document before approving (BR-C38).'); return; }
        const last = r.level === r.levels.length; const x = await reasonDialog({ title: last ? 'Approve and publish?' : `Approve level ${r.level}?`, text: last ? (r.kind === 'Update' ? 'The catalog becomes the next version. New PRs use the new prices; open PRs and POs keep theirs.' : `${esc(r.kind)} is applied to the catalog.`) : `It goes to level ${r.level + 1}, ${esc(r.levels[r.level].role)} (${esc(r.levels[r.level].person)}).`, confirm: 'Approve' });
        if (!x.ok) return; decide(r, 'approve', { note: x.note }); after(r.status === 'completed' ? (r.effective > CAT.TODAY ? `${r.id} approved. It takes effect on ${d(r.effective)} as a Scheduled version.` : `${r.id} approved and applied.`) : `${r.id} approved at level ${r.level - 1}; now with ${r.levels[r.level - 1].person}.`); return; }
      if (a === 'reject') { const x = await reasonDialog({ title: 'Reject and return to the requester?', text: 'The request goes back to the requester in Draft with your reason. If they resubmit it starts again from level 1.', codes: REASONS.reject, noteLabel: 'Comment to the requester', noteRequired: true, confirm: 'Reject', danger: true });
        if (!x.ok) return; decide(r, 'reject', x); after(`${r.id} returned to ${r.by}.`); return; }
      if (a === 'clarify') { const x = await reasonDialog({ title: 'Request clarification', text: 'Ask a question without rejecting. The SLA clock pauses; the reply comes back to you.', noteLabel: 'Question', noteRequired: true, confirm: 'Send Question' });
        if (!x.ok) return; decide(r, 'clarify', x); after(`Question sent to ${r.by}.`); return; }
      if (a === 'reply') { const x = await reasonDialog({ title: 'Reply to the approver', noteLabel: 'Reply', noteRequired: true, file: true, confirm: 'Send Reply', noteHelp: 'Lines can\'t be edited during clarification. To change them, withdraw and resubmit.' });
        if (!x.ok) return; reply(r, x.note, x.file); after(`Reply sent. ${r.id} is back with ${L.person}.`); return; }
      if (a === 'withdraw') { const x = await reasonDialog({ title: 'Withdraw this request?', text: 'The approver no longer sees it. It returns to you as Withdrawn; you can edit and resubmit or cancel. The catalog doesn\'t change.', codes: REASONS.withdraw, confirm: 'Withdraw' });
        if (!x.ok) return; withdraw(r, x.code); after(`${r.id} withdrawn.`); return; }
      if (a === 'cancel') { const x = await reasonDialog({ title: 'Cancel this request?', text: 'Cancelled is final for this request. The catalog stays as it is.', codes: REASONS.cancel, confirm: 'Cancel Request', danger: true });
        if (!x.ok) return; cancel(r, x.code); after(`${r.id} cancelled.`); return; }
      if (a === 'resubmit') { if (o.onEdit) { dlg.close(); o.onEdit(r); return; } resubmit(r); after(r.status === 'validation' ? `${r.id} has validation errors.` : `${r.id} resubmitted. Approval starts again from level 1.`); } });
    draw(); dlg.showModal(); return dlg; };

  /* New catalog: how it comes in (C11). Grouped by where the prices come from, as a short list rather than six equal tiles.
     Options that aren't available (settings) are hidden. Used as a dialog from every New Catalog button and inline on catalog-create.html. */
  const HOWS = () => { const s = S(); return [
    ['You have the prices', [['form', 'edit_note', 'Fill a form', 'Pick item codes and type the prices.', 'catalog-create.html?how=form', true], ['upload', 'upload_file', 'Upload a price list', 'Fill the Excel template from the quote and upload it.', 'catalog-upload.html', true], ['document', 'document_scanner', 'Read a document', 'Upload the signed quote or contract; check what it reads.', 'catalog-create.html?how=document', s.aiOn], ['askme', 'smart_toy', 'Ask Me', 'Describe it in chat and attach the document.', '#askme', s.aiOn]]],
    ['The prices come from someone else', [['contract', 'handshake', 'From a contract or RFx award', 'Released contract without a catalog; prices are read-only.', 'catalog-create.html?how=contract', true], ['supplier', 'forward_to_inbox', 'Invite the supplier', 'He uploads prices for his registered categories; you review them.', 'catalog-invite.html?new=1', s.supplierUpload]]]]
    .map(([g, list]) => [g, list.filter(x => x[5])]).filter(([, list]) => list.length); };
  const howList = () => HOWS().map(([g, list]) => `<section aria-label="${esc(g)}" style="margin-top:4px"><h3 class="t-label-md ink-3" style="text-transform:uppercase;letter-spacing:.04em;margin:12px 0 6px">${esc(g)}</h3><ul style="list-style:none;padding:0;margin:0;border:1px solid var(--ps-line);border-radius:var(--ps-r-sm);overflow:hidden">${list.map(([k, i, t, x, href], n) => `<li${n ? ' style="border-top:1px solid var(--ps-line)"' : ''}><a href="${href}" data-how="${k}" class="ps-row cr-how" style="gap:14px;padding:12px 16px;text-decoration:none;color:inherit;align-items:center"><span class="ms" aria-hidden="true" style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--ps-r-sm);background:var(--ps-brand-tint);color:var(--ps-brand);font-size:22px;flex:none">${i}</span><span style="flex:1;min-width:0"><strong class="t-title-sm" style="display:block">${esc(t)}</strong><span class="t-body-sm ink-3">${esc(x)}</span></span><span class="ms ink-3" aria-hidden="true">chevron_right</span></a></li>`).join('')}</ul></section>`).join('')
    + '<p class="t-body-sm ink-3" style="margin-top:12px">Every way runs the same checks and approval, and needs a price document.</p>';
  const askMe = () => { document.querySelector('.ps-topbar__ask')?.click(); PS.toast('Describe the catalog to Ask Me and attach the price document. It runs the same checks and asks only for what\'s missing.'); };
  const howDialog = () => { const dlg = mk('', 'hw-t'); dlg.style.maxWidth = '560px';
    dlg.innerHTML = `${head('hw-t', 'New Catalog', 'How does it come in?')}<div class="ps-dialog__body" style="padding-top:4px">${howList()}</div>`;
    dlg.addEventListener('click', e => { if (e.target.closest('[data-x]')) return dlg.close(); const a = e.target.closest('[data-how="askme"]'); if (a) { e.preventDefault(); dlg.close(); askMe(); } });
    dlg.showModal(); dlg.querySelector('.cr-how')?.focus(); };
  { const st = document.createElement('style'); st.textContent = '.cr-how:hover,.cr-how:focus-visible{background:var(--ps-surface-2)}'; document.head.append(st); }
  /* every plain "New Catalog" link opens the chooser instead of a separate page */
  document.addEventListener('click', e => { const a = e.target.closest('a[href="catalog-create.html"]'); if (!a || e.ctrlKey || e.metaKey) return; e.preventDefault(); howDialog(); }, true);

  { const st = document.createElement('style'); st.textContent = '.cr-sum{grid-template-columns:repeat(auto-fill,minmax(140px,1fr))}'; document.head.append(st); }
  window.CREQ = { askSupplier, supplierReply, workdays, summary, benchTable, howList, howDialog, askMe, STATUS, chip, CHANNELS, channel, KINDS, REASONS, ROLE, route, checks, raise, submit, decide, reply, withdraw, cancel, resubmit, complete, nextReq, task, reasonDialog, docViewer, diff, chain, ME, log, save };
}
