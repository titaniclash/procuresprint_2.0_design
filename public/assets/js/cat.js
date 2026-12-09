/* Procuresprint — Catalog Management shared data and helpers (window.CAT). Classic script; needs item-ui.js (IMUI) for dialogs and fields.
   Story: Catalog Management (workbench, Create Catalog, Catalog Detail) with the 1 Dec update:
   - types are Contract and Internal (was Independent); catalog number CAT + YY + 5 digits
   - BR-C01 supplier active and not purchase-blocked · BR-C02 plants belong to the purchasing org's companies · BR-C03 only executed contracts without a catalog · BR-C04 validity inside contract validity and the settings maximum
   - BR-C13 inside a catalog only Update, Extend and Block / Retire, each a request that goes for approval (PS-325, PS-326)
   Sample data only. Changes made while clicking through are kept in localStorage. */
{
  const TODAY = '2026-12-02';
  const MAX_MONTHS = 24; /* sample value: maximum catalog validity from catalog settings (number not given in the story) */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = iso => { if (!iso) return '—'; const [y, m, dd] = iso.slice(0, 10).split('-'); return `${dd} ${MON[+m - 1]} ${y}`; };
  const inr = n => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  const addMonths = (iso, m) => { const x = new Date(iso); x.setMonth(x.getMonth() + m); x.setDate(x.getDate() - 1); return x.toISOString().slice(0, 10); };

  /* suppliers from the Supplier Master: BR-C01 */
  const SUPPLIERS = [
    ['SUP-00101', 'Dell Technologies India', 'active'], ['SUP-00104', 'Staples India', 'active'], ['SUP-00107', 'Grainger India', 'active'],
    ['SUP-00112', 'Uline India', 'active'], ['SUP-00218', '3M India', 'active'], ['SUP-00231', 'Thermo Fisher Scientific', 'active'],
    ['SUP-00240', 'Johnson Controls', 'active'], ['SUP-00255', 'Godrej Interio', 'active'], ['SUP-00261', 'Siemens', 'active'],
    ['SUP-00270', 'Diversey India', 'active'], ['SUP-00412', 'Avery Dennison India', 'active'], ['SUP-00433', 'Bosch Industrial', 'blocked'],
    ['SUP-00450', 'Kores Office', 'inactive'],
  ].map(([id, name, status]) => ({ id, name, status }));
  const sup = id => SUPPLIERS.find(s => s.id === id);

  /* contracts: BR-C03 only executed contracts without a catalog can be picked */
  const CONTRACTS = [
    ['CTR-2001', 'Dell Technologies · IT Hardware', 'SUP-00101', 'executed', '2026-04-01', '2027-03-31', 45000000, 'Net 45', 'DAP'],
    ['CTR-2002', 'Grainger · Industrial MRO', 'SUP-00107', 'executed', '2026-01-01', '2026-12-31', 9500000, 'Net 45', 'DAP'],
    ['CTR-2003', 'Uline · Packaging Materials', 'SUP-00112', 'executed', '2026-02-01', '2027-01-31', 6200000, 'Net 30', 'FCA'],
    ['CTR-2004', 'Thermo Fisher · Laboratory Supplies', 'SUP-00231', 'executed', '2026-05-01', '2027-04-30', 7800000, 'Net 60', 'DAP'],
    ['CTR-2005', 'Godrej Interio · Furniture & Fixtures', 'SUP-00255', 'executed', '2026-07-01', '2027-06-30', 4100000, 'Net 30', 'DDP'],
    ['CTR-2006', 'Siemens · Electrical Components', 'SUP-00261', 'expired', '2025-01-01', '2025-12-31', 5300000, 'Net 45', 'DAP'],
    ['CTR-2010', 'Avery Dennison · Labels and Packaging', 'SUP-00412', 'executed', '2026-01-01', '2027-12-31', 12000000, 'Net 45', 'DAP'],
    ['CTR-2011', 'Kores · Stationery', 'SUP-00450', 'executed', '2026-03-01', '2027-02-28', 900000, 'Net 30', 'EXW'],
    ['CTR-2012', 'Bosch Industrial · Power Tools', 'SUP-00433', 'executed', '2026-06-01', '2027-05-31', 3600000, 'Net 45', 'DAP'],
    ['CTR-2013', 'Grainger · Hand Tools (draft)', 'SUP-00107', 'draft', '2027-01-01', '2027-12-31', 2500000, 'Net 45', 'DAP'],
  ].map(([id, title, supplier, status, start, end, value, terms, inco]) => ({ id, title, supplier, status, start, end, value, terms, inco }));
  const ctr = id => CONTRACTS.find(c => c.id === id);

  const ORGS = { 'PO-IN01': { name: 'India Procurement', companies: ['IN01'], plants: ['Chennai', 'Pune', 'Bangalore'] }, 'PO-IN02': { name: 'Corporate Services', companies: ['IN02'], plants: ['Mumbai', 'Gurugram'] } };
  const OWNERS = ['Rahul Verma · Category Buyer', 'Priya Nair · MDM Analyst', 'Ananya Rao · Category Manager', 'John Doe · Procurement Lead'];
  const CATEGORIES = [['it', 'IT & Electronics', 'laptop_mac'], ['office', 'Office Supplies', 'edit_note'], ['mro', 'Industrial & MRO', 'construction'], ['safety', 'Safety & PPE', 'health_and_safety'], ['electrical', 'Electrical', 'electrical_services'], ['furniture', 'Furniture & Fixtures', 'chair'], ['packaging', 'Packaging', 'inventory_2'], ['services', 'Professional Services', 'work'], ['facilities', 'Facilities & Maintenance', 'home_repair_service'], ['lab', 'Laboratory', 'science']];

  /* catalogs: workbench rows */
  const C0 = [
    ['CAT2600001', 'IT Equipment Catalog', 'contract', 'SUP-00101', 'CTR-2001', '2026-04-01', '2027-03-31', 'active', '2026-03-12', 'it', 248, 'mkt'],
    ['CAT2600002', 'Office Supplies Catalog', 'internal', 'SUP-00104', '', '2026-03-15', '2027-03-14', 'active', '2026-03-12', 'office', 631, 'mkt'],
    ['CAT2600003', 'Industrial MRO Catalog', 'contract', 'SUP-00107', 'CTR-2002', '2026-01-01', '2026-12-31', 'active', '2026-03-12', 'mro', 248, 'mkt'],
    ['CAT2600004', 'Packaging Materials Catalog', 'contract', 'SUP-00112', 'CTR-2003', '2026-02-01', '2027-01-31', 'active', '2026-03-18', 'packaging', 186, ''],
    ['CAT2600005', 'Safety Equipment Catalog', 'internal', 'SUP-00218', '', '2026-02-10', '2027-02-09', 'active', '2026-03-20', 'safety', 156, 'mkt'],
    ['CAT2600006', 'Laboratory Supplies Catalog', 'contract', 'SUP-00231', 'CTR-2004', '2026-05-01', '2027-04-30', 'draft', '2026-03-25', 'lab', 0, ''],
    ['CAT2600007', 'Facility Maintenance Catalog', 'internal', 'SUP-00240', '', '2026-06-01', '2027-05-31', 'draft', '2026-04-02', 'facilities', 42, ''],
    ['CAT2600008', 'Furniture & Fixtures Catalog', 'contract', 'SUP-00255', 'CTR-2005', '2026-07-01', '2027-06-30', 'draft', '2026-04-08', 'furniture', 0, ''],
    ['CAT2400002', 'Electrical Components Catalog', 'contract', 'SUP-00261', 'CTR-2006', '2025-01-01', '2025-12-31', 'expired', '2024-12-15', 'electrical', 310, ''],
    ['CAT2400001', 'Cleaning Supplies Catalog', 'internal', 'SUP-00270', '', '2024-11-01', '2025-10-31', 'expired', '2024-11-05', 'facilities', 74, ''],
  ];
  const CATALOGS = C0.map(([id, name, type, supplier, contract, start, end, status, created, cat, items, mkt]) => {
    const c = contract && ctr(contract);
    return { id, name, type, supplier, contract, start, end, status, created, cat, items, mkt: !!mkt, owner: 'Rahul Verma · Category Buyer', org: 'PO-IN01', plants: ['Chennai', 'Pune'], currency: 'INR', terms: c ? c.terms : 'Net 30', inco: c ? c.inco : 'DAP', version: id === 'CAT2600003' ? 2 : 1,
      desc: { mro: 'Bearings, fasteners, hand tools and lubricants for plant maintenance.', it: 'Laptops, monitors and accessories at contract prices.', office: 'Stationery, paper and desk supplies for all offices.', safety: 'Gloves, masks, ear plugs and first-aid refills.' }[cat] || '',
      files: id === 'CAT2600003' ? ['CTR-2002_price-list.xlsx', 'MRO-spec-sheets.pdf'] : [], modified: id === 'CAT2600003' ? ['2026-11-18', 'Priya Nair', 'update IR-CAT-0042 approved'] : [created, 'Rahul Verma', 'created'],
      spend: { CAT2600001: 21400000, CAT2600002: 1860000, CAT2600003: 3840000, CAT2600004: 2950000, CAT2600005: 1120000 }[id] || 0, orders: { CAT2600001: 96, CAT2600002: 1240, CAT2600003: 412, CAT2600004: 188, CAT2600005: 302 }[id] || 0,
      blocked: id === 'CAT2600003' ? 7 : 0 };
  });

  /* catalog items for the detail page (the first 8 are the rows designed in Figma "Catalog Detail") */
  const ITEM0 = [
    ['G-100208', 'BEARING, BALL, 6205-2RS', '6205-2RSH', 'EA', 395, 10, 4, 'active'], ['G-100215', 'BOLT, HEX, M12 X 50, SS304', 'HB-M1250', 'BOX', 1240, 1, 3, 'active'],
    ['G-100221', 'GREASE, LITHIUM EP2, 18 KG', 'LG-EP2-18', 'EA', 6850, 1, 5, 'active'], ['G-100230', 'SPANNER SET, COMBINATION, 12 PC', 'SS-12C', 'SET', 2975, 1, 6, 'active'],
    ['G-100244', 'V-BELT, B-SECTION, B52', 'VB-B52', 'EA', 410, 5, 4, 'active'], ['G-100251', 'WD-40, MULTI-USE, 420 ML', 'WD40-420', 'EA', 365, 12, 2, 'blocked'],
    ['G-100263', 'CABLE TIE, NYLON, 300 MM, PK100', 'CT-300', 'PK', 180, 10, 3, 'active'], ['G-100270', 'SAFETY VALVE, 1/2 IN, BRASS', 'SV-050B', 'EA', 2140, 2, 10, 'active'],
    ['G-100282', 'HOSE CLAMP, SS, 25-40 MM, PK10', 'HC-2540', 'PK', 260, 5, 3, 'active'], ['G-100291', 'DRILL BIT SET, HSS, 1-10 MM', 'DB-HSS10', 'SET', 1480, 1, 4, 'active'],
    ['G-100305', 'GASKET SHEET, CAF, 3 MM', 'GS-CAF3', 'EA', 1920, 2, 7, 'active'], ['G-100318', 'PIPE WRENCH, 18 IN', 'PW-18', 'EA', 1650, 1, 5, 'blocked'],
    ['G-100322', 'O-RING KIT, NITRILE, 382 PC', 'OR-382', 'KIT', 1380, 1, 6, 'active'], ['G-100336', 'THREAD SEAL TAPE, PTFE, 12 MM', 'TS-12', 'EA', 45, 50, 2, 'active'],
    ['G-100341', 'GEAR OIL, ISO VG 220, 20 L', 'GO-220-20', 'EA', 7400, 1, 8, 'active'], ['G-100357', 'ANGLE GRINDER DISC, 4 IN, PK25', 'AGD-4-25', 'PK', 990, 2, 3, 'active'],
  ];
  const ITEMS = ITEM0.map(([code, desc, part, uom, price, moq, lead, status]) => ({ code, desc, part, uom, price, moq, lead, status }));

  /* change requests (PS-325 update/extend, PS-326 block/unblock/retire) */
  const REQ0 = [{ id: 'CR26000042', cat: 'CAT2600003', kind: 'Update', what: 'Price revision for 18 items', by: 'Priya Nair', at: '2026-11-12', status: 'approved' }];

  /* items buyers can order (shared by the E-Catalog grid view and Catalog Items) */
  const SHOP_CATS = { IT: ['IT Hardware', 'laptop_mac'], SW: ['Software Licenses', 'apps'], OS: ['Office Supplies', 'inventory_2'], MRO: ['MRO', 'construction'], PS: ['Professional Services', 'support_agent'], FAC: ['Facility', 'cleaning_services'] };
  const SHOP_ITEMS = [
    { id: 'IT-001', cat: 'IT', stock: 'In stock', name: 'Dell Latitude 7450', spec: '14" Business laptop, Intel Core Ultra 7, 16GB RAM, 512GB SSD', rating: 4.5, price: 124000, unit: 'EA', lead: 7, catalog: 'dell' },
    { id: 'IT-002', cat: 'IT', stock: 'In stock', name: 'HP EliteBook 840 G10', spec: '14" Business laptop, Intel Core i7, 16GB RAM, 256GB SSD', rating: 4.3, price: 98500, unit: 'EA', lead: 5, catalog: 'dell' },
    { id: 'IT-003', cat: 'IT', stock: 'Low stock', name: 'Lenovo ThinkPad X1 Carbon', spec: '14" Ultra-light business laptop, Intel Core i7, 16GB RAM, 512GB SSD', rating: 4.7, price: 118000, unit: 'EA', lead: 10, catalog: 'dell' },
    { id: 'IT-004', cat: 'IT', stock: 'In stock', name: 'Apple MacBook Pro M3', spec: '14" MacBook Pro with M3 chip, 16GB unified memory, 512GB SSD', rating: 4.6, price: 189000, unit: 'EA', lead: 14, catalog: 'dell' },
    { id: 'SW-001', cat: 'SW', stock: 'Available', name: 'Microsoft Office 365 (Annual)', spec: 'Microsoft 365 Business Standard, per user per year', rating: 4.4, price: 12400, unit: 'LICENSE', lead: 0 },
    { id: 'SW-002', cat: 'SW', stock: 'Available', name: 'Adobe Creative Cloud (Annual)', spec: 'Adobe CC All Apps, per user per year subscription', rating: 4.8, price: 54000, unit: 'LICENSE', lead: 0 },
    { id: 'OS-001', cat: 'OS', stock: 'In stock', name: 'A4 Copier Paper, 75 GSM', spec: '500 sheets per ream, bright white, multi-purpose', rating: 4.4, price: 285, unit: 'REAM', lead: 2, catalog: 'staples' },
    { id: 'OS-002', cat: 'OS', stock: 'Low stock', name: 'Ergonomic Office Chair', spec: 'Mesh back with adjustable lumbar support and armrests', rating: 4.5, price: 8750, unit: 'EA', lead: 6, catalog: 'staples' },
    { id: 'MRO-001', cat: 'MRO', stock: 'In stock', name: 'Industrial Safety Gloves', spec: 'Cut-resistant nitrile coated gloves, pack of 12 pairs', rating: 4.2, price: 1980, unit: 'PACK', lead: 3, catalog: 'm3' },
    { id: 'MRO-002', cat: 'MRO', stock: 'In stock', name: 'Bearing Set 6204-2RS', spec: 'Sealed deep groove ball bearings, pack of 10', rating: 4.3, price: 3420, unit: 'PACK', lead: 4, catalog: 'grainger' },
    { id: 'PS-001', cat: 'PS', stock: 'Available', name: 'Annual IT Support Retainer', spec: 'Managed helpdesk and on-site support, 40 hours per month', rating: 4.6, price: 480000, unit: 'YEAR', lead: 0 },
    { id: 'FAC-001', cat: 'FAC', stock: 'Available', name: 'Housekeeping Services (Monthly)', spec: 'Daily cleaning and consumables for up to 10,000 sq ft', rating: 4.1, price: 62000, unit: 'MONTH', lead: 7 },
  ];
  const SHOP_CATALOG = { dell: 'CAT2600001', staples: 'CAT2600002', grainger: 'CAT2600003', m3: 'CAT2600005' };

  /* store */
  const KEY = 'cat-v1:';
  const load = (k, seed) => { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : seed; } catch { return seed; } };
  const save = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
  const db = { catalogs: load('catalogs', CATALOGS), requests: load('requests', REQ0) };
  const persist = k => save(k, db[k]);
  const cartLoad = () => load('cart', {});
  const cartSave = v => save('cart', v);
  const reset = () => { try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ } };

  const get = id => db.catalogs.find(c => c.id === id);
  const nextId = () => { const yy = TODAY.slice(2, 4); const n = db.catalogs.filter(c => c.id.startsWith('CAT' + yy)).map(c => +c.id.slice(5)).reduce((a, b) => Math.max(a, b), 0) + 1; return `CAT${yy}${String(n).padStart(5, '0')}`; };
  /* catalog request number: CR + YY + 6 digits (PS-325) */
  const nextReq = () => 'CR' + TODAY.slice(2, 4) + String(42 + db.requests.length).padStart(6, '0');
  const pending = id => db.requests.filter(r => r.cat === id && r.status === 'pending');
  const eligibleContracts = () => CONTRACTS.filter(c => c.status === 'executed' && !db.catalogs.some(k => k.contract === c.id));
  const TYPE = { contract: 'Contract', internal: 'Internal' };
  const STATUS = { active: ['success', 'Active'], draft: ['warning', 'Draft'], expired: ['danger', 'Expired'], blocked: ['danger', 'Blocked'], retired: ['', 'Retired'], pending: ['info', 'Pending approval'] };
  const chip = (tone, label, icon) => `<span class="ps-chip${tone ? ' ps-chip--' + tone : ''}">${icon ? `<span class="ms" aria-hidden="true">${icon}</span>` : ''}${esc(label)}</span>`;
  const status = s => chip(...(STATUS[s] || ['', s]));
  const typeChip = t => chip(t === 'contract' ? 'info' : '', TYPE[t]);
  const supName = id => sup(id)?.name || '—';
  const catName = k => CATEGORIES.find(c => c[0] === k)?.[1] || k;
  /* Product photos: manifest in /assets/img/marketplace/photos.js (window.CAT_PHOTOS), local files or Pexels URLs.
     A missing or broken photo falls back to the category icon, so the folder can fill up gradually. */
  const IMG_DIR = '/assets/img/marketplace/';
  const PHOTOS = window.CAT_PHOTOS || {};
  /* a catalog card borrows the photo of a representative item */
  const CATALOG_PHOTO = { CAT2600001: 'IT-001', CAT2600002: 'OS-001', CAT2600003: 'PS-001', CAT2600005: 'MRO-001', CAT2600007: 'FAC-001', CAT2600008: 'OS-002', CAT2400001: 'FAC-001' };
  const photo = id => { const p = PHOTOS[id]; return !p ? '' : p.local ? IMG_DIR + p.file : p.url || ''; };
  const art = (id, icon, alt = '') => photo(id)
    ? `<img class="ps-photo" src="${photo(id)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ms',textContent:'${icon}'}))">`
    : `<span class="ms" aria-hidden="true">${icon}</span>`;
  const catalogArt = c => art(CATALOG_PHOTO[c.id], catIcon(c.cat));
  const catIcon = k => CATEGORIES.find(c => c[0] === k)?.[2] || 'inventory_2';
  /* one horizontal progress for a catalog's life: details → items → approval → active, plus a closing step once it ends.
     journey('items') for a step name, or journey(catalog) to read it from the catalog's status, items and open requests. */
  const STEPS = [['details', 'Catalog details', 'Header, supplier, validity'], ['items', 'Add items', 'Items and prices'], ['approval', 'Approval', 'Approver checks it'], ['active', 'Active', 'Buyers can order']];
  const ENDS = { expired: ['Expired', 'Extend to use again'], blocked: ['Blocked', 'Ordering stopped'], retired: ['Retired', 'Kept for history'] };
  const journey = at => {
    let k, end = null;
    if (typeof at === 'string') k = STEPS.findIndex(x => x[0] === at);
    else { const c = at, open = pending(c.id).length;
      if (c.status === 'draft') k = open ? 2 : 1;
      else if (ENDS[c.status]) { k = 4; end = ENDS[c.status]; }
      else k = 3; }
    const rows = STEPS.map(([, label, sub], i) => ({ label, sub, state: i < k ? 'done' : i === k ? 'now' : '' }));
    if (end) rows.push({ label: end[0], sub: end[1], state: 'now' });
    if (typeof at !== 'string' && k === 3) { const r = pending(at.id)[0]; if (r) rows[3].sub = `${r.kind} ${r.id} waiting for approval`; }
    return rows; };
  const left = c => days(TODAY, c.end);

  window.CAT = { journey, PHOTOS, photo, art, catalogArt, SHOP_CATS, SHOP_ITEMS, SHOP_CATALOG, cartLoad, cartSave, TODAY, MAX_MONTHS, esc, d, inr, days, addMonths, SUPPLIERS, sup, supName, CONTRACTS, ctr, ORGS, OWNERS, CATEGORIES, catName, catIcon, ITEMS, db, persist, reset, get, nextId, nextReq, pending, eligibleContracts, TYPE, STATUS, chip, status, typeChip, left };
}
