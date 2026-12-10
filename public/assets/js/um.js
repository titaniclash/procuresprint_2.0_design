/* Procuresprint — User Management shared data and helpers (window.UM). Classic script, needs item-ui.js (IMUI) for dialogs and fields.
   Stories: PS-180 profile & lifecycle, PS-127 bulk upload, PS-130 groups, PS-212 Keycloak admin (roles, auth & security, sessions),
   PS-128 delegation & out of office, PS-129 audit. Sample data only; changes made in the prototype are kept in localStorage so the flow can be clicked through. */
{
  const TODAY = '2026-12-02';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = iso => { if (!iso) return '—'; const [y, m, dd] = String(iso).slice(0, 10).split('-'); return `${dd} ${MON[+m - 1]} ${y}`; };
  const dt = iso => iso ? `${d(iso)} · ${iso.slice(11, 16)}` : '—';

  /* ---------- sample data ---------- */
  const DEPTS = ['Procurement', 'Sourcing', 'Finance', 'IT', 'IT Operations', 'Marketing', 'Admin', 'Quality', 'Legal'];
  const DESIG = ['Procurement Lead', 'Category Manager', 'Buyer', 'Approver', 'AP Specialist', 'Finance Controller', 'Business User', 'MDM Analyst', 'Quality Lead', 'Legal Counsel', 'IT Administrator'];
  // id, first, last, empId, designation, dept, manager, phone, status, lastLogin, roles, groups, created
  const U0 = [
    ['USR-1001', 'John', 'Doe', 'MSD-00412', 'Procurement Lead', 'Procurement', 'USR-1006', '+91 98450 12345', 'active', '2026-12-02T09:12', ['buyer'], ['PRO-M', 'PRTOPO-All'], '2024-04-01'],
    ['USR-1002', 'Ananya', 'Rao', 'MSD-00518', 'Category Manager', 'Sourcing', 'USR-1001', '+91 99001 23456', 'active', '2026-12-02T08:40', ['buyer'], ['PRO-OFF', 'EVAL-COM'], '2024-06-17'],
    ['USR-1003', 'Rohan', 'Shah', 'MSD-00733', 'Buyer', 'Procurement', 'USR-1001', '+91 98860 34567', 'active', '2026-12-01T17:05', ['buyer'], ['PRO-OFF'], '2025-01-06'],
    ['USR-1004', 'Meera', 'Iyer', 'MSD-00291', 'Approver', 'IT Operations', 'USR-1011', '+91 97400 45678', 'active', '2026-12-01T11:22', ['approver'], ['APP-AU'], '2023-11-20'],
    ['USR-1005', 'Priya', 'Nair', 'MSD-00655', 'MDM Analyst', 'Procurement', 'USR-1001', '+91 96110 56789', 'active', '2026-11-30T16:48', ['mdm_analyst'], ['PRO-A'], '2024-09-02'],
    ['USR-1006', 'Vikram', 'Sen', 'MSD-00104', 'Finance Controller', 'Finance', '', '+91 98440 67890', 'active', '2026-11-28T10:03', ['approver'], ['APP-AU', 'H-PRO'], '2023-04-03'],
    ['USR-1007', 'Neha', 'Patel', 'MSD-00921', 'Business User', 'Marketing', 'USR-1009', '+91 90080 78901', 'inactive', '', ['requester'], ['REQ'], '2026-11-29'],
    ['USR-1008', 'Amit', 'Das', 'MSD-00577', 'Business User', 'Admin', 'USR-1004', '+91 99860 89012', 'suspended', '2026-11-10T09:41', ['requester'], ['REQ'], '2025-03-12'],
    ['USR-1009', 'Sara', 'Khan', 'MSD-00388', 'Category Manager', 'Marketing', 'USR-1002', '+91 98800 90123', 'active', '2026-12-02T07:58', ['buyer', 'approver'], ['EVAL-COM', 'OP-COM'], '2024-02-14'],
    ['USR-1010', 'Karthik', 'Menon', 'MSD-00810', 'AP Specialist', 'Finance', 'USR-1006', '+91 97310 01234', 'active', '2026-11-27T14:30', ['asn_approver'], ['PRTOPO-All'], '2025-05-19'],
    ['USR-1011', 'Deepa', 'Krishnan', 'MSD-00150', 'IT Administrator', 'IT', '', '+91 98450 11223', 'active', '2026-12-02T08:05', ['admin'], ['DA'], '2023-01-09'],
    ['USR-1012', 'Farhan', 'Ali', 'MSD-00966', 'Quality Lead', 'Quality', 'USR-1001', '+91 90190 22334', 'active', '2026-11-26T12:12', ['evaluator'], ['EVAL-COM'], '2025-08-25'],
    ['USR-1013', 'Lakshmi', 'Pillai', 'MSD-00702', 'Legal Counsel', 'Legal', 'USR-1006', '+91 99450 33445', 'suspended', '2026-10-31T18:20', ['contract_manager'], ['Contract'], '2024-12-01'],
    ['USR-1014', 'Arjun', 'Bose', 'MSD-00984', 'Buyer', 'Procurement', 'USR-1001', '+91 96200 44556', 'inactive', '', ['buyer'], ['PRO-OFF'], '2026-12-01'],
  ];
  /* supplier-portal users (Vendors KPI); they sign in through the supplier portal and get the vendor role only */
  const V0 = [
    ['USR-2001', 'Suresh', 'Iyengar', 'SUP-00107', 'Key Account Manager', 'Grainger India', '', '+91 98450 55001', 'active', '2026-12-01T15:20', ['vendor'], [], '2025-06-10'],
    ['USR-2002', 'Kavitha', 'Ramesh', 'SUP-00101', 'Sales Executive', 'Dell Technologies India', '', '+91 99000 55002', 'active', '2026-11-29T10:05', ['vendor'], [], '2025-04-02'],
    ['USR-2003', 'Mohit', 'Gupta', 'SUP-00218', 'Customer Success', '3M India', '', '+91 98110 55003', 'active', '2026-10-12T09:30', ['vendor'], [], '2025-09-18'],
  ];
  /* sign-in status from Keycloak, separate from the account lifecycle: blocked = locked after failed sign-ins */
  const BLOCKED = ['USR-1012', 'USR-2003'];
  const USERS = [...U0, ...V0].map(([id, first, last, empId, desig, dept, mgr, phone, status, last_, roles, groups, created]) => ({
    kind: id.startsWith('USR-2') ? 'vendor' : 'internal', login: BLOCKED.includes(id) ? 'blocked' : 'active',
    id, first, last, name: `${first} ${last}`, email: id.startsWith('USR-2') ? `${first}.${last}@${dept.split(' ')[0].toLowerCase()}.example.com`.toLowerCase() : `${first}.${last}@mindsprint.com`.toLowerCase(), empId, desig, dept, mgr, phone, status, lastLogin: last_, roles, groups, created,
    mfa: !['USR-1007', 'USR-1014'].includes(id), company: id.startsWith('USR-2') ? dept : id === 'USR-1009' ? 'Corporate Services · IN02' : 'Mindsprint Digital · IN01',
  }));

  // out of office: Scheduled · Active · Completed · Cancelled (PS-128 story 6)
  const OOO = [
    { id: 'OOO-031', user: 'USR-1006', start: '2026-11-30', end: '2026-12-06', msg: 'At the CFO offsite. Approvals go to Karthik Menon.', alt: 'USR-1010', route: 'Delegate', deleg: 'DLG-0042', status: 'active' },
    { id: 'OOO-034', user: 'USR-1001', start: '2026-12-22', end: '2027-01-02', msg: 'On leave for the holidays. For urgent purchase approvals contact Rohan Shah.', alt: 'USR-1003', route: 'Delegate', deleg: 'DLG-0045', status: 'scheduled' },
    { id: 'OOO-027', user: 'USR-1001', start: '2026-10-20', end: '2026-10-24', msg: 'Travelling for supplier visits.', alt: 'USR-1003', route: 'Delegate', deleg: 'DLG-0038', status: 'completed' },
    { id: 'OOO-029', user: 'USR-1004', start: '2026-11-14', end: '2026-11-15', msg: 'Personal leave.', alt: 'USR-1006', route: 'Manager', deleg: '', status: 'cancelled' },
  ];

  // delegations: Scheduled · Active · Expired · Cancelled (PS-128)
  const TYPES = ['PR Approvals', 'RFx Approvals', 'PO Approvals', 'Contract Approvals', 'Supplier Onboarding Approvals', 'Invoice Approvals', 'Item Master Approvals'];
  const DELEG = [
    { id: 'DLG-0042', from: 'USR-1006', to: 'USR-1010', types: ['PR Approvals', 'PO Approvals', 'Invoice Approvals'], start: '2026-11-30', end: '2026-12-06', reason: 'CFO offsite', status: 'active', by: 'USR-1006', created: '2026-11-25' },
    { id: 'DLG-0045', from: 'USR-1001', to: 'USR-1003', types: ['PR Approvals', 'PO Approvals'], start: '2026-12-22', end: '2027-01-02', reason: 'Annual leave', status: 'scheduled', by: 'USR-1001', created: '2026-12-01' },
    { id: 'DLG-0044', from: 'USR-1002', to: 'USR-1009', types: ['RFx Approvals', 'Contract Approvals'], start: '2026-12-08', end: '2026-12-12', reason: 'Training programme', status: 'scheduled', by: 'USR-1011', created: '2026-11-29' },
    { id: 'DLG-0040', from: 'USR-1004', to: 'USR-1006', types: ['All eligible approvals'], start: '2026-11-18', end: '2026-12-15', reason: 'Medical leave', status: 'active', by: 'USR-1011', created: '2026-11-17' },
    { id: 'DLG-0038', from: 'USR-1001', to: 'USR-1003', types: ['PR Approvals'], start: '2026-10-20', end: '2026-10-24', reason: 'Supplier visits', status: 'expired', by: 'USR-1001', created: '2026-10-15' },
    { id: 'DLG-0036', from: 'USR-1009', to: 'USR-1002', types: ['Supplier Onboarding Approvals'], start: '2026-10-01', end: '2026-10-10', reason: 'Conference travel', status: 'expired', by: 'USR-1009', created: '2026-09-26' },
    { id: 'DLG-0041', from: 'USR-1012', to: 'USR-1005', types: ['Item Master Approvals'], start: '2026-11-20', end: '2026-11-27', reason: 'Plant audit', status: 'cancelled', by: 'USR-1012', created: '2026-11-19' },
  ];

  // groups (PS-130)
  /* Group & Scope, as in the live Procuresprint admin (User Activity › Group & Scope):
     a group has a code and description, a Scope (what it can do per module and sub-process: Read, Write, Delete, Upload,
     Download, Send) and the Roles it carries. Members get the group's scope and roles. */
  const SCOPE = [
    ['Supplier Relationship Management', ['Supplier Profile', 'Supplier Risk', 'Supplier Performance', 'Supplier Scout']],
    ['User Management', ['Users', 'Group & Scope', 'Roles', 'Delegations', 'Audit Logs']],
    ['Master', ['Item Master', 'Material Group', 'Plant', 'Vendor Master', 'Catalog']],
    ['Purchase Request', ['Create PR', 'PR Tracker', 'PR to PO', 'Purchase Order']],
    ['Request For Quotation', ['RFQ Creation', 'Technical Evaluation', 'Commercial Evaluation', 'Award', 'Reverse Auction']],
    ['Approval', ['Approval Criteria', 'Approval Inbox']],
    ['VendorOnboarding', ['Invitation', 'Registration', 'KYC Review']],
    ['Vendor Response', ['RFQ Response', 'Clarifications', 'ASN']],
    ['Contract', ['Agreement Architect', 'Contract Repository']],
  ];
  const PERMS = [['R', 'Read'], ['W', 'Write'], ['D', 'Delete'], ['U', 'Upload'], ['L', 'Download'], ['S', 'Send']];
  /* scope helper: { 'Module': 'RL' } gives every sub-process of the module that access; { 'Module › Sub': 'RW' } one sub-process */
  const scopeOf = spec => { const out = {}; SCOPE.forEach(([mod, subs]) => subs.forEach(sub => { const v = spec[`${mod} › ${sub}`] ?? spec[mod] ?? spec['*'] ?? ''; if (v) out[`${mod} › ${sub}`] = v; })); return out; };
  const ALLP = 'RWDULS';
  const GROUPS = [
    ['EVAL-COM', 'Evaluation Committee', { 'Request For Quotation': 'R' }, ['evaluator', 'bid_evaluator']],
    ['OP-OFF', 'Opening Officer', { 'Request For Quotation': 'R', 'Request For Quotation › RFQ Creation': 'RL', 'Vendor Response': 'RL' }, ['opening_officer']],
    ['OP-COM', 'Opening Committee', { 'Request For Quotation': 'R', 'Vendor Response': 'R' }, ['opening_officer', 'bid_observer']],
    ['PRO-A', 'Procurement Admin', { Master: ALLP, 'Purchase Request': 'RWDL', 'Request For Quotation': 'RWDL', Approval: 'RW', Contract: 'RL' }, ['approval_criteria', 'mdm_analyst']],
    ['DA', 'Digital Admin', { '*': ALLP }, ['admin']],
    ['APP-AU', 'Approving Authority', { Approval: 'RWS', 'Purchase Request': 'RL', 'Request For Quotation': 'RL', Contract: 'RL', 'Vendor Response › ASN': 'R' }, ['approver', 'asn_approver', 'bid_approver']],
    ['H-PRO', 'Head of Procurement', { 'Purchase Request': 'RWL', 'Request For Quotation': 'RWLS', Approval: 'RWS', Contract: 'RWL', 'Supplier Relationship Management': 'RL' }, ['approver', 'awarder', 'bid_awarder']],
    ['PRO-M', 'Procurement Manager', { 'Purchase Request': 'RWDULS', 'Request For Quotation': 'RWDULS', Approval: 'RW', 'Supplier Relationship Management': 'RL', Contract: 'RWL' }, ['buyer', 'awarder', 'approver']],
    ['PRO-OFF', 'Procurement Officer', { 'Purchase Request': 'RWULS', 'Request For Quotation': 'RWULS', 'Vendor Response': 'R', 'Master › Catalog': 'R' }, ['buyer', 'asn_creator']],
    ['REQ', 'Requestor', { 'Purchase Request › Create PR': 'RWU', 'Purchase Request › PR Tracker': 'R', 'Master › Catalog': 'R' }, ['requester']],
    ['PRO_HEAD', 'Procuresprint head', { '*': 'RL', Approval: 'RWS' }, ['admin', 'approver']],
    ['PRTOPO-All', 'PR to PO All', { 'Purchase Request': ALLP, Approval: 'RW', 'Vendor Response › ASN': 'RW' }, ['buyer', 'requester', 'approver']],
    ['Contract', 'Contract', { Contract: ALLP, 'Request For Quotation › Award': 'R' }, ['contract_manager']],
    ['SRM-Admin', 'SRM Admin', { 'Supplier Relationship Management': ALLP, VendorOnboarding: ALLP }, ['srm_admin']],
    ['RA-PILOT', 'Reverse Auction Pilot', { 'Request For Quotation › Reverse Auction': 'RW' }, ['bid_observer'], 'inactive'],
  ].map(([code, desc, spec, roles, status = 'active']) => ({ id: code, code, name: desc, desc, scope: scopeOf(spec), roles, status, updated: '2026-11-28' }));

  /* roles, as in the live admin (User Activity › Roles): a name, a description and the sub-processes the role covers */
  const R0 = [
    ['admin', 'admin', ['*'], true], ['approval_criteria', 'Approval Criteria', ['Approval › Approval Criteria']], ['approver', 'Approver', ['Approval › Approval Inbox', 'Purchase Request › PR Tracker']],
    ['asn_approver', 'ASN Approver', ['Vendor Response › ASN', 'Approval › Approval Inbox']], ['asn_creator', 'ASN Creator', ['Vendor Response › ASN']],
    ['awarder', 'Awarder', ['Request For Quotation › Award']], ['bid_approver', 'Reverse Bidding Event Approver', ['Request For Quotation › Reverse Auction', 'Approval › Approval Inbox']],
    ['bid_awarder', 'Reverse Bidding Event Awarder', ['Request For Quotation › Reverse Auction', 'Request For Quotation › Award']],
    ['bid_evaluator', 'Reverse Bidding Event Evaluator', ['Request For Quotation › Reverse Auction', 'Request For Quotation › Commercial Evaluation']],
    ['bid_observer', 'Reverse Bidding Event Observer', ['Request For Quotation › Reverse Auction']],
    ['buyer', 'Buyer', ['Purchase Request › Create PR', 'Purchase Request › PR Tracker', 'Purchase Request › PR to PO', 'Purchase Request › Purchase Order', 'Request For Quotation › RFQ Creation', 'Master › Catalog']],
    ['contract_manager', 'Contract Manager', ['Contract › Agreement Architect', 'Contract › Contract Repository']],
    ['evaluator', 'Evaluator', ['Request For Quotation › Technical Evaluation', 'Request For Quotation › Commercial Evaluation']],
    ['mdm_analyst', 'MDM Analyst', ['Master › Item Master', 'Master › Material Group', 'Master › Vendor Master']],
    ['opening_officer', 'Opening Officer', ['Request For Quotation › RFQ Creation', 'Vendor Response › RFQ Response']],
    ['requester', 'Requester', ['Purchase Request › Create PR', 'Purchase Request › PR Tracker']],
    ['srm_admin', 'SRM Admin', ['Supplier Relationship Management › Supplier Profile', 'Supplier Relationship Management › Supplier Risk', 'Supplier Relationship Management › Supplier Performance', 'VendorOnboarding › Invitation', 'VendorOnboarding › KYC Review']],
    ['vendor', 'Vendor', ['Vendor Response › RFQ Response', 'Vendor Response › Clarifications', 'Vendor Response › ASN', 'VendorOnboarding › Registration']],
  ];
  const ALLSUBS = SCOPE.flatMap(([m, subs]) => subs.map(x => `${m} › ${x}`));
  const ROLES = R0.map(([name, desc, subs, priv], i) => ({ id: 'ROL-' + String(i + 1).padStart(2, '0'), name, desc, subs: subs[0] === '*' ? [...ALLSUBS] : subs, priv: !!priv }));
  const roleLabel = n => ROLES.find(r => r.name === n)?.desc || n;

  // sessions (PS-212 FR4). Revoking is an admin action and is audited.
  const SESS = [
    ['SES-9f21', 'USR-1001', 'Chrome 131 · Windows 11', '10.20.14.22', 'Bengaluru, IN', '2026-12-02T09:12', '2026-12-02T12:38', 'SSO · Azure AD', 'web'],
    ['SES-9f1c', 'USR-1001', 'Safari · iPhone 15', '49.205.88.10', 'Bengaluru, IN', '2026-12-01T21:04', '2026-12-02T07:51', 'SSO · Azure AD + MFA', 'mobile'],
    ['SES-9f0a', 'USR-1002', 'Edge 131 · Windows 11', '10.20.16.40', 'Bengaluru, IN', '2026-12-02T08:40', '2026-12-02T12:31', 'SSO · Azure AD', 'web'],
    ['SES-9ef3', 'USR-1009', 'Chrome 131 · macOS 15', '10.32.4.19', 'Chennai, IN', '2026-12-02T07:58', '2026-12-02T12:20', 'SSO · Azure AD', 'web'],
    ['SES-9ee8', 'USR-1011', 'Firefox 133 · Ubuntu', '10.20.2.5', 'Bengaluru, IN', '2026-12-02T08:05', '2026-12-02T12:40', 'Password + MFA', 'web'],
    ['SES-9ed1', 'USR-1003', 'Chrome 131 · Windows 10', '10.20.14.87', 'Bengaluru, IN', '2026-12-01T17:05', '2026-12-01T19:12', 'SSO · Azure AD', 'web'],
    ['SES-9ec0', 'USR-1004', 'Chrome 130 · Windows 11', '103.21.58.7', 'Pune, IN', '2026-12-01T11:22', '2026-12-01T11:40', 'SSO · Azure AD', 'web'],
    ['SES-9eb2', 'USR-1005', 'Chrome 131 · Windows 11', '185.199.110.4', 'Frankfurt, DE', '2026-11-30T16:48', '2026-12-02T11:02', 'Password', 'web'],
  ].map(([id, user, device, ip, loc, start, last, method, kind]) => ({ id, user, device, ip, loc, start, last, method, kind, flag: loc.endsWith('DE') ? 'New location' : '' }));

  // audit (PS-129): user, role, group, permission, delegation, OOO, session and settings changes with before / after
  const AUDIT = [
    ['2026-12-02T12:05', 'USR-1011', 'Session revoked', 'Session', 'USR-1013', 'Session SES-9e70', 'Active', 'Revoked', 'Portal', 'Account suspended'],
    ['2026-12-02T11:42', 'USR-1011', 'Role assigned', 'User', 'USR-1009', 'Roles', 'buyer', 'buyer, approver', 'Portal', 'Cover for approvals'],
    ['2026-12-02T10:15', 'System', 'Bulk upload', 'User', 'USR-1014', 'Account', '—', 'Created · Inactive', 'Bulk upload BU-0012', ''],
    ['2026-12-01T18:30', 'USR-1001', 'Delegation created', 'Delegation', 'DLG-0045', 'Delegate', '—', 'Rohan Shah · 22 Dec – 2 Jan', 'Portal', 'Annual leave'],
    ['2026-12-01T18:28', 'USR-1001', 'Out of office scheduled', 'User', 'USR-1001', 'Out of office', 'Off', '22 Dec – 2 Jan', 'Portal', ''],
    ['2026-12-01T09:00', 'System', 'Delegation activated', 'Delegation', 'DLG-0042', 'Status', 'Scheduled', 'Active', 'Scheduler', ''],
    ['2026-11-30T16:20', 'USR-1011', 'Group membership changed', 'Group', 'OP-COM', 'Members', '1 member', '2 members · + Sara Khan', 'Portal', ''],
    ['2026-11-30T09:14', 'USR-1011', 'Account suspended', 'User', 'USR-1013', 'Account status', 'Active', 'Suspended', 'Portal', 'Pending HR investigation'],
    ['2026-11-28T14:02', 'USR-1011', 'Scope changed', 'Group', 'EVAL-COM', 'Request For Quotation', 'None', 'Read', 'Portal', 'Evaluators read RFQs only'],
    ['2026-11-28T11:47', 'USR-1001', 'Profile updated', 'User', 'USR-1003', 'Phone number', '+91 98860 30000', '+91 98860 34567', 'Portal', ''],
    ['2026-11-27T19:00', 'Keycloak sync', 'Sync failed', 'User', 'USR-1012', 'Group assignment', 'EVAL-COM', '—', 'Keycloak', 'Group not found in realm · retried 09:00, succeeded'],
    ['2026-11-26T10:33', 'USR-1011', 'Security setting changed', 'Settings', 'Password policy', 'Minimum length', '10', '12', 'Portal', 'ISO audit finding'],
    ['2026-11-21T15:10', 'USR-1011', 'Group updated', 'Group', 'PRO-OFF', 'Description', 'Proc Officer', 'Procurement Officer', 'Portal', ''],
    ['2026-11-10T09:45', 'System', 'Account locked', 'User', 'USR-1008', 'Account status', 'Active', 'Suspended', 'Keycloak', '5 failed sign-ins'],
  ].map(([at, actor, action, type, target, field, before, after, via, reason], i) => ({ id: 'AUD-' + (5310 - i), at, actor, action, type, target, field, before, after, via, reason }));

  // bulk upload history (PS-127)
  const UPLOADS = [
    { id: 'BU-0012', file: 'new-joiners-dec-wk1.xlsx', by: 'USR-1011', at: '2026-12-02T10:12', total: 48, ok: 41, failed: 5, dup: 2, status: 'partial' },
    { id: 'BU-0011', file: 'finance-reorg.csv', by: 'USR-1011', at: '2026-11-24T15:40', total: 12, ok: 12, failed: 0, dup: 0, status: 'done' },
    { id: 'BU-0010', file: 'chennai-plant-users.xlsx', by: 'USR-1001', at: '2026-11-18T11:05', total: 86, ok: 0, failed: 86, dup: 0, status: 'failed' },
    { id: 'BU-0009', file: 'chennai-plant-users-v2.xlsx', by: 'USR-1001', at: '2026-11-18T12:30', total: 86, ok: 83, failed: 1, dup: 2, status: 'partial' },
    { id: 'BU-0008', file: 'q3-contractors.csv', by: 'USR-1011', at: '2026-10-02T09:50', total: 20, ok: 20, failed: 0, dup: 0, status: 'done' },
  ];

  /* ---------- session store so the prototype remembers clicks ---------- */
  const KEY = 'um-v2:';   /* v2: Group & Scope model from the live admin */
  const load = (k, seed) => { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : seed; } catch { return seed; } };
  const save = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
  const reset = () => { try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ } };
  const db = { users: load('users', USERS), ooo: load('ooo', OOO), deleg: load('deleg', DELEG), groups: load('groups', GROUPS), roles: load('roles', ROLES), sess: load('sess', SESS), audit: load('audit', AUDIT), uploads: load('uploads', UPLOADS) };
  const persist = k => save(k, db[k]);
  const log = (action, type, target, field, before, after, reason = '') => { db.audit.unshift({ id: 'AUD-' + (5311 + db.audit.length), at: `${TODAY}T${new Date().toTimeString().slice(0, 5)}`, actor: 'USR-1011', action, type, target, field, before, after, via: 'Portal', reason }); persist('audit'); };

  /* ---------- lookups and chips ---------- */
  const user = id => db.users.find(u => u.id === id);
  const name = id => user(id)?.name || id || '—';
  const group = id => db.groups.find(g => g.id === id);
  const members = gid => db.users.filter(u => u.groups.includes(gid));
  const oooOf = uid => db.ooo.filter(o => o.user === uid);
  const oooNow = uid => db.ooo.find(o => o.user === uid && o.status === 'active');
  const chip = (tone, label, icon) => `<span class="ps-chip${tone ? ' ps-chip--' + tone : ''}">${icon ? `<span class="ms" aria-hidden="true">${icon}</span>` : ''}${esc(label)}</span>`;
  const ST = { active: ['success', 'Active'], suspended: ['danger', 'Suspended'], inactive: ['', 'Inactive'] };
  const DST = { active: ['success', 'Active'], scheduled: ['info', 'Scheduled'], expired: ['', 'Expired'], cancelled: ['', 'Cancelled'], completed: ['', 'Completed'] };
  const GST = { active: ['success', 'Active'], inactive: ['', 'Inactive'] };
  const UST = { done: ['success', 'Completed'], partial: ['warning', 'Completed with errors'], failed: ['danger', 'Failed'] };
  const status = (map, s) => chip(...(map[s] || ['', s]));
  const initials = n => n.split(' ').map(x => x[0]).slice(0, 2).join('');
  const avatar = (u, lg) => `<span class="ps-avatar${lg ? ' ps-avatar--lg' : ''}" aria-hidden="true">${esc(initials(u.name))}</span>`;
  const lastLogin = u => u.lastLogin ? dt(u.lastLogin) : 'Never signed in';
  const ago = iso => { if (!iso) return 'Never'; const mins = Math.round((new Date(`${TODAY}T12:45`) - new Date(iso)) / 6e4); return mins < 60 ? `${Math.max(1, mins)} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`; };

  /* lifecycle (PS-180 §B): Inactive → Activate → Active · Active → Suspend → Suspended · Suspended → Reactivate → Active */
  const LIFE = {
    inactive: { act: 'Activate', to: 'active', icon: 'check_circle', text: u => `${u.name} will be able to sign in to Procuresprint with their current roles and groups. Keycloak is updated straight away.` },
    active: { act: 'Suspend', to: 'suspended', icon: 'block', danger: true, text: u => `${u.name} is signed out of all sessions and can no longer sign in. Roles, groups and open approvals stay as they are. Approvals assigned to them will wait until you reactivate them or reassign them.` },
    suspended: { act: 'Reactivate', to: 'active', icon: 'restart_alt', text: u => `${u.name} can sign in again with the roles and permissions they had before. Nothing about their access changes.` },
  };
  const lifecycle = async (u, done) => {
    const L = LIFE[u.status]; if (!L) return;
    const r = await IMUI.confirm({ title: `${L.act} ${u.name}?`, text: L.text(u), confirm: L.act, danger: L.danger, icon: L.icon, keep: 'Cancel', comment: { label: 'Reason', required: !!L.danger } });
    if (!r.ok) return;
    const before = ST[u.status][1]; u.status = L.to; persist('users');
    if (L.to === 'suspended') { db.sess = db.sess.filter(s => s.user !== u.id); persist('sess'); }
    log(`Account ${L.act === 'Suspend' ? 'suspended' : L.act === 'Activate' ? 'activated' : 'reactivated'}`, 'User', u.id, 'Account status', before, ST[u.status][1], r.comment);
    PS.toast(`${u.name} is now ${ST[u.status][1].toLowerCase()}.${L.to === 'suspended' ? ' Their sessions were ended.' : ''}`);
    done && done();
  };

  /* small builders shared by the custom pages */
  const sec = (id, title, sub, body, act = '') => `<section class="ps-section" aria-labelledby="${id}"><div class="ps-section__head"><div><h2 class="ps-section__title" id="${id}">${title}</h2>${sub ? `<p class="ps-section__sub">${sub}</p>` : ''}</div>${act}</div><div class="ps-section__body">${body}</div></section>`;
  const tbl = (cap, head, rows, id = '') => `<div class="ps-table-scroll"><table class="ps-table ps-table--stack"${id ? ` id="${id}"` : ''}><caption class="sr-only">${esc(cap)}</caption><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(head[i])}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const sel = (id, list, cur, attrs = '') => `<select class="ps-select" id="${id}" ${attrs}>${list.map(x => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
  const sw = (id, label, on, help) => `<div class="ps-field"><span class="ps-field__label" id="${id}-l">${esc(label)}</span><label class="ps-switch"><input type="checkbox" role="switch" id="${id}" aria-labelledby="${id}-l"${on ? ' checked' : ''}><span>${on ? 'On' : 'Off'}</span></label>${help ? `<span class="ps-field__help">${esc(help)}</span>` : ''}</div>`;
  const pagehead = (title, meta, back = ['administration.html', 'Administration'], actions = '') => `<div class="ps-pagehead"><div class="ps-pagehead__text"><a class="ps-back" href="${back[0]}"><span class="ms" aria-hidden="true">arrow_back</span>${esc(back[1])}</a><h1 class="t-headline">${title}</h1>${meta ? `${meta ? `<p class="ps-pagehead__meta">${meta}</p>` : ''}` : ''}</div>${actions ? `<div class="ps-pagehead__actions" role="group" aria-label="Page actions">${actions}</div>` : ''}</div>`;
  document.addEventListener('change', e => { if (e.target.matches('.ps-switch input[role="switch"]')) e.target.nextElementSibling.textContent = e.target.checked ? 'On' : 'Off'; });


  /* Empty, loading and error states for every User Management screen (PS-361). Each page calls UM.states({...}) after it
     renders; with ?state=loading | empty | error in the address it swaps the content below the page header for that state. */
  const states = o => { const s = new URLSearchParams(location.search).get('state'); if (!['loading', 'empty', 'error'].includes(s)) return false;
    const main = document.getElementById('main'); const head = main.querySelector('.ps-pagehead');
    const clean = () => { const u = new URL(location.href); u.searchParams.delete('state'); return u.pathname + u.search; };
    const kpis = o.kpis ? `<section class="ps-kpis" aria-hidden="true">${Array.from({ length: o.kpis }, () => '<div class="ps-kpi"><span class="ps-skel" style="height:14px;width:55%"></span><span class="ps-skel" style="height:28px;width:35%;margin-top:10px"></span><span class="ps-skel" style="height:12px;width:70%;margin-top:8px"></span></div>').join('')}</section>` : '';
    const rows = Array.from({ length: o.rows || 6 }, (_, i) => `<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:16px;padding:14px 0;border-top:${i ? '1px solid var(--ps-line)' : '0'}"><span class="ps-skel" style="height:14px"></span><span class="ps-skel" style="height:14px"></span><span class="ps-skel" style="height:14px"></span><span class="ps-skel" style="height:14px;width:60%"></span></div>`).join('');
    const box = (art, tone, title, text, acts) => `<section class="ps-card" style="padding:0"><div class="ps-state"><div class="ps-state__art${tone}"><span class="ms" aria-hidden="true">${art}</span></div><div class="ps-state__title">${title}</div><p class="ps-state__text">${text}</p>${acts ? `<div class="ps-state__actions">${acts}</div>` : ''}</div></section>`;
    const e = o.empty || {};
    const body = s === 'loading'
      ? `${kpis}<section class="ps-card" style="padding:20px 24px" aria-busy="true" aria-live="polite"><span class="sr-only">Loading ${esc(o.noun)}…</span><span class="ps-skel" style="height:20px;width:220px;margin-bottom:16px"></span>${rows}</section>`
      : s === 'empty'
        ? box(e.icon || 'inbox', ' ps-state__art--brand', esc(e.title || `No ${o.noun} yet`), esc(e.text || ''), (e.actions || []).map(([l, href, icon, kind]) => `<a class="ps-btn ps-btn--${kind || 'primary'}" href="${href}">${icon ? `<span class="ms" aria-hidden="true">${icon}</span>` : ''}${esc(l)}</a>`).join(''))
        : box('cloud_off', ' ps-state__art--danger', `Couldn't load ${esc(o.noun)}`, esc(o.error || 'Procuresprint could not reach the identity service (Keycloak). Nothing was changed. Try again in a moment; if it keeps failing, IT is alerted automatically.'), `<a class="ps-btn ps-btn--primary" href="${clean()}"><span class="ms" aria-hidden="true">refresh</span>Retry</a><a class="ps-btn ps-btn--secondary" href="user-security.html">Check Keycloak Status</a>`);
    main.innerHTML = (head ? head.outerHTML : '') + body;
    main.querySelectorAll('.ps-pagehead__actions button, .ps-pagehead__actions a').forEach(b => { if (s !== 'empty') b.setAttribute('aria-disabled', 'true'); });
    return true; };
  /* User Management is one screen with two tabs, as in the live admin: User | Group & Scope (10 Dec). Each tab keeps its own address. */
  const tabs = cur => `<nav class="ps-tabs um-tabs" aria-label="User Management" style="margin:-8px 0 0">${[['users', 'User', 'users.html'], ['groups', 'Group & Scope', 'user-groups.html']].map(([k, l, h]) => `<a class="ps-tab" href="${h}"${k === cur ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
  window.UM = { tabs, states, SCOPE, PERMS, ALLP, roleLabel, TODAY, esc, d, dt, ago, db, persist, log, reset, user, name, group, members, oooOf, oooNow, chip, status, ST, DST, GST, UST, avatar, lastLogin, LIFE, lifecycle, sec, tbl, sel, sw, pagehead, DEPTS, DESIG, TYPES };
}
