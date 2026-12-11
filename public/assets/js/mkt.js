/* Procuresprint — catalog marketplace for requesters (window.MKT). Classic script; needs cat.js (CAT), item-ui.js (IMUI) and ps.js (PS).
   BRD v1.1 (10 Dec), 9.16 Catalog marketplace:
   - every valid supplier offer per item for the requester's plant and groups (FR-80, FR-142, FR-181), ranked preferred → lowest total incl. charges
     for the quantity → shortest lead time (FR-81); a lapsed preferred offer falls back automatically (BR-C62); 'contract nearly used' badge (FR-111)
   - compare up to N offers (FR-143), favourites with price-change alerts (FR-145), shortlists shared read-only (FR-144), buy again at today's price
     (FR-146), team lists (FR-147), alternatives for an invalid offer (FR-148), kits that add only when every line is valid (FR-150, BR-C67)
   - cart by offer with the PO split by supplier and currency, MOQ / multiple checks and totals incl. charges (FR-149)
   - 'Can't find it? Request it' → a demand request to the category buyer (FR-184).
   Shared by the marketplace items page, the product page and My Lists. Sample data; lists are kept in localStorage. */
{
  const { esc, d, inr, db } = CAT;
  const S = () => db.settings;
  /* who is shopping: plant and requester groups decide what is visible (FR-80, BR-C73) */
  const ME = { name: 'John Doe', plant: 'Chennai', groups: ['Department · Procurement', 'Role · Site admin'] };
  const SHOP = { IT: 'it', SW: 'it', OS: 'office', MRO: 'mro', PS: 'services', FAC: 'facilities', EL: 'electrical', FUR: 'furniture', PKG: 'packaging', LAB: 'lab' };
  /* other active catalogs that sell the same kind of item (a second or third offer for it) */
  const ALT = { IT: ['CAT2600016'], SW: ['CAT2600017'], OS: ['CAT2600026'], MRO: ['CAT2600025', 'CAT2600018'], FAC: ['CAT2600023'], EL: ['CAT2600020'], FUR: ['CAT2600022'], PKG: ['CAT2600021'], LAB: ['CAT2600024'], PS: ['CAT2600027'] };
  const item = id => CAT.SHOP_ITEMS.find(x => x.id === id);
  const visible = c => c && c.plants.includes(ME.plant) && (!c.visibility?.length || c.visibility.some(g => ME.groups.includes(g)));
  /* why an offer can't be bought today, or '' */
  const invalid = c => { if (!c) return 'Catalog not found'; if (c.status !== 'active') return `Catalog ${CAT.STATUS[c.status]?.[1].toLowerCase() || c.status}`; if (CAT.left(c) < 0) return 'Catalog expired';
    const ce = CAT.ceiling(c); if (ce && ce.state === 'full' && S().ceilingAction === 'block') return `Contract ${ce.contract} is fully used`; return ''; };
  const OFFERS = {};
  const offersAll = id => { if (OFFERS[id]) return OFFERS[id]; const x = item(id); if (!x) return [];
    const base = x.catalog && CAT.get(CAT.SHOP_CATALOG[x.catalog]); const cats = [base, ...(ALT[x.cat] || []).map(CAT.get)].filter(Boolean);
    const list = [...new Set(cats)].map((c, i) => { const k = CAT.seed(x.id + c.id); const f = i ? 0.93 + (k % 14) / 100 : 1;
      return { key: `${x.id}|${c.id}`, item: x.id, cat: c.id, catalog: c, supplier: c.supplier, price: Math.round(x.price * f), moq: i ? 1 + (k % 3) : 1, mult: 1, lead: Math.max(0, x.lead + (i ? (k % 5) - 1 : 0)), warranty: x.cat === 'IT' || x.cat === 'FUR' ? (i ? 24 : 12) : 0,
        preferred: x.id === 'FAC-001' ? i === 1 : i === 0, contract: c.type === 'contract', charges: i && k % 2 ? { freight: [150, 'order'] } : {}, validTo: c.end }; });
    return (OFFERS[id] = list); };
  const offerBy = key => { const [id] = key.split('|'); return offersAll(id).find(o => o.key === key); };
  const total = (o, q) => o.price * q + CAT.chargeAmt(o, q);
  const ceilBadge = o => { const ce = CAT.ceiling(o.catalog); return ce && ce.state === 'warn' ? 'warn' : ''; };
  /* offers the requester may see, valid ones ranked first (FR-81); hidden = not visible to this requester at all */
  const offers = (id, q = 1) => { const all = offersAll(id).filter(o => visible(o.catalog)); const ok = all.filter(o => !invalid(o.catalog)), bad = all.filter(o => invalid(o.catalog));
    ok.sort((a, b) => (b.preferred - a.preferred) || (total(a, Math.max(q, a.moq)) - total(b, Math.max(q, b.moq))) || (a.lead - b.lead));
    return { ok, bad, lapsed: bad.some(o => o.preferred) }; };
  const best = (id, q = 1) => offers(id, q).ok[0] || null;
  const badges = o => [o.preferred ? CAT.chip('warning', 'Preferred', 'star') : '', o.contract ? CAT.chip('ai', 'Contract') : '', ceilBadge(o) ? CAT.chip('warning', 'Contract nearly used') : ''].filter(Boolean).join(' ');
  const qtyNote = (o, q) => q < o.moq ? `Minimum order ${o.moq}` : o.mult > 1 && q % o.mult ? `Order in steps of ${o.mult}` : '';

  /* ---------- store ---------- */
  const K = 'cat-v2:mkt:';
  const get = (k, seed) => { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) : seed; } catch { return seed; } };
  const put = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch { /* ignore */ } };
  /* favourites keep the price when saved, so a change can be flagged (FR-145) */
  const favs = () => get('favs', { 'MRO-001': { price: 1890, at: '2026-10-02' }, 'OS-001': { price: 285, at: '2026-11-10' }, 'EL-001': { price: 1450, at: '2026-09-18' } });
  const isFav = id => !!favs()[id];
  const toggleFav = id => { const f = favs(); if (f[id]) delete f[id]; else f[id] = { price: best(id)?.price || item(id).price, at: CAT.TODAY }; put('favs', f); return !!f[id]; };
  const SL0 = [{ id: 'SL-1', name: 'Pune maintenance restock', by: 'John Doe', at: '2026-11-20', keys: ['MRO-002|CAT2600003', 'MRO-001|CAT2600005', 'FAC-001|CAT2600023', 'EL-002|CAT2600009'], shared: ['Meera Iyer (PR approver)'] },
    { id: 'SL-2', name: 'Chennai office move', by: 'John Doe', at: '2026-11-28', keys: ['FUR-001|CAT2600010', 'FUR-002|CAT2600022', 'OS-002|CAT2600002'], shared: [] }];
  const shortlists = () => get('shortlists', SL0);
  const saveShortlists = v => put('shortlists', v);
  const TEAM = [{ id: 'TL-1', name: 'Plant maintenance consumables', team: 'Pune and Chennai maintenance', by: 'Rahul Verma · Category Buyer', items: [['MRO-002', 4], ['MRO-001', 10], ['EL-002', 20], ['FAC-002', 6]] },
    { id: 'TL-2', name: 'Lab weekly restock', team: 'QC lab, Chennai', by: 'Rahul Verma · Category Buyer', items: [['LAB-001', 20], ['LAB-002', 4], ['LAB-003', 1]] }];
  const KITS = [{ id: 'KIT-1', name: 'New-joiner kit', for: 'Every new hire', by: 'Rahul Verma · Category Buyer', items: [['IT-001', 1], ['OS-002', 1], ['OS-001', 2], ['PS-002', 1]] },
    { id: 'KIT-2', name: 'Designer workstation kit', for: 'Design team', by: 'Rahul Verma · Category Buyer', items: [['IT-004', 1], ['SW-002', 1], ['FUR-001', 1]] },
    { id: 'KIT-3', name: 'Washroom block refresh', for: 'Facilities', by: 'Rahul Verma · Category Buyer', items: [['FAC-003', 1], ['FAC-002', 2], ['FAC-001', 1]] }];
  /* the requester's own catalog PRs, for Buy again (FR-146) */
  const PAST = [{ pr: 'PR-2026-01390', at: '2026-10-14', lines: [['OS-001', 20, 272], ['OS-002', 2, 8750], ['PKG-002', 5, 540]] }, { pr: 'PR-2026-01242', at: '2026-08-30', lines: [['MRO-001', 6, 1890], ['EL-001', 12, 1390]] }, { pr: 'PR-2026-01105', at: '2026-07-02', lines: [['LAB-002', 3, 2100], ['IT-002', 1, 98500]] }];
  /* kit or list line: the offer it would use, or why it can't */
  const lineOffer = (id, q) => { const x = item(id); if (!x) return { why: 'Item not found' }; const o = best(id, q); if (o) return { o };
    const all = offersAll(id); const why = !all.some(z => visible(z.catalog)) ? 'Not offered to your plant or team' : invalid(all.find(z => visible(z.catalog)).catalog); return { why }; };

  /* ---------- cart: offer key → quantity ---------- */
  const cart = () => { const c = CAT.cartLoad(); let moved = false;
    Object.keys(c).forEach(k => { if (!k.includes('|')) { const o = best(k); if (o) c[o.key] = (c[o.key] || 0) + c[k]; delete c[k]; moved = true; } }); if (moved) CAT.cartSave(c); return c; };
  const add = (key, q = 1) => { const c = cart(); c[key] = (c[key] || 0) + q; if (c[key] <= 0) delete c[key]; CAT.cartSave(c); bump(); return c[key] || 0; };
  const setQty = (key, q) => { const c = cart(); if (q <= 0) delete c[key]; else c[key] = q; CAT.cartSave(c); bump(); };
  const count = () => Object.values(cart()).reduce((a, n) => a + n, 0);
  const listeners = []; const bump = () => listeners.forEach(f => f());
  const onChange = f => listeners.push(f);
  /* PO split (FR-149): one PO per supplier and currency */
  const split = () => { const c = cart(); const g = {};
    Object.entries(c).forEach(([k, q]) => { const o = offerBy(k); if (!o) return; const gk = `${o.supplier}|${o.catalog.currency}`; (g[gk] = g[gk] || { supplier: o.supplier, currency: o.catalog.currency, lines: [] }).lines.push({ o, q, x: item(o.item), note: qtyNote(o, q), bad: invalid(o.catalog) }); });
    return Object.values(g); };
  const cartHtml = () => { const G = split(); if (!G.length) return `<div class="ps-state"><div class="ps-state__art"><span class="ms" aria-hidden="true">shopping_cart</span></div><div class="ps-state__title">Your cart is empty</div><p class="ps-state__text">Add items from the marketplace. Quantities can be changed here before you create the request.</p></div>`;
    return G.map(g => { const sum = g.lines.reduce((t, l) => t + total(l.o, l.q), 0); return `<section class="mkt-po" aria-label="PO to ${esc(CAT.supName(g.supplier))}"><div class="mkt-po__head"><span class="ms" aria-hidden="true">receipt_long</span><strong>PO ${G.indexOf(g) + 1} · ${esc(CAT.supName(g.supplier))}</strong><span class="ink-3">${esc(g.currency)}</span><span class="num" style="margin-left:auto"><strong>${inr(Math.round(sum))}</strong></span></div>
      ${g.lines.map(l => `<div class="cart-line"><strong>${esc(l.x.name)}</strong><span class="num">${inr(Math.round(total(l.o, l.q)))}</span><span class="cart-line__meta">${esc(l.o.catalog.name)} · ${inr(l.o.price)} per ${esc(l.x.unit)}${Object.keys(l.o.charges).length ? ' + ' + esc(CAT.chargeText(l.o)) : ''} · ${l.o.lead ? l.o.lead + ' days' : 'instant'}${l.note ? ` · <span class="ink-${S().moqAction === 'block' ? 'danger' : 'warning'}">${esc(l.note)}</span>` : ''}${l.bad ? ` · <span class="ink-danger">${esc(l.bad)}</span>` : ''}</span>
        <span class="cart-line__qty"><span class="mk-item__qty" role="group" aria-label="Quantity of ${esc(l.x.name)}"><button class="ps-iconbtn ps-iconbtn--sm" type="button" data-mq="${esc(l.o.key)}" data-d="-1" aria-label="Remove one"><span class="ms" aria-hidden="true">remove</span></button><output>${l.q}</output><button class="ps-iconbtn ps-iconbtn--sm" type="button" data-mq="${esc(l.o.key)}" data-d="1" aria-label="Add one"><span class="ms" aria-hidden="true">add</span></button></span></span></div>`).join('')}</section>`; }).join('')
      + `<p class="t-body-sm ink-3" style="margin-top:12px">${G.length} purchase order${G.length === 1 ? '' : 's'} will be made from this request: one per supplier and currency. Prices, suppliers and charges are locked when the PR is created.</p>`; };
  const cartTotal = () => split().reduce((t, g) => t + g.lines.reduce((s, l) => s + total(l.o, l.q), 0), 0);
  const cartBlocked = () => split().some(g => g.lines.some(l => l.bad || (l.note && S().moqAction === 'block')));

  /* ---------- compare tray (FR-143) ---------- */
  const cmp = () => get('compare', []);
  const toggleCmp = key => { let c = cmp(); if (c.includes(key)) c = c.filter(k => k !== key); else { if (c.length >= S().compareLimit) { PS.toast(`Compare up to ${S().compareLimit} offers. Remove one first.`); return false; } c.push(key); } put('compare', c); tray(); bump(); return c.includes(key); };
  const tray = () => { let bar = document.getElementById('mkt-tray'); const c = cmp().filter(offerBy);
    document.body.style.paddingBottom = c.length ? '96px' : '';
    if (!c.length) { bar?.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'mkt-tray'; bar.className = 'mkt-tray'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Compare'); document.body.append(bar); }
    bar.innerHTML = `<span class="ms" aria-hidden="true">compare_arrows</span><span><strong>${c.length} to compare</strong> <small class="ink-3">up to ${S().compareLimit}</small></span><span class="mkt-tray__items">${c.map(k => { const o = offerBy(k); return `<span class="ps-chip">${esc(item(o.item).name)} · ${esc(CAT.supName(o.supplier).replace(/ India$/, ''))}<button type="button" class="mkt-x" data-uncmp="${esc(k)}" aria-label="Remove from compare"><span class="ms" aria-hidden="true">close</span></button></span>`; }).join('')}</span><button type="button" class="ps-btn ps-btn--text ps-btn--sm" data-cmpclear>Clear</button><button type="button" class="ps-btn ps-btn--primary ps-btn--sm" data-cmpopen${c.length < 2 ? ' aria-disabled="true"' : ''}>Compare</button>`; };
  const dlg = (title, sub, body, foot, wide) => { const x = document.createElement('dialog'); x.className = 'ps-dialog' + (wide ? ' ps-dialog--wide' : ''); x.setAttribute('aria-labelledby', 'mk-dt');
    x.innerHTML = `<div class="ps-dialog__head"><div style="flex:1"><h2 class="ps-dialog__title" id="mk-dt">${title}</h2>${sub ? `<p class="t-body-sm ink-3">${sub}</p>` : ''}</div><button class="ps-iconbtn" type="button" data-x aria-label="Close"><span class="ms" aria-hidden="true">close</span></button></div><div class="ps-dialog__body">${body}</div>${foot ? `<div class="ps-dialog__foot">${foot}</div>` : ''}`;
    document.body.append(x); x.showModal(); x.addEventListener('close', () => x.remove()); x.addEventListener('click', e => { if (e.target.closest('[data-x]')) x.close(); }); return x; };
  const compare = () => { let q = 1; const keys = cmp().filter(offerBy); if (keys.length < 2) { PS.toast('Pick at least two offers to compare.'); return; }
    const body = () => { const O = keys.map(offerBy); const T = O.map(o => total(o, Math.max(q, o.moq)));
      const bestOf = (vals, low = true) => { const v = vals.filter(n => n != null); const b = low ? Math.min(...v) : Math.max(...v); return vals.map(n => n === b && v.length > 1); };
      const hl = (on, s) => on ? `<strong style="color:var(--ps-success)">${s}</strong> <span class="ms" aria-label="best" style="font-size:16px;color:var(--ps-success);vertical-align:-3px">check_circle</span>` : s;
      const row = (label, cells) => `<tr><th scope="row">${label}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
      const bt = bestOf(T), bl = bestOf(O.map(o => o.lead)), bw = bestOf(O.map(o => o.warranty), false), bm = bestOf(O.map(o => o.moq));
      return `<div class="ps-row" style="gap:12px;align-items:flex-end;margin-bottom:12px">${IMUI.field('cmp-q', 'Quantity', `<input class="ps-input" type="number" min="1" id="cmp-q" value="${q}" style="max-width:120px">`, { help: 'Totals use this quantity, or the minimum order if higher.' })}</div>
        <div class="ps-table-scroll"><table class="ps-table"><thead><tr><th><span class="sr-only">Attribute</span></th>${O.map(o => `<th>${esc(item(o.item).name)}<br><small class="ink-3">${esc(CAT.supName(o.supplier))}</small></th>`).join('')}</tr></thead><tbody>
        ${row('Total for quantity', O.map((o, i) => hl(bt[i], inr(Math.round(T[i])))))}${row('Unit price', O.map(o => `${inr(o.price)} / ${esc(item(o.item).unit)}`))}${row('Charges', O.map(o => esc(CAT.chargeText(o))))}
        ${row('Minimum order · multiple', O.map((o, i) => hl(bm[i], `${o.moq} · ×${o.mult}`)))}${row('Lead time', O.map((o, i) => hl(bl[i], o.lead ? `${o.lead} days` : 'Instant')))}${row('Warranty', O.map((o, i) => hl(bw[i] && o.warranty, o.warranty ? `${o.warranty} months` : 'None')))}
        ${row('Catalog · valid to', O.map(o => `${esc(o.catalog.name)}<br><small class="ink-3">to ${esc(d(o.validTo))}</small>`))}${row('', O.map(o => badges(o) || '<span class="ink-3">—</span>'))}
        ${row('', O.map(o => invalid(o.catalog) ? `<span class="ink-danger">${esc(invalid(o.catalog))}</span>` : `<button type="button" class="ps-btn ps-btn--primary ps-btn--sm" data-cadd="${esc(o.key)}">Add to Cart</button> <button type="button" class="ps-btn ps-btn--text ps-btn--sm" data-uncmp="${esc(o.key)}">Remove</button>`))}</tbody></table></div>`; };
    const x = dlg('Compare Offers', `Best value per row is marked. Totals include charges.`, `<div id="cmp-b">${body()}</div>`, '<button class="ps-btn ps-btn--primary" type="button" data-x>Done</button>', true);
    x.addEventListener('input', e => { if (e.target.id === 'cmp-q') { q = Math.max(1, +e.target.value || 1); const p = e.target.selectionStart; x.querySelector('#cmp-b').innerHTML = body(); const i = x.querySelector('#cmp-q'); i.focus(); try { i.setSelectionRange(p, p); } catch { /* number */ } } });
    x.addEventListener('click', e => { const a = e.target.closest('[data-cadd]'); if (a) { add(a.dataset.cadd, Math.max(q, offerBy(a.dataset.cadd).moq)); PS.toast('Added to cart.'); return; }
      const r = e.target.closest('[data-uncmp]'); if (r) { const k = r.dataset.uncmp; keys.splice(keys.indexOf(k), 1); toggleCmp(k); if (keys.length < 2) x.close(); else x.querySelector('#cmp-b').innerHTML = body(); } }); };

  /* ---------- shortlist picker (FR-144) ---------- */
  const toShortlist = key => { const L = shortlists(); const o = offerBy(key);
    const x = dlg('Add to a Shortlist', `${esc(item(o.item).name)} · ${esc(CAT.supName(o.supplier))}`, `<fieldset class="ps-field" style="border:0;padding:0;margin:0"><legend class="ps-field__label">Shortlist</legend>${L.map((l, i) => `<label class="ps-check"><input type="radio" name="sl" value="${esc(l.id)}"${i === 0 ? ' checked' : ''}><span>${esc(l.name)} <small class="ink-3">${l.keys.length} offers</small></span></label>`).join('')}<label class="ps-check"><input type="radio" name="sl" value="new"${L.length ? '' : ' checked'}><span>New shortlist</span></label></fieldset><div style="margin-top:8px">${IMUI.field('sl-n', 'Name of the New Shortlist', '<input class="ps-input" id="sl-n" placeholder="e.g. Quarterly safety restock">', { opt: true })}</div>`,
      '<button class="ps-btn ps-btn--text" type="button" data-x>Cancel</button><button class="ps-btn ps-btn--primary" type="button" id="sl-ok">Add</button>');
    x.addEventListener('click', e => { if (!e.target.closest('#sl-ok')) return; const v = x.querySelector('[name=sl]:checked').value; let l;
      if (v === 'new') { const n = x.querySelector('#sl-n').value.trim(); if (!n) { PS.toast('Give the new shortlist a name.'); return; } l = { id: 'SL-' + (L.length + 1 + Date.now() % 1000), name: n, by: ME.name, at: CAT.TODAY, keys: [], shared: [] }; L.push(l); } else l = L.find(z => z.id === v);
      if (!l.keys.includes(key)) l.keys.push(key); saveShortlists(L); x.close(); PS.toast(`Added to ${l.name}.`); bump(); }); };

  /* ---------- 'Can't find it? Request it' (FR-184) ---------- */
  const requestIt = (desc = '') => { const plants = ['Chennai', 'Pune', 'Bangalore', 'Mumbai', 'Gurugram'];
    const x = dlg('Request a Catalog Item', 'Goes to the category buyer, who adds it to a catalog, invites a supplier or tells you why not.', `<div class="ps-alert ps-alert--danger" id="ri-e" hidden></div><div class="ps-formgrid">
      <div style="grid-column:1/-1">${IMUI.field('ri-d', 'What Do You Need?', `<input class="ps-input" id="ri-d" value="${esc(desc)}" placeholder="Item, size, brand or specification">`)}</div>
      ${IMUI.field('ri-c', 'Category', `<select class="ps-select" id="ri-c">${CAT.CATEGORIES.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>`)}
      ${IMUI.field('ri-q', 'Quantity', '<input class="ps-input" type="number" min="1" id="ri-q" value="1">', { help: 'Roughly how many, per order or a year.' })}
      ${IMUI.field('ri-p', 'Plant', `<select class="ps-select" id="ri-p">${plants.map(p => `<option${p === ME.plant ? ' selected' : ''}>${p}</option>`).join('')}</select>`)}
      ${IMUI.field('ri-s', 'Suggested Supplier', `<select class="ps-select" id="ri-s"><option value="">No suggestion</option>${CAT.SUPPLIERS.filter(s => s.status === 'active').map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>`, { opt: true })}
      <div class="ps-field"><span class="ps-field__label">Attachment <span class="ps-field__opt">(optional)</span></span><label class="ps-btn ps-btn--secondary ps-btn--sm"><span class="ms" aria-hidden="true">attach_file</span><span id="ri-fn">Spec sheet or photo</span><input type="file" id="ri-f" hidden></label></div></div>
      <p class="t-body-sm ink-3" style="margin-top:12px">Need it now? You can still raise a free-text PR; this request helps the next person find it in a catalog.</p>`,
      '<a class="ps-btn ps-btn--text" href="pr-create.html">Raise a Free-Text PR Instead</a><button class="ps-btn ps-btn--primary" type="button" id="ri-ok">Send Request</button>');
    x.addEventListener('change', e => { if (e.target.id === 'ri-f') x.querySelector('#ri-fn').textContent = e.target.files[0]?.name || 'Spec sheet or photo'; });
    x.addEventListener('click', e => { if (!e.target.closest('#ri-ok')) return; const v = id => x.querySelector('#' + id).value.trim();
      if (!v('ri-d')) { const b = x.querySelector('#ri-e'); b.hidden = false; b.innerHTML = '<span class="ms" aria-hidden="true">error</span><div>Describe what you need.</div>'; x.querySelector('#ri-d').focus(); return; }
      const O = CAT.opps(); const n = 32 + O.demand.filter(z => +z.id.slice(-4) >= 32).length; const id = `DR-2026-${String(n).padStart(4, '0')}`;
      O.demand.unshift({ id, by: `${ME.name} · Procurement, ${v('ri-p')}`, at: CAT.TODAY, desc: v('ri-d'), qty: +v('ri-q') || 1, plant: v('ri-p'), supplier: v('ri-s'), file: x.querySelector('#ri-f').files[0]?.name || '', cat: v('ri-c'), status: 'open' }); CAT.persistOpps();
      x.close(); PS.toast(`${id} sent to the ${CAT.catName(v('ri-c'))} buyer. You'll hear back with the outcome.`); }); };

  /* ---------- shared clicks ---------- */
  document.addEventListener('click', e => { const t = e.target.closest('[data-uncmp], [data-cmpclear], [data-cmpopen], [data-requestit]'); if (!t || t.closest('dialog')) return;
    if (t.dataset.uncmp) { toggleCmp(t.dataset.uncmp); return; } if (t.dataset.cmpclear !== undefined) { put('compare', []); tray(); bump(); return; }
    if (t.dataset.cmpopen !== undefined) { if (t.getAttribute('aria-disabled') === 'true') { PS.toast('Pick at least two offers to compare.'); return; } compare(); return; }
    if (t.dataset.requestit !== undefined) { e.preventDefault(); requestIt(t.dataset.requestit || ''); } });
  { const st = document.createElement('style'); st.textContent = `.mkt-tray{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:12px;flex-wrap:wrap;max-width:min(960px,calc(100vw - 32px));padding:10px 16px;background:var(--ps-surface);border:1px solid var(--ps-line-strong);border-radius:var(--ps-r-md, 12px);box-shadow:0 8px 24px rgba(0,0,0,.14)}
    .mkt-tray__items{display:flex;gap:6px;flex-wrap:wrap;flex:1;min-width:0}.mkt-x{border:0;background:none;padding:0 0 0 4px;cursor:pointer;color:inherit;display:inline-flex}.mkt-x .ms{font-size:16px}
    .mkt-po{border:1px solid var(--ps-line);border-radius:var(--ps-r-sm);padding:4px 12px;margin-bottom:12px}.mkt-po__head{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--ps-line)}.mkt-po .cart-line:last-child{border-bottom:0}`; document.head.append(st); }
  window.MKT = { ME, item, offers, offersAll, offerBy, best, total, badges, invalid, visible, qtyNote, ceilBadge, favs, isFav, toggleFav, shortlists, saveShortlists, TEAM, KITS, PAST, lineOffer,
    cart, add, setQty, count, split, cartHtml, cartTotal, cartBlocked, onChange, cmp, toggleCmp, tray, compare, toShortlist, requestIt, dlg };
}
