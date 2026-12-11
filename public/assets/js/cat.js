/* Procuresprint — Catalog Management shared data and helpers (window.CAT). Classic script; needs item-ui.js (IMUI) for dialogs and fields.
   Story: Catalog Management (workbench, Create Catalog, Catalog Detail) with the 1 Dec update:
   - types are Contract and Internal (was Independent); catalog number CAT + YY + 5 digits
   - BR-C01 supplier active and not purchase-blocked · BR-C02 plants belong to the purchasing org's companies · BR-C03 only executed contracts without a catalog · BR-C04 validity inside contract validity and the settings maximum
   - BR-C13 inside a catalog only Update, Extend and Block / Retire, each a request that goes for approval (PS-325, PS-326)
   v5 FINAL (BRD pack + process flow, 10 Dec): catalog statuses Active / Blocked / Expired / Terminated (Draft = a new-catalog request not yet completed);
   requests follow the PR state model (cat-req.js); lines carry SIN, price unit, order multiple, five charges with a model, preferred, warranty, plants;
   catalog settings (C08) hold every configurable number.
   BRD v1.1 (consolidated, gap-review decisions D16–D38 of 10 Dec): no matrix rule → auto-approve (AM-13); effective dates and a Scheduled version;
   contract ceiling; renewal invitations; price benchmark and outlier check; catalog value with its basis; line availability derived (lines carry no
   status); visibility by requester group; compliance documents per line; optional ERP price sync. Helpers for all of these are at the end of this file.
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
    ['SUP-00275', 'Schneider Electric India', 'active'], ['SUP-00290', 'NetCore IT Services', 'active'], ['SUP-00295', 'Merck Life Science India', 'active'],
    ['SUP-00480', 'Aster Components Ltd', 'active'],
    ['SUP-00301', 'Lenovo India', 'active'], ['SUP-00305', 'Honeywell Safety India', 'active'], ['SUP-00310', 'Karam Industries', 'active'], ['SUP-00315', 'Havells India', 'active'],
    ['SUP-00320', 'TCPL Packaging', 'active'], ['SUP-00325', 'Featherlite Furniture', 'active'], ['SUP-00330', 'Sodexo Facilities India', 'active'], ['SUP-00335', 'Avantor Performance Materials', 'active'],
    ['SUP-00340', 'SKF India', 'active'], ['SUP-00345', 'Crayon Software Experts', 'active'], ['SUP-00350', 'Navneet Office Products', 'active'], ['SUP-00355', 'Tata Consulting Engineers', 'active'],
  ].map(([id, name, status]) => ({ id, name, status }));
  /* supplier → registered material categories (VendorMaterialCategoryMapping) and supplier-portal access; a supplier only ever sees items of these (BR-C43) */
  const REG = { 'SUP-00480': ['mro', 'safety'], 'SUP-00107': ['mro', 'safety'], 'SUP-00218': ['safety'], 'SUP-00112': ['packaging'], 'SUP-00104': ['office'], 'SUP-00270': ['facilities'], 'SUP-00231': ['lab'], 'SUP-00295': ['lab'], 'SUP-00101': ['it'], 'SUP-00275': ['electrical'], 'SUP-00261': ['electrical'], 'SUP-00255': ['furniture'], 'SUP-00412': ['office', 'packaging'], 'SUP-00433': ['mro'], 'SUP-00450': ['office'], 'SUP-00240': ['facilities'],
    'SUP-00301': ['it'], 'SUP-00305': ['safety'], 'SUP-00310': ['safety'], 'SUP-00315': ['electrical'], 'SUP-00320': ['packaging'], 'SUP-00325': ['furniture'], 'SUP-00330': ['facilities'], 'SUP-00335': ['lab'], 'SUP-00340': ['mro'], 'SUP-00345': ['it', 'services'], 'SUP-00350': ['office'], 'SUP-00355': ['services'] };
  const PORTAL = id => !['SUP-00240', 'SUP-00450'].includes(id);   /* Johnson Controls and Kores have no supplier-portal user */
  const eligible = (id, cat) => { const s = sup(id); const why = !s ? 'Unknown supplier' : s.status !== 'active' ? (s.status === 'blocked' ? 'Purchase-blocked' : 'Inactive') : !PORTAL(id) ? 'No supplier-portal user' : cat && !(REG[id] || []).includes(cat) ? 'Not registered for this category' : ''; return { ok: !why, why }; };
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
    ['CTR-2014', 'Schneider Electric · Electrical & Lighting', 'SUP-00275', 'executed', '2026-04-01', '2027-09-30', 6800000, 'Net 45', 'DAP'],
    ['CTR-2015', 'NetCore · IT Support Services', 'SUP-00290', 'executed', '2026-06-01', '2027-05-31', 5200000, 'Net 30', 'DAP'],
    ['CTR-2016', 'Merck · Lab Consumables', 'SUP-00295', 'executed', '2026-03-01', '2027-02-28', 3100000, 'Net 45', 'DAP'],
    ['CTR-2017', 'Lenovo · Laptops and Desktops', 'SUP-00301', 'executed', '2026-05-01', '2027-04-30', 18000000, 'Net 45', 'DAP'],
    ['CTR-2018', 'SKF · Bearings and Power Transmission', 'SUP-00340', 'executed', '2026-03-01', '2027-08-31', 7200000, 'Net 45', 'DAP'],
    ['CTR-2019', 'Sodexo · Facility Services', 'SUP-00330', 'executed', '2026-04-01', '2027-03-31', 9600000, 'Net 30', 'DAP'],
    ['CTR-2013', 'Grainger · Hand Tools (draft)', 'SUP-00107', 'draft', '2027-01-01', '2027-12-31', 2500000, 'Net 45', 'DAP'],
  ].map(([id, title, supplier, status, start, end, value, terms, inco]) => ({ id, title, supplier, status, start, end, value, terms, inco }));
  const ctr = id => CONTRACTS.find(c => c.id === id);

  const ORGS = { 'PO-IN01': { name: 'India Procurement', companies: ['IN01'], plants: ['Chennai', 'Pune', 'Bangalore'] }, 'PO-IN02': { name: 'Corporate Services', companies: ['IN02'], plants: ['Mumbai', 'Gurugram'] } };
  const OWNERS = ['Rahul Verma · Category Buyer', 'Priya Nair · MDM Analyst', 'Ananya Rao · Category Manager', 'John Doe · Procurement Lead'];
  const CATEGORIES = [['it', 'IT & Electronics', 'laptop_mac'], ['office', 'Office Supplies', 'edit_note'], ['mro', 'Industrial & MRO', 'construction'], ['safety', 'Safety & PPE', 'health_and_safety'], ['electrical', 'Electrical', 'electrical_services'], ['furniture', 'Furniture & Fixtures', 'chair'], ['packaging', 'Packaging', 'inventory_2'], ['services', 'Professional Services', 'work'], ['facilities', 'Facilities & Maintenance', 'cleaning_services'], ['lab', 'Laboratory', 'science']];

  /* catalogs: workbench rows */
  const C0 = [
    ['CAT2600001', 'IT Equipment Catalog', 'contract', 'SUP-00101', 'CTR-2001', '2026-04-01', '2027-03-31', 'active', '2026-03-12', 'it', 248, 'mkt'],
    ['CAT2600002', 'Office Supplies Catalog', 'internal', 'SUP-00104', '', '2026-03-15', '2027-03-14', 'active', '2026-03-12', 'office', 631, 'mkt'],
    ['CAT2600003', 'Industrial MRO Catalog', 'contract', 'SUP-00107', 'CTR-2002', '2026-01-01', '2026-12-31', 'active', '2026-03-12', 'mro', 248, 'mkt'],
    ['CAT2600004', 'Packaging Materials Catalog', 'contract', 'SUP-00112', 'CTR-2003', '2026-02-01', '2027-01-31', 'active', '2026-03-18', 'packaging', 186, 'mkt'],
    ['CAT2600005', 'Safety Equipment Catalog', 'internal', 'SUP-00218', '', '2026-02-10', '2027-02-09', 'active', '2026-03-20', 'safety', 156, 'mkt'],
    ['CAT2600006', 'Laboratory Supplies Catalog', 'contract', 'SUP-00231', 'CTR-2004', '2026-05-01', '2027-04-30', 'draft', '2026-03-25', 'lab', 0, ''],
    ['CAT2600007', 'Facility Maintenance Catalog', 'internal', 'SUP-00240', '', '2026-06-01', '2027-05-31', 'draft', '2026-04-02', 'facilities', 42, ''],
    ['CAT2600008', 'Furniture & Fixtures Catalog', 'contract', 'SUP-00255', 'CTR-2005', '2026-07-01', '2027-06-30', 'draft', '2026-04-08', 'furniture', 0, ''],
    ['CAT2600009', 'Electrical & Lighting Catalog', 'contract', 'SUP-00275', 'CTR-2014', '2026-04-01', '2027-09-30', 'active', '2026-04-10', 'electrical', 164, 'mkt'],
    ['CAT2600010', 'Office Furniture Catalog', 'internal', 'SUP-00255', '', '2026-05-01', '2027-04-30', 'active', '2026-04-22', 'furniture', 58, 'mkt'],
    ['CAT2600011', 'IT Support Services Catalog', 'contract', 'SUP-00290', 'CTR-2015', '2026-06-01', '2027-05-31', 'active', '2026-05-14', 'services', 12, 'mkt'],
    ['CAT2600012', 'Housekeeping & Cleaning Catalog', 'internal', 'SUP-00270', '', '2026-01-15', '2027-01-14', 'active', '2026-01-08', 'facilities', 88, 'mkt'],
    ['CAT2600013', 'Lab & Testing Consumables Catalog', 'contract', 'SUP-00295', 'CTR-2016', '2026-03-01', '2027-02-28', 'active', '2026-02-20', 'lab', 132, 'mkt'],
    ['CAT2400002', 'Electrical Components Catalog', 'contract', 'SUP-00261', 'CTR-2006', '2025-01-01', '2025-12-31', 'expired', '2024-12-15', 'electrical', 310, ''],
    ['CAT2400001', 'Cleaning Supplies Catalog', 'internal', 'SUP-00270', '', '2024-11-01', '2025-10-31', 'expired', '2024-11-05', 'facilities', 74, ''],
    /* more marketplace catalogs (10 Dec review: more sample data) */
    ['CAT2600016', 'Laptops & Desktops Catalog', 'contract', 'SUP-00301', 'CTR-2017', '2026-05-01', '2027-04-30', 'active', '2026-04-20', 'it', 86, 'mkt'],
    ['CAT2600017', 'Software Licences Catalog', 'internal', 'SUP-00345', '', '2026-04-01', '2027-03-31', 'active', '2026-03-28', 'it', 44, 'mkt'],
    ['CAT2600018', 'Head & Hand Protection Catalog', 'internal', 'SUP-00305', '', '2026-03-01', '2027-02-28', 'active', '2026-02-18', 'safety', 118, 'mkt'],
    ['CAT2600019', 'Fall Protection Catalog', 'internal', 'SUP-00310', '', '2026-06-01', '2027-05-31', 'active', '2026-05-22', 'safety', 37, 'mkt'],
    ['CAT2600020', 'Switchgear & Wiring Catalog', 'internal', 'SUP-00315', '', '2026-02-15', '2027-02-14', 'active', '2026-02-05', 'electrical', 212, 'mkt'],
    ['CAT2600021', 'Cartons & Labels Catalog', 'internal', 'SUP-00320', '', '2026-07-01', '2027-06-30', 'active', '2026-06-18', 'packaging', 74, 'mkt'],
    ['CAT2600022', 'Seating & Workstations Catalog', 'internal', 'SUP-00325', '', '2026-01-10', '2027-01-09', 'active', '2026-01-02', 'furniture', 96, 'mkt'],
    ['CAT2600023', 'Facility Services Catalog', 'contract', 'SUP-00330', 'CTR-2019', '2026-04-01', '2027-03-31', 'active', '2026-03-25', 'facilities', 18, 'mkt'],
    ['CAT2600024', 'Lab Chemicals Catalog', 'internal', 'SUP-00335', '', '2026-05-15', '2027-05-14', 'active', '2026-05-08', 'lab', 265, 'mkt'],
    ['CAT2600025', 'Bearings & Transmission Catalog', 'contract', 'SUP-00340', 'CTR-2018', '2026-03-01', '2027-08-31', 'active', '2026-02-24', 'mro', 340, 'mkt'],
    ['CAT2600026', 'Notebooks & Paper Catalog', 'internal', 'SUP-00350', '', '2026-08-01', '2027-07-31', 'active', '2026-07-21', 'office', 152, 'mkt'],
    ['CAT2600027', 'Engineering Services Catalog', 'internal', 'SUP-00355', '', '2026-06-15', '2027-06-14', 'active', '2026-06-02', 'services', 9, 'mkt'],
    /* v5 lifecycle samples: expired inside the 90-day grace (Extend allowed), blocked automatically because the supplier is purchase-blocked (BR-C24), terminated after a vendor dispute (BR-C52) */
    ['CAT2500014', 'Labels & Printing Catalog', 'internal', 'SUP-00412', '', '2025-11-21', '2026-11-20', 'expired', '2025-11-10', 'office', 96, ''],
    ['CAT2600015', 'Power Tools Catalog', 'contract', 'SUP-00433', 'CTR-2012', '2026-06-01', '2027-05-31', 'blocked', '2026-05-20', 'mro', 64, ''],
    ['CAT2500007', 'Stationery Catalog (Kores)', 'internal', 'SUP-00450', '', '2025-04-01', '2026-03-31', 'terminated', '2025-03-20', 'office', 140, ''],
  ];
  const CATALOGS = C0.map(([id, name, type, supplier, contract, start, end, status, created, cat, items, mkt]) => {
    const c = contract && ctr(contract);
    return { id, name, type, supplier, contract, start, end, status, created, cat, items, mkt: !!mkt, owner: 'Rahul Verma · Category Buyer', org: 'PO-IN01', plants: ['Chennai', 'Pune'], currency: 'INR', terms: c ? c.terms : 'Net 30', inco: c ? c.inco : 'DAP', version: id === 'CAT2600003' ? 2 : 1,
      desc: { mro: 'Bearings, fasteners, hand tools and lubricants for plant maintenance.', it: 'Laptops, monitors and accessories at contract prices.', office: 'Stationery, paper and desk supplies for all offices.', safety: 'Gloves, masks, ear plugs and first-aid refills.', electrical: 'LED lighting, switchgear, cables and wiring accessories.', furniture: 'Desks, chairs and storage for offices and plants.', packaging: 'Cartons, tapes and stretch film for dispatch.', services: 'Helpdesk, device setup and network support at rate-card prices.', facilities: 'Cleaning chemicals, hygiene kits and housekeeping services.', lab: 'Gloves, pipette tips and glassware for QC labs.' }[cat] || '',
      files: id === 'CAT2600003' ? ['CTR-2002_price-list.xlsx', 'MRO-spec-sheets.pdf'] : [], modified: id === 'CAT2600003' ? ['2026-11-18', 'Priya Nair', 'update IR-CAT-0042 approved'] : [created, 'Rahul Verma', 'created'],
      spend: { CAT2600001: 21400000, CAT2600002: 1860000, CAT2600003: 3840000, CAT2600004: 2950000, CAT2600005: 1120000, CAT2600009: 1640000, CAT2600010: 980000, CAT2600011: 2100000, CAT2600012: 760000, CAT2600013: 540000 }[id] || 0, orders: { CAT2600001: 96, CAT2600002: 1240, CAT2600003: 412, CAT2600004: 188, CAT2600005: 302, CAT2600009: 146, CAT2600010: 64, CAT2600011: 38, CAT2600012: 210, CAT2600013: 97 }[id] || 0,
      blocked: id === 'CAT2600003' ? 7 : 0, version: id === 'CAT2600003' ? 4 : 1,
      /* how the catalog came in (BR-C28) and the document that backs its prices (BR-C30) */
      channel: contract ? 'contract' : { CAT2600002: 'upload', CAT2600005: 'supplier', CAT2600012: 'document', CAT2600007: 'form' }[id] || 'form',
      backing: contract ? { type: 'Contract in Procuresprint', ref: contract, from: c.start, to: c.end, file: `${contract}_signed.pdf` }
        : { type: id === 'CAT2600005' ? 'Supplier quotation' : 'Signed price agreement / MSA', ref: 'Q-' + id.slice(-4), from: start, to: id === 'CAT2600005' ? end : addMonths(start, 18), file: `${id}_price-backing.pdf` },   /* MSAs run 18 months, so Extend has room */
      blockReason: id === 'CAT2600015' ? 'Supplier Bosch Industrial is purchase-blocked in the supplier master (automatic, BR-C24)' : '',
      /* v1.1: auto-renewal invitation (on by default for supplier-upload catalogs, FR-120), visibility by requester group (FR-181) */
      autoRenew: id === 'CAT2600022' || (!contract && { CAT2600005: 1 }[id] === 1),
      visibility: { CAT2600017: ['Department · IT'], CAT2600024: ['User group · Lab QC team', 'Role · Lab analyst'] }[id] || [],
      termReason: id === 'CAT2500007' ? ['Vendor dispute', '2026-02-12', 'John Doe · Procurement manager'] : null };
  });

  /* v1.1 samples: earlier versions of the MRO catalog (for version comparison) and a Scheduled price change on Electrical (FR-101) */
  const PH0 = [{ kind: 'price', code: 'G-100244', label: 'G-100244 · Unit price', from: 390, to: 410, pct: 5.1, at: '2026-04-10', req: 'CR26000011', by: 'Meera Iyer', v: 2 },
    { kind: 'price', code: 'G-100263', label: 'G-100263 · Unit price', from: 170, to: 180, pct: 5.9, at: '2026-08-02', req: 'CR26000027', by: 'Ananya Rao', v: 3 },
    { kind: 'price', code: 'G-100336', label: 'G-100336 · Unit price', from: 49, to: 45, pct: -8.2, at: '2026-08-02', req: 'CR26000027', by: 'Ananya Rao', v: 3 }];
  CATALOGS.forEach(c => { if (c.id === 'CAT2600003') c.priceHistory = PH0.map(x => ({ ...x }));
    if (c.id === 'CAT2600009') c.scheduled = { from: '2027-01-01', req: 'CR26000040', v: 2, approved: '2026-11-26', changes: [{ kind: 'price', code: 'G-2000208', label: 'G-2000208 · Unit price', from: 395, to: 419, pct: 6.1 }, { kind: 'price', code: 'G-2100215', label: 'G-2100215 · Unit price', from: 1240, to: 1290, pct: 4 }, { kind: 'price', code: 'G-2300230', label: 'G-2300230 · Unit price', from: 2975, to: 2890, pct: -2.9 }] }; });
  const MORE = { CAT2600016: [8600000, 58, ['Chennai', 'Pune', 'Bangalore']], CAT2600017: [3200000, 41, ['Chennai', 'Pune', 'Bangalore']], CAT2600018: [940000, 176, ['Chennai', 'Pune']], CAT2600019: [410000, 22, ['Pune']],
    CAT2600020: [2280000, 233, ['Chennai', 'Pune']], CAT2600021: [1150000, 129, ['Chennai']], CAT2600022: [1720000, 47, ['Chennai', 'Bangalore']], CAT2600023: [5400000, 12, ['Chennai', 'Pune']],
    CAT2600024: [880000, 81, ['Chennai', 'Pune']], CAT2600025: [2640000, 268, ['Chennai', 'Pune', 'Bangalore']], CAT2600026: [690000, 355, ['Chennai', 'Pune']], CAT2600027: [1950000, 6, ['Pune', 'Bangalore']] };
  CATALOGS.forEach(c => { const m = MORE[c.id]; if (m) Object.assign(c, { spend: m[0], orders: m[1], plants: m[2] }); });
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
  /* line fields from the BRD (Catalog Fields 22–47): SIN, price unit, order multiple, five charges each with a model, warranty, plants, preferred */
  const CHARGES = [['freight', 'Freight'], ['install', 'Installation'], ['loading', 'Loading / unloading'], ['insurance', 'Insurance'], ['other', 'Other charges']];
  const MODELS = { order: 'Flat per order', unit: 'Per unit', pct: '% of net value' };
  /* item master by category (Active, catalog-eligible, with the plants each item is extended to) — what lines can be picked from */
  const MASTER = {
    mro: ITEM0.map(([code, desc, , uom]) => ({ code, desc, uom, plants: code === 'G-100318' ? ['Chennai'] : ['Chennai', 'Pune', 'Bangalore'], status: code === 'G-100251' ? 'blocked' : 'active' })),
    safety: [['S-200110', 'GLOVES, NITRILE, CUT RESISTANT, L', 'PAIR'], ['S-200118', 'SAFETY GOGGLES, ANTI-FOG, CLEAR', 'EA'], ['S-200125', 'EAR PLUGS, FOAM, PK200', 'PK'], ['S-200131', 'HARD HAT, HDPE, WHITE', 'EA'], ['S-200140', 'RESPIRATOR, N95, PK20', 'PK'], ['S-200152', 'SAFETY SHOES, S3, SIZE 9', 'PAIR']].map(([code, desc, uom]) => ({ code, desc, uom, plants: ['Chennai', 'Pune'], status: 'active' })),
  };
  const ITEMS = ITEM0.map(([code, desc, part, uom, price, moq, lead, status], i) => ({ code, desc, part, sin: part, uom, price, priceUnit: 1, moq, mult: [1, 1, 1, 1, 5, 12, 10, 1][i % 8], lead, status,
    charges: i % 3 === 0 ? { freight: [150, 'order'] } : i % 3 === 1 ? { freight: [2, 'pct'], loading: [40, 'order'] } : {}, preferred: i % 4 !== 3, warranty: [12, 0, 0, 24, 0, 0, 0, 12][i % 8], plants: ['Chennai', 'Pune'], match: 'picked' }));
  /* net = qty × price; total adds every charge by its model (BRD fields 38–39) */
  const chargeAmt = (x, qty) => Object.entries(x.charges || {}).reduce((t, [, [a, m]]) => t + (m === 'order' ? a : m === 'unit' ? a * qty : (x.price * qty) * a / 100), 0);
  const totalAt = (x, qty = x.moq) => x.price * qty / (x.priceUnit || 1) + chargeAmt(x, qty);
  const chargeText = x => { const e = Object.entries(x.charges || {}); return e.length ? e.map(([k, [a, m]]) => `${CHARGES.find(c => c[0] === k)[1]} ${m === 'pct' ? a + '%' : inr(a) + (m === 'unit' ? '/unit' : '/order')}`).join(' · ') : 'None'; };

  /* change requests (PS-325 update/extend, PS-326 block/unblock/retire) */
  /* approver roles from the approval matrix (BR-C49) and who holds them in the sample */
  const ROLES = { lead: ['Category buyer lead', 'Meera Iyer', 'Karthik Menon'], manager: ['Category manager', 'Ananya Rao', 'Meera Iyer'], head: ['Procurement head', 'Vikram Sen', 'Ananya Rao'], pm: ['Procurement manager', 'John Doe', 'Vikram Sen'] };
  const L = (role, rule, done) => ({ role: ROLES[role][0], person: ROLES[role][1], backup: ROLES[role][2], rule, ...(done ? { decided: 'approved', at: done[0], note: done[1] || '' } : {}) });
  const BK = (type, ref, file, from = '2026-11-01', to = '2027-10-31') => ({ type, ref, file, from, to });
  /* one request per status of the PR state model, so every screen has something to show */
  const REQ0 = [
    { id: 'CR26000042', cat: 'CAT2600003', kind: 'Update', channel: 'form', what: 'Price revision for 18 items', by: 'Priya Nair', at: '2026-11-12', status: 'completed', v: 4, levels: [L('manager', 'AM-04 · price increase above 5%', ['2026-11-14'])], level: 1, backing: BK('Contract amendment', 'CTR-2002-A1', 'CTR-2002_amendment-1.pdf'),
      changes: [{ kind: 'price', code: 'G-100208', label: 'G-100208 · Unit price', from: 365, to: 395, pct: 8.2 }, { kind: 'price', code: 'G-100221', label: 'G-100221 · Unit price', from: 6600, to: 6850, pct: 3.8 }] },
    { id: 'CR26000043', cat: 'CAT2600002', kind: 'Update', channel: 'form', what: '3 price changes · v1 → v2', by: 'Rahul Verma', at: '2026-11-28', status: 'pending', level: 1, levels: [L('manager', 'AM-04 · price increase above 5% (highest +7.4%)')],
      backing: BK('Supplier quotation', 'STP-Q-88213', 'Staples_quote_88213.pdf'), reason: 'Q4 price revision from Staples; paper mill price rise.', maxRise: 7.4,
      changes: [{ kind: 'price', code: 'G-200208', label: 'G-200208 · Unit price', from: 368, to: 395, pct: 7.3 }, { kind: 'price', code: 'G-201215', label: 'G-201215 · Unit price', from: 1210, to: 1240, pct: 2.5 }, { kind: 'price', code: 'G-203230', label: 'G-203230 · Unit price', from: 3050, to: 2975, pct: -2.5 }] },
    { id: 'CR26000044', cat: 'CAT2600006', kind: 'New', channel: 'contract', what: 'New catalog from contract CTR-2004 · 38 lines', by: 'Rahul Verma', at: '2026-11-25', status: 'pending', level: 2,
      levels: [L('lead', 'AM-01 · new catalog', ['2026-11-26', 'Lines match the contract.']), L('head', 'AM-02 · value above USD 50,000 (USD 94,000)')], value: 7800000,
      backing: BK('Contract in Procuresprint', 'CTR-2004', 'CTR-2004_signed.pdf', '2026-05-01', '2027-04-30'), reason: 'Lab supplies for Chennai and Pune; contract added two plants, so approval is not skipped (AM-11).' },
    { id: 'CR26000045', cat: 'CAT2600007', kind: 'New', channel: 'upload', what: 'New catalog · 42 lines from a price list', by: 'Rahul Verma', at: '2026-11-27', status: 'clarification', level: 1, levels: [L('lead', 'AM-01 · new catalog · AM-12 quotation-based')], value: 1260000,
      backing: BK('Supplier quotation', 'JCI-Q-2026-117', 'JohnsonControls_quote_117.pdf'), reason: 'Facility maintenance consumables for Pune.',
      thread: [{ who: 'Meera Iyer · Category buyer lead', at: '2026-11-29', text: 'Freight is per order on the quote but per unit on 6 lines here. Which is right?' }] },
    { id: 'CR26000046', cat: 'CAT2600008', kind: 'New', channel: 'contract', what: 'New catalog from contract CTR-2005 · 24 lines', by: 'Rahul Verma', at: '2026-11-20', status: 'returned', level: 1, levels: [L('lead', 'AM-11 · contract catalog with longer validity')], value: 2400000,
      backing: BK('Contract in Procuresprint', 'CTR-2005', 'CTR-2005_signed.pdf', '2026-07-01', '2027-06-30'), returned: { code: 'Wrong item or plant', note: 'Bangalore isn\'t in the contract scope. Remove it or attach the amendment.', by: 'Meera Iyer', at: '2026-11-22' } },
    { id: 'CR26000047', cat: 'CAT2600005', kind: 'Update', channel: 'supplier', what: 'Supplier upload · 3M India · 6 lines', by: '3M India (supplier portal)', at: '2026-12-01', status: 'buyer_review', level: 0, levels: [], invite: 'INV2600003', supplier: 'SUP-00218',
      backing: BK('Supplier quotation', '3M-Q-55102', '3M_quotation_55102.pdf', '2026-12-01', '2027-11-30'), reason: 'Revised safety prices and two new lines for Chennai and Pune (invitation INV2600003).' },
    { id: 'CR26000048', cat: '', kind: 'New', channel: 'upload', what: 'Price list upload · Aster Components · 12 rows, 6 need fixing', by: 'Rahul Verma', at: '2026-12-02', status: 'validation', level: 0, levels: [], supplier: 'SUP-00480', upload: 'aster_pricelist_dec.xlsx', errors: ['6 of 12 rows failed the checks. Fix them, or submit the valid rows only.'] },
    { id: 'CR26000041', cat: 'CAT2600012', kind: 'Block', channel: 'form', what: 'Block for stock-take', by: 'Rahul Verma', at: '2026-12-01', status: 'withdrawn', level: 1, levels: [L('lead', 'AM-07 · block / unblock')], reason: 'Stock-take at Pune.', withdrawn: { code: 'Raised in error', at: '2026-10-02' } },
    { id: 'CR26000040', cat: 'CAT2600009', kind: 'Update', channel: 'form', what: '3 price changes · effective 1 Jan 2027', by: 'Rahul Verma', at: '2026-11-24', status: 'completed', effective: '2027-01-01', done: '2026-11-26', level: 1, levels: [L('manager', 'AM-04 · price increase above 5% (highest +6.1%)', ['2026-11-26', 'Copper price rise; Jan list confirmed.'])],
      backing: BK('Supplier quotation', 'SE-Q-7719', 'Schneider_quote_7719.pdf', '2027-01-01', '2027-09-30'), reason: 'Schneider January price list.', changes: [{ kind: 'price', code: 'G-2000208', label: 'G-2000208 · Unit price', from: 395, to: 419, pct: 6.1 }, { kind: 'price', code: 'G-2100215', label: 'G-2100215 · Unit price', from: 1240, to: 1290, pct: 4 }, { kind: 'price', code: 'G-2300230', label: 'G-2300230 · Unit price', from: 2975, to: 2890, pct: -2.9 }] },
    { id: 'CR26000049', cat: 'CAT2600018', kind: 'Update', channel: 'supplier', what: 'Supplier price change · Honeywell Safety · 4 lines', by: 'Honeywell Safety India (supplier portal)', at: '2026-11-30', status: 'supplier_q', level: 0, levels: [], supplier: 'SUP-00305', effective: '2027-01-15', initiated: 'supplier', code: 'Raw material cost',
      backing: BK('Supplier price letter', 'HSI-PL-2027-01', 'Honeywell_price_letter_Jan27.pdf', '2027-01-15', '2027-02-28'), reason: 'Nitrile and polycarbonate input costs up 9% since June.', replyDue: '2026-12-04',
      changes: [{ kind: 'price', code: 'G-2000208', label: 'G-2000208 · Unit price', from: 395, to: 431, pct: 9.1 }, { kind: 'price', code: 'G-2100215', label: 'G-2100215 · Unit price', from: 1240, to: 1330, pct: 7.3 }, { kind: 'price', code: 'G-2200221', label: 'G-2200221 · Unit price', from: 6850, to: 7290, pct: 6.4 }, { kind: 'price', code: 'G-2400244', label: 'G-2400244 · Unit price', from: 410, to: 432, pct: 5.4 }],
      thread: [{ who: 'Rahul Verma · catalog owner', at: '2026-12-01', text: 'Your letter says 9% on all lines, but the safety goggles go up only 5.4%. Which is right for G-2400244?', to: 'supplier' }] },
    { id: 'CR26000039', cat: 'CAT2500007', kind: 'Terminate', channel: 'form', what: 'Terminate · vendor dispute', by: 'Rahul Verma', at: '2026-02-09', status: 'completed', level: 1, levels: [L('pm', 'AM-09 · terminate', ['2026-02-12', 'Dispute confirmed by legal.'])], code: 'Vendor dispute' },
  ];

  /* items buyers can order (shared by the E-Catalog grid view and Catalog Items) */
  const SHOP_CATS = { IT: ['IT Hardware', 'laptop_mac'], SW: ['Software Licenses', 'apps'], OS: ['Office Supplies', 'inventory_2'], MRO: ['MRO', 'construction'], PS: ['Professional Services', 'support_agent'], FAC: ['Facility', 'cleaning_services'], EL: ['Electrical', 'electrical_services'], FUR: ['Furniture', 'chair'], PKG: ['Packaging', 'inventory_2'], LAB: ['Laboratory', 'science'] };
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
    { id: 'PS-001', cat: 'PS', stock: 'Available', name: 'Annual IT Support Retainer', spec: 'Managed helpdesk and on-site support, 40 hours per month', rating: 4.6, price: 480000, unit: 'YEAR', lead: 0, catalog: 'netcore' },
    { id: 'FAC-001', cat: 'FAC', stock: 'Available', name: 'Housekeeping Services (Monthly)', spec: 'Daily cleaning and consumables for up to 10,000 sq ft', rating: 4.1, price: 62000, unit: 'MONTH', lead: 7, catalog: 'diversey' },
    { id: 'PS-002', cat: 'PS', stock: 'Available', name: 'Laptop Imaging & Setup', spec: 'Standard image, domain join and data transfer, per device', rating: 4.4, price: 1500, unit: 'EA', lead: 2, catalog: 'netcore' },
    { id: 'PS-003', cat: 'PS', stock: 'Available', name: 'Network Health Check', spec: 'On-site audit of switches, Wi-Fi and firewall with report, per site', rating: 4.5, price: 35000, unit: 'EA', lead: 5, catalog: 'netcore' },
    { id: 'FAC-002', cat: 'FAC', stock: 'In stock', name: 'Floor Cleaner Concentrate, 5 L', spec: 'pH-neutral, dilutes 1:100, for vinyl and tile floors', rating: 4.3, price: 1350, unit: 'CAN', lead: 3, catalog: 'diversey' },
    { id: 'FAC-003', cat: 'FAC', stock: 'Available', name: 'Washroom Hygiene Kit (Monthly)', spec: 'Soap, sanitiser, tissue and bin liners for one washroom block', rating: 4.2, price: 4800, unit: 'MONTH', lead: 5, catalog: 'diversey' },
    { id: 'EL-001', cat: 'EL', stock: 'In stock', name: 'LED Panel Light 2x2, 36 W', spec: 'Recessed, 4000 K neutral white, 3600 lm, with driver', rating: 4.5, price: 1450, unit: 'EA', lead: 4, catalog: 'schneider' },
    { id: 'EL-002', cat: 'EL', stock: 'In stock', name: 'MCB 32 A, Single Pole, C-curve', spec: '10 kA breaking capacity, DIN-rail mount', rating: 4.6, price: 320, unit: 'EA', lead: 3, catalog: 'schneider' },
    { id: 'EL-003', cat: 'EL', stock: 'Low stock', name: 'FR Copper Cable 2.5 sq mm, 90 m', spec: 'Flame-retardant PVC insulated, single core, red', rating: 4.4, price: 3950, unit: 'COIL', lead: 6, catalog: 'schneider' },
    { id: 'FUR-001', cat: 'FUR', stock: 'In stock', name: 'Workstation Desk, 1400 x 700', spec: 'Laminated top, cable tray and modesty panel', rating: 4.3, price: 14500, unit: 'EA', lead: 12, catalog: 'godrej' },
    { id: 'FUR-002', cat: 'FUR', stock: 'In stock', name: 'Visitor Chair, Fabric', spec: 'Cantilever chrome frame, upholstered seat and back', rating: 4.1, price: 4200, unit: 'EA', lead: 10, catalog: 'godrej' },
    { id: 'FUR-003', cat: 'FUR', stock: 'Low stock', name: 'Steel Storage Cabinet, 4 Shelf', spec: 'Lockable swing doors, 1980 mm high, powder coated', rating: 4.4, price: 11800, unit: 'EA', lead: 14, catalog: 'godrej' },
    { id: 'PKG-001', cat: 'PKG', stock: 'In stock', name: 'Corrugated Box, 5-ply, 18x12x12 in', spec: 'Brown kraft, 32 ECT, pack of 25', rating: 4.3, price: 1150, unit: 'PACK', lead: 3, catalog: 'uline' },
    { id: 'PKG-002', cat: 'PKG', stock: 'In stock', name: 'BOPP Packing Tape, 48 mm', spec: 'Clear, 65 m per roll, pack of 6', rating: 4.2, price: 540, unit: 'PACK', lead: 2, catalog: 'uline' },
    { id: 'PKG-003', cat: 'PKG', stock: 'In stock', name: 'Stretch Film Roll, 500 mm', spec: '23 micron cast film, 2.5 kg roll', rating: 4.4, price: 890, unit: 'ROLL', lead: 3, catalog: 'uline' },
    { id: 'LAB-001', cat: 'LAB', stock: 'In stock', name: 'Nitrile Exam Gloves, Medium', spec: 'Powder-free, 240 mm, box of 100', rating: 4.5, price: 650, unit: 'BOX', lead: 3, catalog: 'merck' },
    { id: 'LAB-002', cat: 'LAB', stock: 'In stock', name: 'Pipette Tips 200 µL', spec: 'Sterile, filtered, racked, pack of 960', rating: 4.6, price: 2100, unit: 'PACK', lead: 5, catalog: 'merck' },
    { id: 'LAB-003', cat: 'LAB', stock: 'Low stock', name: 'Glass Beaker Set, 50–1000 mL', spec: 'Borosilicate 3.3, low form, set of 6', rating: 4.4, price: 2850, unit: 'SET', lead: 7, catalog: 'merck' },
  ];
  const SHOP_CATALOG = { dell: 'CAT2600001', staples: 'CAT2600002', grainger: 'CAT2600003', m3: 'CAT2600005', uline: 'CAT2600004', schneider: 'CAT2600009', godrej: 'CAT2600010', netcore: 'CAT2600011', diversey: 'CAT2600012', merck: 'CAT2600013' };

  /* store */
  const KEY = 'cat-v2:';
  const load = (k, seed) => { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : seed; } catch { return seed; } };
  const save = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
  /* catalog settings (C08). Defaults from the BRD; the admin changes them on catalog-settings.html */
  const SETTINGS0 = { riseThreshold: 5, valueThresholdUSD: 50000, usdRate: 83, maxMonths: 24, graceDays: 90, contractSkip: true, approvalRequired: false, recheckBeforePO: false,
    alerts: [30, 15, 7], moqAction: 'warn', remindH: 24, escalateH: 48, retentionYears: 8, ocrConfidence: 90, matchConfidence: 85, aiOn: true, supplierUpload: true, maxFileMB: 20, inviteDays: 14,
    /* v1.1 configuration register (21.5) */
    backingMandatory: true, quoteMonths: 6, outlierLast: 20, outlierPeer: 25, ceilingWarn: 80, ceilingAction: 'block', renewalOn: true, renewalDays: 45, renewalDueBefore: 15,
    supplierChange: true, noticeDays: 30, replyDays: 3, erpSync: false, complianceAction: 'block', complianceRemind: 30, retentionDeclined: 8, compareLimit: 4, maxLines: 5000, deactivateTo: 'Category buyer lead',
    /* approval matrix (C24, FR-98 / FR-99): the 11.2 template, loaded and active for this customer; versions carry an effective date */
    matrix: null, matrixVersions: [{ v: 1, from: '2026-06-01', by: 'Priya Nair', note: 'Template 11.2 loaded' }, { v: 2, from: '2026-10-01', by: 'Priya Nair', note: 'AM-04 threshold set to 5%' }],
    /* approver assignment (FR-94): role × category → named user and backup; '' = use the default person */
    assign: null };
  /* matrix template (BRD 11.2): rule → approver roles in order. Out of the box no rule is active; this customer loaded the template. */
  const RULES = [['AM-01', 'New catalog up to the value threshold', ['lead']], ['AM-02', 'New catalog above the value threshold', ['lead', 'head']], ['AM-03', 'Price increase up to the threshold', ['lead']], ['AM-04', 'Price increase above the threshold', ['manager']],
    ['AM-05', 'Price decrease', ['lead']], ['AM-06', 'Extend validity (no price change)', ['lead']], ['AM-07', 'Block / Unblock', ['lead']], ['AM-08', 'MOQ, lead time or charges only', ['lead']], ['AM-09', 'Terminate', ['pm']],
    ['AM-10', 'Contract catalog, all values match the contract', []], ['AM-11', 'Contract catalog, lead time or preferred only', []], ['AM-12', 'Extra triggers: quotation-based, price ≠ backing, manually verified, supplier-initiated', ['lead']]];
  const MATRIX0 = Object.fromEntries(RULES.map(([id, , roles]) => [id, { on: true, roles: [...roles] }]));
  const PEOPLE = ['Meera Iyer', 'Karthik Menon', 'Ananya Rao', 'Vikram Sen', 'John Doe', 'Priya Nair', 'Sanjay Kulkarni', 'Divya Shetty'];
  const ASSIGN0 = { lead: ['Meera Iyer', 'Karthik Menon'], manager: ['Ananya Rao', 'Meera Iyer'], head: ['Vikram Sen', 'Ananya Rao'], pm: ['John Doe', 'Vikram Sen'] };
  /* a few categories have their own people */
  const ASSIGN_CAT = { 'lab|manager': ['Sanjay Kulkarni', 'Ananya Rao'], 'it|lead': ['Divya Shetty', 'Meera Iyer'], 'facilities|lead': ['Karthik Menon', 'Meera Iyer'] };
  /* supplier upload invitations (C13 / C15): Draft → Sent → Viewed → Uploaded → Closed; Expired after the due date; Revoked by the buyer */
  const INV0 = [
    ['INV2600001', 'SUP-00480', ['mro', 'safety'], ['Chennai', 'Pune'], 'selected', ['G-100208', 'G-100215', 'G-100221', 'G-100244', 'G-100263', 'S-200110', 'S-200118', 'S-200140'], '2026-11-28', '2026-12-12', 'viewed', ''],
    ['INV2600002', 'SUP-00107', ['safety'], ['Chennai', 'Pune'], 'all', [], '2026-11-30', '2026-12-20', 'sent', ''],
    ['INV2600003', 'SUP-00218', ['safety'], ['Chennai', 'Pune'], 'all', [], '2026-11-20', '2026-12-05', 'uploaded', 'CR26000047'],
    ['INV2600004', 'SUP-00112', ['packaging'], ['Chennai'], 'all', [], '2026-11-01', '2026-11-25', 'expired', ''],
    ['INV2600005', 'SUP-00104', ['office'], ['Mumbai', 'Gurugram'], 'all', [], '2026-02-20', '2026-03-05', 'closed', ''],
    ['INV2600006', 'SUP-00270', ['facilities'], ['Pune'], 'selected', [], '2026-10-10', '2026-10-24', 'revoked', ''],
    ['INV2600007', 'SUP-00231', ['lab'], ['Chennai', 'Pune'], 'all', [], '2026-12-02', '2026-12-16', 'draft', ''],
  ].map(([id, supplier, cats, plants, scope, items, sent, due, status, req]) => ({ id, supplier, cats, plants, scope, items, sent, due, status, req, currency: 'INR', from: '2027-01-01', to: '2027-12-31', by: 'Rahul Verma', log: [] }));
  /* v1.1 sample: the renewal invitation sent 45 days before Seating & Workstations expires (FR-120) */
  INV0.push({ id: 'INV2600008', supplier: 'SUP-00325', cats: ['furniture'], plants: ['Chennai', 'Bangalore'], scope: 'own', items: [], sent: '2026-11-25', due: '2026-12-25', status: 'viewed', req: '', currency: 'INR', from: '2027-01-10', to: '2028-01-09', by: 'System (auto-renewal)', log: [], renewal: 'CAT2600022' });
  const db = { catalogs: load('catalogs', CATALOGS), requests: load('requests', REQ0), settings: { ...SETTINGS0, ...load('settings', {}) }, invites: load('invites', INV0), opps: load('opps', null) };
  /* a browser that saved catalogs before new sample catalogs were added gets them too, and their marketplace flag; same for new v1.1 sample fields, requests and invitations */
  CATALOGS.forEach(c => { const x = db.catalogs.find(k => k.id === c.id); if (!x) db.catalogs.push(c); else { if (c.mkt && !x.mkt) { x.mkt = true; x.desc = x.desc || c.desc; }
    ['autoRenew', 'visibility', 'scheduled', 'priceHistory'].forEach(k => { if (!(k in x) && k in c) x[k] = c[k]; }); } });
  REQ0.forEach(r => { if (!db.requests.some(x => x.id === r.id)) db.requests.push(r); });
  INV0.forEach(v => { if (!db.invites.some(x => x.id === v.id)) db.invites.push(v); });
  if (load('settings', {}).approvalRequired === true && !load('settings', {}).v11) { db.settings.approvalRequired = false; }   /* v1.1: default is auto-approve when no rule matches */
  const persist = k => save(k, db[k]);
  const cartLoad = () => load('cart', {});
  const cartSave = v => save('cart', v);
  const reset = () => { try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ } };

  const get = id => db.catalogs.find(c => c.id === id);
  const nextId = () => { const yy = TODAY.slice(2, 4); const n = db.catalogs.filter(c => c.id.startsWith('CAT' + yy)).map(c => +c.id.slice(5)).reduce((a, b) => Math.max(a, b), 0) + 1; return `CAT${yy}${String(n).padStart(5, '0')}`; };
  /* catalog request number: CR + YY + 6 digits (PS-325) */
  const nextReq = () => 'CR' + TODAY.slice(2, 4) + String(42 + db.requests.length).padStart(6, '0');
  /* the open request of a catalog (BR-C51: one at a time); Returned / Withdrawn stay open until resubmitted or cancelled */
  const OPEN = ['draft', 'submitted', 'validation', 'buyer_review', 'supplier_q', 'pending', 'clarification', 'returned', 'withdrawn'];
  const pending = id => db.requests.filter(r => r.cat === id && OPEN.includes(r.status));
  const eligibleContracts = () => CONTRACTS.filter(c => c.status === 'executed' && !db.catalogs.some(k => k.contract === c.id));
  const TYPE = { contract: 'Contract', internal: 'Internal' };
  /* catalog statuses (BRD Stages & Statuses). 'draft' = a new-catalog request that isn't completed yet, so the catalog isn't usable */
  const STATUS = { active: ['success', 'Active'], draft: ['warning', 'Draft'], expired: ['danger', 'Expired'], blocked: ['danger', 'Blocked'], terminated: ['', 'Terminated'], pending: ['info', 'Pending approval'] };
  const graceLeft = c => c.status === 'expired' ? db.settings.graceDays - days(c.end, TODAY) : null;   /* days left to extend an expired catalog (BR-C53) */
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
  const CATALOG_PHOTO = { CAT2600001: 'IT-001', CAT2600002: 'OS-001', CAT2600003: 'MRO-002', CAT2600005: 'MRO-001', CAT2600007: 'FAC-001', CAT2600008: 'OS-002', CAT2400001: 'FAC-001', CAT2600010: 'OS-002', CAT2600011: 'PS-001', CAT2600012: 'FAC-001' };
  const photo = id => { const p = PHOTOS[id]; return !p ? '' : p.local ? IMG_DIR + p.file : p.url || ''; };
  const art = (id, icon, alt = '') => photo(id)
    ? `<img class="ps-photo" src="${photo(id)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ms',textContent:'${icon}'}))">`
    : `<span class="ms" aria-hidden="true">${icon}</span>`;
  const catalogArt = c => art(CATALOG_PHOTO[c.id], catIcon(c.cat));
  const catIcon = k => CATEGORIES.find(c => c[0] === k)?.[2] || 'inventory_2';
  /* one horizontal progress for a catalog's life: details → items → approval → active, plus a closing step once it ends.
     journey('items') for a step name, or journey(catalog) to read it from the catalog's status, items and open requests. */
  const STEPS = [['details', 'Catalog details', 'Header, supplier, validity'], ['items', 'Add items', 'Items and prices'], ['approval', 'Approval', 'Approver checks it'], ['active', 'Active', 'Buyers can order']];
  const ENDS = { expired: ['Expired', 'Extend within the grace period'], blocked: ['Blocked', 'Ordering stopped'], terminated: ['Terminated', 'Final · view and export only'] };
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

  const INV_STATUS = { draft: ['warning', 'Draft'], sent: ['info', 'Sent'], viewed: ['info', 'Viewed'], uploaded: ['ai', 'Uploaded'], closed: ['success', 'Closed'], expired: ['danger', 'Expired'], revoked: ['', 'Revoked'] };
  /* a catalog's lines (sample: the MRO catalog has the full list, others six derived lines), with approved updates applied over them;
     lines follow the catalog status (BRD line status). Shared by the catalog detail and the catalog item page. */
  const applyTo = (items, a) => { if (!a) return; Object.entries(a.lines || {}).forEach(([code, v]) => { const x = items.find(i => i.code === code); if (!x) return; if (v.removed) items.splice(items.indexOf(x), 1); else Object.assign(x, v); }); (a.added || []).forEach(x => items.unshift({ ...x, status: 'active' })); };
  const linesOf = c => { const items = c.id === 'CAT2600003' ? ITEMS.map(x => ({ ...x, charges: { ...x.charges } })) : c.items ? ITEMS.slice(0, 6).map((x, i) => ({ ...x, charges: { ...x.charges }, code: x.code.replace('G-1', 'G-2' + i), status: 'active', plants: [...c.plants] })) : [];
    (c.applied || []).forEach(a => applyTo(items, a)); if (['blocked', 'expired', 'terminated'].includes(c.status)) items.forEach(x => { x.status = c.status; }); return items; };
  /* ---------- BRD v1.1 helpers ---------- */
  const seed = v => [...String(v)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7);
  const pctOf = (a, b) => a ? Math.round((b - a) / a * 1000) / 10 : 0;
  /* price benchmark for a line (FR-162): last approved price, other active offers for the item + plant (min / median), 12-month PO average,
     standard price where held and the category index. Sample figures, derived from the code so they stay the same between visits. */
  const bench = (code, last) => { const k = seed(code); const f = n => Math.round(last * n * 100) / 100;
    const peers = [f(0.88 + (k % 7) / 100), f(0.95 + (k % 6) / 100), f(1.01 + (k % 8) / 100)].sort((a, b) => a - b);
    return { last, peerMin: peers[0], peerMed: peers[1], offers: 1 + (k % 3), po12: f(0.97 + (k % 5) / 100), std: k % 3 ? f(0.96) : null, index: Math.round(((k % 11) - 3) * 10) / 10 }; };
  /* outlier check (FR-161, BR-C64): warn, never block, when a price differs from the last approved price by more than 20% or from the peer median by more than 25% */
  const outlier = (price, b) => { const s = db.settings; const vl = pctOf(b.last, price), vp = pctOf(b.peerMed, price); const why = [];
    if (Math.abs(vl) > s.outlierLast) why.push(`${vl > 0 ? '+' : ''}${vl}% vs the last approved price`); if (Math.abs(vp) > s.outlierPeer) why.push(`${vp > 0 ? '+' : ''}${vp}% vs the median of other offers`);
    return why.length ? why.join(' · ') : ''; };
  /* contract ceiling (FR-110 – FR-113): POs issued plus approved PRs not yet converted, against the contract value */
  const CEIL = { CAT2600003: 86, CAT2600023: 100, CAT2600016: 64, CAT2600001: 47, CAT2600009: 38, CAT2600011: 72, CAT2600025: 55, CAT2600013: 41, CAT2600004: 58, CAT2600006: 0, CAT2600008: 0, CAT2600015: 33 };
  const ceiling = c => { const k = c.type === 'contract' && ctr(c.contract); if (!k) return null; const pct = CEIL[c.id] ?? 30; const used = Math.round(k.value * pct / 100);
    return { contract: k.id, limit: k.value, used, po: Math.round(used * 0.84), pr: used - Math.round(used * 0.84), pct, state: pct >= 100 ? 'full' : pct >= db.settings.ceilingWarn ? 'warn' : 'ok' }; };
  /* compliance documents per line (FR-183): own, or inherited from the supplier or item; an expired one makes the line unavailable (or warns) */
  const DOCS = { CAT2600003: { 'G-100221': [['Safety data sheet', '2026-12-20', 'Supplier']], 'G-100341': [['Safety data sheet', '2026-11-15', 'Supplier']], 'G-100270': [['Pressure test certificate', '2027-06-30', 'Line']], 'G-100251': [['Safety data sheet', '2027-03-31', 'Item']] },
    CAT2600024: { 'G-2000208': [['Safety data sheet', '2027-02-28', 'Supplier']], 'G-2100215': [['Hazardous goods licence', '2026-12-28', 'Supplier']] } };
  /* renewals the supplier uploads in the portal; the buyer confirms them to restore the line (FR-183, FR-187) */
  const renewals = () => load('docren', {});
  const docKey = (c, code, type) => `${c.id}|${code}|${type}`;
  const renewDoc = (c, code, type, file, to) => { const r = renewals(); r[docKey(c, code, type)] = { file, to, at: TODAY, status: 'pending' }; save('docren', r); };
  const confirmDoc = (c, code, type) => { const r = renewals(); const k = docKey(c, code, type); if (r[k]) { r[k].status = 'confirmed'; r[k].by = 'Rahul Verma'; save('docren', r); } };
  const docsOf = (c, code) => (DOCS[c.id]?.[code] || []).map(([type, to0, from]) => { const rn = renewals()[docKey(c, code, type)]; const to = rn?.status === 'confirmed' ? rn.to : to0; const left = days(TODAY, to);
    return { type, to, from, left, state: left < 0 ? 'expired' : left <= db.settings.complianceRemind ? 'soon' : 'ok', renewal: rn?.status === 'pending' ? rn : null }; });
  const docsFor = supplier => db.catalogs.filter(c => c.supplier === supplier && DOCS[c.id]).flatMap(c => Object.keys(DOCS[c.id]).flatMap(code => docsOf(c, code).map(dd => ({ ...dd, cat: c, code }))));
  /* a line has no status of its own (OP-22, FR-72): it is available when its catalog is Active, its item is Active and no mandatory document has expired */
  const avail = (c, x) => { if (c.status !== 'active') return { ok: false, why: c.status === 'draft' ? 'Catalog not published yet' : `Catalog ${STATUS[c.status]?.[1].toLowerCase() || c.status}` };
    if (x.status === 'blocked') return { ok: false, why: 'Item blocked in the item master' };
    const exp = docsOf(c, x.code).find(dd => dd.state === 'expired'); if (exp) return db.settings.complianceAction === 'block' ? { ok: false, why: `${exp.type} expired ${d(exp.to)}` } : { ok: true, warn: `${exp.type} expired ${d(exp.to)}` };
    const soon = docsOf(c, x.code).find(dd => dd.state === 'soon'); return { ok: true, warn: soon ? `${soon.type} expires ${d(soon.to)}` : '' }; };
  const availChip = (c, x) => { const a = avail(c, x); return a.ok ? chip(a.warn ? 'warning' : 'success', 'Available') : chip('danger', 'Unavailable'); };
  /* ERP price sync (FR-186): per line Pending / Synced / Failed when the setting is on */
  const sync = (c, x) => { if (!db.settings.erpSync || c.status === 'draft') return null; let retried = {}; try { retried = JSON.parse(localStorage.getItem(KEY + 'erp-retry') || '{}'); } catch { /* ignore */ }
    const k = seed(c.id + x.code); if (retried[c.id + x.code]) return { st: 'pending', label: 'Pending' };
    return k % 11 === 0 ? { st: 'failed', label: 'Failed', err: 'Info record locked by another user in ERP (ME12)' } : k % 7 === 0 ? { st: 'pending', label: 'Pending' } : { st: 'synced', label: 'Synced', at: c.modified[0] }; };
  const retrySync = (c, x) => { let r = {}; try { r = JSON.parse(localStorage.getItem(KEY + 'erp-retry') || '{}'); } catch { /* ignore */ } r[c.id + x.code] = 1; save('erp-retry', r); };
  /* catalog value for approval (FR-185): Σ price × expected annual quantity; lines without it use the last 12 months' PO quantity, then price × MOQ */
  const annualOf = x => x.annual || (seed(x.code) % 2 ? null : x.moq * 24);
  const po12Of = x => seed(x.code + 'po') % 3 ? x.moq * (6 + seed(x.code) % 30) : null;
  const value = lines => { const b = { annual: 0, po: 0, moq: 0 }; const v = lines.reduce((t, x) => { const a = annualOf(x), p = po12Of(x); if (a) { b.annual++; return t + x.price * a; } if (p) { b.po++; return t + x.price * p; } b.moq++; return t + x.price * x.moq; }, 0);
    return { value: Math.round(v), basis: b, text: [b.annual && `${b.annual} by expected annual quantity`, b.po && `${b.po} by last 12 months' PO quantity`, b.moq && `${b.moq} by price × MOQ`].filter(Boolean).join(' · ') }; };
  /* requester groups that can narrow visibility (FR-181) */
  const GROUPS = ['Department · IT', 'Department · Facilities', 'Department · Quality', 'Cost centre · CC-4100 Plant maintenance', 'Cost centre · CC-2200 Office administration', 'User group · Lab QC team', 'Role · Lab analyst', 'Role · Maintenance technician', 'Role · Site admin'];
  /* the renewal invitation of a catalog, if one is out (FR-120 – FR-124) */
  const renewalOf = c => db.invites.find(v => v.renewal === c.id && !['closed', 'revoked'].includes(v.status));
  const renewalDue = c => { const s = db.settings; const send = new Date(c.end); send.setDate(send.getDate() - s.renewalDays); return send.toISOString().slice(0, 10); };
  /* who approves for a role in a category (FR-94): the assignment, else the default; a missing person falls back to the Category buyer lead with an admin alert */
  const assignment = () => db.settings.assign || Object.fromEntries(CATEGORIES.flatMap(([k]) => Object.keys(ASSIGN0).map(r => [`${k}|${r}`, ASSIGN_CAT[`${k}|${r}`] || ASSIGN0[r]])));
  const approver = (role, cat) => { const a = assignment()[`${cat}|${role}`]; if (a && a[0]) return { person: a[0], backup: a[1] || '' };
    const lead = assignment()[`${cat}|lead`] || ASSIGN0.lead; return { person: lead[0], backup: lead[1] || '', fallback: true }; };
  /* the matrix in force today: the newest version that has started (FR-99) */
  const inForce = () => { const v = (db.settings.matrixVersions || []).filter(x => x.matrix && x.from <= TODAY).at(-1);
    return v ? { matrix: v.matrix, rise: v.rise ?? db.settings.riseThreshold, value: v.value ?? db.settings.valueThresholdUSD } : { matrix: db.settings.matrix || MATRIX0, rise: db.settings.riseThreshold, value: db.settings.valueThresholdUSD }; };
  const matrix = () => inForce().matrix;
  /* catalog health score (17.6, FR-163): seven weighted factors out of 100; for non-contract catalogs the contract weight is shared pro rata */
  const monthsAgo = iso => Math.max(0, days(iso, TODAY) / 30.4);
  const health = c => { if (['draft', 'terminated'].includes(c.status)) return null;
    const L = linesOf({ ...c, status: 'active' }); const ce = ceiling(c); const open = pending(c.id)[0]; const left = days(TODAY, c.end);
    const lastPrice = [...(c.priceHistory || []).map(h => h.at), ...db.requests.filter(r => r.cat === c.id && r.status === 'completed' && r.kind === 'Update').map(r => r.done || r.at), c.created].sort().at(-1);
    const used = c.orders ? Math.min(100, 25 + seed(c.id) % 70) : 0;
    const pref = L.length ? Math.round(L.filter(x => x.preferred).length / L.length * 100) : 100;
    const age = open ? days(open.at, TODAY) : 0;
    const bkGap = c.backing && c.backing.to < c.end, expDoc = L.map(x => docsOf(c, x.code).find(dd => dd.state === 'expired') && x.code).find(Boolean); const docGap = bkGap || expDoc;
    const F = [
      ['Validity', 25, left >= 90 ? 1 : left > 30 ? 0.5 : left >= 1 ? 0.2 : 0, left < 0 ? `Expired ${-left} days ago` : `${left} days to valid to`],
      ['Price freshness', 15, monthsAgo(lastPrice) <= 12 ? 1 : monthsAgo(lastPrice) <= 18 ? 0.5 : 0, `Prices last changed ${d(lastPrice)}`],
      ['Usage', 20, used >= 60 ? 1 : used >= 30 ? 0.5 : 0, `${used}% of lines ordered in the last 6 months`],
      ['Preferred coverage', 10, pref >= 90 ? 1 : pref >= 50 ? 0.5 : 0, `${pref}% of item + plant combinations have a preferred line`],
      ['Contract ceiling', ce ? 10 : 0, ce ? (ce.pct >= 100 ? 0 : ce.pct >= 80 ? 0.5 : 1) : null, ce ? `${ce.pct}% of contract ${ce.contract} used` : 'Not contract-based; weight shared across the others'],
      ['Open request age', 10, !open || age < 5 ? 1 : age <= 15 ? 0.5 : 0, open ? `${open.id} open for ${age} days` : 'No open request'],
      ['Compliance', 10, docGap ? 0 : 1, docGap ? [bkGap ? `Backing ends ${d(c.backing.to)}, before valid to` : '', expDoc ? `A compliance document on ${expDoc} has expired` : ''].filter(Boolean).join('; ') : 'Backing covers the validity; documents valid']];
    const wsum = F.reduce((t, f) => t + f[1], 0); const k = 100 / wsum;
    const rows = F.map(([name, w, got, why]) => ({ name, weight: Math.round(w * k * 10) / 10, points: got == null ? null : Math.round(w * k * got * 10) / 10, why }));
    const score = Math.round(rows.reduce((t, r) => t + (r.points || 0), 0));
    return { score, band: score >= 80 ? ['success', 'Healthy'] : score >= 60 ? ['warning', 'Watch'] : ['danger', 'Action needed'], rows }; };
  const healthChip = c => { const h = health(c); return h ? chip(h.band[0], `${h.score} · ${h.band[1]}`) : '<span class="ink-3">—</span>'; };
  /* catalog candidates (C25, FR-160): monthly analysis of free-text PR lines and non-catalog PO lines from the last 12 months, grouped by AI */
  const CANDIDATES = [
    { id: 'CC-0412', desc: 'Nitrile gloves, cut resistant, size L', item: 'S-200110', cat: 'safety', sups: ['SUP-00305', 'SUP-00107'], last: 182, spend: 1460000, lines: 64, plants: ['Chennai', 'Pune'], src: 'Free-text PR lines', ai: 94 },
    { id: 'CC-0413', desc: 'Cable ties, nylon, 300 mm, pack of 100', item: 'G-100263', cat: 'mro', sups: ['SUP-00340', 'SUP-00107'], last: 176, spend: 920000, lines: 41, plants: ['Chennai', 'Pune'], src: 'Non-catalog PO lines', ai: 88 },
    { id: 'CC-0414', desc: 'Toner cartridge, HP 26A', item: '', cat: 'office', sups: ['SUP-00104', 'SUP-00350'], last: 6450, spend: 774000, lines: 28, plants: ['Chennai', 'Mumbai'], src: 'Free-text PR lines', ai: 71 },
    { id: 'CC-0415', desc: 'PTFE thread seal tape, 12 mm', item: 'G-100336', cat: 'mro', sups: ['SUP-00340', 'SUP-00107'], last: 44, spend: 610000, lines: 22, plants: ['Pune'], src: 'Non-catalog PO lines', ai: 82 },
    { id: 'CC-0416', desc: 'Laptop docking station, USB-C', item: '', cat: 'it', sups: ['SUP-00101', 'SUP-00301'], last: 14200, spend: 568000, lines: 19, plants: ['Bangalore', 'Chennai'], src: 'Demand requests + free-text PR lines', ai: 90 },
    { id: 'CC-0417', desc: 'First-aid kit refill, 50 person', item: '', cat: 'safety', sups: ['SUP-00218'], last: 2350, spend: 188000, lines: 12, plants: ['Pune'], src: 'Free-text PR lines', ai: 66 }];
  /* catalog demand requests (C29, FR-184): 'Can't find it? Request it' from requesters; always get an outcome (BR-C76) */
  const DEMAND0 = [
    { id: 'DR-2026-0031', by: 'Kavya Iyer · Maintenance, Pune', at: '2026-11-28', desc: 'Torque wrench, 1/2 in drive, 40–200 Nm', qty: 6, plant: 'Pune', supplier: 'SUP-00107', file: 'torque_wrench_spec.pdf', cat: 'mro', status: 'open' },
    { id: 'DR-2026-0030', by: 'Arun Das · IT, Bangalore', at: '2026-11-25', desc: 'Laptop docking station, USB-C, dual monitor', qty: 40, plant: 'Bangalore', supplier: 'SUP-00301', file: '', cat: 'it', status: 'open' },
    { id: 'DR-2026-0029', by: 'Neha Pillai · QC Lab, Chennai', at: '2026-11-21', desc: 'pH buffer solution set, 4.01 / 7.00 / 10.01', qty: 12, plant: 'Chennai', supplier: 'SUP-00335', file: '', cat: 'lab', status: 'converted', outcome: 'Added to Lab Chemicals Catalog (CR26000038)' },
    { id: 'DR-2026-0027', by: 'Rohit Shah · Admin, Mumbai', at: '2026-11-12', desc: 'Branded coffee mugs', qty: 200, plant: 'Mumbai', supplier: '', file: '', cat: 'office', status: 'rejected', outcome: 'One-off purchase; raise a free-text PR' }];
  /* enrichment and classification suggestions (C31, FR-178 – FR-180): AI suggestions with source and confidence, never applied without a person */
  const ENRICH0 = [
    { id: 'EN-101', cat: 'CAT2600003', code: 'G-100221', kind: 'Keywords', now: '—', sug: 'grease, EP2, lithium grease, bearing grease, lubricant', src: 'Supplier datasheet LG-EP2', conf: 92, level: 'catalog', status: 'open' },
    { id: 'EN-102', cat: 'CAT2600003', code: 'G-100263', kind: 'Supplier description', now: 'CABLE TIE, NYLON, 300 MM, PK100', sug: 'Nylon 6.6 cable tie, 300 × 4.8 mm, natural, pack of 100', src: 'Grainger product page', conf: 88, level: 'catalog', status: 'open' },
    { id: 'EN-103', cat: 'CAT2600003', code: 'G-100270', kind: 'Category', now: 'Industrial & MRO › Fasteners', sug: 'Industrial & MRO › Valves (UNSPSC 40141600)', src: 'Item description and datasheet', conf: 81, level: 'item', status: 'open' },
    { id: 'EN-104', cat: 'CAT2600002', code: 'G-2000208', kind: 'Image', now: 'No image', sug: 'Product photo from supplier datasheet, page 1', src: 'Staples datasheet', conf: 76, level: 'catalog', status: 'open' }];
  const opps = () => { if (!db.opps) db.opps = { demand: DEMAND0.map(x => ({ ...x })), dismissed: {}, converted: {}, enrich: ENRICH0.map(x => ({ ...x })) }; return db.opps; };
  window.CAT = { renewDoc, confirmDoc, docsFor, opps, health, healthChip, CANDIDATES, DEMAND0, ENRICH0, inForce, RULES, MATRIX0, PEOPLE, ASSIGN0, assignment, approver, matrix, bench, outlier, pctOf, ceiling, docsOf, avail, availChip, sync, retrySync, annualOf, po12Of, value, GROUPS, renewalOf, renewalDue, seed, linesOf, applyTo, REG, PORTAL, eligible, MASTER, INV_STATUS, invStatus: s => chip(...(INV_STATUS[s] || ['', s])), CHARGES, MODELS, chargeAmt, totalAt, chargeText, OPEN, graceLeft, SETTINGS0, saveSettings: () => save('settings', db.settings), persistInvites: () => save('invites', db.invites), persistOpps: () => save('opps', db.opps), journey, PHOTOS, photo, art, catalogArt, SHOP_CATS, SHOP_ITEMS, SHOP_CATALOG, cartLoad, cartSave, TODAY, get MAX_MONTHS() { return db.settings.maxMonths; }, esc, d, inr, days, addMonths, SUPPLIERS, sup, supName, CONTRACTS, ctr, ORGS, OWNERS, CATEGORIES, catName, catIcon, ITEMS, db, persist, reset, get, nextId, nextReq, pending, eligibleContracts, TYPE, STATUS, chip, status, typeChip, left };
}
