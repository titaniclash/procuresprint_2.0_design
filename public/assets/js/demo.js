/* Procuresprint — demo quick-fill for the catalog screens (window.DEMO). Classic script; load after ps.js on any page that has forms or dialogs.
   When demo mode is on (default; switch in the corner of the page), pressing a form's main button fills whatever required field is still empty
   with sample data before the page checks it: a sample file for every upload, the declaration ticks, the first sensible choice in a reason or
   supplier list, a short comment, a reference number, a date. Fields you already filled are left alone, optional fields are skipped, and price
   or quantity cells in tables are never touched (except one new price on a supplier price change, which needs at least one).
   Validation is unchanged: with demo mode off, every check works exactly as built. Filled fields flash so the audience sees what was needed. */
{
  const KEY = 'ps-demo';
  const on = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
  const set = v => { try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* ignore */ } };
  const today = () => (window.CAT?.TODAY) || new Date().toISOString().slice(0, 10);
  const plusDays = (iso, n) => { const x = new Date(iso); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const rnd = () => String(1000 + Math.floor(Math.random() * 9000));
  const optional = el => { const f = el.closest('.ps-field, fieldset'); const lab = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    return !!(f?.querySelector(':scope > .ps-field__label .ps-field__opt, :scope > label .ps-field__opt, :scope > legend .ps-field__opt') || lab?.querySelector('.ps-field__opt')); };
  const labelOf = el => { const lab = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`); return ((lab?.textContent || '') + ' ' + (el.placeholder || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + el.id).toLowerCase(); };
  const visible = el => !el.closest('[hidden]') && !el.disabled && !el.readOnly;
  const fire = (el, ...types) => types.forEach(t => el.dispatchEvent(new Event(t, { bubbles: true })));
  const flash = el => { const t = el.type === 'file' ? el.closest('label') || el.parentElement : el; if (!t) return; t.style.transition = 'box-shadow .3s'; t.style.boxShadow = '0 0 0 3px var(--ps-brand-tint, #cdeee8)'; setTimeout(() => { t.style.boxShadow = ''; }, 1400); };
  const fileFor = el => { const acc = (el.accept || '').toLowerCase(); const sheet = /xlsx|csv/.test(acc) && !/pdf/.test(acc); const l = labelOf(el);
    const name = sheet ? 'sample_price_list.xlsx' : /quot/.test(l) ? 'sample_quotation.pdf' : /letter/.test(l) ? 'sample_price_letter.pdf' : /renew|sds|certif/.test(l) ? 'sample_document_renewal.pdf' : 'sample_document.pdf';
    return new File(['Sample file for the prototype demo'], name, { type: sheet ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf' }); };
  /* the next empty required control in the container, or null */
  const next = (root, done = new Set()) => {
    for (const el of root.querySelectorAll('input[type=file]')) { if (el.hasAttribute('data-demo-skip') || done.has(el.id || el.accept) || el.files?.length || el.disabled || el.parentElement?.closest('[hidden]')) continue;   /* file inputs are hidden behind their button; their container must not be */ if (el.closest('.ps-drop[aria-disabled="true"]')) continue; return [el, 'file']; }
    for (const el of root.querySelectorAll('input[type=checkbox]')) { if (el.checked || !visible(el)) continue; const l = labelOf(el) + ' ' + (el.closest('label')?.textContent || '').toLowerCase(); if (/dec$|declar|i confirm|i've reviewed|match (the|this|our)/.test(el.id + ' ' + l)) return [el, 'check']; }
    /* a required group of checkboxes (categories, plants) with nothing ticked: tick the first */
    for (const fs of root.querySelectorAll('fieldset')) { const lg = fs.querySelector(':scope > legend'); const boxes = [...fs.querySelectorAll(':scope input[type=checkbox][name]')].filter(visible);
      if (!lg || !boxes.length || boxes.some(b => b.checked) || lg.querySelector('.ps-field__opt') || /^add\b/i.test(lg.textContent.trim()) || fs.closest('table')) continue; return [boxes[0], 'check']; }
    for (const el of root.querySelectorAll('select')) { if (el.value || !visible(el) || optional(el) || el.closest('table')) continue; if ([...el.options].some(o => o.value && !o.disabled)) return [el, 'select']; }
    for (const el of root.querySelectorAll('textarea')) { if (el.value.trim() || !visible(el) || optional(el)) continue; return [el, 'text']; }
    for (const el of root.querySelectorAll('input:not([type]), input[type=text], input[type=date], input[type=email]')) { if (el.value.trim() || !visible(el) || optional(el) || el.closest('table, .ps-inputwrap, [role=search]')) continue; return [el, el.type === 'date' ? 'date' : 'text']; }
    /* low-confidence values read from a document wait for a confirm click */
    for (const el of root.querySelectorAll('[data-ocr-ok]')) { if (!done.has('ocr' + el.dataset.ocrOk) && visible(el)) return [el, 'click']; }
    /* a supplier price change needs at least one new price */
    const np = [...root.querySelectorAll('input[data-np]')]; if (np.length && !np.some(i => i.value)) return [np[0], 'price'];
    return null; };
  const fill = ([el, kind]) => {
    if (kind === 'click') { el.click(); return 'ocr' + el.dataset.ocrOk; }
    if (kind === 'file') { const dt = new DataTransfer(); dt.items.add(fileFor(el)); el.files = dt.files; fire(el, 'change'); }
    else if (kind === 'check') { el.checked = true; fire(el, 'change'); }
    else if (kind === 'select') { const o = [...el.options].find(x => x.value && !x.disabled && !/^other$/i.test(x.text.trim())) || [...el.options].find(x => x.value && !x.disabled); el.value = o.value; fire(el, 'input', 'change'); }
    else if (kind === 'date') { const l = labelOf(el); const want = /valid to|\bto\b|end|expir|-to\b/.test(l) ? plusDays(today(), 760) : /from|start|effective/.test(l) ? today() : plusDays(today(), 30);   /* a document 'valid to' runs long enough to cover the catalog */
      el.value = el.min && el.min > want ? el.min : el.max && el.max < want ? el.max : want; fire(el, 'input', 'change'); }
    else if (kind === 'price') { const cur = +(el.closest('tr')?.querySelector('td.num')?.textContent.replace(/[^\d.]/g, '') || 100); el.value = Math.round(cur * 1.05); fire(el, 'input', 'change'); }
    else { const l = labelOf(el); el.value = /name/.test(l) ? `Demo ${/catalog/.test(l) ? 'Catalog' : 'Item'} ${rnd()}` : /ref|no\.|number|quotation/.test(l) ? `DEMO-${rnd()}` : /email/.test(l) ? 'demo@mindsprint.com'
        : el.tagName === 'TEXTAREA' ? (/question/.test(l) ? 'Can you confirm this price includes freight?' : /reply/.test(l) ? 'Confirmed, freight is included.' : 'Sample comment for the demo.') : /need|desc|what/.test(l) ? 'Torque wrench, 1/2 in drive' : 'Sample';
      fire(el, 'input', 'change'); }
    flash(el); return el.id || el.accept; };
  /* the main buttons that submit something: dialog confirm buttons, action-bar primaries, and anything marked data-demofill */
  const TRIGGER = 'dialog .ps-dialog__foot .ps-btn--primary, dialog .ps-dialog__foot .ps-btn--danger, .ps-actionbar__btns .ps-btn--primary, [data-demofill]';
  let busy = false;
  document.addEventListener('click', e => { if (busy || !on() || document.body.dataset.module === 'catalog-settings') return;
    const b = e.target.closest(TRIGGER); if (!b || b.tagName === 'A' && !b.hasAttribute('data-demofill')) return;
    const dlg = b.closest('dialog'); const root = () => dlg || document.getElementById('main'); if (!root()) return;
    let n = 0, f; const done = new Set(); while (n < 25 && (f = next(root(), done))) { done.add(fill(f)); n++; }   /* a file input the page redraws is filled once per press */
    if (!n) return;
    /* the page may have redrawn while filling: stop this click and press the same button again, now that the fields are filled */
    e.preventDefault(); e.stopImmediatePropagation(); const id = b.id; const txt = b.textContent.trim();
    const again = b.isConnected ? b : id ? document.getElementById(id) : [...(root()?.querySelectorAll('button, a') || [])].find(x => x.textContent.trim() === txt && x.className === b.className) || null;
    PS?.toast?.(`Demo: ${n} required field${n === 1 ? '' : 's'} filled with sample data.`);
    if (again) setTimeout(() => { busy = true; try { again.click(); } finally { busy = false; } }, 350); }, true);

  /* in demo mode an Attach / browse control attaches a sample file straight away instead of opening the file picker */
  document.addEventListener('click', e => { if (!on() || document.body.dataset.module === 'catalog-settings') return;
    const lab = e.target.closest('label'); const inp = lab && (lab.querySelector('input[type=file]') || (lab.htmlFor && document.getElementById(lab.htmlFor)));
    if (!inp || inp.type !== 'file' || inp.disabled || inp.closest('.ps-drop[aria-disabled="true"]')) return;
    e.preventDefault(); fill([inp, 'file']); }, true);
  document.addEventListener('click', e => { if (!on()) return; const dz = e.target.closest('.ps-drop'); if (!dz || dz.getAttribute('aria-disabled') === 'true' || e.target.closest('label')) return; const inp = dz.querySelector('input[type=file]'); if (inp) { e.preventDefault(); fill([inp, 'file']); } }, true);
  /* the switch, bottom-left, so it is easy to turn off before a validation walkthrough */
  const pill = () => { let p = document.getElementById('ps-demo'); if (!p) { p = document.createElement('button'); p.id = 'ps-demo'; p.type = 'button'; document.body.append(p);
      const st = document.createElement('style'); st.textContent = '#ps-demo{position:fixed;left:16px;bottom:16px;z-index:45;display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:1px solid var(--ps-line-strong);background:var(--ps-surface);font:var(--ps-label-md);color:var(--ps-ink-2);cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.08)}#ps-demo[aria-pressed=true]{color:var(--ps-brand);border-color:var(--ps-brand)}#ps-demo .ms{font-size:18px}'; document.head.append(st);
      p.addEventListener('click', () => { set(!on()); pill(); PS?.toast?.(on() ? 'Demo quick-fill on: empty required fields are filled with sample data when you submit.' : 'Demo quick-fill off: every field and upload is checked as built.'); }); }
    p.setAttribute('aria-pressed', String(on())); p.title = 'Prototype demo mode'; p.innerHTML = `<span class="ms" aria-hidden="true">${on() ? 'bolt' : 'edit_note'}</span>Demo quick-fill ${on() ? 'on' : 'off'}`; };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pill); else pill();
  window.DEMO = { on, set, next, fill };
}
