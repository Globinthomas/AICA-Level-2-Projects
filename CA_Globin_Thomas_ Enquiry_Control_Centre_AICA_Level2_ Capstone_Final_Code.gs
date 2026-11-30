/**
 * =====================================================================
 *  ENQUIRY CONTROL CENTRE  -  Muscat & Company  (ONE FILE: Code.gs)
 * =====================================================================
 *  The whole application lives in this one Apps Script file:
 *    - manager dashboard (web app), customer demo portals, bot API
 *    - Google Sheet database, Drive folders, Gemini AI, email routing
 *    - automated tests (runAllTests)
 *    - the Python PC bot and its Windows installer (SECTION 12)
 *
 *  Install: paste this file into Extensions > Apps Script of a Google
 *  Sheet, run "setup", then Deploy > New deployment > Web app.
 *  See SETUP_GUIDE.md for every click.
 *
 *  ALL COMPANIES, PEOPLE AND DOCUMENTS IN THIS DEMO ARE FICTIONAL.
 * =====================================================================
 */

/* =====================================================================
 * SECTION 1 CONFIG
 * ===================================================================== */

var APP_VERSION = '3.1.0';
var BOT_VERSION = '3.1.0';
var TZ = 'Asia/Muscat';
/** true = anyone with the dashboard link opens it directly (no PIN). Set to false to bring the 6-digit PIN back. */
var OPEN_ACCESS = true;
var APP_NAME = 'Enquiry Control Centre';
var COMPANY_NAME = 'Muscat & Company';
/** Google account that owns the demo. Engineer emails are plus-aliases of it. */
var OWNER_EMAIL = 'aiglobinthomas@gmail.com';

var TRACK_FOLDER_NAME = 'Inquiry Tracking';
var PORTAL_ROOT_NAME = 'RFQ Demo - Customer Portal Files (fictional)';

var SH = {
  INQ: 'Inquiries', CUST: 'Customers', ENG: 'Engineers', SHARE: 'Shared Log',
  AUDIT: 'Audit Log', SET: 'Settings', SUM: 'Summary', TEST: 'Test Results'
};

var COLS = {};
COLS[SH.INQ] = ['Inquiry ID', 'Received', 'Customer', 'File Name', 'File Type', 'Drive File ID', 'Drive Link',
  'RFQ No', 'RFQ Date', 'Due Date', 'Subject', 'Product Groups', 'Primary Group', 'Items', 'Item Count',
  'Unidentified Items', 'Priority', 'AI Summary', 'Special Requirements', 'Analysed By', 'Status',
  'Shared With', 'Shared At', 'Manager Note', 'Not Interested Reason', 'Items JSON', 'Source Key',
  'Document Text', 'Analysis State', 'Updated At'];
/** Columns that older versions had and setup now removes (customer websites are open, no login). */
var OBSOLETE_COLS = {};
OBSOLETE_COLS['Customers'] = ['Portal username', 'Portal password'];
COLS[SH.CUST] = ['Customer (Drive folder)', 'Portal site',
  'Drive folder link', 'Drive folder ID', 'Last bot run', 'Last result', 'Notes'];
COLS[SH.ENG] = ['Product Group', 'Engineer', 'Initials', 'Email', 'What belongs here', 'Active'];
COLS[SH.SHARE] = ['Shared At', 'Inquiry ID', 'Customer', 'RFQ No', 'Product Group', 'Engineer', 'Email',
  'Shared By', 'Method', 'Note'];
COLS[SH.AUDIT] = ['Timestamp', 'Inquiry ID', 'Action', 'By', 'Details'];
COLS[SH.SET] = ['Setting', 'Value', 'What it means'];
COLS[SH.SUM] = ['Customer', 'Total', 'New', 'Pending review', 'Shared', 'Not interested', '', 'Engineer', 'Product Group', 'Shares'];
COLS[SH.TEST] = ['Run At', 'Test', 'Result', 'Details', 'Duration ms'];

/** Columns sent to the browser (no Document Text, it is large). */
var SNAP_COLS = COLS[SH.INQ].filter(function (c) {
  return ['Document Text', 'Items JSON', 'Source Key', 'Drive Link', 'Special Requirements', 'Manager Note'].indexOf(c) < 0;
});

var STATUS = { NEW: 'New', SHARED: 'Shared', PENDING: 'Pending review', NOT: 'Not interested' };
var ASTATE = { QUEUED: 'Queued', RUNNING: 'Analysing', DONE: 'Done', FAILED: 'Failed' };
var GROUPS = ['Valves', 'Pumps', 'Pipes', 'Pipe Fittings'];
var UNIDENTIFIED = 'Unidentified';
var METHOD = { AUTO: 'Auto (AI)', MANUAL: 'Manual', NOT: 'Not interested' };
var GEMINI_FALLBACK_MODELS = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-2.0-flash'];
var MAX_FILE_BYTES = 20 * 1024 * 1024;
var DOC_TEXT_LIMIT = 40000;

/** Brand palette (also used in the email). */
var COLOR = { NAVY: '#0f2347', NAVY2: '#1d3a6e', GOLD: '#c9a227' };

/** The three fictional customers. id = portal site. */
var CUSTOMERS = [
  { id: 'qamar', name: 'Wadi Qamar Oilfield Services', portalName: 'Qamar Supplier Portal',
    tagline: 'Upstream oil production, Field maintenance purchasing', color: '#0b6e4f', buyer: 'Huda Al Saadi (Senior Buyer)',
    rfqPrefix: 'WQ-RFQ-2026-', city: 'Fahud, Oman' },
  { id: 'fanar', name: 'Ras Fanar Gas Processing Co.', portalName: 'Fanar Vendor Hub',
    tagline: 'Gas processing plant, Procurement & contracts', color: '#1d4e89', buyer: 'Tariq Al Amri (Procurement Lead)',
    rfqPrefix: 'RFG/ENQ/', city: 'Sohar, Oman' },
  { id: 'najmat', name: 'Najmat Refining & Petrochemicals', portalName: 'Najmat eSourcing',
    tagline: 'Refinery & petrochemicals, Strategic sourcing', color: '#b5541c', buyer: 'Maryam Al Lawati (Sourcing Manager)',
    rfqPrefix: 'NRP-SRC-', city: 'Duqm, Oman' }
];

/** Engineers (fictional Omani names). Email = plus-alias of the owner. */
var ENGINEERS = [
  { group: 'Valves', name: 'Ahmed Al Balushi', initials: 'AB', alias: 'ahmed',
    scope: 'valve, gate valve, ball valve, globe valve, check valve, butterfly valve, control valve, needle valve, plug valve, actuator, positioner' },
  { group: 'Pumps', name: 'Salim Al Harthy', initials: 'SH', alias: 'salim',
    scope: 'pump, centrifugal, dosing, plunger, impeller, mechanical seal, compressor, compressor spares, compressor valve, piston ring, rider band, packing' },
  { group: 'Pipes', name: 'Khalid Al Rawahi', initials: 'KR', alias: 'khalid',
    scope: 'pipe, line pipe, seamless pipe, welded pipe, tube, API 5L, A106, A312, A358, A790, duplex pipe' },
  { group: 'Pipe Fittings', name: 'Yousuf Al Hinai', initials: 'YH', alias: 'yousuf',
    scope: 'elbow, tee, reducer, flange, blind flange, weld neck, gasket, stud bolt, nut, weldolet, sockolet, threadolet, coupling, cap, union, B16.9, B16.5, B16.11' }
];

/** Words that make an item Unidentified (checked before the group keywords). */
var UNIDENTIFIED_WORDS = ['transmitter', 'detector', 'cable', 'panel', 'light', 'vessel', 'separator',
  'exchanger', 'instrument', 'gauge', 'MCC', 'analyser', 'analyzer', 'tank'];

/** The 11 sample RFQs created on the portals by setup (section 4.2 of the brief). */
var SAMPLE_RFQS = [
  { customer: 'qamar', no: '0141', format: 'pdf', daysAgo: 6, dueIn: 9, subject: 'Valves for well pad flowline tie-ins',
    items: [['Gate valve 6" Class 600, ASTM A216 WCB, RTJ ends, API 6D', 12, 'Nos'],
      ['Trunnion mounted ball valve 2" Class 1500, A105, API 6D, fire safe', 8, 'Nos'],
      ['Swing check valve 4" Class 300, WCB, RF flanged, API 594', 6, 'Nos']],
    notes: 'NACE MR0175 compliance required (sour service). Material test certificates EN 10204 3.1. Delivery to Fahud stores.' },
  { customer: 'qamar', no: '0147', format: 'xlsx', daysAgo: 4, dueIn: 12, subject: 'Line pipe for flowline replacement',
    items: [['Seamless line pipe API 5L Gr. B PSL2, 6" Sch 80, BE', 420, 'Metres'],
      ['Seamless line pipe API 5L X52 PSL2, 4" Sch 80, BE', 300, 'Metres'],
      ['Carbon steel pipe ASTM A106 Gr. B, 2" Sch 160', 96, 'Metres']],
    notes: 'Pipes in 12 m double random lengths. External 3LPE coating for 6" and 4" sizes. Hydrotest certificates required.' },
  { customer: 'qamar', no: '0152', format: 'pdf', daysAgo: 2, dueIn: 6, subject: 'Manifold skid valves and fittings (mixed)',
    items: [['Globe valve 1" Class 800, forged A105, socket weld, API 602', 10, 'Nos'],
      ['Weld neck flange 6" Class 600, ASTM A105, RTJ', 16, 'Nos'],
      ['Elbow 90 deg LR 6" Sch 80, ASTM A234 WPB, butt weld', 20, 'Nos']],
    notes: 'Mixed RFQ: please quote all lines. Partial quotes acceptable.' },
  { customer: 'fanar', no: '1187', format: 'pdf', daysAgo: 5, dueIn: 10, subject: 'Spares for reciprocating gas compressor and pump seals',
    items: [['Compressor valve assembly (suction) for reciprocating gas compressor K-301', 6, 'Sets'],
      ['Piston ring and rider band kit for compressor K-301', 4, 'Kits'],
      ['Mechanical seal API 682 cartridge type for pump P-210A/B', 2, 'Nos']],
    notes: 'OEM equivalent spares acceptable with drawings for approval. Shutdown planned, delivery date is critical.' },
  { customer: 'fanar', no: '1192', format: 'xlsx', daysAgo: 3, dueIn: 8, subject: 'Pipe fittings, flanges and gaskets for gas line',
    items: [['Equal tee 8" Sch 40, ASTM A234 WPB, butt weld', 12, 'Nos'],
      ['Concentric reducer 8" x 6" Sch 40, ASTM A234 WPB', 10, 'Nos'],
      ['Weld neck flange 8" Class 300, ASTM A105, RF', 24, 'Nos'],
      ['Spiral wound gasket 8" Class 300, SS316/graphite', 48, 'Nos']],
    notes: 'Fittings to ASME B16.9, flanges to ASME B16.5. Mill test certificates required.' },
  { customer: 'fanar', no: '1196', format: 'pdf', daysAgo: 1, dueIn: 3, subject: 'URGENT: Condensate transfer pumps',
    items: [['Centrifugal pump API 610 OH2, 80 m3/h @ 90 m head, with 45 kW motor', 2, 'Sets'],
      ['Pump impeller spare, duplex SS, for above pump', 2, 'Nos']],
    notes: 'URGENT requirement. Motor ATEX Zone 1. Quote best delivery and include performance curves.' },
  { customer: 'najmat', no: '55021', format: 'xlsx', daysAgo: 7, dueIn: 14, subject: 'Butterfly and control valves for cooling water',
    items: [['Triple offset butterfly valve 12" Class 150, gear operated', 4, 'Nos'],
      ['Globe control valve 3" Class 300 with smart positioner', 3, 'Nos'],
      ['Ball valve 1/2" Class 800, SS316, threaded', 30, 'Nos']],
    notes: 'Fugitive emission testing to ISO 15848 for control valves.' },
  { customer: 'najmat', no: '55027', format: 'pdf', daysAgo: 3, dueIn: 11, subject: 'Stainless and duplex piping for unit revamp',
    items: [['SS316L seamless pipe ASTM A312, 2" Sch 40S', 180, 'Metres'],
      ['Duplex SS pipe ASTM A790 UNS S31803, 3" Sch 40S', 120, 'Metres'],
      ['SS316L welded pipe ASTM A358, 10" Sch 10S', 60, 'Metres']],
    notes: 'PMI testing at mill. Pipes in 6 m random lengths, end caps fitted.' },
  { customer: 'najmat', no: '55034', format: 'pdf', daysAgo: 0, dueIn: 7, subject: 'Process equipment: separator and heat exchanger',
    items: [['Two-phase separator vessel, 1.2 m ID x 4 m T/T, design 40 bar, ASME VIII Div 1', 1, 'No'],
      ['Shell and tube heat exchanger, TEMA BEM, 1.5 MW duty', 1, 'No']],
    notes: 'Process datasheets attached separately. Third party inspection required.' },
  { customer: 'fanar', no: '1201', format: 'xlsx', daysAgo: 1, dueIn: 9, subject: 'Field instruments for slug catcher',
    items: [['Pressure transmitter 0-100 bar, 4-20 mA HART, SS316', 8, 'Nos'],
      ['Temperature transmitter with Pt100 RTD and thermowell', 6, 'Nos'],
      ['Gas detector, H2S, fixed point type', 4, 'Nos']],
    notes: 'ATEX Zone 1 certification required. Calibration certificates with supply.' },
  { customer: 'qamar', no: '0158', format: 'pdf', daysAgo: 0, dueIn: 10, subject: 'Electrical items for well site',
    items: [['Armoured power cable 3C x 95 sq mm, XLPE, 1.1 kV', 500, 'Metres'],
      ['Explosion proof LED flood light 100 W', 20, 'Nos'],
      ['Motor control centre (MCC) panel for 37 kW motor, 415 V', 1, 'No']],
    notes: 'All items for hazardous area Zone 2. Quote with type test certificates.' }
];

/** Expected result per sample RFQ (used by the tests). */
var SAMPLE_EXPECTED = {
  'WQ-RFQ-2026-0141': 'Valves', 'WQ-RFQ-2026-0147': 'Pipes', 'WQ-RFQ-2026-0152': 'Valves, Pipe Fittings',
  'RFG/ENQ/1187': 'Pumps', 'RFG/ENQ/1192': 'Pipe Fittings', 'RFG/ENQ/1196': 'Pumps',
  'NRP-SRC-55021': 'Valves', 'NRP-SRC-55027': 'Pipes', 'NRP-SRC-55034': UNIDENTIFIED,
  'RFG/ENQ/1201': UNIDENTIFIED, 'WQ-RFQ-2026-0158': UNIDENTIFIED
};

/** Items used by "Post a new demo RFQ". */
var ITEM_POOL = [
  ['Gate valve 4" Class 300, WCB, RF, API 600', 'Nos'], ['Ball valve 3" Class 600, A105, API 6D', 'Nos'],
  ['Needle valve 1/2" 6000 psi, SS316', 'Nos'], ['Centrifugal pump API 610, 40 m3/h @ 60 m head', 'Sets'],
  ['Chemical injection plunger pump, 0-50 L/h', 'Sets'], ['Compressor packing ring set for reciprocating compressor', 'Sets'],
  ['Seamless pipe API 5L Gr. B, 8" Sch 40', 'Metres'], ['SS316L pipe ASTM A312, 1" Sch 80S', 'Metres'],
  ['Elbow 45 deg LR 4" Sch 80, A234 WPB', 'Nos'], ['Blind flange 6" Class 300, A105, RF', 'Nos'],
  ['Stud bolt with 2 nuts, ASTM A193 B7 / A194 2H, 7/8" x 160 mm', 'Nos'], ['Weldolet 6" x 2", A105, Sch 80', 'Nos']
];

/** Reasons for "Not interested" (dropdown). */
var NI_REASONS = ['Not in our product portfolio', 'Quantity too low', 'Delivery timeline not feasible',
  'Customer not approved / vendor registration pending', 'Technical specification cannot be met', 'Other'];

/** Settings rows created by setup: [name, default, meaning]. */
var SETTINGS_DEFAULTS = [
  ['MANAGER_PIN', '', '6-digit PIN to open the dashboard (created by setup)'],
  ['INGEST_KEY', '', 'Secret key the PC bot uses to talk to the dashboard (created by setup)'],
  ['AUTO_SHARE', 'TRUE', 'TRUE = share automatically when every item is in Valves / Pumps / Pipes / Pipe Fittings'],
  ['SEND_EMAILS', 'TRUE', 'TRUE = email the engineer when an enquiry is shared'],
  ['GEMINI_MODEL', 'gemini-2.5-flash', 'Gemini model used to read RFQs (free tier)'],
  ['MINUTES_SAVED_PER_FILE', '10', 'Minutes of manual work saved per downloaded enquiry (Time Saved tile)'],
  ['AUTO_SYNC_MINUTES', '15', 'Automatic Drive sync interval: 5, 10, 15 or 30 minutes'],
  ['BOT_PACE', 'slow', 'PC bot speed: slow (class demo), normal or fast'],
  ['BANNER_IMAGE_URL', '', 'Optional picture link for the dashboard banner (empty = built-in Oman panorama)'],
  ['TRACK_FOLDER', '', 'Drive folder "Inquiry Tracking" (one sub-folder per customer)'],
  ['PORTAL_FILES_FOLDER', '', 'Drive folder with the files the demo portals publish']
];

/* =====================================================================
 * SECTION 2 SETUP AND MENU
 * ===================================================================== */

/** Adds the "Enquiry Centre" menu when the Sheet opens. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Enquiry Centre')
    .addItem('1. Setup (run once)', 'setup')
    .addItem('2. Set Gemini API key', 'menuSetGeminiKey')
    .addItem('3. Test Gemini connection', 'menuTestGemini')
    .addSeparator()
    .addItem('Open dashboard', 'menuOpenDashboard')
    .addItem('Sync Drive now', 'menuSync')
    .addItem('Run all bots in cloud now', 'menuRunAllBots')
    .addItem('Post a new demo RFQ', 'menuPostDemo')
    .addItem('Re-run AI on pending enquiries', 'menuReanalysePending')
    .addSeparator()
    .addItem('Run all tests', 'runAllTests')
    .addItem('Show PIN and ingest key', 'menuShowKeys')
    .addItem('Reset demo data', 'menuResetDemo')
    .addToUi();
}

/** One-click setup. Idempotent: running it again repairs and never duplicates. */
function setup() {
  var t0 = Date.now();
  var ss = ss_();
  try { ss.setSpreadsheetTimeZone(TZ); } catch (e) { /* not critical */ }
  toast_('Step 1 of 9: sheets');
  ensureAllSheets_();
  toast_('Step 2 of 9: engineers');
  ensureEngineers_();
  toast_('Step 3 of 9: settings');
  ensureSettings_();
  toast_('Step 4 of 9: keys');
  var keys = ensureKeys_();
  toast_('Step 5 of 9: Drive folders');
  var track = trackFolder_();
  var portalRoot = portalRoot_();
  setSetting_('TRACK_FOLDER', track.getUrl());
  setSetting_('PORTAL_FILES_FOLDER', portalRoot.getUrl());
  ensureCustomers_();
  toast_('Step 6 of 9: portal files');
  var made = ensurePortalFiles_(t0);
  if (!made.complete) {
    var msgPart = 'Setup is half way (Google time limit). Please run setup once more; it continues where it stopped.';
    audit_('', 'Setup paused', 'Setup', made.created + ' portal files created so far');
    alert_(msgPart);
    return msgPart;
  }
  toast_('Step 7 of 9: triggers');
  installTriggers_();
  toast_('Step 8 of 9: menu');
  try { onOpen(); } catch (e) { /* no UI when run from the editor */ }
  refreshSummary_();
  bumpVersion_();
  audit_('', 'Setup completed', 'Setup', 'Version ' + APP_VERSION + '. ' + made.created + ' portal files created.');
  toast_('Step 9 of 9: done');
  var msg = 'Setup complete. Next: 1) Enquiry Centre > Set Gemini API key. 2) Deploy > New deployment > Web app.' + (OPEN_ACCESS ? ' The dashboard opens without a PIN.' : ' Your manager PIN is ' + keys.pin + '.');
  alert_(msg);
  return msg;
}

/** Creates every sheet with its headers; repairs missing columns without losing data. */
function ensureAllSheets_() {
  var ss = ss_();
  Object.keys(COLS).forEach(function (name) { ensureSheet_(name); });
  var def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
}

/** Creates or repairs one sheet (headers, frozen row, plain-text format). */
function ensureSheet_(name) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  var want = COLS[name];
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, want.length).setValues([want]);
  } else {
    var lastCol = Math.max(sh.getLastColumn(), 1);
    var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    (OBSOLETE_COLS[name] || []).map(function (c) { return head.indexOf(c); }).filter(function (i) { return i >= 0; })
      .sort(function (a, b) { return b - a; }).forEach(function (i) {
        sh.deleteColumn(i + 1); head.splice(i, 1); lastCol = Math.max(lastCol - 1, 1);
        audit_('', 'Repair', 'Setup', name + ': removed old login column');
      });
    var missing = want.filter(function (c) { return c && head.indexOf(c) < 0; });
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, want.length).setValues([want]);
    } else if (missing.length) {
      var start = head.filter(String).length ? lastCol + 1 : 1;
      if (sh.getMaxColumns() < start + missing.length - 1) sh.insertColumnsAfter(sh.getMaxColumns(), start + missing.length - 1 - sh.getMaxColumns());
      sh.getRange(1, start, 1, missing.length).setValues([missing]);
      audit_('', 'Repair', 'Setup', name + ': restored column(s) ' + missing.join(', '));
    }
  }
  var cols = Math.max(sh.getLastColumn(), want.length);
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, cols).setFontWeight('bold').setBackground(COLOR.NAVY).setFontColor('#ffffff');
  sh.getRange(1, 1, sh.getMaxRows(), cols).setNumberFormat('@');
  if (name === SH.INQ) { sh.setColumnWidth(COLS[SH.INQ].indexOf('Document Text') + 1, 120); sh.setColumnWidth(11, 260); }
  return sh;
}

/** Fills the Engineers sheet once (emails are plus-aliases of the owner). */
function ensureEngineers_() {
  var t = table_(SH.ENG);
  if (t.rows.length) return;
  appendObjects_(SH.ENG, ENGINEERS.map(function (e) {
    return { 'Product Group': e.group, 'Engineer': e.name, 'Initials': e.initials, 'Email': aliasEmail_(e.alias),
      'What belongs here': e.scope, 'Active': 'Yes' };
  }));
}

/** Returns owner+alias@domain for the demo inbox. */
function aliasEmail_(alias) {
  var owner = ownerEmail_();
  var at = owner.indexOf('@');
  return at > 0 ? owner.slice(0, at) + '+' + alias + owner.slice(at) : owner;
}

/** The owner's email (fixed demo account, else the account running the script). */
function ownerEmail_() {
  if (OWNER_EMAIL) return OWNER_EMAIL;
  try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; }
}

/** Adds any missing Settings rows (never overwrites a value). */
function ensureSettings_() {
  var t = table_(SH.SET);
  var have = {};
  t.rows.forEach(function (r) { have[String(r[0])] = true; });
  var add = SETTINGS_DEFAULTS.filter(function (s) { return !have[s[0]]; })
    .map(function (s) { return { 'Setting': s[0], 'Value': s[1], 'What it means': s[2] }; });
  if (add.length) appendObjects_(SH.SET, add);
  SETTINGS_MEMO = null;
}

/** Creates NEXT_ID, INGEST_KEY and MANAGER_PIN once and mirrors them into Settings. */
function ensureKeys_() {
  var p = props_();
  if (!p.getProperty('NEXT_ID')) p.setProperty('NEXT_ID', '1');
  var key = p.getProperty('INGEST_KEY') || String(setting_('INGEST_KEY') || '');
  if (key.length < 16) key = randomKey_(24);
  var pin = p.getProperty('MANAGER_PIN') || String(setting_('MANAGER_PIN') || '');
  if (!/^\d{6}$/.test(pin)) pin = String(100000 + Math.floor(Math.random() * 900000));
  p.setProperty('INGEST_KEY', key);
  p.setProperty('MANAGER_PIN', pin);
  setSetting_('INGEST_KEY', key);
  setSetting_('MANAGER_PIN', pin);
  return { key: key, pin: pin };
}

/** Random letters and digits. */
function randomKey_(n) {
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', s = '';
  for (var i = 0; i < n; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
  return s;
}

/** Creates the Customers rows for the 3 fictional portals and their Drive folders. */
function ensureCustomers_() {
  var track = trackFolder_();
  var t = table_(SH.CUST);
  var byName = {};
  t.rows.forEach(function (r, i) { byName[String(r[t.idx['Customer (Drive folder)']])] = i; });
  var add = [];
  CUSTOMERS.forEach(function (c) {
    var f = getOrCreateFolder_(track, c.name);
    if (byName[c.name] === undefined) {
      add.push({ 'Customer (Drive folder)': c.name, 'Portal site': c.id, 'Drive folder link': f.getUrl(), 'Drive folder ID': f.getId(),
        'Last bot run': '', 'Last result': '', 'Notes': '' });
    }
  });
  if (add.length) appendObjects_(SH.CUST, add);
}

/** Installs autoSync and processAnalysisQueue triggers (exactly one of each). */
function installTriggers_() {
  var mins = Number(setting_('AUTO_SYNC_MINUTES')) || 15;
  if ([5, 10, 15, 30].indexOf(mins) < 0) mins = 15;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === 'autoSync' || fn === 'processAnalysisQueue') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('autoSync').timeBased().everyMinutes(mins).create();
  ScriptApp.newTrigger('processAnalysisQueue').timeBased().everyMinutes(5).create();
}

/** Menu: saves the Gemini key in Script Properties and tests it. */
function menuSetGeminiKey() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Set Gemini API key', 'Paste your key from https://aistudio.google.com/apikey (it starts with AIza or AQ.):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var key = String(r.getResponseText() || '').replace(/\s+/g, '');
  if (key.length < 30 || !/^[A-Za-z0-9._-]+$/.test(key)) {
    ui.alert('That does not look like a Gemini key (it usually starts with AIza or AQ.). Please copy the whole key again.');
    return;
  }
  props_().setProperty('GEMINI_API_KEY', key);
  props_().deleteProperty('GEMINI_KEY_INVALID');
  audit_('', 'Gemini key saved', 'Manager', 'Key stored in Script Properties');
  ui.alert(testGemini_().message);
}

/** Menu: tests the Gemini connection. */
function menuTestGemini() { alert_(testGemini_().message); }

/** Makes one tiny Gemini call and returns {ok, message}. */
function testGemini_() {
  var key = props_().getProperty('GEMINI_API_KEY');
  if (!key) return { ok: false, message: 'No Gemini key yet. Use Enquiry Centre > Set Gemini API key.' };
  var models = geminiModels_();
  var last = '', busy = false;
  for (var i = 0; i < models.length; i++) {
    var resp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, muteHttpExceptions: true,
      payload: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the word OK.' }] }] })
    });
    var code = resp.getResponseCode();
    if (code === 200) { props_().deleteProperty('GEMINI_KEY_INVALID'); return { ok: true, model: models[i], message: 'Gemini connected (model ' + models[i] + ').' }; }
    last = 'HTTP ' + code + ': ' + geminiError_(resp.getContentText());
    if (code === 401 || code === 403 || (code === 400 && /API key/i.test(last))) {
      props_().setProperty('GEMINI_KEY_INVALID', '1');
      return { ok: false, message: 'Gemini key invalid. Use Enquiry Centre > Set Gemini API key. (' + last + ')' };
    }
    if (code === 429 || code >= 500) { busy = true; continue; } // this model is busy or over its limit: try the next one
    if (code !== 404 && !(code === 400 && /model/i.test(last))) break;
  }
  if (busy) {
    props_().deleteProperty('GEMINI_KEY_INVALID');
    return { ok: true, busy: true, message: 'Gemini key saved and accepted. Google says its AI is very busy right now (' + last + '). Nothing to do: the app waits and retries automatically, and uses keyword rules meanwhile. You can try Enquiry Centre > 3. Test Gemini connection again in a few minutes.' };
  }
  return { ok: false, message: 'Gemini error: ' + last };
}

/** Menu: shows the dashboard link. */
function menuOpenDashboard() {
  var url = webAppUrl_();
  alert_(url ? 'Dashboard: ' + url + '\nCustomer portals: ' + url + '?portals=1' :
    'Not deployed yet. Click Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).');
}

/** Menu: Sync Drive now. */
function menuSync() {
  var r = syncDrive_('Manager (menu)');
  if (r.busy) { alert_('Sync already running.'); return; }
  var a = analyseQueue_(240000, 'Menu');
  alert_('Drive sync: ' + r.added.length + ' new. AI read ' + a.done + ' enquiry(ies), ' + a.left + ' left in the queue.');
}

/** Menu: runs every customer bot in the cloud, one after another. */
function menuRunAllBots() {
  var lock = botRunLock_('Menu', 'cloud');
  if (!lock.ok) { alert_(lock.error); return; }
  var lines = [];
  try {
    customers_().forEach(function (c) { lines.push(c.name + ': ' + runBotServer_(c.name)); });
  } finally { botRunUnlock_(lock.runId); }
  syncDrive_('Bots');
  var a = analyseQueue_(200000, 'Bots');
  alert_(lines.join('\n') + '\n\nAI read ' + a.done + ', ' + a.left + ' left in the queue (the 5-minute trigger finishes them).');
}

/** Menu: posts one random demo RFQ on a random portal. */
function menuPostDemo() {
  var c = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)];
  var f = postDemoRfq_(c.id);
  alert_('New demo RFQ posted on ' + c.portalName + ': ' + f.getName() + '. Click Run Bots to download it.');
}

/** Menu: queues every Pending review enquiry for a fresh AI reading. */
function menuReanalysePending() {
  var n = 0;
  withLock_(function () {
    inquiries_().forEach(function (r) {
      if (r['Status'] === STATUS.PENDING) { writeInquiry_(r, { 'Analysis State': ASTATE.QUEUED }); n++; }
    });
  });
  bumpVersion_();
  var a = analyseQueue_(240000, 'Manager (menu)');
  alert_(n + ' enquiry(ies) queued. AI read ' + a.done + ' now, ' + a.left + ' left for the 5-minute trigger.');
}

/** Menu: shows the PIN and ingest key (owner only, the Sheet is not shared). */
function menuShowKeys() {
  alert_((OPEN_ACCESS ? 'Dashboard: open to anyone with the link (no PIN)' : 'Manager PIN: ' + props_().getProperty('MANAGER_PIN')) + '\nIngest key: ' + props_().getProperty('INGEST_KEY') +
    '\nWeb app: ' + (webAppUrl_() || 'not deployed yet'));
}

/** Menu: Reset demo data after typing RESET. */
function menuResetDemo() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Reset demo data', 'This clears all enquiries, logs and downloaded files. Settings, engineers and the Gemini key stay.\nType RESET to confirm:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || String(r.getResponseText()).trim() !== 'RESET') { ui.alert('Nothing changed.'); return; }
  ui.alert(resetDemo_('Manager (menu)'));
}

/** Clears enquiries, logs and downloaded files; restores the 11 portal files. */
function resetDemo_(by) {
  withLock_(function () {
    [SH.INQ, SH.SHARE, SH.AUDIT, SH.SUM].forEach(function (n) {
      var sh = sheet_(n);
      if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getMaxColumns()).clearContent();
    });
    customers_().forEach(function (c) {
      if (!c.folderId) return;
      try { driveList_(c.folderId).forEach(function (f) { DriveApp.getFileById(f.id).setTrashed(true); }); } catch (e) { /* folder missing */ }
    });
    var keep = {};
    SAMPLE_RFQS.forEach(function (s) { keep[fileNameFor_(s)] = true; });
    CUSTOMERS.forEach(function (c) {
      var fid = props_().getProperty('FOLDER_' + c.id);
      if (!fid) return;
      driveList_(fid).forEach(function (f) { if (!keep[f.name]) DriveApp.getFileById(f.id).setTrashed(true); });
    });
    var ct = table_(SH.CUST);
    if (ct.rows.length) {
      ct.rows.forEach(function (row) { row[ct.idx['Last bot run']] = ''; row[ct.idx['Last result']] = ''; });
      ct.sh.getRange(2, 1, ct.rows.length, ct.head.length).setValues(ct.rows);
    }
    props_().setProperty('NEXT_ID', '1');
    props_().deleteProperty('LAST_SYNC');
    cache_().removeAll(['INQ_ROWMAP', 'BOTLOG', 'BOT_RUN']);
  });
  refreshSummary_();
  bumpVersion_();
  audit_('', 'Reset demo data', by, 'Enquiries, logs and downloaded files cleared');
  return 'Demo data reset. Click Run Bots to download the 11 sample RFQs again.';
}

/** Shows a toast in the Sheet when there is one. */
function toast_(msg) { if (QUIET) return; try { ss_().toast(msg, APP_NAME, 4); } catch (e) { /* no UI */ } }

/** Shows an alert in the Sheet, or logs it when run from the editor or a trigger. */
function alert_(msg) {
  if (QUIET) { Logger.log(msg); return; }
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}

/* =====================================================================
 * SECTION 3 DATA LAYER
 * ===================================================================== */

var SETTINGS_MEMO = null;   // Settings sheet, read once per execution
var LOCK_DEPTH = 0;         // re-entrant script lock counter
var SS_MEMO = null;

/** The bound spreadsheet. */
function ss_() { return SS_MEMO || (SS_MEMO = SpreadsheetApp.getActiveSpreadsheet()); }
/** Script Properties. */
function props_() { return PropertiesService.getScriptProperties(); }
/** Script cache. */
function cache_() { return CacheService.getScriptCache(); }

/** Returns a sheet by name, creating it with headers when missing. */
function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  return sh || ensureSheet_(name);
}

/** Reads a whole sheet in one call: {sh, head, idx, rows}. */
function table_(name) {
  var sh = sheet_(name);
  var lastRow = sh.getLastRow(), lastCol = Math.max(sh.getLastColumn(), 1);
  var vals = lastRow ? sh.getRange(1, 1, lastRow, lastCol).getValues() : [[]];
  var head = (vals[0] || []).map(String);
  var idx = {};
  head.forEach(function (h, i) { if (h && idx[h] === undefined) idx[h] = i; });
  var rows = vals.slice(1).filter(function (r) { return r.join('') !== ''; });
  return { sh: sh, head: head, idx: idx, rows: rows };
}

/** Reads a sheet as an array of objects keyed by column name. */
function objects_(name) {
  var t = table_(name);
  return t.rows.map(function (r) {
    var o = {};
    t.head.forEach(function (h, i) { if (h) o[h] = cellText_(r[i]); });
    return o;
  });
}

/** Turns any cell value into text (dates in Muscat time). */
function cellText_(v) {
  if (v instanceof Date) return fmt_(v, 'yyyy-MM-dd HH:mm:ss');
  return v === null || v === undefined ? '' : String(v);
}

/** Appends objects to a sheet in ONE setValues call (columns matched by name). */
function appendObjects_(name, objs) {
  if (!objs.length) return 0;
  var sh = sheet_(name);
  var lastCol = Math.max(sh.getLastColumn(), COLS[name].length);
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  var rows = objs.map(function (o) { return head.map(function (h) { return h && o[h] !== undefined ? safeCell_(o[h]) : ''; }); });
  var start = sh.getLastRow() + 1;
  if (sh.getMaxRows() < start + rows.length - 1) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 50);
  var rng = sh.getRange(start, 1, rows.length, head.length);
  rng.setNumberFormat('@');
  rng.setValues(rows);
  return start;
}

/** Keeps cells as plain text and stops formula injection (=, +, -, @ at the start). */
function safeCell_(v) {
  var s = v === null || v === undefined ? '' : String(v);
  if (s.length > 49000) s = s.slice(0, 49000);
  return /^[=+@]/.test(s) || /^-[^0-9]/.test(s) ? "'" + s : s;
}

/* ---------- Inquiries ---------- */

/** Reads all enquiries (Document Text only when withText is true). Each object has _row. */
function inquiries_(withText) {
  var sh = sheet_(SH.INQ);
  var lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 2) return [];
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  var tc = head.indexOf('Document Text');
  var vals;
  if (withText || tc < 0) {
    vals = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
  } else {
    var n = lastRow - 1;
    var left = tc > 0 ? sh.getRange(2, 1, n, tc).getValues() : null;
    var right = tc + 1 < lastCol ? sh.getRange(2, tc + 2, n, lastCol - tc - 1).getValues() : null;
    vals = [];
    for (var k = 0; k < n; k++) vals.push((left ? left[k] : []).concat(['']).concat(right ? right[k] : []));
  }
  var out = [];
  vals.forEach(function (r, i) {
    if (!r[0]) return;
    var o = { _row: i + 2, _hasText: !!withText || tc < 0 };
    head.forEach(function (h, j) { if (h) o[h] = cellText_(r[j]); });
    out.push(o);
  });
  return out;
}

/** Finds one enquiry by ID using the cached row map (rebuilt when stale). Includes Document Text. */
function findInquiry_(id) {
  var sh = sheet_(SH.INQ);
  var map = rowMap_(false);
  var row = map[id];
  var o = row ? readInquiryRow_(sh, row) : null;
  if (!o || o['Inquiry ID'] !== id) {
    map = rowMap_(true);
    row = map[id];
    o = row ? readInquiryRow_(sh, row) : null;
  }
  if (!o || o['Inquiry ID'] !== id) throw new Error('Enquiry ' + id + ' not found');
  return o;
}

/** Reads one Inquiries row as an object. */
function readInquiryRow_(sh, row) {
  if (row > sh.getLastRow()) return null;
  var lastCol = sh.getLastColumn();
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  var r = sh.getRange(row, 1, 1, lastCol).getValues()[0];
  var o = { _row: row, _hasText: true };
  head.forEach(function (h, j) { if (h) o[h] = cellText_(r[j]); });
  return o;
}

/** Inquiry ID -> row number, kept in CacheService. */
function rowMap_(rebuild) {
  if (!rebuild) {
    var c = cache_().get('INQ_ROWMAP');
    if (c) return JSON.parse(c);
  }
  var sh = sheet_(SH.INQ);
  var map = {};
  if (sh.getLastRow() > 1) {
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    var col = head.indexOf('Inquiry ID') + 1 || 1;
    sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues().forEach(function (r, i) { if (r[0]) map[String(r[0])] = i + 2; });
  }
  try { cache_().put('INQ_ROWMAP', JSON.stringify(map), 21600); } catch (e) { /* too large: no cache */ }
  return map;
}

/** Writes changes to one enquiry row in one setValues (caller holds the lock). */
function writeInquiry_(o, changes) {
  Object.keys(changes || {}).forEach(function (k) { o[k] = changes[k]; });
  o['Updated At'] = now_();
  var sh = sheet_(SH.INQ);
  var lastCol = sh.getLastColumn();
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  var vals = head.map(function (h) { return h && o[h] !== undefined ? safeCell_(o[h]) : ''; });
  var tc = head.indexOf('Document Text');
  if (o._hasText || tc < 0) {
    sh.getRange(o._row, 1, 1, lastCol).setValues([vals]);
  } else {
    if (tc > 0) sh.getRange(o._row, 1, 1, tc).setValues([vals.slice(0, tc)]);
    if (tc + 1 < lastCol) sh.getRange(o._row, tc + 2, 1, lastCol - tc - 1).setValues([vals.slice(tc + 1)]);
  }
  return o;
}

/** Re-reads an enquiry under the lock and applies changes. */
function updateInquiry_(id, changes) {
  return withLock_(function () {
    var o = findInquiry_(id);
    writeInquiry_(o, changes);
    bumpVersion_();
    return o;
  });
}

/** Appends new enquiries with IDs from the counter, in one write (caller holds the lock). */
function appendInquiries_(objs) {
  if (!objs.length) return [];
  objs.forEach(function (o) {
    o['Inquiry ID'] = nextId_();
    o['Received'] = o['Received'] || now_();
    o['Updated At'] = now_();
  });
  var start = appendObjects_(SH.INQ, objs);
  var map = rowMap_(false);
  objs.forEach(function (o, i) { o._row = start + i; o._hasText = true; map[o['Inquiry ID']] = start + i; });
  try { cache_().put('INQ_ROWMAP', JSON.stringify(map), 21600); } catch (e) { cache_().remove('INQ_ROWMAP'); }
  return objs;
}

/** Next ID INQ-0001... from Script Properties (caller holds the lock). */
function nextId_() {
  var p = props_();
  var n = Number(p.getProperty('NEXT_ID')) || 1;
  p.setProperty('NEXT_ID', String(n + 1));
  return 'INQ-' + ('000' + n).slice(-Math.max(4, String(n).length));
}

/** Runs fn while holding the script lock (re-entrant, waits up to 20 s). */
function withLock_(fn) {
  if (LOCK_DEPTH > 0) return fn();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('System busy, please try again');
  LOCK_DEPTH++;
  try { return fn(); } finally { LOCK_DEPTH--; lock.releaseLock(); }
}

/** Marks the data as changed so browsers fetch a new snapshot. */
function bumpVersion_() {
  var v = (Number(props_().getProperty('DATA_VERSION')) || 0) + 1;
  props_().setProperty('DATA_VERSION', String(v));
  return v;
}

/** Current data version. */
function dataVersion_() { return Number(props_().getProperty('DATA_VERSION')) || 0; }

/** Stores a long string in CacheService in chunks. */
function cachePutBig_(key, str, ttl) {
  var size = 25000, n = Math.ceil(str.length / size) || 1, obj = {};
  if (n > 50) return false;
  for (var i = 0; i < n; i++) obj[key + '_' + i] = str.slice(i * size, (i + 1) * size);
  obj[key + '_n'] = String(n);
  try { cache_().putAll(obj, ttl || 300); return true; } catch (e) { return false; }
}

/** Reads a chunked string from CacheService (null when missing). */
function cacheGetBig_(key) {
  var n = Number(cache_().get(key + '_n'));
  if (!n) return null;
  var keys = [];
  for (var i = 0; i < n; i++) keys.push(key + '_' + i);
  var got = cache_().getAll(keys), s = '';
  for (var j = 0; j < n; j++) { if (got[keys[j]] === undefined || got[keys[j]] === null) return null; s += got[keys[j]]; }
  return s;
}

/* ---------- Settings, audit, helpers ---------- */

/** Reads one setting (Settings sheet, cached per execution). */
function setting_(name) {
  if (!SETTINGS_MEMO) {
    SETTINGS_MEMO = {};
    var sh = ss_().getSheetByName(SH.SET);
    if (sh && sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { SETTINGS_MEMO[String(r[0]).trim()] = String(r[1]).trim(); });
    }
  }
  return SETTINGS_MEMO[name] === undefined ? '' : SETTINGS_MEMO[name];
}

/** TRUE/FALSE setting. */
function settingOn_(name) { return /^(true|yes|1|on)$/i.test(String(setting_(name))); }

/** Writes one setting value (adds the row when missing). */
function setSetting_(name, value) {
  var sh = sheet_(SH.SET);
  var n = sh.getLastRow();
  var names = n > 1 ? sh.getRange(2, 1, n - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  var i = names.indexOf(name);
  if (i >= 0) sh.getRange(i + 2, 2).setNumberFormat('@').setValue(String(value));
  else {
    var def = SETTINGS_DEFAULTS.filter(function (s) { return s[0] === name; })[0];
    appendObjects_(SH.SET, [{ 'Setting': name, 'Value': String(value), 'What it means': def ? def[2] : '' }]);
  }
  if (SETTINGS_MEMO) SETTINGS_MEMO[name] = String(value);
}

/** Appends one Audit Log row. Never pass secrets here. */
function audit_(id, action, by, details) {
  try {
    appendObjects_(SH.AUDIT, [{ 'Timestamp': now_(), 'Inquiry ID': id || '', 'Action': action, 'By': by || 'System', 'Details': details || '' }]);
  } catch (e) { Logger.log('Audit failed: ' + e); }
}

/** Now as yyyy-MM-dd HH:mm:ss in Muscat time. */
function now_() { return fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'); }

/** Formats a date in Muscat time. */
function fmt_(d, pattern) { return Utilities.formatDate(d, TZ, pattern); }

/** HTML-escapes text. */
function esc_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Unique non-empty values, order kept. */
function unique_(a) {
  var seen = {};
  return a.filter(function (x) { x = String(x); if (!x || seen[x]) return false; seen[x] = true; return true; });
}

/** JSON response for doGet/doPost. */
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Finds a child folder by name or creates it. */
function getOrCreateFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/** The deployed web app link ('' when not deployed). */
function webAppUrl_() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; }
}

/** Rebuilds the Summary sheet in one setValues call. */
function refreshSummary_() {
  var inq = inquiries_(false), shares = objects_(SH.SHARE), engs = objects_(SH.ENG);
  var names = unique_(customers_().map(function (c) { return c.name; }).concat(inq.map(function (r) { return r['Customer']; })));
  var left = names.map(function (n) {
    var rs = inq.filter(function (r) { return r['Customer'] === n; });
    var c = function (s) { return rs.filter(function (r) { return r['Status'] === s; }).length; };
    return [n, rs.length, c(STATUS.NEW), c(STATUS.PENDING), c(STATUS.SHARED), c(STATUS.NOT)];
  });
  var right = engs.map(function (e) {
    return [e['Engineer'], e['Product Group'], shares.filter(function (s) { return s['Email'] === e['Email'] && s['Method'] !== METHOD.NOT; }).length];
  });
  var n = Math.max(left.length, right.length);
  var rows = [COLS[SH.SUM]];
  for (var i = 0; i < n; i++) rows.push((left[i] || ['', '', '', '', '', '']).concat(['']).concat(right[i] || ['', '', '']));
  var sh = sheet_(SH.SUM);
  sh.clearContents();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows.map(function (r) { return r.map(String); }));
}

/* =====================================================================
 * SECTION 4 DRIVE
 * ===================================================================== */

/** "Inquiry Tracking" folder: by saved ID, then by name, then created. */
function trackFolder_() { return namedRootFolder_('TRACK_FOLDER_ID', TRACK_FOLDER_NAME); }

/** Folder that holds the files the demo portals publish. */
function portalRoot_() { return namedRootFolder_('PORTAL_ROOT_ID', PORTAL_ROOT_NAME); }

/** Finds a top-level folder by saved ID, then name, else creates it; saves the ID. */
function namedRootFolder_(prop, name) {
  var id = props_().getProperty(prop);
  if (id) {
    try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* gone: look up again */ }
  }
  var folder = getOrCreateFolder_(DriveApp.getRootFolder(), name);
  props_().setProperty(prop, folder.getId());
  return folder;
}

/** Customers from the sheet: [{name, site, folderId, folderLink, lastRun, lastResult, notes, missing}]. */
function customers_() {
  return objects_(SH.CUST).filter(function (r) { return r['Customer (Drive folder)']; }).map(function (r) {
    return { name: r['Customer (Drive folder)'], site: r['Portal site'], folderId: r['Drive folder ID'], folderLink: r['Drive folder link'],
      lastRun: r['Last bot run'], lastResult: r['Last result'], notes: r['Notes'],
      missing: /folder missing/i.test(r['Notes'] || '') };
  });
}

/** One customer by name (throws when unknown). */
function customer_(name) {
  var c = customers_().filter(function (x) { return x.name === name; })[0];
  if (!c) throw new Error('Unknown customer: ' + name);
  return c;
}

/** Updates fields of one Customers row (one setValues). */
function setCustomerFields_(name, fields) {
  var t = table_(SH.CUST);
  var ci = t.idx['Customer (Drive folder)'];
  for (var i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i][ci]) !== name) continue;
    Object.keys(fields).forEach(function (k) { if (t.idx[k] !== undefined) t.rows[i][t.idx[k]] = safeCell_(fields[k]); });
    t.sh.getRange(i + 2, 1, 1, t.head.length).setValues([t.rows[i].map(String)]);
    return;
  }
}

/** Lists files (or folders) in a Drive folder with the Drive REST API v3 (fast), DriveApp as backup. */
function driveList_(folderId, folders) {
  var q = "'" + folderId + "' in parents and trashed=false and mimeType" + (folders ? '=' : '!=') + "'application/vnd.google-apps.folder'";
  var out = [], page = '';
  try {
    do {
      var url = 'https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&pageSize=1000' +
        '&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType,createdTime,size,description)') +
        (page ? '&pageToken=' + encodeURIComponent(page) : '');
      var resp = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
      if (resp.getResponseCode() !== 200) throw new Error('Drive list HTTP ' + resp.getResponseCode());
      var data = JSON.parse(resp.getContentText());
      (data.files || []).forEach(function (f) {
        out.push({ id: f.id, name: f.name, mimeType: f.mimeType, created: f.createdTime ? new Date(f.createdTime).getTime() : 0,
          size: Number(f.size || 0), description: f.description || '' });
      });
      page = data.nextPageToken || '';
    } while (page);
    return out;
  } catch (e) {
    out = [];
    var folder = DriveApp.getFolderById(folderId);
    var it = folders ? folder.getFolders() : folder.getFiles();
    while (it.hasNext()) {
      var x = it.next();
      out.push({ id: x.getId(), name: x.getName(), mimeType: folders ? 'application/vnd.google-apps.folder' : x.getMimeType(),
        created: x.getDateCreated().getTime(), size: folders ? 0 : x.getSize(), description: x.getDescription() || '' });
    }
    return out;
  }
}

/** Matches the Inquiry Tracking sub-folders with the Customers sheet (new, renamed, missing). */
function syncCustomers_() {
  var track = trackFolder_();
  var folders = driveList_(track.getId(), true);
  var t = table_(SH.CUST);
  var I = t.idx;
  var byId = {};
  folders.forEach(function (f) { byId[f.id] = f; });
  var seen = {}, changed = false, renames = [];
  t.rows.forEach(function (r) {
    var fid = String(r[I['Drive folder ID']] || '');
    var name = String(r[I['Customer (Drive folder)']]);
    var f = fid ? byId[fid] : null;
    if (!f && !fid) {
      f = folders.filter(function (x) { return x.name === name; })[0];
      if (f) { r[I['Drive folder ID']] = f.id; r[I['Drive folder link']] = 'https://drive.google.com/drive/folders/' + f.id; changed = true; }
    }
    var notes = String(r[I['Notes']] || '');
    if (f) {
      seen[f.id] = true;
      if (f.name !== name) { renames.push([name, f.name]); r[I['Customer (Drive folder)']] = f.name; changed = true; }
      if (/folder missing/i.test(notes)) { r[I['Notes']] = ''; changed = true; }
    } else if (!/folder missing/i.test(notes)) {
      r[I['Notes']] = '(folder missing) ' + notes; changed = true;
    }
  });
  if (changed) t.sh.getRange(2, 1, t.rows.length, t.head.length).setValues(t.rows.map(function (r) { return r.map(String); }));
  var add = folders.filter(function (f) { return !seen[f.id]; }).map(function (f) {
    return { 'Customer (Drive folder)': f.name, 'Portal site': '',
      'Drive folder link': 'https://drive.google.com/drive/folders/' + f.id, 'Drive folder ID': f.id,
      'Last bot run': '', 'Last result': '', 'Notes': 'Add the customer website (Portal site) here so a bot can download for this customer' };
  });
  if (add.length) { appendObjects_(SH.CUST, add); add.forEach(function (a) { audit_('', 'New customer folder', 'Sync', a['Customer (Drive folder)']); }); }
  if (renames.length) {
    withLock_(function () {
      inquiries_(false).forEach(function (r) {
        renames.forEach(function (rn) { if (r['Customer'] === rn[0]) writeInquiry_(r, { 'Customer': rn[1] }); });
      });
    });
    renames.forEach(function (rn) { audit_('', 'Customer folder renamed', 'Sync', rn[0] + ' -> ' + rn[1]); });
  }
  return changed || add.length || renames.length;
}

/** Sets of Drive File IDs and Source Keys already in Inquiries (column reads only). */
function knownKeys_() {
  var sh = sheet_(SH.INQ);
  var out = { ids: {}, keys: {} };
  var n = sh.getLastRow();
  if (n < 2) return out;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var a = head.indexOf('Drive File ID') + 1, b = head.indexOf('Source Key') + 1, c = head.indexOf('Inquiry ID') + 1;
  var ids = sh.getRange(2, a, n - 1, 1).getValues(), keys = sh.getRange(2, b, n - 1, 1).getValues(), inq = sh.getRange(2, c, n - 1, 1).getValues();
  for (var i = 0; i < n - 1; i++) {
    if (ids[i][0]) out.ids[String(ids[i][0])] = String(inq[i][0]);
    if (keys[i][0]) out.keys[String(keys[i][0])] = String(inq[i][0]);
  }
  return out;
}

/** File type label from a name / mime type. */
function fileType_(name, mime) {
  if (/\.pdf$/i.test(name) || mime === 'application/pdf') return 'PDF';
  if (/\.(xlsx|xls|csv)$/i.test(name) || /spreadsheet|excel|csv/i.test(mime || '')) return 'Excel';
  if (/document|word/i.test(mime || '') || /\.docx?$/i.test(name)) return 'Document';
  return 'Other';
}

/** True when the app can read this file type automatically. */
function supportedFile_(name, mime) {
  return /\.(pdf|xlsx|xls|csv)$/i.test(name) || mime === 'application/pdf' ||
    mime === 'application/vnd.google-apps.spreadsheet' || mime === 'application/vnd.google-apps.document';
}

/** A fresh Inquiries row object. */
function newInquiry_(customer, file, sourceKey) {
  return { 'Customer': customer, 'File Name': file.name, 'File Type': fileType_(file.name, file.mimeType),
    'Drive File ID': file.id, 'Drive Link': 'https://drive.google.com/file/d/' + file.id + '/view',
    'RFQ No': file.rfqNo || '', 'Subject': file.subject || '', 'Status': STATUS.NEW,
    'Analysis State': ASTATE.QUEUED, 'Source Key': sourceKey, 'Item Count': '0', 'Unidentified Items': '0' };
}

/** Sync Drive: picks up new files in every customer folder (one append). Returns {added, customers, durationMs} or {busy}. */
function syncDrive_(actor) {
  var t0 = Date.now();
  if (!claimFlag_('SYNC_RUNNING', 300)) return { busy: true, added: [] };
  try {
    syncCustomers_();
    var known = knownKeys_();
    var custs = customers_();
    var fresh = [], missingFiles = [], remaining = 0;
    custs.forEach(function (c) {
      if (c.missing || !c.folderId) return;
      if (Date.now() - t0 > 270000) { remaining++; return; }
      var files;
      try { files = driveList_(c.folderId, false); } catch (e) { audit_('', 'Sync error', actor, c.name + ': ' + e.message); return; }
      var inFolder = {};
      files.forEach(function (f) {
        inFolder[f.id] = true;
        if (known.ids[f.id] || known.keys['drive:' + f.id]) return;
        if (/^(tmp-|~\$)/.test(f.name)) return;
        var o = newInquiry_(c.name, f, 'drive:' + f.id);
        if (f.size > MAX_FILE_BYTES) {
          o['Status'] = STATUS.PENDING; o['Analysis State'] = ASTATE.DONE; o['AI Summary'] = 'File too large for automatic reading';
          o['Analysed By'] = 'Not read (over 20 MB)'; o['Product Groups'] = UNIDENTIFIED;
          audit_('', 'Skipped: file too large', actor, c.name + ' / ' + f.name);
        } else if (!supportedFile_(f.name, f.mimeType)) {
          o['Status'] = STATUS.PENDING; o['Analysis State'] = ASTATE.DONE; o['AI Summary'] = 'Unsupported file type, please open manually';
          o['Analysed By'] = 'Not read (unsupported type)'; o['Product Groups'] = UNIDENTIFIED;
          audit_('', 'Unsupported file type', actor, c.name + ' / ' + f.name);
        }
        fresh.push(o);
        known.ids[f.id] = 'new';
      });
      missingFiles.push({ customer: c.name, ids: inFolder });
    });
    var added = [];
    if (fresh.length) {
      withLock_(function () {
        var again = knownKeys_();
        var list = fresh.filter(function (o) { return !again.ids[o['Drive File ID']]; });
        added = appendInquiries_(list);
      });
      added.forEach(function (o) { audit_(o['Inquiry ID'], 'Received from Drive', actor, o['Customer'] + ' / ' + o['File Name']); });
    }
    markMissingFiles_(missingFiles);
    props_().setProperty('LAST_SYNC', fmt_(new Date(), 'yyyy-MM-dd HH:mm'));
    audit_('', 'Drive sync: ' + added.length + ' new', actor, (Date.now() - t0) + ' ms');
    if (added.length) refreshSummary_();
    bumpVersion_();
    return { added: added.map(function (o) { return o['Inquiry ID']; }), customers: custs.length, remaining: remaining, durationMs: Date.now() - t0 };
  } finally {
    releaseFlag_('SYNC_RUNNING');
  }
}

/** Remembers which enquiries lost their Drive file (shown as "File missing in Drive"). */
function markMissingFiles_(lists) {
  var inq = inquiries_(false), missing = [];
  lists.forEach(function (l) {
    inq.forEach(function (r) {
      if (r['Customer'] === l.customer && r['Drive File ID'] && !l.ids[r['Drive File ID']]) missing.push(r['Inquiry ID']);
    });
  });
  props_().setProperty('MISSING_FILES', JSON.stringify(missing));
}

/** Claims a short-lived flag (a mutex for long jobs that must not block the write lock). */
function claimFlag_(name, seconds) {
  return withLock_(function () {
    if (cache_().get(name)) return false;
    cache_().put(name, String(Date.now()), seconds);
    return true;
  });
}

/** Releases a flag from claimFlag_. */
function releaseFlag_(name) { cache_().remove(name); }

/** Time trigger: Drive sync every AUTO_SYNC_MINUTES. */
function autoSync() {
  var r = syncDrive_('Auto-sync');
  if (r.added && r.added.length) analyseQueue_(150000, 'Auto-sync');
}

/** Ingest from a bot: one file into the customer's folder plus one Inquiries row. Returns {ok, id, duplicate, status}. */
function ingestFile_(b) {
  var name = String(b.fileName || '').replace(/[\\\/:*?"<>|]/g, '-').trim();
  if (!name || !b.base64) return { ok: false, error: 'File name and content are required' };
  var c = customer_(b.customerName);
  if (c.missing || !c.folderId) return { ok: false, error: 'Customer folder missing in Drive' };
  var key = b.site && b.portalFileId ? b.site + ':' + b.portalFileId : 'upload:' + c.name + ':' + name;
  return withLock_(function () {
    var known = knownKeys_();
    if (known.keys[key]) {
      var ex = findInquiry_(known.keys[key]);
      return { ok: true, duplicate: true, id: ex['Inquiry ID'], status: ex['Status'] };
    }
    var folder = DriveApp.getFolderById(c.folderId);
    var file = null, finalName = name, n = 1;
    while (true) {
      var it = folder.getFilesByName(finalName);
      if (!it.hasNext()) break;
      var same = it.next();
      if (!known.ids[same.getId()]) { file = same; break; }
      n++;
      finalName = name.replace(/(\.[^.]*)?$/, function (ext) { return ' (' + n + ')' + (ext || ''); });
    }
    if (!file) {
      var mime = b.mimeType || (/\.pdf$/i.test(name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b.base64), mime, finalName));
    }
    var o = newInquiry_(c.name, { id: file.getId(), name: finalName, mimeType: file.getMimeType(), rfqNo: b.rfqNo || b.portalName || '', subject: b.subject || '' }, key);
    appendInquiries_([o]);
    bumpVersion_();
    audit_(o['Inquiry ID'], 'Downloaded by bot', b.by || 'Bot', c.name + ' / ' + finalName + (finalName !== name ? ' (renamed, same name already used)' : ''));
    return { ok: true, duplicate: false, id: o['Inquiry ID'], status: ASTATE.QUEUED };
  });
}

/** Extracts readable text from a Drive file: {text, error}. Temp conversions are always deleted. */
function extractText_(fileId, mime, name) {
  try {
    if (mime === 'application/vnd.google-apps.spreadsheet') return { text: sheetText_(SpreadsheetApp.openById(fileId)) };
    if (mime === 'application/vnd.google-apps.document') return { text: DocumentApp.openById(fileId).getBody().getText() };
    var toSheet = /\.(xlsx|xls|csv)$/i.test(name) || /spreadsheet|excel|csv/i.test(mime);
    var target = toSheet ? 'application/vnd.google-apps.spreadsheet' : 'application/vnd.google-apps.document';
    var auth = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
    var resp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + fileId + '/copy?fields=id', {
      method: 'post', contentType: 'application/json', headers: auth, muteHttpExceptions: true,
      payload: JSON.stringify({ name: 'tmp-text-' + name, mimeType: target })
    });
    if (resp.getResponseCode() !== 200) throw new Error('conversion HTTP ' + resp.getResponseCode());
    var tmpId = JSON.parse(resp.getContentText()).id;
    try {
      return { text: toSheet ? sheetText_(SpreadsheetApp.openById(tmpId)) : DocumentApp.openById(tmpId).getBody().getText() };
    } finally {
      UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + tmpId, { method: 'delete', headers: auth, muteHttpExceptions: true });
    }
  } catch (e) {
    return { text: '', error: 'Text extraction failed: ' + (e.message || e) };
  }
}

/** All sheets' display values, cells joined by " | ". */
function sheetText_(ss) {
  return ss.getSheets().map(function (sh) {
    if (!sh.getLastRow()) return '';
    return sh.getRange(1, 1, sh.getLastRow(), Math.max(sh.getLastColumn(), 1)).getDisplayValues()
      .map(function (r) { return r.join(' | ').replace(/( \| )+$/, ''); }).filter(function (l) { return l.replace(/[ |]/g, ''); }).join('\n');
  }).join('\n');
}

/* =====================================================================
 * SECTION 5 CUSTOMER PORTALS
 * ===================================================================== */

/** Customer config by portal site id (null when unknown). */
function site_(id) { return CUSTOMERS.filter(function (c) { return c.id === id; })[0] || null; }

/** The Drive folder a portal publishes from (created on first use). */
function portalFolder_(siteId) {
  var p = props_(), id = p.getProperty('FOLDER_' + siteId);
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* recreate */ } }
  var folder = getOrCreateFolder_(portalRoot_(), site_(siteId).name);
  p.setProperty('FOLDER_' + siteId, folder.getId());
  return folder;
}

/** Creates the 11 sample portal files (skips existing names). Stops safely near the time limit. */
function ensurePortalFiles_(t0) {
  var created = 0;
  var existing = {};
  CUSTOMERS.forEach(function (c) {
    driveList_(portalFolder_(c.id).getId(), false).forEach(function (f) { existing[c.id + '/' + f.name] = true; });
  });
  for (var i = 0; i < SAMPLE_RFQS.length; i++) {
    var rfq = SAMPLE_RFQS[i];
    if (existing[rfq.customer + '/' + fileNameFor_(rfq)]) continue;
    if (Date.now() - t0 > 270000) return { complete: false, created: created };
    createRfqFile_(rfq, portalFolder_(rfq.customer));
    created++;
  }
  return { complete: true, created: created };
}

/** File name = prefix + number ("/" becomes "-") + .pdf / .xlsx. */
function fileNameFor_(rfq) {
  return (site_(rfq.customer).rfqPrefix + rfq.no).replace(/\//g, '-') + (rfq.format === 'pdf' ? '.pdf' : '.xlsx');
}

/** Builds one real RFQ document (PDF from HTML, or Excel exported from a temporary Sheet). */
function createRfqFile_(rfq, folder) {
  var c = site_(rfq.customer);
  var issuedD = new Date(Date.now() - rfq.daysAgo * 864e5), dueD = new Date(Date.now() + rfq.dueIn * 864e5);
  var issued = fmt_(issuedD, 'dd-MMM-yyyy'), due = fmt_(dueD, 'dd-MMM-yyyy');
  var rfqNo = c.rfqPrefix + rfq.no, name = fileNameFor_(rfq), file;
  if (rfq.format === 'pdf') {
    var rows = rfq.items.map(function (it, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc_(it[0]) + '</td><td style="text-align:right">' + it[1] + '</td><td>' + esc_(it[2]) + '</td></tr>';
    }).join('');
    var html = '<html><body style="font-family:Arial,sans-serif;font-size:12px;color:#222">' +
      '<div style="background:' + c.color + ';color:#fff;padding:14px 18px"><div style="font-size:20px;font-weight:bold">' + esc_(c.name) + '</div>' +
      '<div>' + esc_(c.tagline) + ' | ' + esc_(c.city) + '</div></div>' +
      '<h2 style="margin:18px 0 6px">REQUEST FOR QUOTATION</h2><table style="font-size:12px;margin-bottom:12px">' +
      '<tr><td><b>RFQ No:</b></td><td>' + esc_(rfqNo) + '</td></tr><tr><td><b>RFQ Date:</b></td><td>' + issued + '</td></tr>' +
      '<tr><td><b>Quote Due Date:</b></td><td>' + due + '</td></tr><tr><td><b>Subject:</b></td><td>' + esc_(rfq.subject) + '</td></tr>' +
      '<tr><td><b>Buyer:</b></td><td>' + esc_(c.buyer) + '</td></tr></table>' +
      '<p>Dear Supplier, please submit your techno-commercial offer for the items below.</p>' +
      '<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;font-size:12px">' +
      '<tr style="background:#eee"><th>Sl</th><th>Description</th><th>Qty</th><th>Unit</th></tr>' + rows + '</table>' +
      '<p><b>Special requirements:</b> ' + esc_(rfq.notes) + '</p>' +
      '<p><b>Commercial terms:</b> Prices in OMR, DAP site, VAT extra. Payment 45 days. Offer validity 60 days.</p>' +
      '<p style="color:#888;font-size:10px;margin-top:30px">DEMO DOCUMENT - fictional company and data</p></body></html>';
    file = folder.createFile(Utilities.newBlob(html, 'text/html', 'rfq.html').getAs('application/pdf').setName(name));
  } else {
    var tmp = SpreadsheetApp.create('tmp-' + name);
    try {
      var sh = tmp.getSheets()[0];
      sh.setName('RFQ');
      var data = [[c.name, '', '', ''], ['REQUEST FOR QUOTATION', '', '', ''], ['RFQ No', rfqNo, '', ''], ['RFQ Date', issued, '', ''],
        ['Quote Due Date', due, '', ''], ['Subject', rfq.subject, '', ''], ['Buyer', c.buyer, '', ''], ['', '', '', ''], ['Sl', 'Description', 'Qty', 'Unit']];
      rfq.items.forEach(function (it, i) { data.push([String(i + 1), it[0], String(it[1]), it[2]]); });
      data.push(['', '', '', ''], ['Special requirements', rfq.notes, '', ''],
        ['Commercial terms', 'Prices in OMR, DAP site, VAT extra. Payment 45 days. Offer validity 60 days.', '', ''],
        ['Note', 'DEMO DOCUMENT - fictional company and data', '', '']);
      var rng = sh.getRange(1, 1, data.length, 4);
      rng.setNumberFormat('@');
      rng.setValues(data);
      sh.getRange('A1').setFontSize(14).setFontWeight('bold').setFontColor(c.color);
      sh.getRange('A9:D9').setFontWeight('bold').setBackground('#eeeeee');
      sh.setColumnWidth(2, 460);
      SpreadsheetApp.flush();
      var blob = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + tmp.getId() + '/export?format=xlsx',
        { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getBlob().setName(name);
      file = folder.createFile(blob);
    } finally {
      DriveApp.getFileById(tmp.getId()).setTrashed(true);
    }
  }
  file.setDescription(JSON.stringify({ rfqNo: rfqNo, subject: rfq.subject, issued: issued, due: due, issuedTs: issuedD.getTime() }));
  return file;
}

/** Posts one random demo RFQ on a portal (live demo button). Returns the new file. */
function postDemoRfq_(siteId) {
  var pool = ITEM_POOL.slice().sort(function () { return Math.random() - 0.5; });
  var n = 2 + Math.floor(Math.random() * 2), items = [];
  for (var i = 0; i < n; i++) items.push([pool[i][0], 1 + Math.floor(Math.random() * 20), pool[i][1]]);
  var rfq = { customer: siteId, no: String(Date.now()).slice(-6), format: Math.random() < 0.5 ? 'pdf' : 'xlsx',
    daysAgo: 0, dueIn: 3 + Math.floor(Math.random() * 10), subject: 'Requirement for ' + items[0][0].split(',')[0],
    items: items, notes: 'Please quote your best price and delivery. Offer validity 60 days.' };
  return createRfqFile_(rfq, portalFolder_(siteId));
}

/** Files published on a portal, newest first. */
function listFiles_(siteId) {
  return driveList_(portalFolder_(siteId).getId(), false).map(function (f) {
    var m = {};
    try { m = JSON.parse(f.description || '{}'); } catch (e) { m = {}; }
    return { id: f.id, name: f.name, rfqNo: m.rfqNo || f.name.replace(/\.[^.]+$/, ''), subject: m.subject || '',
      issued: m.issued || '', due: m.due || '', format: /\.pdf$/i.test(f.name) ? 'PDF' : 'XLS',
      postedTs: m.issuedTs || f.created, created: f.created };
  }).sort(function (a, b) { return (b.postedTs - a.postedTs) || (b.created - a.created); });
}

/** Opens a portal (no username or password, open demo): {ok, token, files} or {ok:false, error}. Token lasts 30 minutes. */
function portalOpen(siteId) {
  var c = site_(siteId);
  if (!c) return { ok: false, error: 'Unknown customer website' };
  var token = Utilities.getUuid();
  cache_().put('tok_' + token, siteId, 1800);
  return { ok: true, token: token, buyer: c.buyer, customer: c.name, files: listFiles_(siteId) };
}

/** Portal list for a session. */
function portalList(token) { return { ok: true, files: listFiles_(siteForToken_(token)) }; }

/** Portal download: {ok, name, mimeType, base64}. Only files of that site's folder. */
function portalDownload(token, fileId) {
  var siteId = siteForToken_(token);
  var file;
  try { file = DriveApp.getFileById(fileId); } catch (e) { return { ok: false, error: 'File not found on this portal' }; }
  var folderId = portalFolder_(siteId).getId(), inside = false, ps = file.getParents();
  while (ps.hasNext()) if (ps.next().getId() === folderId) inside = true;
  if (!inside || file.isTrashed()) return { ok: false, error: 'File not found on this portal' };
  return { ok: true, name: file.getName(), mimeType: file.getMimeType(), base64: Utilities.base64Encode(file.getBlob().getBytes()) };
}

/** Portal logout: removes the token. */
function portalLogout(token) {
  if (token) cache_().remove('tok_' + token);
  return { ok: true };
}

/** Portal "Post a new demo RFQ" button. */
function portalPostDemoRfq(token) {
  var siteId = siteForToken_(token);
  postDemoRfq_(siteId);
  return { ok: true, files: listFiles_(siteId) };
}

/** Site for a portal token, or an error when the session expired. */
function siteForToken_(token) {
  var s = token && cache_().get('tok_' + token);
  if (!s) throw new Error('Session expired. Please open the portal again.');
  return s;
}

/** Portal JSON API (form parameters or ?action=). Never throws. */
function portalApi_(p) {
  try {
    if (p.action === 'open' || p.action === 'login') return portalOpen(p.site);
    if (p.action === 'list') return portalList(p.token);
    if (p.action === 'download') return portalDownload(p.token, p.fileId);
    if (p.action === 'logout') return portalLogout(p.token);
    if (p.action === 'postDemo') return portalPostDemoRfq(p.token);
    return { ok: false, error: 'Unknown action' };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

/** Portal page for ?portals=1 (landing) or ?site=<id> (opens straight to the RFQ list). */
function portalPage_(siteId) {
  var c = site_(siteId);
  var pub = function (x) { return { id: x.id, name: x.name, portalName: x.portalName, tagline: x.tagline, color: x.color, buyer: x.buyer }; };
  var html = PORTAL_HTML
    .replace('{{BASE_URL}}', webAppUrl_())
    .replace('{{SITE_JSON}}', jsonForScript_(c ? pub(c) : null))
    .replace('{{ALL_JSON}}', jsonForScript_(CUSTOMERS.map(pub)));
  return HtmlService.createHtmlOutput(html).setTitle(c ? c.portalName : 'Demo Customer Portals')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** JSON safe to place inside a script tag. */
function jsonForScript_(o) { return JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e'); }

/* =====================================================================
 * SECTION 6 AI
 * ===================================================================== */

/** Time trigger (every 5 minutes): works through the analysis queue. */
function processAnalysisQueue() { analyseQueue_(270000, 'AI queue'); }

/** Processes queued enquiries for up to budgetMs. Only one worker at a time. Returns {done, left, busy}. */
function analyseQueue_(budgetMs, actor) {
  var t0 = Date.now(), done = 0, left = 0;
  if (!claimFlag_('QUEUE_RUNNING', Math.ceil(budgetMs / 1000) + 90)) return { done: 0, left: queueLength_(), busy: true };
  try {
    while (Date.now() - t0 < budgetMs) {
      var r = analyseNext_(actor);
      left = r.left;
      if (!r.id) break;
      done++;
    }
  } finally { releaseFlag_('QUEUE_RUNNING'); }
  if (done) refreshSummary_();
  return { done: done, left: left };
}

/** Number of enquiries waiting for the AI. */
function queueLength_() {
  return inquiries_(false).filter(function (r) { return r['Analysis State'] === ASTATE.QUEUED; }).length;
}

/** Reads and routes the oldest queued enquiry. Returns {id, left, status}. */
function analyseNext_(actor) {
  var pick = withLock_(function () {
    var inq = inquiries_(false), limit = fmt_(new Date(Date.now() - 600000), 'yyyy-MM-dd HH:mm:ss');
    inq.forEach(function (r) {
      if (r['Analysis State'] === ASTATE.RUNNING && r['Updated At'] < limit) writeInquiry_(r, { 'Analysis State': ASTATE.QUEUED });
    });
    var q = inq.filter(function (r) { return r['Analysis State'] === ASTATE.QUEUED; });
    if (!q.length) return { left: 0 };
    var o = q[0];
    writeInquiry_(o, { 'Analysis State': ASTATE.RUNNING });
    return { o: o, left: q.length - 1 };
  });
  if (!pick.o) return { id: null, left: 0 };
  var id = pick.o['Inquiry ID'], res;
  try {
    res = analyseEnquiry_(pick.o);
  } catch (e) {
    res = { failed: true, analysedBy: 'Failed: ' + (e.message || e), items: [], summary: 'Could not read this enquiry: ' + (e.message || e) };
  }
  var status = withLock_(function () {
    var o = findInquiry_(id);
    var ch = aiFields_(res);
    if (res.text !== undefined) ch['Document Text'] = String(res.text).slice(0, DOC_TEXT_LIMIT);
    writeInquiry_(o, ch);
    var routed = route_(o, res, actor);
    writeInquiry_(o, { 'Analysis State': res.failed ? ASTATE.FAILED : ASTATE.DONE });
    bumpVersion_();
    return routed;
  });
  if (status.share) {
    var engs = activeEngineers_().filter(function (e) { return status.share.indexOf(e.group) >= 0; });
    shareSend_(findInquiry_(id), engs, '', 'AI', METHOD.AUTO);
  }
  return { id: id, left: pick.left, status: status.status };
}

/** Converts an analysis result into sheet fields. */
function aiFields_(res) {
  var items = res.items || [];
  var groups = unique_(items.map(function (i) { return i.product_group; }).filter(function (g) { return g !== UNIDENTIFIED; }));
  var unid = items.filter(function (i) { return i.product_group === UNIDENTIFIED; }).length;
  var f = {
    'Product Groups': groups.concat(unid || !items.length ? [UNIDENTIFIED] : []).join(', '),
    'Primary Group': primaryGroup_(items),
    'Items': items.map(function (i) { return i.description + ' (' + i.quantity + ' ' + i.unit + ') [' + i.product_group + ']'; }).join('\n'),
    'Item Count': String(items.length), 'Unidentified Items': String(unid),
    'Priority': res.priority || 'Normal', 'AI Summary': res.summary || '', 'Special Requirements': res.special_requirements || '',
    'Analysed By': res.analysedBy || '', 'Items JSON': JSON.stringify(items)
  };
  if (res.rfq_number) f['RFQ No'] = res.rfq_number;
  if (res.rfq_date) f['RFQ Date'] = res.rfq_date;
  if (res.due_date) f['Due Date'] = res.due_date;
  if (res.subject) f['Subject'] = res.subject;
  return f;
}

/** Group with the most items; ties in the order Valves, Pumps, Pipes, Pipe Fittings. '' when none. */
function primaryGroup_(items) {
  var best = '', n = 0;
  GROUPS.forEach(function (g) {
    var k = items.filter(function (i) { return i.product_group === g; }).length;
    if (k > n) { n = k; best = g; }
  });
  return best;
}

/** Reads one enquiry: text extraction, Gemini, keyword fallback, normalisation. */
function analyseEnquiry_(o) {
  var file;
  try { file = DriveApp.getFileById(o['Drive File ID']); if (file.isTrashed()) throw new Error('trashed'); }
  catch (e) { return { items: [], summary: 'File missing in Drive', analysedBy: 'Not read (file missing)', text: '' }; }
  var name = file.getName(), mime = file.getMimeType();
  if (file.getSize() > MAX_FILE_BYTES) return { items: [], summary: 'File too large for automatic reading', analysedBy: 'Not read (over 20 MB)', text: '' };
  if (!supportedFile_(name, mime)) return { items: [], summary: 'Unsupported file type, please open manually', analysedBy: 'Not read (unsupported type)', text: '' };
  var ex = extractText_(file.getId(), mime, name);
  if (ex.error) audit_(o['Inquiry ID'], 'Text extraction failed', 'AI', ex.error.replace(/^Text extraction failed: /, ''));
  var text = String(ex.text || '').slice(0, DOC_TEXT_LIMIT);
  var pdf = mime === 'application/pdf' && file.getSize() < 15 * 1024 * 1024 ? file.getBlob() : null;
  var res, reason = '';
  if (!props_().getProperty('GEMINI_API_KEY')) reason = 'no API key';
  else if (props_().getProperty('GEMINI_KEY_INVALID')) reason = 'Gemini key invalid';
  if (!reason) {
    try {
      res = callGemini_(text, pdf, o['Customer']);
      res.analysedBy = 'Gemini (' + res.model + ')';
    } catch (e) { reason = String(e.message || e).slice(0, 120); }
  }
  if (!res) {
    res = keywordAnalyse_(text);
    res.analysedBy = 'Keyword fallback (' + reason + ')';
  }
  res.text = text;
  return normaliseResult_(res, text);
}

/** Cleans a result: known groups only, YYYY-MM-DD dates, priority rule. */
function normaliseResult_(res, text) {
  var items = Array.isArray(res.items) ? res.items : [];
  res.items = items.filter(function (i) { return i && i.description; }).map(function (i) {
    var g = String(i.product_group || '').trim();
    var match = GROUPS.filter(function (x) { return x.toLowerCase() === g.toLowerCase(); })[0];
    return { description: String(i.description).trim(), quantity: Number(i.quantity) || 0, unit: String(i.unit || '').trim(), product_group: match || UNIDENTIFIED };
  });
  res.rfq_date = normDate_(res.rfq_date);
  res.due_date = normDate_(res.due_date);
  res.priority = priority_(res, text);
  if (!res.items.length) res.summary = (res.summary ? res.summary + ' ' : '') + 'No line items could be read.';
  return res;
}

/** Priority: High for urgent/critical/shutdown or due within 4 days; Low when due over 30 days away. */
function priority_(res, text) {
  var all = String(text || '') + ' ' + (res.subject || '') + ' ' + (res.special_requirements || '');
  if (/\b(urgent|critical|shutdown)\b/i.test(all) || res.priority === 'High') return 'High';
  if (res.due_date) {
    var due = new Date(res.due_date + 'T00:00:00').getTime();
    var from = res.rfq_date ? new Date(res.rfq_date + 'T00:00:00').getTime() : Date.now();
    if ((due - from) / 864e5 <= 4) return 'High';
    if ((due - Date.now()) / 864e5 > 30) return 'Low';
  }
  return 'Normal';
}

/** Normalises a date to YYYY-MM-DD (accepts dd-MMM-yyyy, dd/MM/yyyy, yyyy-MM-dd). '' when unknown. */
function normDate_(s) {
  s = String(s || '').trim();
  if (!s) return '';
  var M = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var p2 = function (n) { return ('0' + n).slice(-2); };
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]);
  m = s.match(/^(\d{1,2})[- \/.]([A-Za-z]{3})[A-Za-z]*[- \/.,]+(\d{4})/);
  if (m && M[m[2].toLowerCase()]) return m[3] + '-' + p2(M[m[2].toLowerCase()]) + '-' + p2(m[1]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
  if (m) return m[3] + '-' + p2(m[2]) + '-' + p2(m[1]);
  return '';
}

/** Gemini models to try: the setting first, then the fallback list. */
function geminiModels_() { return unique_([String(setting_('GEMINI_MODEL') || '')].concat(GEMINI_FALLBACK_MODELS)); }

/** Short error text from a Gemini error body. */
function geminiError_(body) {
  try { var j = JSON.parse(body); return (j.error && j.error.message) || String(body).slice(0, 200); } catch (e) { return String(body).slice(0, 200); }
}

/** System instruction with the classification rules and the group scopes from the Engineers sheet. */
function geminiInstruction_() {
  var scopes = objects_(SH.ENG).map(function (e) { return '- ' + e['Product Group'] + ': ' + e['What belongs here']; }).join('\n');
  return 'You read Requests for Quotation (RFQs) received by Muscat & Company, an oil and gas supplier in Oman of valves, pumps, pipes and pipe fittings.\n' +
    'Extract every line item with its quantity and unit and give each item exactly one product_group:\n' + scopes + '\n' +
    '- Unidentified: anything else.\nRules:\n' +
    '- Compressor spares (including compressor valves, piston rings, rider bands, packing) belong to Pumps. A valve that is part of a compressor is a compressor spare, not a valve.\n' +
    '- Flanges, gaskets, stud bolts, nuts and olets belong to Pipe Fittings.\n' +
    '- Instruments, transmitters, gauges, detectors, analysers, electrical items, cables, lights, panels, MCCs, motors sold alone, vessels, separators, heat exchangers, tanks, structural steel, civil works and services are Unidentified.\n' +
    '- When unsure, use Unidentified. Never guess.\n' +
    'Priority is High if the RFQ says urgent, critical or shutdown, or the due date is within 4 days of the RFQ date; Low if the due date is more than 30 days away; otherwise Normal.\n' +
    'Dates must be YYYY-MM-DD or empty. The summary is 2 short sentences for the sales manager.';
}

/** Calls Gemini with structured output, rate limit (1 call per 5 s), retries and model fallback. */
function callGemini_(text, pdfBlob, customer) {
  var key = props_().getProperty('GEMINI_API_KEY');
  var schema = { type: 'OBJECT', properties: {
    customer_name: { type: 'STRING' }, rfq_number: { type: 'STRING' }, rfq_date: { type: 'STRING' }, due_date: { type: 'STRING' },
    subject: { type: 'STRING' }, priority: { type: 'STRING', enum: ['High', 'Normal', 'Low'] }, summary: { type: 'STRING' },
    special_requirements: { type: 'STRING' },
    items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { description: { type: 'STRING' }, quantity: { type: 'NUMBER' }, unit: { type: 'STRING' },
      product_group: { type: 'STRING', enum: GROUPS.concat([UNIDENTIFIED]) } }, required: ['description', 'quantity', 'unit', 'product_group'] } } },
    required: ['customer_name', 'rfq_number', 'rfq_date', 'due_date', 'subject', 'priority', 'summary', 'special_requirements', 'items'] };
  var parts = [];
  if (pdfBlob) parts.push({ inlineData: { mimeType: 'application/pdf', data: Utilities.base64Encode(pdfBlob.getBytes()) } });
  parts.push({ text: 'Customer: ' + customer + '\nRFQ document text:\n' + (text || '(no text could be extracted, read the attached PDF)') });
  var payload = JSON.stringify({ systemInstruction: { parts: [{ text: geminiInstruction_() }] }, contents: [{ role: 'user', parts: parts }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema } });
  var models = geminiModels_(), last = '';
  for (var m = 0; m < models.length; m++) {
    for (var attempt = 0; attempt <= 3; attempt++) {
      geminiPace_();
      var resp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[m] + ':generateContent', {
        method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: payload, muteHttpExceptions: true });
      var code = resp.getResponseCode(), body = resp.getContentText();
      if (code === 200) {
        var data = JSON.parse(body), cand = data.candidates && data.candidates[0];
        var txt = cand && cand.content && cand.content.parts ? cand.content.parts.map(function (p) { return p.text || ''; }).join('') : '';
        var obj;
        try { obj = JSON.parse(txt); } catch (e) { throw new Error('Gemini returned invalid JSON'); }
        obj.model = models[m];
        return obj;
      }
      last = 'HTTP ' + code + ' ' + geminiError_(body);
      if (code === 401 || code === 403 || (code === 400 && /API key/i.test(last))) {
        props_().setProperty('GEMINI_KEY_INVALID', '1');
        throw new Error('Gemini key invalid. Use Enquiry Centre > Set Gemini API key.');
      }
      if ((code === 429 && attempt < 2) || (code >= 500 && attempt < 1)) { // short waits, then the next model
        var d = body.match(/"retryDelay"\s*:\s*"(\d+)/);
        Utilities.sleep(Math.min(30, d ? Number(d[1]) + 1 : 8 * Math.pow(2, attempt)) * 1000);
        continue;
      }
      break;
    }
    if (!(code === 404 || code === 429 || code >= 500 || (code === 400 && /model/i.test(last)))) break; // busy or retired model: try the next one
  }
  throw new Error('Gemini ' + last);
}

/** Waits so that Gemini is called at most once every 5 seconds (free tier). */
function geminiPace_() {
  var p = props_(), lastCall = Number(p.getProperty('GEMINI_LAST_CALL')) || 0, wait = 5000 - (Date.now() - lastCall);
  if (wait > 0) Utilities.sleep(wait);
  p.setProperty('GEMINI_LAST_CALL', String(Date.now()));
}

/** Keyword fallback: parses item lines and scores them against the group keywords. */
function keywordAnalyse_(text) {
  text = String(text || '');
  var engs = objects_(SH.ENG);
  if (!engs.length) engs = ENGINEERS.map(function (e) { return { 'Product Group': e.group, 'What belongs here': e.scope }; });
  var UNIT = 'Nos?|Sets?|Kits?|Metres?|Meters?|Mtrs?|Pcs|Lots?|Each|Lengths?';
  var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(String);
  for (var i = 0; i + 3 < lines.length; i++) {
    if (/^\d{1,2}$/.test(lines[i]) && /^\d+(\.\d+)?$/.test(lines[i + 2]) && new RegExp('^(' + UNIT + ')$', 'i').test(lines[i + 3])) {
      lines.push(lines[i] + ' | ' + lines[i + 1] + ' | ' + lines[i + 2] + ' | ' + lines[i + 3]);
      i += 3;
    }
  }
  var lineRe = new RegExp('^(\\d{1,2})\\s*[|\\t ]\\s*(.+?)\\s*[|\\t ]\\s*(\\d+(?:\\.\\d+)?)\\s*[|\\t ]\\s*(' + UNIT + ')\\b', 'i');
  var wordRe = function (k) { return new RegExp('(^|[^a-z0-9])' + k.toLowerCase().replace(/[.*+?^$()|[\]\\{}]/g, '\\$&') + '($|[^a-z0-9])'); };
  var items = [], seen = {};
  lines.forEach(function (line) {
    var m = line.match(lineRe);
    if (!m) return;
    var desc = m[2].replace(/[|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    var keyLine = m[1] + '|' + desc;
    if (seen[keyLine]) return;
    seen[keyLine] = true;
    var low = desc.toLowerCase(), best = UNIDENTIFIED, bestScore = 0;
    var bad = UNIDENTIFIED_WORDS.some(function (w) { return wordRe(w).test(low); });
    if (!bad) {
      engs.forEach(function (e) {
        var score = 0;
        String(e['What belongs here']).split(',').forEach(function (k) { k = k.trim(); if (k && wordRe(k).test(low)) score += k.length; });
        if (score > bestScore) { bestScore = score; best = e['Product Group']; }
      });
    }
    items.push({ description: desc, quantity: Number(m[3]), unit: m[4], product_group: best });
  });
  var pick = function (re) { var x = text.match(re); return x ? x[1].trim() : ''; };
  return {
    rfq_number: pick(/RFQ No\.?\s*[:|\t]?\s*([A-Z0-9][A-Z0-9\/\-]+)/i),
    rfq_date: pick(/RFQ Date\s*[:|\t]?\s*([0-9]{1,2}[-\/ ][A-Za-z0-9]{2,3}[-\/ ][0-9]{4})/i),
    due_date: pick(/Due Date\s*[:|\t]?\s*([0-9]{1,2}[-\/ ][A-Za-z0-9]{2,3}[-\/ ][0-9]{4})/i),
    subject: pick(/Subject\s*[:|\t]?\s*([^\n|]+)/i),
    priority: '',
    summary: 'Read by keyword rules (no AI). ' + items.length + ' line item(s) found.',
    special_requirements: pick(/Special requirements\s*[:|\t]?\s*([^\n|]+)/i),
    items: items
  };
}

/* =====================================================================
 * SECTION 7 ROUTING
 * ===================================================================== */

/** Engineers with Active = Yes: [{group, name, initials, email, scope}]. */
function activeEngineers_() {
  return objects_(SH.ENG).filter(function (e) { return e['Email'] && !/^(no|false|0)$/i.test(e['Active'] || 'Yes'); }).map(function (e) {
    return { group: e['Product Group'], name: e['Engineer'], initials: e['Initials'], email: e['Email'], scope: e['What belongs here'] };
  });
}

/** Manager's rules after an AI reading (caller holds the lock). Returns {status, share:[groups] or null}. */
function route_(o, res, actor) {
  var id = o['Inquiry ID'];
  if (o['Status'] === STATUS.SHARED || o['Status'] === STATUS.NOT) {
    audit_(id, 'AI re-read', actor, 'Status kept (' + o['Status'] + '), only the AI fields were refreshed');
    return { status: o['Status'], share: null };
  }
  var items = res.items || [];
  var unid = items.filter(function (i) { return i.product_group === UNIDENTIFIED; }).length;
  if (!items.length || unid) {
    writeInquiry_(o, { 'Status': STATUS.PENDING });
    audit_(id, 'Flagged for manual review', actor, items.length ? unid + ' item(s) outside Valves / Pumps / Pipes / Pipe Fittings' : (res.summary || 'No line items could be read'));
    return { status: STATUS.PENDING, share: null };
  }
  var groups = unique_(items.map(function (i) { return i.product_group; }));
  var engs = activeEngineers_();
  var noEng = groups.filter(function (g) { return !engs.some(function (e) { return e.group === g; }); });
  if (noEng.length) {
    writeInquiry_(o, { 'Status': STATUS.PENDING });
    audit_(id, 'Flagged for manual review', actor, 'No active engineer for ' + noEng.join(', '));
    return { status: STATUS.PENDING, share: null };
  }
  if (!settingOn_('AUTO_SHARE')) {
    writeInquiry_(o, { 'Status': STATUS.NEW });
    audit_(id, 'Analysed, waiting for the manager', actor, 'Auto-share is off. Groups: ' + groups.join(', '));
    return { status: STATUS.NEW, share: null };
  }
  var names = engs.filter(function (e) { return groups.indexOf(e.group) >= 0; }).map(function (e) { return e.name; });
  writeInquiry_(o, { 'Status': STATUS.SHARED, 'Shared With': unique_(names).join(', '), 'Shared At': now_() });
  return { status: STATUS.SHARED, share: groups };
}

/**
 * Sends the share to each engineer: Drive viewer access, email, Shared Log and Audit rows.
 * Runs outside the lock (email is slow). Returns {emailed, warnings}.
 */
function shareSend_(o, engs, note, by, method) {
  var id = o['Inquiry ID'], warnings = [], emailed = 0, logRows = [];
  var before = objects_(SH.SHARE).filter(function (s) { return s['Inquiry ID'] === id && s['Method'] !== METHOD.NOT; });
  var items = [];
  try { items = JSON.parse(o['Items JSON'] || '[]'); } catch (e) { items = []; }
  var quotaLeft = 0;
  try { quotaLeft = MailApp.getRemainingDailyQuota(); } catch (e) { quotaLeft = 0; }
  engs.forEach(function (e) {
    var again = before.some(function (s) { return s['Email'] === e.email; });
    var detail = [];
    if (!grantViewer_(o['Drive File ID'], e.email)) detail.push('Drive access not added, link sent by email');
    if (!settingOn_('SEND_EMAILS')) detail.push('Email off (setting)');
    else if (quotaLeft <= 0) { detail.push('Daily email limit reached, engineer not emailed'); warnings.push('Daily email limit reached, ' + e.name + ' not emailed'); }
    else {
      try { sendShareEmail_(o, e, items, note); emailed++; quotaLeft--; detail.push('Email sent'); }
      catch (err) { detail.push('Email failed: ' + err.message); warnings.push('Email to ' + e.name + ' failed'); }
    }
    logRows.push({ 'Shared At': now_(), 'Inquiry ID': id, 'Customer': o['Customer'], 'RFQ No': o['RFQ No'], 'Product Group': e.group,
      'Engineer': e.name, 'Email': e.email, 'Shared By': by, 'Method': method, 'Note': note || '' });
    audit_(id, (again ? 'Re-shared' : 'Shared') + ' with ' + e.name, by, method + '. ' + detail.join('. '));
  });
  appendObjects_(SH.SHARE, logRows);
  refreshSummary_();
  bumpVersion_();
  return { emailed: emailed, warnings: warnings };
}

/** Gives Drive viewer access without Google's own notification email. Returns true on success. */
function grantViewer_(fileId, email) {
  try {
    var resp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + fileId + '/permissions?sendNotificationEmail=false', {
      method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      payload: JSON.stringify({ role: 'reader', type: 'user', emailAddress: email }), muteHttpExceptions: true });
    return resp.getResponseCode() === 200;
  } catch (e) { return false; }
}

/** The share email (HTML) with the engineer's own items and the RFQ attached when under 10 MB. */
function sendShareEmail_(o, e, items, note) {
  var mine = items.filter(function (i) { return i.product_group === e.group; });
  var list = mine.length ? mine : items;
  var others = items.length - list.length;
  var row = function (k, v) { return '<tr><td style="padding:4px 10px 4px 0;color:#6b7486;vertical-align:top">' + k + '</td><td style="padding:4px 0">' + v + '</td></tr>'; };
  var itemsHtml = list.map(function (i) { return esc_(i.description) + ' (' + esc_(i.quantity) + ' ' + esc_(i.unit) + ')'; }).join('<br>') || '-';
  if (others > 0) itemsHtml += '<br><span style="color:#6b7486">Other items in this RFQ: ' + others + '</span>';
  var link = o['Drive Link'] || ('https://drive.google.com/file/d/' + o['Drive File ID'] + '/view');
  var html = '<div style="font-family:Arial,sans-serif;font-size:13px;color:#1b2433">' +
    '<p>Dear ' + esc_(e.name) + ',</p><p>A new RFQ for <b>' + esc_(e.group) + '</b> has been assigned to you.</p>' +
    '<table style="font-size:13px;border-collapse:collapse">' + row('Customer', esc_(o['Customer'])) + row('RFQ No', esc_(o['RFQ No'])) +
    row('RFQ Date', esc_(o['RFQ Date'])) + row('Due Date', esc_(o['Due Date'])) + row('Priority', esc_(o['Priority'])) +
    row('Items', itemsHtml) + row('AI Summary', esc_(o['AI Summary'])) + row('Special requirements', esc_(o['Special Requirements'])) +
    row('Manager note', esc_(note || '-')) + '</table>' +
    '<p style="margin:18px 0"><a href="' + esc_(link) + '" style="background:' + COLOR.NAVY + ';color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Open RFQ document</a></p>' +
    '<p style="color:#6b7486;font-size:11px">Sent from Muscat &amp; Company Enquiry Control Centre (demo, fictional data)</p></div>';
  var opts = { htmlBody: html, name: COMPANY_NAME + ' ' + APP_NAME };
  try {
    var f = DriveApp.getFileById(o['Drive File ID']);
    if (f.getSize() < 10 * 1024 * 1024) opts.attachments = [f.getBlob()];
  } catch (x) { /* file missing: link only */ }
  MailApp.sendEmail(e.email, '[RFQ ' + o['RFQ No'] + '] ' + o['Customer'] + ' - ' + o['Subject'] + ' (due ' + o['Due Date'] + ')',
    'A new RFQ has been assigned to you: ' + link, opts);
}

/** Manager share: validates, updates the status under the lock, then emails. */
function share_(id, emails, note, by, seenStatus, confirmed) {
  emails = (emails || []).map(String);
  if (!emails.length) return { ok: false, error: 'Tick at least one engineer' };
  note = String(note || '').slice(0, 500);
  var engs = activeEngineers_().filter(function (e) { return emails.indexOf(e.email) >= 0; });
  if (!engs.length) return { ok: false, error: 'Engineer not found or not active' };
  var o = withLock_(function () {
    var x = findInquiry_(id);
    if (seenStatus && x['Status'] !== seenStatus && x['Status'] !== STATUS.PENDING && x['Status'] !== STATUS.NEW) {
      return { stale: true, msg: x['Status'] === STATUS.SHARED ? 'Already shared by ' + lastActor_(id) + ' at ' + String(x['Shared At']).slice(11, 16) :
        'This enquiry was just marked ' + x['Status'] + ' by someone else' };
    }
    if (x['Status'] === STATUS.NOT && !confirmed) return { confirm: true };
    var names = unique_(String(x['Shared With'] || '').split(', ').concat(engs.map(function (e) { return e.name; })));
    writeInquiry_(x, { 'Status': STATUS.SHARED, 'Shared With': names.join(', '), 'Shared At': now_(), 'Manager Note': note || x['Manager Note'] });
    bumpVersion_();
    return x;
  });
  if (o.stale) return { ok: false, stale: true, error: o.msg };
  if (o.confirm) return { ok: false, needConfirm: true, error: 'This enquiry is marked Not interested. Share anyway?' };
  var r = shareSend_(o, engs, note, by, METHOD.MANUAL);
  return { ok: true, names: engs.map(function (e) { return e.name; }), emailed: r.emailed, warnings: r.warnings };
}

/** Who last shared an enquiry (for the "Already shared" message). */
function lastActor_(id) {
  var s = objects_(SH.SHARE).filter(function (x) { return x['Inquiry ID'] === id; }).pop();
  return s ? (s['Shared By'] === 'AI' ? 'AI' : s['Shared By']) : 'someone';
}

/** Marks an enquiry Not interested (reason required; Other needs a 5+ character remark). */
function notInterested_(id, reason, remark, by, seenStatus) {
  reason = String(reason || '');
  remark = String(remark || '').trim().slice(0, 500);
  if (NI_REASONS.indexOf(reason) < 0) return { ok: false, error: 'Choose a reason' };
  if (reason === 'Other' && remark.length < 5) return { ok: false, error: 'Please write a remark of at least 5 characters' };
  var res = withLock_(function () {
    var o = findInquiry_(id);
    if (seenStatus && o['Status'] !== seenStatus && o['Status'] === STATUS.NOT) return { ok: false, stale: true, error: 'Already marked Not interested' };
    writeInquiry_(o, { 'Status': STATUS.NOT, 'Not Interested Reason': reason + (remark ? ' | ' + remark : '') });
    bumpVersion_();
    return { ok: true, o: o };
  });
  if (!res.ok) return res;
  appendObjects_(SH.SHARE, [{ 'Shared At': now_(), 'Inquiry ID': id, 'Customer': res.o['Customer'], 'RFQ No': res.o['RFQ No'],
    'Product Group': res.o['Primary Group'] || '-', 'Engineer': '-', 'Email': '-', 'Shared By': by, 'Method': METHOD.NOT, 'Note': reason + (remark ? ' | ' + remark : '') }]);
  audit_(id, 'Marked Not interested', by, reason + (remark ? ' | ' + remark : ''));
  refreshSummary_();
  return { ok: true };
}

/** Reopens a Not interested enquiry (back to Pending review or New). */
function reopen_(id, by) {
  var st = withLock_(function () {
    var o = findInquiry_(id);
    var s = Number(o['Unidentified Items'] || 0) > 0 || !Number(o['Item Count'] || 0) ? STATUS.PENDING : STATUS.NEW;
    writeInquiry_(o, { 'Status': s, 'Not Interested Reason': '' });
    bumpVersion_();
    return s;
  });
  audit_(id, 'Reopened', by, 'Status back to ' + st);
  refreshSummary_();
  return { ok: true, status: st };
}

/* =====================================================================
 * SECTION 8 BOTS
 * ===================================================================== */

/** Claims the bot run lock (15 minutes). Refuses a second run: {ok, runId} or {ok:false, error}. */
function botRunLock_(by, mode) {
  return withLock_(function () {
    var cur = cache_().get('BOT_RUN');
    if (cur) {
      var c = JSON.parse(cur);
      return { ok: false, error: 'A bot run is already in progress (started ' + fmt_(new Date(c.started), 'HH:mm') + ')', runId: c.runId, mode: c.mode };
    }
    var run = { runId: Utilities.getUuid(), by: by, mode: mode, started: Date.now() };
    cache_().put('BOT_RUN', JSON.stringify(run), 900);
    return { ok: true, runId: run.runId };
  });
}

/** Keeps the run lock alive while a run makes progress. */
function botRunTouch_(runId) {
  var cur = cache_().get('BOT_RUN');
  if (cur && JSON.parse(cur).runId === runId) cache_().put('BOT_RUN', cur, 900);
}

/** Releases the run lock when it belongs to runId (or always when runId is '*'). */
function botRunUnlock_(runId) {
  var cur = cache_().get('BOT_RUN');
  if (cur && (runId === '*' || JSON.parse(cur).runId === runId)) cache_().remove('BOT_RUN');
}

/** Bot step 1: open the portal, list RFQs, compare with Drive names and Source Keys. */
function botStart_(name) {
  var c = customer_(name);
  if (c.missing || !c.folderId) return { ok: false, skipped: true, error: 'Customer folder missing in Drive, skipped' };
  if (!c.site) return { ok: false, skipped: true, error: 'No customer website set, skipped' };
  var login = portalOpen(c.site);
  if (!login.ok) {
    var msg = 'Could not open the website: ' + login.error;
    setCustomerFields_(name, { 'Last bot run': now_(), 'Last result': msg });
    audit_('', 'Bot failed', 'Cloud bot', name + ': ' + msg);
    return { ok: false, error: msg };
  }
  var inDrive = {};
  driveList_(c.folderId, false).forEach(function (f) { inDrive[f.name] = true; });
  var known = knownKeys_();
  var fresh = login.files.filter(function (f) { return !inDrive[f.name] && !known.keys[c.site + ':' + f.id]; });
  fresh.sort(function (a, b) { return (a.postedTs - b.postedTs) || (a.created - b.created); }); // oldest first, so IDs follow the RFQ dates
  return { ok: true, session: login.token, portal: (site_(c.site) || {}).portalName || 'customer portal',
    onPortal: login.files.length, already: login.files.length - fresh.length,
    fresh: fresh.map(function (f) { return { id: f.id, name: f.name, rfqNo: f.rfqNo, subject: f.subject }; }) };
}

/** Bot step 2: download one new file from the portal and ingest it (opens the portal again once if the session expired). */
function botDownload_(name, session, f, by) {
  var c = customer_(name);
  var d;
  try { d = portalDownload(session, f.id); }
  catch (e) {
    if (!/expired/i.test(e.message)) throw e;
    var again = portalOpen(c.site);
    if (!again.ok) return { ok: false, error: 'Could not open the website: ' + again.error };
    session = again.token;
    d = portalDownload(session, f.id);
  }
  if (!d.ok) return d;
  var r = ingestFile_({ customerName: name, site: c.site, portalFileId: f.id, fileName: d.name, mimeType: d.mimeType,
    base64: d.base64, rfqNo: f.rfqNo, subject: f.subject, by: by || 'Cloud bot' });
  r.session = session;
  return r;
}

/** Bot step 3: log out, update the Customers sheet and the Audit Log. */
function botFinish_(name, session, added, error, by) {
  if (session) portalLogout(session);
  var result = error ? 'Failed: ' + error : (added ? added + ' new' : 'Nothing new');
  setCustomerFields_(name, { 'Last bot run': fmt_(new Date(), 'yyyy-MM-dd HH:mm'), 'Last result': result });
  audit_('', 'Bot run', by || 'Cloud bot', name + ': ' + result);
  return { ok: true, result: result };
}

/** Runs one customer bot fully on the server (menu). Returns a result line. */
function runBotServer_(name) {
  var s = botStart_(name);
  if (!s.ok) return s.error;
  var added = 0, session = s.session, err = '';
  try {
    s.fresh.forEach(function (f) {
      var r = botDownload_(name, session, f, 'Cloud bot');
      if (!r.ok) throw new Error(r.error);
      session = r.session;
      if (!r.duplicate) added++;
    });
  } catch (e) { err = e.message; }
  botFinish_(name, session, added, err, 'Cloud bot');
  return err ? 'failed: ' + err : (added ? added + ' new' : 'nothing new');
}

/** Adds a step to the live bot log (CacheService, last 100 lines, 1 hour). */
function botLog_(customer, text, state, added) {
  withLock_(function () {
    var log = JSON.parse(cache_().get('BOTLOG') || '[]');
    var t = Math.max(Date.now(), log.length ? log[log.length - 1].t + 1 : 0);
    log.push({ t: t, customer: customer || '', text: String(text || '').slice(0, 300), state: state || 'step', added: Number(added) || 0 });
    cache_().put('BOTLOG', JSON.stringify(log.slice(-100)), 3600);
  });
}

/** API used by the PC bot (JSON body with the ingest key). Never throws. */
function pcBotApi_(b) {
  var a = b.action || 'ingest';
  if (a === 'ping') return { ok: true, app: APP_VERSION };
  if (a === 'bot_version') return { ok: true, version: BOT_VERSION };
  if (a === 'bot_code') return { ok: true, version: BOT_VERSION, base64: Utilities.base64Encode(BOT_PY, Utilities.Charset.UTF_8) };
  if (a === 'bot_jobs') {
    var want = b.customers || [];
    if (typeof want === 'string') want = want.split('|');
    var base = webAppUrl_();
    var jobs = customers_().filter(function (c) { return c.site && !c.missing && (!want.length || want.indexOf(c.name) >= 0); })
      .map(function (c) { return { name: c.name, site: c.site,
        portal: (site_(c.site) || {}).portalName || 'Customer portal', portalUrl: base + '?site=' + c.site }; });
    return { ok: true, jobs: jobs, pace: setting_('BOT_PACE') || 'slow' };
  }
  if (a === 'list_drive') {
    var c = customer_(b.customerName);
    var known = knownKeys_();
    return { ok: true, names: c.folderId ? driveList_(c.folderId, false).map(function (f) { return f.name; }) : [],
      keys: Object.keys(known.keys).filter(function (k) { return c.site && k.indexOf(c.site + ':') === 0; }) };
  }
  if (a === 'ingest') {
    var r = ingestFile_({ customerName: b.customerName, site: b.site, portalFileId: b.portalFileId, fileName: b.fileName,
      mimeType: b.mimeType, base64: b.base64, rfqNo: b.portalName, subject: b.subject, by: 'PC bot' });
    return r;
  }
  if (a === 'status') {
    var st = b.state || 'step';
    if (st === 'start') {
      var cur = cache_().get('BOT_RUN');
      if (cur && JSON.parse(cur).mode !== 'pc') return { ok: false, error: 'A bot run is already in progress in the cloud' };
      if (!cur) botRunLock_('PC bot', 'pc');
    }
    if (st === 'installed') props_().setProperty('PC_BOT_SEEN', now_());
    if (b.customer && (st === 'done' || st === 'failed')) {
      setCustomerFields_(b.customer, { 'Last bot run': fmt_(new Date(), 'yyyy-MM-dd HH:mm'),
        'Last result': st === 'failed' ? 'Failed: ' + String(b.text || '').replace(/^Stopped:\s*/, '') : (Number(b.added) ? b.added + ' new' : 'Nothing new') });
      audit_('', 'Bot run', 'PC bot', b.customer + ': ' + b.text);
    }
    if (st === 'all_done' || (st === 'failed' && !b.customer)) {
      var run = cache_().get('BOT_RUN');
      if (run && JSON.parse(run).mode === 'pc') botRunUnlock_('*');
    }
    botLog_(b.customer, b.text, st, b.added);
    return { ok: true };
  }
  if (a === 'analyse_queue') {
    syncDrive_('PC bot');
    var q = analyseQueue_(240000, 'PC bot');
    return { ok: true, done: q.done, left: q.left };
  }
  return { ok: false, error: 'Unknown action' };
}

/** Builds RFQ-Bot-Setup.cmd: template + config + ::BOT_PAYLOAD:: + base64 of BOT_PY. CRLF line endings. */
function buildInstaller_(url, key) {
  var head = BOT_SETUP_CMD.replace(/\r?\n/g, '\n')
    .replace(/\{\{WEB_APP_URL\}\}/g, function () { return url; })
    .replace(/\{\{INGEST_KEY\}\}/g, function () { return key; })
    .replace(/\{\{BOT_VERSION\}\}/g, function () { return BOT_VERSION; })
    .replace(/\{\{BOT_PACE\}\}/g, function () { return setting_('BOT_PACE') || 'slow'; });
  var b64 = Utilities.base64Encode(BOT_PY, Utilities.Charset.UTF_8);
  var lines = [];
  for (var i = 0; i < b64.length; i += 76) lines.push(b64.slice(i, i + 76));
  return head.replace(/\n+$/, '') .split('\n').concat(['::BOT_PAYLOAD::']).concat(lines).join('\r\n') + '\r\n';
}

/* =====================================================================
 * SECTION 9 WEB APP
 * ===================================================================== */

/** Web app entry: dashboard, customer portals (?portals=1, ?site=) and the portal API (?action=). */
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.action) return json_(portalApi_(p));
    if (p.site || p.portals) return portalPage_(p.site);
    return HtmlService.createHtmlOutput(dashboardHtml_()).setTitle(APP_NAME + ' - ' + COMPANY_NAME)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    return HtmlService.createHtmlOutput('<p style="font-family:Arial">Something went wrong: ' + esc_(err.message || err) + '. Run Enquiry Centre &gt; 1. Setup in the Sheet.</p>');
  }
}

/** POST entry: JSON from the PC bot (needs the ingest key) or form parameters for the portal API. Always JSON. */
function doPost(e) {
  try {
    var raw = e && e.postData ? e.postData.contents : '';
    var type = e && e.postData ? String(e.postData.type || '') : '';
    var p = (e && e.parameter) || {};
    if (/json/i.test(type) || /^\s*\{/.test(raw || '')) {
      var b;
      try { b = JSON.parse(raw); } catch (x) { return json_({ ok: false, error: 'Bad request' }); }
      if (!b || String(b.key || '') !== String(props_().getProperty('INGEST_KEY') || '#')) return json_({ ok: false, error: 'Invalid ingest key' });
      return json_(pcBotApi_(b));
    }
    if (p.action) return json_(portalApi_(p));
    return json_({ ok: false, error: 'Bad request' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

/** The dashboard page with the banner image filled in. */
function dashboardHtml_() {
  var html = [DASHBOARD_HTML_1, DASHBOARD_HTML_2, DASHBOARD_HTML_3].join('');
  return html.replace('{{BANNER}}', function () { return BANNER_JPG_BASE64; })
    .replace('{{APP_VERSION}}', APP_VERSION);
}

/** Open access: gives the browser a session without a PIN. Returns {ok:false} when the PIN is switched on. */
function apiOpen() {
  if (!OPEN_ACCESS) return { ok: false };
  var token = Utilities.getUuid();
  cache_().put('sess_' + token, '1', 28800);
  return { ok: true, token: token };
}

/** PIN login with lockout (5 wrong in 10 minutes = 5 minute lock). Session lasts 8 hours. */
function apiLogin(pin) {
  var c = cache_();
  var until = Number(c.get('PIN_LOCK_UNTIL') || 0);
  if (until > Date.now()) return { ok: false, error: 'Too many attempts, try again at ' + fmt_(new Date(until), 'HH:mm') };
  if (String(pin || '').trim() !== String(props_().getProperty('MANAGER_PIN') || '#')) {
    Utilities.sleep(600);
    var fails = JSON.parse(c.get('PIN_FAILS') || '[]').filter(function (t) { return t > Date.now() - 600000; });
    fails.push(Date.now());
    if (fails.length >= 5) {
      c.put('PIN_LOCK_UNTIL', String(Date.now() + 300000), 300);
      c.remove('PIN_FAILS');
      audit_('', 'Login locked', 'Dashboard', '5 wrong PIN attempts');
      return { ok: false, error: 'Too many attempts, try again at ' + fmt_(new Date(Date.now() + 300000), 'HH:mm') };
    }
    c.put('PIN_FAILS', JSON.stringify(fails), 600);
    return { ok: false, error: 'Wrong PIN' };
  }
  c.remove('PIN_FAILS');
  var token = Utilities.getUuid();
  c.put('sess_' + token, '1', 28800);
  return { ok: true, token: token };
}

/** Throws "Session expired" unless the token is a live dashboard session. */
function checkToken_(token) {
  if (OPEN_ACCESS) return; // open demo: no PIN, anyone with the link
  if (!token || !cache_().get('sess_' + token)) throw new Error('Session expired');
}

/** Compact snapshot for the browser (no Document Text), cached by DATA_VERSION. */
function apiData(token, haveVersion) {
  checkToken_(token);
  var v = dataVersion_();
  if (haveVersion !== undefined && haveVersion !== null && Number(haveVersion) === v) return { unchanged: true, version: v };
  var cached = cacheGetBig_('SNAP_' + v);
  if (cached) return JSON.parse(cached);
  var snap = buildSnapshot_(v);
  cachePutBig_('SNAP_' + v, JSON.stringify(snap), 300);
  return snap;
}

/** Builds the snapshot object. */
function buildSnapshot_(v) {
  var inq = inquiries_(false);
  var shares = objects_(SH.SHARE).reverse();
  var engs = objects_(SH.ENG);
  var url = webAppUrl_();
  var queue = inq.filter(function (r) { return r['Analysis State'] === ASTATE.QUEUED || r['Analysis State'] === ASTATE.RUNNING; }).length;
  return {
    version: v, appVersion: APP_VERSION,
    cols: SNAP_COLS,
    rows: inq.map(function (r) { return SNAP_COLS.map(function (c) { return r[c] || ''; }); }),
    shareCols: COLS[SH.SHARE],
    shares: shares.map(function (s) { return COLS[SH.SHARE].map(function (c) { return s[c] || ''; }); }),
    customers: customers_().map(function (c) {
      return { name: c.name, site: c.site, portal: (site_(c.site) || {}).portalName || '', bot: !!(c.site && !c.missing),
        lastRun: c.lastRun, lastResult: c.lastResult, missing: c.missing };
    }),
    engineers: engs.map(function (e) {
      return { group: e['Product Group'], name: e['Engineer'], initials: e['Initials'], email: e['Email'], active: !/^(no|false|0)$/i.test(e['Active'] || 'Yes') };
    }),
    lastSync: props_().getProperty('LAST_SYNC') || '',
    minutesPerFile: Number(setting_('MINUTES_SAVED_PER_FILE')) || 10,
    webAppUrl: url, portalsUrl: url ? url + '?portals=1' : '',
    bannerUrl: setting_('BANNER_IMAGE_URL') || '',
    pace: setting_('BOT_PACE') || 'slow',
    ai: !props_().getProperty('GEMINI_API_KEY') ? 'nokey' : (props_().getProperty('GEMINI_KEY_INVALID') ? 'invalid' : 'ok'),
    queue: queue,
    missingFiles: JSON.parse(props_().getProperty('MISSING_FILES') || '[]'),
    reasons: NI_REASONS,
    pcBotSeen: props_().getProperty('PC_BOT_SEEN') || ''
  };
}

/** Light check every 60 s: {version, lastSync, queue}. */
function apiVersion(token) {
  checkToken_(token);
  return { version: dataVersion_(), lastSync: props_().getProperty('LAST_SYNC') || '' };
}

/** Sync Drive button. */
function apiSync(token) {
  checkToken_(token);
  var r = syncDrive_('Manager');
  return { sync: r, data: apiData(token) };
}

/** Reads ONE queued enquiry (the browser keeps calling while the queue is not empty). */
function apiAnalyseNext(token) {
  checkToken_(token);
  if (!claimFlag_('QUEUE_RUNNING', 200)) return { ok: true, busy: true, left: queueLength_() };
  try {
    var r = analyseNext_('AI');
    return { ok: true, id: r.id, left: r.left, status: r.status };
  } finally { releaseFlag_('QUEUE_RUNNING'); }
}

/** Excel view (table rows) or extracted text of one enquiry, for the details panel. */
function apiDocument(token, id) {
  checkToken_(token);
  var o = findInquiry_(id);
  var text = o['Document Text'];
  if (!text && o['Drive File ID']) {
    try { var f = DriveApp.getFileById(o['Drive File ID']); text = extractText_(f.getId(), f.getMimeType(), f.getName()).text || ''; } catch (e) { text = ''; }
  }
  var rows = o['File Type'] === 'Excel' ? String(text).split('\n').map(function (l) { return l.split(' | '); }) : null;
  return { ok: true, rows: rows, text: String(text || '').slice(0, 20000) };
}

/** Share with engineer(s). */
function apiShare(token, id, emails, note, seenStatus, confirmed) {
  checkToken_(token);
  return share_(id, emails, note, 'Manager', seenStatus, confirmed);
}

/** Not interested with a reason. */
function apiNotInterested(token, id, reason, remark, seenStatus) {
  checkToken_(token);
  return notInterested_(id, reason, remark, 'Manager', seenStatus);
}

/** Reopen a Not interested enquiry. */
function apiReopen(token, id) {
  checkToken_(token);
  return reopen_(id, 'Manager');
}

/** Audit trail of one enquiry. */
function apiAudit(token, id) {
  checkToken_(token);
  return objects_(SH.AUDIT).filter(function (a) { return a['Inquiry ID'] === id; }).reverse();
}

/** Audit Log page: 500 rows at a time, newest first. */
function apiAuditAll(token, offset) {
  checkToken_(token);
  var all = objects_(SH.AUDIT).reverse(), from = Number(offset) || 0;
  return { rows: all.slice(from, from + 500), total: all.length, next: from + 500 < all.length ? from + 500 : null };
}

/** Re-read one enquiry with the AI now. */
function apiReanalyse(token, id) {
  checkToken_(token);
  updateInquiry_(id, { 'Analysis State': ASTATE.QUEUED });
  var o = findInquiry_(id);
  var res = analyseEnquiry_(o);
  var routed = withLock_(function () {
    var x = findInquiry_(id);
    var ch = aiFields_(res);
    ch['Document Text'] = String(res.text || '').slice(0, DOC_TEXT_LIMIT);
    ch['Analysis State'] = ASTATE.DONE;
    writeInquiry_(x, ch);
    var r = route_(x, res, 'Manager (re-read)');
    bumpVersion_();
    return r;
  });
  if (routed.share) shareSend_(findInquiry_(id), activeEngineers_().filter(function (e) { return routed.share.indexOf(e.group) >= 0; }), '', 'AI', METHOD.AUTO);
  return { ok: true, status: routed.status, analysedBy: res.analysedBy };
}

/** Restores a file that was deleted from Drive by downloading it again from the portal. */
function apiRestore(token, id) {
  checkToken_(token);
  var o = findInquiry_(id);
  var m = String(o['Source Key']).match(/^([a-z]+):(.+)$/);
  if (!m || m[1] === 'drive' || m[1] === 'upload') return { ok: false, error: 'This file did not come from a portal, it cannot be restored' };
  var c = customer_(o['Customer']);
  var login = portalOpen(c.site);
  if (!login.ok) return { ok: false, error: 'Could not open the website: ' + login.error };
  try {
    var d = portalDownload(login.token, m[2]);
    if (!d.ok) return d;
    var f = DriveApp.getFolderById(c.folderId).createFile(Utilities.newBlob(Utilities.base64Decode(d.base64), d.mimeType, o['File Name']));
    updateInquiry_(id, { 'Drive File ID': f.getId(), 'Drive Link': 'https://drive.google.com/file/d/' + f.getId() + '/view' });
    var miss = JSON.parse(props_().getProperty('MISSING_FILES') || '[]').filter(function (x) { return x !== id; });
    props_().setProperty('MISSING_FILES', JSON.stringify(miss));
    audit_(id, 'Restored from portal', 'Manager', o['File Name']);
    return { ok: true };
  } finally { portalLogout(login.token); }
}

/** Posts a new demo RFQ on a random portal (live demo). */
function apiPostDemo(token) {
  checkToken_(token);
  var c = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)];
  var f = postDemoRfq_(c.id);
  audit_('', 'Demo RFQ posted', 'Manager', c.portalName + ': ' + f.getName());
  return { ok: true, portal: c.portalName, name: f.getName() };
}

/** Starts a bot run (cloud or PC). Second runs are refused. PC runs get the rfqbot link data. */
function apiBotRunStart(token, mode) {
  checkToken_(token);
  var r = botRunLock_('Manager', mode === 'pc' ? 'pc' : 'cloud');
  if (!r.ok) return r;
  if (mode === 'pc') { r.url = webAppUrl_(); r.key = props_().getProperty('INGEST_KEY'); }
  return r;
}

/** Data for the rfqbot:// link (web app link, ingest key) and the server clock for status polling. */
function apiBotLink(token) {
  checkToken_(token);
  return { ok: true, url: webAppUrl_(), key: props_().getProperty('INGEST_KEY'), now: Date.now(),
    running: cache_().get('BOT_RUN') ? JSON.parse(cache_().get('BOT_RUN')) : null };
}

/** Cloud bot step 1 (one customer). */
function apiBotStart(token, name, runId) {
  checkToken_(token);
  botRunTouch_(runId);
  try { return botStart_(name); } catch (e) { return { ok: false, error: e.message }; }
}

/** Cloud bot step 2 (one file). */
function apiBotDownload(token, name, session, file, runId) {
  checkToken_(token);
  botRunTouch_(runId);
  try { return botDownload_(name, session, file, 'Cloud bot'); } catch (e) { return { ok: false, error: e.message }; }
}

/** Cloud bot step 3 (log out, record the result). */
function apiBotFinish(token, name, session, added, error) {
  checkToken_(token);
  return botFinish_(name, session, added, error, 'Cloud bot');
}

/** Ends a run: releases the lock and syncs Drive. */
function apiBotRunEnd(token, runId) {
  checkToken_(token);
  botRunUnlock_(runId);
  var s = syncDrive_('Bots');
  return { ok: true, sync: s };
}

/** Live PC bot steps newer than `since` (ms). */
function apiBotStatus(token, since) {
  checkToken_(token);
  var s = Number(since) || 0;
  return JSON.parse(cache_().get('BOTLOG') || '[]').filter(function (x) { return x.t > s; });
}

/** RFQ-Bot-Setup.cmd for this PC, as base64 (keeps the CRLF line endings). */
function apiBotInstaller(token) {
  checkToken_(token);
  var url = webAppUrl_();
  if (!url) return { ok: false, error: 'Deploy the web app first (Deploy > New deployment > Web app)' };
  var cmd = buildInstaller_(url, props_().getProperty('INGEST_KEY'));
  audit_('', 'PC bot installer downloaded', 'Manager', 'Bot version ' + BOT_VERSION);
  return { ok: true, name: 'RFQ-Bot-Setup.cmd', base64: Utilities.base64Encode(cmd, Utilities.Charset.UTF_8) };
}

/* =====================================================================
 * SECTION 10 TESTS
 * ===================================================================== */

var QUIET = false;          // true while tests run: no dialogs
var TEST_CUSTOMER = 'TEST-Customer';

/** Runs every automated test, writes "Test Results" and shows PASS/FAIL per test. */
function runAllTests() {
  QUIET = true;
  var started = Date.now(), runAt = now_(), results = [], ctx = { ids: [], texts: {} };
  var savedNext = Number(props_().getProperty('NEXT_ID')) || 1;
  var tests = [
    ['1 Setup idempotency', testSetup_], ['2 Portals', testPortals_], ['3 Ingest', testIngest_], ['4 ID counter', testIdCounter_],
    ['5 Sync', testSync_], ['6 Keyword fallback', testKeywords_], ["7 Gemini", testGeminiClassify_], ['8 Routing', testRouting_],
    ['9 Share', testShare_], ['10 Not interested', testNotInterested_], ['11 API security', testSecurity_],
    ['12 Snapshot', testSnapshot_], ['13 HTML escaping', testEscaping_], ['14 Performance', testPerformance_],
    ['15 One-file integrity', testIntegrity_]
  ];
  try {
    testSandbox_(ctx);
    tests.forEach(function (t) {
      var t0 = Date.now(), res = 'PASS', detail = '';
      SETTINGS_MEMO = null;
      try { detail = t[1](ctx) || ''; if (/^SKIP/.test(detail)) res = 'SKIP'; }
      catch (e) { res = 'FAIL'; detail = String(e.message || e); }
      results.push([runAt, t[0], res, detail, String(Date.now() - t0)]);
      Logger.log(res + '  ' + t[0] + '  ' + detail);
    });
  } finally {
    testCleanup_(ctx, savedNext);
    QUIET = false;
  }
  var sh = sheet_(SH.TEST);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getMaxColumns()).clearContent();
  appendObjects_(SH.TEST, results.map(function (r) { return { 'Run At': r[0], 'Test': r[1], 'Result': r[2], 'Details': r[3], 'Duration ms': r[4] }; }));
  var pass = results.filter(function (r) { return r[2] === 'PASS'; }).length;
  var fail = results.filter(function (r) { return r[2] === 'FAIL'; }).length;
  var summary = 'Tests: ' + pass + ' PASS, ' + fail + ' FAIL, ' + (results.length - pass - fail) + ' SKIP (' + Math.round((Date.now() - started) / 1000) + ' s)';
  audit_('', 'Automated tests', 'Tests', summary);
  alert_(summary + '\n\n' + results.map(function (r) { return r[2] + '  ' + r[1] + (r[2] !== 'PASS' ? ': ' + r[3] : ''); }).join('\n') + '\n\nDetails are in the "Test Results" sheet.');
  return { pass: pass, fail: fail, results: results };
}

/** Fails a test with a message. */
function assert_(cond, msg) { if (!cond) throw new Error(msg); }

/** Creates the TEST customer folder and row used by the tests. */
function testSandbox_(ctx) {
  var f = getOrCreateFolder_(trackFolder_(), TEST_CUSTOMER);
  ctx.folder = f;
  if (!customers_().some(function (c) { return c.name === TEST_CUSTOMER; })) {
    appendObjects_(SH.CUST, [{ 'Customer (Drive folder)': TEST_CUSTOMER, 'Portal site': '',
      'Drive folder link': f.getUrl(), 'Drive folder ID': f.getId(), 'Notes': 'Automated test data, removed after the tests' }]);
  }
  ctx.token = Utilities.getUuid();
  cache_().put('sess_' + ctx.token, '1', 900);
}

/** Ingests a tiny TEST file and remembers its enquiry ID. */
function testIngest1_(ctx, name, key, subject) {
  var r = ingestFile_({ customerName: TEST_CUSTOMER, site: 'test', portalFileId: key, fileName: name, mimeType: 'application/pdf',
    base64: Utilities.base64Encode('%PDF-1.4 TEST ' + name), subject: subject || 'TEST enquiry', by: 'Tests' });
  if (r.id && ctx.ids.indexOf(r.id) < 0) ctx.ids.push(r.id);
  return r;
}

/** 1. Setup twice: no duplicate sheets, folders, triggers, rows or files. */
function testSetup_() {
  setup(); setup();
  var trig = ScriptApp.getProjectTriggers();
  var n = function (fn) { return trig.filter(function (t) { return t.getHandlerFunction() === fn; }).length; };
  assert_(n('autoSync') === 1 && n('processAnalysisQueue') === 1, 'Triggers: autoSync ' + n('autoSync') + ', queue ' + n('processAnalysisQueue'));
  Object.keys(COLS).forEach(function (s) { assert_(ss_().getSheets().filter(function (x) { return x.getName() === s; }).length === 1, 'Sheet ' + s); });
  var folders = driveList_(trackFolder_().getId(), true);
  CUSTOMERS.forEach(function (c) { assert_(folders.filter(function (f) { return f.name === c.name; }).length === 1, 'Folder ' + c.name); });
  var files = 0;
  CUSTOMERS.forEach(function (c) {
    var names = driveList_(portalFolder_(c.id).getId(), false).map(function (f) { return f.name; });
    SAMPLE_RFQS.filter(function (s) { return s.customer === c.id; }).forEach(function (s) {
      var k = names.filter(function (x) { return x === fileNameFor_(s); }).length;
      assert_(k === 1, fileNameFor_(s) + ' found ' + k + ' times');
      files++;
    });
  });
  assert_(files === 11, files + ' portal files');
  assert_(objects_(SH.ENG).length === 4, 'Engineers rows: ' + objects_(SH.ENG).length);
  var setNames = objects_(SH.SET).map(function (s) { return s['Setting']; });
  assert_(unique_(setNames).length === setNames.length, 'Duplicate settings');
  CUSTOMERS.forEach(function (c) { assert_(customers_().filter(function (x) { return x.name === c.name; }).length === 1, 'Customer row ' + c.name); });
  return '2 triggers, 3 folders, 11 portal files, no duplicates';
}

/** 2. Portal open (no login), list, download, cross-site and close. */
function testPortals_() {
  var counts = [];
  CUSTOMERS.forEach(function (c) {
    assert_(!portalOpen('no-such-site').ok, 'Unknown site opened');
    var l = portalOpen(c.id);
    assert_(l.ok, 'Could not open ' + c.id);
    var want = SAMPLE_RFQS.filter(function (s) { return s.customer === c.id; }).length;
    assert_(l.files.length >= want, c.id + ' lists ' + l.files.length);
    counts.push(c.id + ' ' + l.files.length);
    ['pdf', 'xlsx'].forEach(function (ext) {
      var f = l.files.filter(function (x) { return new RegExp('\\.' + ext + '$').test(x.name); })[0];
      if (!f) return;
      var d = portalDownload(l.token, f.id);
      assert_(d.ok && Utilities.base64Decode(d.base64).length > 500, 'Download ' + f.name);
    });
    var other = CUSTOMERS.filter(function (x) { return x.id !== c.id; })[0];
    var foreign = listFiles_(other.id)[0];
    assert_(!portalDownload(l.token, foreign.id).ok, 'Cross-site download allowed');
    portalLogout(l.token);
    var gone = false;
    try { portalList(l.token); } catch (e) { gone = /expired/i.test(e.message); }
    assert_(gone, 'Token still valid after logout');
  });
  return counts.join(', ');
}

/** 3. Ingest: new row, duplicate key, same name reuses the Drive file. */
function testIngest_(ctx) {
  var a = testIngest1_(ctx, 'TEST-ingest-1.pdf', 'k1');
  assert_(a.ok && !a.duplicate && a.id, 'First ingest');
  var b = testIngest1_(ctx, 'TEST-ingest-1.pdf', 'k1');
  assert_(b.ok && b.duplicate && b.id === a.id, 'Duplicate not detected');
  var pre = ctx.folder.createFile(Utilities.newBlob('%PDF-1.4 TEST', 'application/pdf', 'TEST-reuse.pdf'));
  var c = testIngest1_(ctx, 'TEST-reuse.pdf', 'k2');
  assert_(findInquiry_(c.id)['Drive File ID'] === pre.getId(), 'Same name did not reuse the Drive file');
  var d = testIngest1_(ctx, 'TEST-reuse.pdf', 'k3');
  assert_(/\(2\)/.test(findInquiry_(d.id)['File Name']), 'Same name, new portal id should get " (2)"');
  return 'row, duplicate, reuse and (2) suffix OK';
}

/** 4. 20 rapid ingests give 20 unique consecutive IDs. */
function testIdCounter_(ctx) {
  var nums = [];
  for (var i = 0; i < 20; i++) nums.push(Number(testIngest1_(ctx, 'TEST-id-' + i + '.pdf', 'id' + i).id.slice(4)));
  for (var j = 1; j < nums.length; j++) assert_(nums[j] === nums[j - 1] + 1, 'IDs not consecutive: ' + nums.join(','));
  return 'IDs ' + nums[0] + ' to ' + nums[19];
}

/** 5. Sync picks up a dropped file once and ignores temp files. */
function testSync_(ctx) {
  var f = ctx.folder.createFile(Utilities.newBlob('%PDF-1.4 TEST drop', 'application/pdf', 'TEST-drop.pdf'));
  ctx.folder.createFile(Utilities.newBlob('x', 'application/pdf', 'tmp-ignore.pdf'));
  var r1 = syncDrive_('Tests');
  var known = knownKeys_();
  assert_(known.ids[f.getId()], 'Dropped file not picked up');
  ctx.ids.push(known.ids[f.getId()]);
  var r2 = syncDrive_('Tests');
  assert_(r2.added.length === 0, 'Second sync added ' + r2.added.length);
  assert_(!inquiries_(false).some(function (r) { return r['File Name'] === 'tmp-ignore.pdf'; }), 'Temp file was picked up');
  return 'first sync ' + r1.added.length + ' new, second 0';
}

/** Reads the 11 sample portal files once (text) for tests 6 and 7. */
function sampleTexts_(ctx) {
  if (ctx.sample) return ctx.sample;
  ctx.sample = [];
  CUSTOMERS.forEach(function (c) {
    listFiles_(c.id).forEach(function (f) {
      var s = SAMPLE_RFQS.filter(function (x) { return x.customer === c.id && fileNameFor_(x) === f.name; })[0];
      if (!s) return;
      var mime = /\.pdf$/i.test(f.name) ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      ctx.sample.push({ rfq: c.rfqPrefix + s.no, name: f.name, id: f.id, text: extractText_(f.id, mime, f.name).text, customer: c.name });
    });
  });
  return ctx.sample;
}

/** Groups of a result as the expected-results label. */
function groupsLabel_(items) {
  if (!items.length || items.some(function (i) { return i.product_group === UNIDENTIFIED; })) return UNIDENTIFIED;
  return GROUPS.filter(function (g) { return items.some(function (i) { return i.product_group === g; }); }).join(', ');
}

/** 6. Keyword fallback classifies the 11 samples as expected. */
function testKeywords_(ctx) {
  var bad = [];
  sampleTexts_(ctx).forEach(function (s) {
    var r = normaliseResult_(keywordAnalyse_(s.text), s.text);
    var got = groupsLabel_(r.items);
    if (got !== SAMPLE_EXPECTED[s.rfq]) bad.push(s.rfq + ' got ' + got);
  });
  assert_(sampleTexts_(ctx).length === 11, 'Found ' + sampleTexts_(ctx).length + ' sample files');
  assert_(!bad.length, bad.join('; '));
  return '11 of 11 as expected';
}

/** 7. Gemini classifies the 11 samples as expected (only when a key is set). */
function testGeminiClassify_(ctx) {
  if (!props_().getProperty('GEMINI_API_KEY')) return 'SKIP: no Gemini key set';
  var bad = [], times = [], model = '';
  sampleTexts_(ctx).forEach(function (s) {
    var t0 = Date.now();
    var blob = /\.pdf$/i.test(s.name) ? DriveApp.getFileById(s.id).getBlob() : null;
    var r = callGemini_(s.text, blob, s.customer);
    model = r.model;
    times.push(Date.now() - t0);
    r = normaliseResult_(r, s.text);
    var got = groupsLabel_(r.items);
    if (got !== SAMPLE_EXPECTED[s.rfq]) bad.push(s.rfq + ' got ' + got);
  });
  assert_(!bad.length, bad.join('; '));
  return 'model ' + model + ', average ' + Math.round(times.reduce(function (a, b) { return a + b; }, 0) / times.length) + ' ms per call';
}

/** 8. Routing rules, including "never change a manager decision". */
function testRouting_(ctx) {
  SETTINGS_MEMO = null; setting_('X');
  SETTINGS_MEMO.SEND_EMAILS = 'FALSE';
  var mk = function (n) { var r = testIngest1_(ctx, 'TEST-route-' + n + '.pdf', 'route' + n); return findInquiry_(r.id); };
  var it = function (g) { return { description: 'TEST item', quantity: 1, unit: 'Nos', product_group: g }; };
  SETTINGS_MEMO.AUTO_SHARE = 'TRUE';
  var a = mk(1), ra = withLock_(function () { return route_(a, { items: [it('Valves'), it('Pipe Fittings')] }, 'Tests'); });
  assert_(ra.status === STATUS.SHARED && ra.share.join() === 'Valves,Pipe Fittings', 'All identified: ' + ra.status);
  var b = mk(2), rb = withLock_(function () { return route_(b, { items: [it('Valves'), it(UNIDENTIFIED)] }, 'Tests'); });
  assert_(rb.status === STATUS.PENDING, 'Unidentified: ' + rb.status);
  var e = mk(5), re = withLock_(function () { return route_(e, { items: [] }, 'Tests'); });
  assert_(re.status === STATUS.PENDING, 'No items: ' + re.status);
  SETTINGS_MEMO.AUTO_SHARE = 'FALSE';
  var c = mk(3), rc = withLock_(function () { return route_(c, { items: [it('Pumps')] }, 'Tests'); });
  assert_(rc.status === STATUS.NEW, 'Auto-share off: ' + rc.status);
  var d = mk(4);
  withLock_(function () { writeInquiry_(d, { 'Status': STATUS.NOT }); });
  var rd = withLock_(function () { return route_(d, { items: [it('Pumps')] }, 'Tests'); });
  assert_(rd.status === STATUS.NOT && findInquiry_(d['Inquiry ID'])['Status'] === STATUS.NOT, 'Re-analysis changed a manager decision');
  SETTINGS_MEMO = null;
  return 'shared, pending, new and kept as expected';
}

/** 9. Share: logs, status, email on and off. */
function testShare_(ctx) {
  var id = testIngest1_(ctx, 'TEST-share.pdf', 'share1', 'TEST share').id;
  var eng = activeEngineers_()[0];
  SETTINGS_MEMO = null; setting_('X');
  SETTINGS_MEMO.SEND_EMAILS = 'TRUE';
  var q0 = MailApp.getRemainingDailyQuota();
  var r = share_(id, [eng.email], 'TEST note', 'Tests', STATUS.NEW, false);
  assert_(r.ok, 'Share failed: ' + r.error);
  var q1 = MailApp.getRemainingDailyQuota();
  assert_(q1 === q0 - 1 || q0 === 0, 'Email quota did not go down (' + q0 + ' -> ' + q1 + ')');
  var o = findInquiry_(id);
  assert_(o['Status'] === STATUS.SHARED && o['Shared With'] === eng.name, 'Status / Shared With wrong');
  SETTINGS_MEMO.SEND_EMAILS = 'FALSE';
  var r2 = share_(id, [eng.email], '', 'Tests', STATUS.SHARED, false);
  assert_(r2.ok && MailApp.getRemainingDailyQuota() === q1, 'Email sent while SEND_EMAILS is FALSE');
  var logs = objects_(SH.SHARE).filter(function (s) { return s['Inquiry ID'] === id; });
  assert_(logs.length === 2 && logs[0]['Method'] === METHOD.MANUAL, 'Shared Log rows: ' + logs.length);
  var aud = objects_(SH.AUDIT).filter(function (a) { return a['Inquiry ID'] === id; });
  assert_(aud.some(function (a) { return /^Re-shared/.test(a['Action']); }), 'Re-share not logged');
  SETTINGS_MEMO = null;
  return 'email sent once (quota ' + q0 + ' -> ' + q1 + '), not sent when off';
}

/** 10. Not interested validation, logs and Reopen. */
function testNotInterested_(ctx) {
  var id = testIngest1_(ctx, 'TEST-ni.pdf', 'ni1').id;
  assert_(!notInterested_(id, '', '', 'Tests').ok, 'Accepted without a reason');
  assert_(!notInterested_(id, 'Other', 'abc', 'Tests').ok, 'Accepted Other with a short remark');
  assert_(notInterested_(id, 'Quantity too low', 'TEST', 'Tests').ok, 'Valid Not interested failed');
  var o = findInquiry_(id);
  assert_(o['Status'] === STATUS.NOT && /Quantity too low/.test(o['Not Interested Reason']), 'Status or reason wrong');
  assert_(objects_(SH.SHARE).some(function (s) { return s['Inquiry ID'] === id && s['Method'] === METHOD.NOT; }), 'Not in Shared Log');
  var r = reopen_(id, 'Tests');
  assert_(r.ok && findInquiry_(id)['Status'] !== STATUS.NOT, 'Reopen failed');
  return 'validation, logs and reopen OK';
}

/** 11. Every api function rejects a bad token; doPost rejects a wrong key with JSON. */
function testSecurity_() {
  if (OPEN_ACCESS) {
    var o = apiOpen();
    assert_(o.ok && o.token, 'apiOpen did not give a session');
    assert_(apiVersion(null) !== undefined, 'apiVersion refused without PIN');
    return 'Open access by choice: dashboard opens without a PIN (set OPEN_ACCESS = false to bring it back)';
  }
  var fns = { apiData: apiData, apiVersion: apiVersion, apiSync: apiSync, apiAnalyseNext: apiAnalyseNext, apiDocument: apiDocument,
    apiShare: apiShare, apiNotInterested: apiNotInterested, apiReopen: apiReopen, apiAudit: apiAudit, apiAuditAll: apiAuditAll,
    apiReanalyse: apiReanalyse, apiRestore: apiRestore, apiPostDemo: apiPostDemo, apiBotRunStart: apiBotRunStart, apiBotLink: apiBotLink,
    apiBotStart: apiBotStart, apiBotDownload: apiBotDownload, apiBotFinish: apiBotFinish, apiBotRunEnd: apiBotRunEnd,
    apiBotStatus: apiBotStatus, apiBotInstaller: apiBotInstaller };
  Object.keys(fns).forEach(function (k) {
    [null, 'bad-token'].forEach(function (tok) {
      var refused = false;
      try { fns[k](tok, 'x'); } catch (e) { refused = /Session expired/.test(e.message); }
      assert_(refused, k + ' did not reject token ' + tok);
    });
  });
  var out = JSON.parse(doPost({ postData: { type: 'application/json', contents: JSON.stringify({ key: 'wrong', action: 'ping' }) }, parameter: {} }).getContent());
  assert_(out.ok === false && out.error === 'Invalid ingest key', 'Wrong key not refused');
  var bad = JSON.parse(doPost({ postData: { type: 'application/json', contents: '{oops' }, parameter: {} }).getContent());
  assert_(bad.ok === false && bad.error === 'Bad request', 'Malformed JSON not refused');
  return Object.keys(fns).length + ' api functions checked';
}

/** 12. Snapshot has no Document Text, version check, size limit. */
function testSnapshot_(ctx) {
  var s = apiData(ctx.token);
  assert_(s.cols.indexOf('Document Text') < 0, 'Document Text sent to the browser');
  var again = apiData(ctx.token, s.version);
  assert_(again.unchanged === true, 'Version check did not return unchanged');
  var size = JSON.stringify(s).length, perRow = s.rows.length ? (size / s.rows.length) : 0;
  assert_(perRow * 500 < 300000 || size < 300000, 'Snapshot too large: ' + Math.round(perRow * 500 / 1024) + ' KB for 500');
  return Math.round(size / 1024) + ' KB for ' + s.rows.length + ' enquiries (about ' + Math.round(perRow * 500 / 1024) + ' KB per 500)';
}

/** 13. Text with <script> is escaped. */
function testEscaping_(ctx) {
  assert_(esc_('<script>alert(1)</script> & "x"') === '&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;', 'esc_ wrong');
  var page = [DASHBOARD_HTML_1, DASHBOARD_HTML_2, DASHBOARD_HTML_3].join('');
  assert_(page.indexOf('function h(s)') >= 0 && /&amp;/.test(page), 'Browser escape helper missing');
  assert_(safeCell_('=HYPERLINK("x")').charAt(0) === "'", 'Formula injection not blocked');
  return 'escaped in server, browser and sheet';
}

/** 14. Timings against the speed targets. */
function testPerformance_(ctx) {
  var t = function (fn) { var t0 = Date.now(); fn(); return Date.now() - t0; };
  bumpVersion_();
  var a = t(function () { apiData(ctx.token); });
  var s = t(function () { syncDrive_('Tests'); });
  var i = t(function () { testIngest1_(ctx, 'TEST-perf.pdf', 'perf1'); });
  SETTINGS_MEMO = null; setting_('X'); SETTINGS_MEMO.SEND_EMAILS = 'FALSE';
  var id = ctx.ids[ctx.ids.length - 1];
  var sh = t(function () { share_(id, [activeEngineers_()[0].email], '', 'Tests', '', false); });
  SETTINGS_MEMO = null;
  var msg = 'apiData ' + a + ' ms, sync ' + s + ' ms, ingest ' + i + ' ms, share ' + sh + ' ms';
  assert_(a < 2000 && s < 3000 && i < 3000 && sh < 4000, 'Over target: ' + msg);
  return msg;
}

/** 15. No stray backtick or ${ in the constants; installer CRLF, marker and payload. */
function testIntegrity_() {
  var consts = { DASHBOARD_HTML: [DASHBOARD_HTML_1, DASHBOARD_HTML_2, DASHBOARD_HTML_3].join(''), PORTAL_HTML: PORTAL_HTML, BOT_PY: BOT_PY, BOT_SETUP_CMD: BOT_SETUP_CMD };
  Object.keys(consts).forEach(function (k) {
    assert_(consts[k].indexOf('`') < 0, k + ' contains a backtick');
    assert_(consts[k].indexOf('$' + '{') < 0, k + ' contains $' + '{');
  });
  ['#err', '#logout', 'class="rfq"', 'data-id', 'data-name', 'dlb'].forEach(function (sel) {
    var id = sel.charAt(0) === '#' ? 'id="' + sel.slice(1) + '"' : sel;
    assert_(PORTAL_HTML.indexOf(id) >= 0, 'Portal page is missing ' + sel);
  });
  var cmd = buildInstaller_('https://script.google.com/macros/s/TEST/exec', 'TESTKEY');
  assert_(/\r\n/.test(cmd) && !/[^\r]\n/.test(cmd), 'Installer is not CRLF');
  var at = cmd.indexOf('::BOT_PAYLOAD::');
  assert_(at > 0, 'Payload marker missing');
  var b64 = cmd.slice(at + 15).replace(/\s+/g, '');
  var back = Utilities.newBlob(Utilities.base64Decode(b64)).getDataAsString('UTF-8');
  assert_(back === BOT_PY, 'Payload does not decode to BOT_PY');
  var code = pcBotApi_({ action: 'bot_code' });
  assert_(Utilities.newBlob(Utilities.base64Decode(code.base64)).getDataAsString('UTF-8') === BOT_PY, 'bot_code differs from BOT_PY');
  return 'constants clean, installer ' + Math.round(cmd.length / 1024) + ' KB CRLF, payload = BOT_PY';
}

/** Removes every TEST row, file and folder; restores the ID counter. */
function testCleanup_(ctx, savedNext) {
  try {
    withLock_(function () {
      var ids = {};
      (ctx.ids || []).forEach(function (i) { ids[i] = true; });
      inquiries_(false).forEach(function (r) { if (r['Customer'] === TEST_CUSTOMER) ids[r['Inquiry ID']] = true; });
      deleteRowsWhere_(SH.INQ, function (o) { return ids[o['Inquiry ID']] || o['Customer'] === TEST_CUSTOMER; });
      deleteRowsWhere_(SH.SHARE, function (o) { return ids[o['Inquiry ID']]; });
      deleteRowsWhere_(SH.AUDIT, function (o) { return ids[o['Inquiry ID']] || o['By'] === 'Tests' || /TEST-/.test(o['Details']); });
      deleteRowsWhere_(SH.CUST, function (o) { return o['Customer (Drive folder)'] === TEST_CUSTOMER; });
      var max = 0;
      inquiries_(false).forEach(function (r) { max = Math.max(max, Number(String(r['Inquiry ID']).slice(4)) || 0); });
      props_().setProperty('NEXT_ID', String(Math.max(savedNext, max + 1)));
      cache_().remove('INQ_ROWMAP');
    });
    if (ctx.folder) ctx.folder.setTrashed(true);
    if (ctx.token) cache_().remove('sess_' + ctx.token);
    refreshSummary_();
    bumpVersion_();
  } catch (e) { Logger.log('Test cleanup problem: ' + e); }
}

/** Deletes the rows of a sheet that match (contiguous blocks, bottom up). */
function deleteRowsWhere_(name, match) {
  var t = table_(name);
  var sh = t.sh, n = sh.getLastRow();
  if (n < 2) return;
  var vals = sh.getRange(2, 1, n - 1, t.head.length).getValues();
  var rows = [];
  vals.forEach(function (r, i) {
    var o = {};
    t.head.forEach(function (h, j) { o[h] = cellText_(r[j]); });
    if (match(o)) rows.push(i + 2);
  });
  for (var k = rows.length - 1; k >= 0;) {
    var end = rows[k], start = end;
    while (k > 0 && rows[k - 1] === start - 1) { k--; start--; }
    sh.deleteRows(start, end - start + 1);
    k--;
  }
}

/* =====================================================================
 * SECTION 11 HTML
 *   DASHBOARD_HTML (3 parts), PORTAL_HTML, BANNER_JPG_BASE64
 *   Plain text constants: no backtick and no dollar-brace inside them.
 * ===================================================================== */

var DASHBOARD_HTML_1 = String.raw`<!DOCTYPE html>
<html lang="en"><head><base target="_top"><meta charset="utf-8">
<style>
:root{--bg:#f2f4f9;--panel:#ffffff;--panel2:#f4f6fb;--line:#e1e6ef;--ink:#0f1f3d;--mute:#6a7891;--navy:#0b1f44;--navy2:#17356f;--gold:#c9a227;--gold2:#a07c14;--ok:#16935b;--warn:#c76b05;--bad:#c93434}
*{box-sizing:border-box;min-width:0}
html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:10pt/1.45 Arial,Helvetica,sans-serif}
::-webkit-scrollbar{width:8px;height:8px}::-webkit-scrollbar-thumb{background:#cbd3e1;border-radius:4px}
.app{display:flex;flex-direction:column;height:100vh}
.hdr{background:var(--navy);display:flex;align-items:center;gap:8px 22px;padding:10px 18px;border-bottom:3px solid var(--gold);flex-wrap:wrap;flex:none}
.hdr nav{display:flex;gap:4px;flex-wrap:wrap}
.hdr .tbx{margin-left:auto;display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}
.hdr .syncinfo{color:#a9b7d3;font-size:9pt;line-height:1.2;text-align:center;display:block;margin-bottom:3px}.hdr .rpw{display:inline-flex;flex-direction:column;align-items:stretch}
.hdr .logo{color:var(--gold);font-weight:700;font-size:12pt}.hdr .logo small{color:#fff;font-weight:700;font-size:10pt}
.hdr .btn.ghost{color:#fff;border-color:var(--gold);background:transparent}.hdr .btn.ghost:hover{background:rgba(201,162,39,.15)}
.hdr .btn.gold{background:var(--gold);color:#1b1404}.hdr .btn.gold:hover{background:#d8b23a}
.hdr .sky{width:120px;opacity:.55}.hdr .sky .oman{width:100%;height:auto;display:block}
.logo{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:var(--gold);white-space:nowrap}
.logo small{display:block;font-size:10pt;color:#a9b7d3}
nav a{display:flex;gap:8px;align-items:center;padding:8px 14px;border-radius:8px;color:#b9c5dc;text-decoration:none;cursor:pointer;white-space:nowrap}
nav a:hover{color:#fff}
nav a.on{background:rgba(201,162,39,.22);color:#fff;box-shadow:inset 0 -3px 0 var(--gold)}
nav a .n{font-size:10pt;background:rgba(255,255,255,.12);border-radius:10px;padding:0 8px;color:#fff}
nav a .n.w{background:var(--gold);color:#1b1404;font-weight:700}
.foot{margin-top:auto;font-size:10pt;color:#8193b6;padding:8px}
main{flex:1;overflow:auto;padding:16px 18px}
.top{display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-bottom:20px}
h1{font-family:Arial,Helvetica,sans-serif;font-weight:600;font-size:10pt;margin:0;line-height:1.15;color:var(--navy)}
.sub{color:var(--mute);font-size:10pt;margin-top:4px}
.btn{background:var(--navy);color:#fff;border:0;border-radius:8px;padding:9px 16px;font:600 10pt Arial,Helvetica,sans-serif;cursor:pointer;min-height:38px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.btn:hover{background:var(--navy2)}
.btn.ghost{background:transparent;color:var(--navy);border:1px solid var(--gold)}
.btn.dark{background:var(--panel);color:var(--ink);border:1px solid var(--line)}
.btn.red{background:transparent;color:var(--bad);border:1px solid #efc3c3}
.btn:disabled{opacity:.55;cursor:wait}
.kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px;margin-bottom:18px}
.kpi{background:linear-gradient(160deg,#fff 55%,#fbf6e6);border:1px solid var(--line);border-radius:14px;padding:16px 18px 14px 20px;position:relative;overflow:hidden;box-shadow:0 1px 2px rgba(11,31,68,.05)}
.kpi:before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--gold)}
.kpi .kh{display:flex;align-items:center;justify-content:center;gap:8px;min-width:0}
.kpi .l{color:var(--navy);font-size:clamp(9pt,0.95vw,12pt);font-weight:700;text-transform:uppercase;letter-spacing:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:34px;min-width:0}
.kpi .v{font-size:24pt;font-weight:700;color:var(--navy);line-height:1.15;margin-top:8px;text-align:center}
.kpi .d{font-size:10pt;color:var(--mute);font-weight:700;text-align:center}
.kpi .ki{flex:none;width:34px;height:34px;border-radius:50%;background:var(--navy);display:flex;align-items:center;justify-content:center}.kpi .ki svg{width:20px;height:20px;fill:none;stroke:var(--gold);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.kpi.g .ki{background:#16935b}.kpi.g .ki svg{stroke:#fff}.kpi.w .ki{background:var(--warn)}.kpi.w .ki svg{stroke:#fff}
.kpi.w .v{color:var(--warn)}.kpi.w:before{background:var(--warn)}.kpi.g .v{color:var(--ok)}.kpi.g:before{background:var(--ok)}
.grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:18px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px}
.card h2{font-size:10pt;margin:0 0 10px;padding-bottom:10px;border-bottom:2px solid var(--gold);font-weight:600;display:flex;justify-content:space-between;align-items:center;color:var(--navy)}
.card h2 span{font-size:10pt;color:var(--mute);font-weight:400}
.bar{display:grid;grid-template-columns:minmax(130px,230px) minmax(0,1fr) 40px;align-items:center;gap:12px;margin:6px 0;padding:8px 6px;font-size:10pt;border-bottom:1px dashed var(--line)}.bar:last-of-type{border-bottom:0}
.bar.wav{grid-template-columns:36px minmax(110px,200px) minmax(0,1fr) 40px}
.bar .nn{font-weight:700;color:var(--navy)}
.av{width:36px;height:36px;border-radius:50%;background:var(--navy);color:var(--gold);font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid var(--gold)}
.bar .cnt{justify-self:end;background:var(--navy);color:#fff;border-radius:12px;padding:2px 10px;font-weight:700}
.bar .nm small{display:block;color:var(--mute);font-size:10pt}.bar .nm small .tag{margin:2px 0 0}
.track{height:20px;background:#eef1f6;border-radius:10px;overflow:hidden;display:flex;box-shadow:inset 0 1px 2px rgba(11,31,68,.08)}
.fill i{font-style:normal;color:#fff;font-weight:700;font-size:9pt;display:flex;align-items:center;justify-content:center;height:100%}
.fill{height:100%;background:linear-gradient(90deg,var(--navy),#2f56a8)}
.fill.w{background:#eea444}.fill.g{background:#2fae72}

.legend{display:flex;gap:14px;font-size:10pt;color:var(--mute);margin-top:6px}
.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
table{width:100%;border-collapse:collapse;font-size:10pt}
th{text-align:left;color:var(--mute);font-weight:500;padding:8px;border-bottom:1px solid var(--line);font-size:10pt;text-transform:uppercase;letter-spacing:.04em}
td{padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}
tr.r{cursor:pointer}tr.r:hover{background:rgba(201,162,39,.06)}tr.sel{background:rgba(201,162,39,.12)}
.tag{display:inline-block;padding:2px 10px;border-radius:12px;font-size:10pt;white-space:nowrap;margin:1px 4px 1px 0}
.s-Shared{background:#e6f5ed;color:var(--ok)}.s-Pending{background:#fcefdd;color:var(--warn)}
.s-Ready{background:#faf3dc;color:var(--gold2)}.s-Not{background:#eef1f6;color:var(--mute)}.s-New{background:#e8eefb;color:var(--navy2)}
.g-tag{background:#eef2fa;color:var(--navy2);border:1px solid var(--line)}.g-bad{background:#fbe9e9;color:var(--bad)}
.hi{background:#fbe9e9;color:var(--bad)}
.filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.chip{border:1px solid var(--line);background:var(--panel2);color:var(--mute);border-radius:20px;padding:6px 12px;font:10pt Arial,Helvetica,sans-serif;cursor:pointer}
.chip.on{border-color:var(--gold);color:var(--navy);background:#fbf5e2;font-weight:600}
input,select,textarea{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:9px 10px;font:10pt Arial,Helvetica,sans-serif;width:100%}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--gold)}
.li{padding:11px 12px;border:1px solid transparent;border-bottom:1px solid var(--line);cursor:pointer;border-radius:8px;display:flex;gap:10px;align-items:flex-start}
.li:hover{background:rgba(201,162,39,.05)}.li.sel{border-color:var(--gold);background:#fbf6e6}
.li .t{font-weight:600;color:var(--navy)}.li .s{font-size:10pt;color:var(--mute)}
.pv{padding:0 !important;overflow:hidden !important;display:flex;flex-direction:column}
.pv iframe{flex:1;border:0;background:#fff;width:100%}
.empty{display:flex;align-items:center;justify-content:center;height:100%;color:var(--mute);text-align:center;padding:30px}
.sec{font-size:10pt;text-transform:uppercase;letter-spacing:.05em;color:var(--mute);margin:16px 0 8px}
.flag{background:#fcefdd;border:1px solid #f3cf9c;color:var(--warn);border-radius:8px;padding:10px 12px;font-size:10pt;margin-top:10px}
.eng{display:flex;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:8px;margin-bottom:6px;cursor:pointer}
.eng input{width:auto;accent-color:#0b1f44}.eng small{color:var(--mute);display:block;font-size:10pt}
.audit div{font-size:10pt;padding:7px 0;border-bottom:1px dashed var(--line);color:var(--mute)}.audit b{color:var(--ink);font-weight:600}
.login{max-width:380px;margin:14vh auto;background:var(--panel);border:1px solid var(--line);border-top:4px solid var(--gold);border-radius:16px;padding:32px;text-align:center}
.login .logo{padding:0;margin-bottom:6px;font-size:10pt;color:var(--navy)}
.row{display:flex;gap:8px;flex-wrap:wrap}
.note{color:var(--mute);font-size:10pt;margin-top:16px}
.toast{position:fixed;bottom:20px;right:20px;background:var(--navy);border:1px solid var(--gold);color:#fff;padding:10px 16px;border-radius:10px;display:none}
.enq{display:grid;grid-template-columns:250px 360px minmax(0,1fr);gap:12px;height:calc(100vh - 100px);min-height:520px}
.enq .card{padding:12px;overflow:hidden;display:flex;flex-direction:column}
.cucol{overflow:auto !important}
.colh{font-size:10pt;text-transform:uppercase;letter-spacing:.06em;color:var(--mute);margin:2px 4px 10px}
.cu{display:flex;justify-content:space-between;align-items:center;padding:9px 10px;border-radius:8px;cursor:pointer;color:var(--ink);font-size:10pt}
.cu:hover{background:rgba(201,162,39,.06)}.cu.on{background:linear-gradient(90deg,rgba(201,162,39,.2),transparent);color:var(--navy);font-weight:600}
.pb{background:var(--gold);color:#1b1404;border-radius:10px;padding:0 7px;font-size:10pt;font-weight:700;margin-right:6px}
.tb{background:var(--panel2);color:var(--navy);border-radius:10px;padding:0 8px;font-size:10pt}
.lscroll{overflow:auto;flex:1}
.ic{width:34px;height:34px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:10pt;font-weight:700;flex:none;background:#fbe9e9;color:var(--bad);border:1px solid #f3cccc}
.ic.xls{background:#e6f5ed;color:var(--ok);border-color:#c4e7d3}.ic.big{width:42px;height:42px;font-size:10pt}
.ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.vh{padding:12px 14px;border-bottom:1px solid var(--line)}
.vt{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.btn.sm{min-height:30px;padding:4px 10px;font-size:10pt}
.btn.share{background:var(--navy);color:#fff}
.btn.nint{background:#fff;color:var(--bad);border:1px solid #efc3c3}
.aibar{background:#fbf7ea;border-left:3px solid var(--gold);border-radius:8px;padding:10px 12px;margin-top:10px;font-size:10pt}
.aibar b.h{color:var(--gold2);font-size:10pt;text-transform:uppercase;letter-spacing:.05em;margin-right:4px}
.aim{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-top:6px;font-size:10pt;color:var(--mute)}.aim b{color:var(--ink)}
#more{display:none;margin-top:10px;max-height:240px;overflow:auto}
#modal{position:fixed;inset:0;background:rgba(11,31,68,.5);display:none;align-items:center;justify-content:center;z-index:10;padding:16px}
.mbox{background:var(--panel);border:1px solid var(--line);border-top:4px solid var(--gold);border-radius:14px;padding:22px;width:min(520px,100%);max-height:90vh;overflow:auto}
.mbox h2{margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-weight:600;font-size:10pt;color:var(--navy)}
@media(max-width:1400px){main{padding:14px 14px}.enq{grid-template-columns:220px 300px minmax(0,1fr);gap:10px}.hdr .sky{display:none}}
@media(max-width:1200px){.kpis{gap:10px}.kpi{padding:14px 12px 12px 16px}.kpi .ki{width:26px;height:26px}.kpi .ki svg{width:15px;height:15px}.kpi .kh{gap:6px}.kpi .l{line-height:28px}}
@media(max-width:1000px){.enq{grid-template-columns:180px 240px minmax(0,1fr)}.hdr .syncinfo{display:none}}
@media(max-width:760px){.enq{grid-template-columns:1fr;height:auto}.enq .card{max-height:none}.pv{height:85vh}}

@media(max-width:900px){.grid2{grid-template-columns:1fr}.kpis{grid-template-columns:repeat(5,minmax(0,1fr))}}
h1,h2,.card h2,.mbox h2,.logo,.vtitle,.ltitle{font-family:Arial,Helvetica,sans-serif;font-size:12pt;font-weight:700}
.logo small{font-weight:400;font-size:10pt}
.card h2 span{font-weight:400}
.btn:disabled.step{opacity:.4;cursor:not-allowed}
.kpi.c,.bar.c,.lk{cursor:pointer}.kpi.c:hover{border-color:var(--gold);box-shadow:0 2px 10px rgba(11,31,68,.08)}.bar.c{border-radius:6px;padding:2px 4px;margin-left:-4px;margin-right:-4px}.bar.c:hover{background:rgba(201,162,39,.08)}.bar.c:hover .nm{color:var(--navy);text-decoration:underline}.fill[onclick]{cursor:pointer}.fill[onclick]:hover{filter:brightness(1.15)}.lk:hover{color:var(--navy);text-decoration:underline}
.crumb{display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:#fbf6e6;border:1px solid #ecdca6;border-radius:8px;padding:7px 10px;margin-bottom:10px}.crumb a{color:var(--navy);cursor:pointer;text-decoration:underline}.crumb span{color:var(--mute)}.crumb b{color:var(--navy)}.crumb .x{margin-left:auto;text-decoration:none;color:var(--bad)}
a.chip{text-decoration:none;color:var(--navy)}
.pnum{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:var(--navy);color:var(--gold);font-weight:700;margin-right:6px;font-size:10pt}
.ptitle{display:flex;align-items:center;font-weight:700;font-size:12pt;color:var(--navy);margin:0 2px 10px;padding-bottom:8px;border-bottom:2px solid var(--gold)}
.pv .ptitle{margin:12px 14px 0;padding-bottom:8px}
.top .tbx{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.syncinfo{font-size:10pt;color:var(--mute);text-align:right;line-height:1.3;margin-right:4px}
.bst{margin-left:auto;font-weight:700;white-space:nowrap}.bst.run{color:var(--warn)}.bst.ok{color:var(--ok)}.bst.bad{color:var(--bad)}
.blog{font-size:10pt;color:var(--mute);margin:2px 0 0 26px;line-height:1.5}.blog div:before{content:"\2022  ";color:var(--gold)}
.banner{position:relative;overflow:hidden;height:170px;border-radius:14px;margin-bottom:18px;background:linear-gradient(100deg,var(--navy) 35%,var(--navy2));border-bottom:3px solid var(--gold)}
.banner .bimg{position:absolute;right:0;top:0;height:100%;width:auto;max-width:72%;object-fit:cover;object-position:right center;mix-blend-mode:screen;-webkit-mask-image:linear-gradient(90deg,transparent,#000 18%);mask-image:linear-gradient(90deg,transparent,#000 18%)}
.banner .btxt{z-index:1}
.banner{height:96px}
.btxt{position:absolute;left:28px;top:50%;transform:translateY(-50%);color:#fff;line-height:1.5}.btxt .b1{color:var(--gold);font-weight:700;font-size:12pt}.btxt .b3{color:#fff;margin-top:4px}


.pie{display:flex;align-items:center;gap:22px;flex-wrap:wrap}.pie svg{width:190px;height:190px;flex:none}.pie .slice{cursor:pointer;transition:stroke-width .15s}.pie .slice:hover{stroke-width:40px}
.pv1{font:700 22pt Arial,Helvetica,sans-serif;fill:var(--navy)}.pv2{font:10pt Arial,Helvetica,sans-serif;fill:var(--mute)}
.plg{flex:1;min-width:200px}.pl{display:grid;grid-template-columns:14px minmax(0,1fr) 30px 44px;gap:10px;align-items:center;padding:7px 6px;border-bottom:1px dashed var(--line);cursor:pointer;border-radius:6px}.pl:last-child{border-bottom:0}.pl:hover{background:rgba(201,162,39,.08)}
.pl i{width:14px;height:14px;border-radius:4px}.pl .pn{font-weight:700;color:var(--navy)}.pl b{text-align:right;color:var(--navy)}.pl .pp{text-align:right;color:var(--mute);font-weight:700}
.navg{display:inline-flex;gap:6px;align-items:center;margin-left:2px;padding-left:8px;border-left:1px solid var(--line)}
.vh .row .btn{padding:6px 12px;min-height:32px}.vh .ic.big{width:36px;height:36px}.vh .vt{gap:10px;flex-wrap:nowrap}.vh .row{gap:6px}

/* ===== sample design (Nov 28) ===== */
:root{--bg:#eef1f6;--line:#e3e7ee;--navy:#0f2347;--navy2:#1d3a6e;--blue:#5b8fd6}
body{background:var(--bg)}
.app2{display:flex;height:100vh}
.side{width:200px;flex:none;background:linear-gradient(160deg,#13284f 0%,#0c1c3a 60%,#091530 100%);color:#fff;display:flex;flex-direction:column;position:relative;overflow:hidden}
.side:before{content:"";position:absolute;inset:0;background:linear-gradient(125deg,transparent 55%,rgba(255,255,255,.05) 55%,rgba(255,255,255,.05) 70%,transparent 70%),linear-gradient(60deg,transparent 62%,rgba(255,255,255,.04) 62%);pointer-events:none}
.brand{text-align:center;padding:22px 12px 18px;position:relative}
.brand .lg{width:52px;height:30px;display:block;margin:0 auto 8px}
.brand .bn{font-weight:700;font-size:10.5pt;letter-spacing:.03em}
.brand .bl{display:block;width:120px;height:2px;background:var(--gold);margin:12px auto}
.brand .bs{font-weight:700;font-size:10pt}
.snav{display:flex;flex-direction:column;gap:4px;padding:10px 10px 16px;border-bottom:1px solid rgba(255,255,255,.12);margin:0 6px;position:relative}
.snav a{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:8px;color:#e6ebf5;cursor:pointer;text-decoration:none;white-space:nowrap}
.snav a svg{width:18px;height:18px;flex:none;fill:none;stroke:#e6ebf5;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.snav a svg.fillic{fill:#c7d0e0;stroke:none}
.snav a.on{background:rgba(255,255,255,.13);font-weight:700;color:#fff}
.snav a.on svg.fillic{fill:var(--gold)}
.snav a:hover{background:rgba(255,255,255,.08)}
.snav a .n{margin-left:auto;min-width:20px;height:20px;border-radius:10px;background:rgba(255,255,255,.2);color:#fff;font-size:9pt;font-weight:700;display:inline-flex;align-items:center;justify-content:center;padding:0 6px}
.sart{margin-top:auto;opacity:.55;padding:0 0 0;position:relative}.sart svg{width:100%;height:auto;display:block}
.mainw{flex:1;display:flex;flex-direction:column;min-width:0}
.tb2{display:flex;align-items:center;gap:14px;padding:14px 26px 10px;flex:none;flex-wrap:wrap}
.tb2 .pt{font-size:20pt;font-weight:700;color:var(--navy);line-height:1.15}
.tb2 .ps{font-size:10pt;letter-spacing:.28em;text-transform:uppercase;color:#6a7891;margin-top:6px}
.tbr{margin-left:auto;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ls{color:#4a5874;font-size:9pt;display:inline-flex;align-items:center;gap:6px;margin-right:6px}
.tbr svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vertical-align:-3px}.tbr svg.fillic{fill:currentColor;stroke:none}
.ico{cursor:pointer;color:var(--navy);display:inline-flex}
.btn.tbtn{background:#fff;color:var(--navy);border:1px solid #cfd6e2;box-shadow:0 1px 2px rgba(15,35,71,.08);font-weight:700;gap:7px;display:inline-flex;align-items:center;min-height:34px;padding:6px 14px;border-radius:7px}
.btn.tbtn:hover{border-color:var(--navy)}
.btn.tbtn.rp{border-color:var(--gold)}
.bell{position:relative;color:var(--navy);cursor:pointer;display:inline-flex;margin:0 4px}.bell svg{width:20px;height:20px}
.bell i{position:absolute;top:-6px;right:-7px;background:var(--gold);color:#1b1404;font-style:normal;font-size:8pt;font-weight:700;border-radius:8px;padding:0 4px;line-height:14px}
.avt{width:34px;height:34px;border-radius:50%;background:var(--navy);color:#fff;font-weight:700;display:inline-flex;align-items:center;justify-content:center;font-size:9.5pt}
.chev{color:var(--navy);display:inline-flex}
.mainw main{padding:8px 26px 22px}
.psub{color:var(--mute);margin:-2px 0 12px}
.card{border-radius:10px;border:1px solid var(--line);box-shadow:0 1px 3px rgba(15,35,71,.05)}
.card h2{border-bottom:1px solid var(--line);font-weight:700;color:var(--navy)}
.ptitle{border-bottom:1px solid var(--line)}
/* banner */
.banner{height:136px;border-radius:10px;border-bottom:0;background:#0f2347;box-shadow:0 2px 6px rgba(15,35,71,.12)}
.banner .bimg{max-width:78%;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%);mask-image:linear-gradient(90deg,transparent,#000 8%)}
.banner .bsl{position:absolute;left:0;top:0;bottom:0;width:44%;background:linear-gradient(100deg,#0f2347 0%,#1a3463 100%);clip-path:polygon(0 0,100% 0,82% 100%,0 100%);z-index:0;opacity:.96}
.btxt{left:42px;line-height:1.3;z-index:1}
.btxt .b0{color:#dfe5f0;font-size:10pt;letter-spacing:.22em}
.btxt .b1{color:#fff;font-size:24pt;font-weight:400;letter-spacing:.01em;margin-top:2px}
.btxt .bln{display:block;width:46px;height:3px;background:var(--gold);margin:10px 0 8px}
.btxt .b3{color:#fff;margin-top:0}
/* tiles */
.kpis{gap:14px}
.kpi{background:#fff;border-radius:10px;padding:16px 18px 14px;box-shadow:0 1px 3px rgba(15,35,71,.06)}
.kpi:before{display:none}
.kpi .kh{justify-content:flex-start;gap:10px}
.kpi .ki{width:24px;height:24px;background:transparent!important;border-radius:0}
.kpi .ki svg{width:22px;height:22px;stroke:var(--navy)!important;stroke-width:1.6}
.kpi .l{font-size:10.5pt;font-weight:400;text-transform:none;color:var(--navy);line-height:24px}
.kpi .kb{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-top:10px}
.kpi .v,.kpi.w .v,.kpi.g .v{font-size:24pt;text-align:left;color:var(--navy);margin-top:0;line-height:1.1}
.kpi .d{text-align:left;font-weight:400;font-size:9pt;color:#6a7891;margin-top:4px;white-space:nowrap}
.kpi .spk{width:42%;max-width:90px;height:30px;flex:none;margin-bottom:4px}
.kpi.hi{background:linear-gradient(150deg,#1a3463,#0f2347);border-color:#0f2347}
.kpi.hi .l,.kpi.hi .v,.kpi.hi .d{color:#fff}.kpi.hi .ki svg{stroke:#fff!important}
.kpi.c:hover{border-color:var(--gold)}
/* pie table */
.pie svg{width:180px;height:180px}
.pl{grid-template-columns:12px minmax(0,1fr) 44px 52px;border-bottom:1px solid var(--line);padding:7px 6px}
.pl i{width:11px;height:11px;border-radius:2px}
.pl.ph{cursor:default;font-size:9pt;color:#4a5874;border-bottom:1px solid #cfd6e2}.pl.ph:hover{background:none}.pl.ph b,.pl.ph .pp{font-weight:400;color:#4a5874}
.pl .pn{color:var(--ink)}.pl b,.pl .pp{text-align:center;color:var(--ink);font-weight:400}
.pv1{font-size:24pt}.pv2{font-size:10pt;fill:var(--ink)}
/* enquiries height with the new top bar */
.enq{height:calc(100vh - 104px)}
.snav a.on{box-shadow:none}.pie{gap:16px}.pie svg{width:160px;height:160px}.pl .pn{font-size:9.5pt}.kpi .kb{align-items:center}.kpi .spk{margin-bottom:0}.sart{opacity:.4}
@media(max-width:1400px){.tb2{padding:12px 18px 8px}.mainw main{padding:6px 18px 18px}.tb2 .pt{font-size:17pt}}
@media(max-width:1250px){.side{width:64px}.brand .bn,.brand .bs,.brand .bl,.snav .tx,.sart{display:none}.brand .lg{width:40px}.snav{padding:10px 4px;margin:0}.snav a{justify-content:center;padding:10px 0;position:relative}.snav a .n{position:absolute;top:2px;right:4px;min-width:16px;height:16px;font-size:8pt;padding:0 4px}.ls{display:none}}
@media(max-width:760px){.enq{height:auto}}
/* ===== top navigation instead of side menu (Nov 28) ===== */
.tb2{background:#fff;border-bottom:1px solid var(--line);box-shadow:0 1px 4px rgba(15,35,71,.06);padding:10px 22px;gap:10px 22px;flex-wrap:nowrap}
.tb2 .ttl{display:flex;align-items:center;gap:12px;flex:none}
.tb2 .ttl .lg{width:44px;height:26px;flex:none}
.tb2 .pt{font-size:15pt;line-height:1.1}
.tb2 .ps{font-size:10.5pt;letter-spacing:.2em;margin:0 0 3px;color:var(--gold2);font-weight:700}
.tnav{display:flex;gap:4px;flex:none}
.tnav a{display:flex;align-items:center;gap:8px;padding:8px 13px;border-radius:8px;color:var(--navy);cursor:pointer;white-space:nowrap;font-weight:700}
.tnav a svg{width:17px;height:17px;flex:none;fill:none;stroke:var(--navy);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.tnav a svg.fillic{fill:var(--navy);stroke:none}
.tnav a:hover{background:#eef1f6}
.tnav a.on{background:var(--navy);color:#fff}.tnav a.on svg{stroke:#fff}.tnav a.on svg.fillic{fill:var(--gold);stroke:none}
.tnav a .n{min-width:20px;height:20px;border-radius:10px;background:#e3e8f1;color:var(--navy);font-size:9pt;display:inline-flex;align-items:center;justify-content:center;padding:0 6px}
.tnav a.on .n{background:var(--gold);color:#1b1404}
.tbr{flex-direction:column;align-items:flex-end;gap:4px;flex-wrap:nowrap}
.tbb{display:flex;align-items:center;gap:8px}
.ls{margin:0;font-size:8.5pt}
.btn.tbtn{min-height:32px;padding:5px 12px}
.mainw main{padding:16px 22px 20px}
.enq{height:calc(100vh - 106px)}
.tnav a.on{box-shadow:none}
.btn.tbtn{width:112px;min-height:28px;height:28px;padding:0 8px;font-size:9pt;justify-content:center;border-radius:6px;gap:6px;background:linear-gradient(#fff,#f6f8fb)}
.btn.tbtn svg{width:13px;height:13px}
.btn.tbtn.rp{border-color:var(--gold);color:var(--navy)}
.btn.tbtn .pc{background:var(--gold);color:#1b1404;border-radius:8px;min-width:18px;height:16px;line-height:16px;font-size:8pt;padding:0 5px;text-align:center}
.avt{width:30px;height:30px;font-size:8.5pt}
.pcbox{margin-top:16px;padding:12px;border:1px dashed var(--gold);border-radius:10px;background:#fbf7ea;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}.pcbox small{display:block;color:var(--mute);margin-top:2px}.pcbox>div:first-child{flex:1;min-width:240px}.pcbox .blog{flex-basis:100%;margin-left:0}a.btn{text-decoration:none;display:inline-flex;align-items:center}
.vh2{display:flex;align-items:center;gap:10px 12px;flex-wrap:wrap}.vh2 .vtitle{margin-right:auto;white-space:nowrap}.vbtns{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.tb2{flex-wrap:nowrap!important;position:relative;padding-top:16px;padding-bottom:12px}
.tbr{flex-direction:row;align-items:center;gap:8px;position:relative}
.tbr .ls{position:absolute;right:0;top:-15px;white-space:nowrap;font-size:8pt;display:inline-flex!important}
.tbr .ls svg{width:12px;height:12px}
.tnav{flex:0 1 auto}
@media(max-width:1300px){.tb2{gap:10px}.tb2 .ttl .lg{display:none}.tnav a{padding:7px 8px;gap:6px}.tnav a .tx{font-size:9pt}.btn.tbtn{width:96px}.chev{display:none}}
@media(max-width:1150px){.tb2 .pt{font-size:11.5pt}.tb2 .ps{font-size:9pt;letter-spacing:.12em}.btn.tbtn{width:auto;padding:0 7px}.btn.tbtn svg{display:none}.bell{display:none}}
@media(max-width:1500px){.tnav a{padding:8px 10px}.tnav a .tx{font-size:9.5pt}.tb2{gap:10px 14px}}
@media(max-width:1380px){.tnav a svg{display:none}.tb2 .pt{font-size:13pt}.chev{display:none}}

/* ===== one-file build additions ===== */
.prog{position:fixed;left:0;right:0;top:0;height:3px;z-index:50;pointer-events:none;display:none;overflow:hidden}
.prog i{position:absolute;top:0;bottom:0;width:30%;background:var(--gold);animation:pg 1.1s linear infinite}
@keyframes pg{from{left:-30%}to{left:100%}}
.toasts{position:fixed;right:20px;bottom:20px;display:flex;flex-direction:column;gap:8px;z-index:60;max-width:420px}
.tst{background:#1f9d63;color:#fff;padding:10px 14px;border-radius:8px;box-shadow:0 4px 14px rgba(15,35,71,.2);display:flex;gap:10px;align-items:flex-start}
.tst.err{background:#c43c3c}.tst.warn{background:#d9822b}.tst a{color:#fff;margin-left:auto;cursor:pointer;font-weight:700;text-decoration:none}
.aipill{position:fixed;left:20px;bottom:20px;background:var(--navy);color:#fff;border:1px solid var(--gold);border-radius:20px;padding:6px 14px;font-size:9pt;z-index:40;display:none}
`;
var DASHBOARD_HTML_2 = String.raw`.notice{background:#fcefdd;border:1px solid #f3cf9c;color:#8a4a07;border-radius:8px;padding:8px 12px;margin-bottom:12px}
.loginbg{position:fixed;inset:0;background:var(--navy);overflow:hidden}
.loginbg img{position:absolute;right:0;bottom:0;width:100%;height:100%;object-fit:cover;opacity:.18}
.loginbg .login{position:relative;margin-top:16vh}
.login .lg{width:64px;height:36px;display:block;margin:0 auto 10px}
.s-Review{background:#fcefdd;color:#d9822b}.s-New{background:#e3e9f5;color:#0f2347}.s-Shared{background:#e6f5ed;color:#1f9d63}.s-Not{background:#fbe9e9;color:#c43c3c}
.tag.urg{background:#c43c3c;color:#fff}.tag.ovd{background:#fbe9e9;color:#c43c3c;border:1px solid #efc3c3}
.fill.r{background:#c43c3c}.fill.w{background:#d9822b}.fill.g{background:#1f9d63}
.cu.miss{color:#9aa3b5;font-style:italic}
.btn.reo{background:#fff;color:var(--navy);border:1px solid var(--gold)}
.docx{flex:1;overflow:auto;padding:12px 14px}.docx table td{padding:6px 8px}.docx pre{white-space:pre-wrap;font:10pt Arial,Helvetica,sans-serif}
.lscroll:focus{outline:2px solid var(--gold);outline-offset:-2px}
.bcard{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px}
.bcard input{width:auto;accent-color:#0f2347}.bcard small{display:block;color:var(--mute)}.bcard.off{opacity:.6}
.bbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
.bbar .sp{flex:1}
.btn.hl{background:var(--gold);color:#1b1404;border-color:var(--gold)}
.hint{color:var(--mute);font-size:9pt}
.ok{color:#1f9d63;font-weight:700}.bad{color:#c43c3c;font-weight:700}
.flt{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;align-items:center}.flt select,.flt input{width:auto;min-width:130px}
.tblw{overflow:auto;max-height:calc(100vh - 230px)}.tblw th{position:sticky;top:0;background:#fff;z-index:1}
td.num,th.num{text-align:right}
.pager{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:10px}
.mbox.wide{width:min(760px,100%)}
.mbox .err{color:var(--bad);font-size:9pt;min-height:14px;margin-top:4px}
.warnbox{background:#fcefdd;border:1px solid #f3cf9c;color:#8a4a07;border-radius:8px;padding:8px 10px;margin:8px 0}
.emptyc{display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px;color:var(--mute)}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
@media(max-width:900px){.enq{grid-template-columns:1fr;height:auto}.enq .card{max-height:none}.pv{height:85vh}.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.tb2{flex-wrap:wrap!important}}

/* ===== dark theme (toggle in the top bar) ===== */
.thm{display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:var(--navy);font-weight:700;font-size:9pt;padding:4px 8px;border:1px solid #cfd6e2;border-radius:6px;height:28px;user-select:none}
.thm svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2}
.thm:hover{border-color:var(--gold)}
html[data-theme="dark"]{color-scheme:dark;--bg:#0a1324;--panel:#121f3a;--panel2:#182a4c;--line:#24375b;--ink:#e4e9f3;--mute:#98a6c0;--gold:#d4af37;--gold2:#e0bf55}
html[data-theme="dark"] body{background:var(--bg);color:var(--ink)}
html[data-theme="dark"] .tb2{background:#0f1b33;border-bottom-color:#24375b;box-shadow:0 1px 6px rgba(0,0,0,.4)}
html[data-theme="dark"] .kpi,html[data-theme="dark"] .card,html[data-theme="dark"] .mbox,html[data-theme="dark"] .login{background:var(--panel);border-color:var(--line)}
html[data-theme="dark"] .kpi{box-shadow:0 1px 3px rgba(0,0,0,.35)}
html[data-theme="dark"] .kpi.hi{background:linear-gradient(160deg,#1d3a6e,#0b1f44);border-color:var(--gold)}
html[data-theme="dark"] h1,html[data-theme="dark"] .kpi .l,html[data-theme="dark"] .kpi .v,html[data-theme="dark"] .card h2,html[data-theme="dark"] .bar .nn,
html[data-theme="dark"] .li .t,html[data-theme="dark"] .login .logo,html[data-theme="dark"] .mbox h2,html[data-theme="dark"] a.chip,html[data-theme="dark"] .ptitle,
html[data-theme="dark"] .tb2 .pt,html[data-theme="dark"] .ico,html[data-theme="dark"] .bell,html[data-theme="dark"] .chev,html[data-theme="dark"] .tnav a,
html[data-theme="dark"] .thm,html[data-theme="dark"] .btn.ghost,html[data-theme="dark"] .tb{color:var(--ink)}
html[data-theme="dark"] .kpi .d{color:var(--mute)}
html[data-theme="dark"] .tnav a:hover{background:rgba(255,255,255,.06)}
html[data-theme="dark"] .tnav a.on{background:#1d3a6e;color:#fff;box-shadow:inset 0 -2px 0 var(--gold)}
html[data-theme="dark"] .tnav a .n{background:#24375b;color:var(--ink)}
html[data-theme="dark"] .btn.tbtn,html[data-theme="dark"] .btn.reo,html[data-theme="dark"] .thm{background:#182a4c;color:var(--ink);border-color:#2e4570;box-shadow:none}
html[data-theme="dark"] .btn.tbtn.rp,html[data-theme="dark"] .btn.reo{border-color:var(--gold)}
html[data-theme="dark"] .btn.tbtn:hover,html[data-theme="dark"] .thm:hover{border-color:var(--gold)}
html[data-theme="dark"] .btn.share,html[data-theme="dark"] .btn:not(.tbtn):not(.dark):not(.nint):not(.reo):not(.ghost):not(.hl){background:#1d3a6e}
html[data-theme="dark"] .btn.nint{background:#2a1620;color:#f08a8a;border-color:#6b2a35}
html[data-theme="dark"] .avt{background:#1d3a6e;border:1px solid var(--gold)}
html[data-theme="dark"] .chip.on,html[data-theme="dark"] .crumb{background:#2a2614;border-color:#6b5a1e;color:var(--ink)}
html[data-theme="dark"] .s-New{background:#1d3a6e;color:#cfe0ff}
html[data-theme="dark"] .s-Shared{background:#123826;color:#6fd3a0}
html[data-theme="dark"] .s-Review,html[data-theme="dark"] .s-Ready{background:#3a2a12;color:#f0b25c}
html[data-theme="dark"] .s-Not,html[data-theme="dark"] .hi,html[data-theme="dark"] .tag.ovd{background:#3a1820;color:#f08a8a;border-color:#6b2a35}
html[data-theme="dark"] .notice,html[data-theme="dark"] .warnbox,html[data-theme="dark"] .flag{background:#3a2a12;border-color:#6b4a1a;color:#f0c27a}
html[data-theme="dark"] .aibar,html[data-theme="dark"] .pcbox{background:#1c2236}
html[data-theme="dark"] .tblw th,html[data-theme="dark"] th{background:var(--panel2);color:var(--mute)}
html[data-theme="dark"] td{border-color:var(--line)}
html[data-theme="dark"] .pv iframe{background:#fff}
html[data-theme="dark"] .cu.miss{color:#7b88a3}
html[data-theme="dark"] .kpi .ki svg{stroke:#d4af37!important}
html[data-theme="dark"] circle.slice[stroke="#0f2347"]{stroke:#7d9fd6}
html[data-theme="dark"] .pl i[style*="#0f2347"]{background:#7d9fd6!important}
html[data-theme="dark"] .pie circle[fill="#fff"]{fill:var(--panel)}
html[data-theme="dark"] .pie circle[stroke="#e3e7ef"]{stroke:#24375b}
html[data-theme="dark"] .pv1{fill:var(--ink)}html[data-theme="dark"] .pv2{fill:var(--mute)}
html[data-theme="dark"] .pl.ph,html[data-theme="dark"] .pl.ph b,html[data-theme="dark"] .pl.ph .pp{color:var(--mute);border-color:var(--line)}
html[data-theme="dark"] .fill{background:linear-gradient(90deg,#2f56a8,#5b8fd6)}
html[data-theme="dark"] .bar .cnt{background:#1d3a6e}
html[data-theme="dark"] .li.sel{background:#2a2614;border-color:var(--gold)}
html[data-theme="dark"] .cu.on{background:linear-gradient(90deg,rgba(212,175,55,.22),transparent);color:#fff}
html[data-theme="dark"] .tb{background:#24375b;color:var(--ink)}
html[data-theme="dark"] .bcard input,html[data-theme="dark"] input[type=checkbox]{accent-color:#d4af37}
html[data-theme="dark"] ::-webkit-scrollbar{width:10px;height:10px}html[data-theme="dark"] ::-webkit-scrollbar-thumb{background:#2e4570;border-radius:6px}html[data-theme="dark"] ::-webkit-scrollbar-track{background:transparent}
</style></head><body>
<div class="prog" id="prog"><i></i></div>
<div id="root"></div><div id="modal" role="dialog" aria-modal="true"></div><div class="toasts" id="toasts"></div><div class="aipill" id="aipill"></div>
<script>
/* Enquiry Control Centre - browser code (plain JavaScript, no template literals). App {{APP_VERSION}} */
var PENDING="Pending review", NEWS="New", SHARED="Shared", NOTI="Not interested", AUTO="Auto (AI)", NIMETHOD="Not interested";
var TOKEN=null, DATA=null, SEL=null, PAGE="dash", FILT="New", Q="", CUST="", DRILL=null, DK=[], BUSY=0, DOCS={}, LOG_PAGE=0, AUD=null;
var OMAN_IMG="data:image/jpeg;base64,{{BANNER}}";
var root=document.getElementById("root");
var USER_NAME="Globin"; // name shown in the dashboard greeting
var THEME="light";try{THEME=localStorage.getItem("ecc_theme")||"light";}catch(e){}
function applyTheme(){document.documentElement.setAttribute("data-theme",THEME);}
function themeBtn(){var d=THEME==="dark";return (d?IC.sun:IC.moon)+'<span class="tx">'+(d?"Light":"Dark")+'</span>';}
function toggleTheme(){THEME=THEME==="dark"?"light":"dark";try{localStorage.setItem("ecc_theme",THEME);}catch(e){}applyTheme();var b=document.getElementById("thm");if(b){b.innerHTML=themeBtn();b.title=THEME==="dark"?"Switch to light theme":"Switch to dark theme";}}
applyTheme();
try{TOKEN=sessionStorage.getItem("ecc_token");}catch(e){}

/* ---------- helpers ---------- */
function h(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
function js(s){return h(String(s).replace(/\\/g,"\\\\").replace(/'/g,"\\'"));}
function prog(d){BUSY=Math.max(0,BUSY+d);document.getElementById("prog").style.display=BUSY?"block":"none";}
function run(fn){var a=Array.prototype.slice.call(arguments,1);prog(1);
  return new Promise(function(res,rej){var r=google.script.run.withSuccessHandler(function(x){prog(-1);res(x);}).withFailureHandler(function(e){prog(-1);
    var m=e&&e.message?e.message:String(e||"Unknown error");if(/Session expired/i.test(m)){expired();rej(new Error("Session expired"));return;}rej(new Error(m));});r[fn].apply(r,a);});}
function quiet(fn){var a=Array.prototype.slice.call(arguments,1);return new Promise(function(res,rej){var r=google.script.run.withSuccessHandler(res).withFailureHandler(function(e){var m=e&&e.message?e.message:String(e);if(/Session expired/i.test(m))expired();rej(new Error(m));});r[fn].apply(r,a);});}
function human(e){var m=e&&e.message?e.message:String(e||"");if(!m||m==="undefined")m="Something went wrong, please try again";m=m.replace(/^Exception:\s*/,"");return m;}
function fail(e){if(e&&/Session expired/.test(e.message))return;toast(human(e),"err");}
function toast(t,kind){var box=document.getElementById("toasts"),el=document.createElement("div");el.className="tst"+(kind?" "+kind:"");el.setAttribute("role","status");
  el.innerHTML="<span>"+h(t)+"</span><a aria-label=\"Close\">&#10005;</a>";el.querySelector("a").onclick=function(){el.remove();};box.appendChild(el);
  if(kind!=="err")setTimeout(function(){el.remove();},4000);}
function greet(){var hr=Number(new Date().toLocaleString("en-GB",{hour:"2-digit",hour12:false,timeZone:"Asia/Muscat"}));return hr<12?"Good morning":(hr<17?"Good afternoon":"Good evening");}
function today(){return new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Muscat"});}
function isOpen(r){return r["Status"]===NEWS||r["Status"]===PENDING;}
function byId(id){return DATA.inquiries.filter(function(x){return x["Inquiry ID"]===id;})[0];}
function plural(n,a,b){return n+" "+(n===1?a:b);}
function save(){try{sessionStorage.setItem("ecc_page",PAGE);}catch(e){}}
function expired(){TOKEN=null;try{sessionStorage.removeItem("ecc_token");}catch(e){}closeM();boot("Session expired, please sign in again");}
function boot(msg){run("apiOpen").then(function(r){if(r&&r.ok){TOKEN=r.token;try{sessionStorage.setItem("ecc_token",TOKEN);}catch(e){}start();}else loginView(msg);}).catch(function(){loginView(msg);});}

/* ---------- login ---------- */
function loginView(msg){
  root.innerHTML='<div class="loginbg"><img alt="" src="'+h(OMAN_IMG)+'" onerror="this.remove()"><div class="login">'+LOGO_SVG+'<div style="font-weight:700;color:var(--navy);font-size:12pt">Enquiry Control Centre</div><div class="sub" style="margin-bottom:22px">Muscat &amp; Company</div>'+
  '<label for="pin" class="sub" style="display:block;text-align:left;margin-bottom:4px">Manager PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" style="text-align:center;letter-spacing:6px;padding:12px">'+
  '<button class="btn" id="go" style="width:100%;margin-top:12px">Sign in</button><div id="err" style="color:var(--bad);margin-top:10px">'+h(msg||"")+'</div>'+
  '<div class="note">Demo system &middot; all customers, engineers and documents are fictional</div></div></div>';
  var go=function(){var b=document.getElementById("go"),p=document.getElementById("pin").value.trim();
    if(!/^\d{6}$/.test(p)){document.getElementById("err").textContent="Enter the 6-digit PIN";return;}
    b.disabled=true;b.textContent="Signing in...";
    run("apiLogin",p).then(function(r){
      if(!r.ok){document.getElementById("err").textContent=r.error;b.disabled=false;b.textContent="Sign in";return;}
      TOKEN=r.token;try{sessionStorage.setItem("ecc_token",TOKEN);}catch(e){}start();}).catch(function(e){b.disabled=false;b.textContent="Sign in";document.getElementById("err").textContent=human(e);});};
  document.getElementById("go").onclick=go;
  document.getElementById("pin").onkeydown=function(e){if(e.key==="Enter")go();};
  document.getElementById("pin").focus();
}

/* ---------- data ---------- */
function expand(d){
  d.inquiries=d.rows.map(function(r){var o={};d.cols.forEach(function(c,i){o[c]=r[i];});return o;});
  d.allShares=d.shares.map(function(r){var o={};d.shareCols.forEach(function(c,i){o[c]=r[i];});return o;});
  d.shares=d.allShares.filter(function(s){return s["Method"]!==NIMETHOD;});
  d.missing={};(d.missingFiles||[]).forEach(function(id){d.missing[id]=true;});
  delete d.rows;return d;}
function setData(d){if(!d||d.unchanged)return false;DATA=expand(d);return true;}
function start(){
  run("apiData",TOKEN).then(function(d){setData(d);render();background();}).catch(function(e){if(!/Session expired/.test(e.message))root.innerHTML='<div class="login"><b>Could not load the dashboard</b><div class="sub">'+h(human(e))+'</div><button class="btn" onclick="start()" style="margin-top:12px">Try again</button></div>';});
  clearInterval(window.VTIMER);window.VTIMER=setInterval(checkVersion,60000);
}
function refresh(){return quiet("apiData",TOKEN,DATA?DATA.version:null).then(function(d){if(setData(d))render();}).catch(function(){});}
function checkVersion(){if(!TOKEN||!DATA)return;quiet("apiVersion",TOKEN).then(function(v){if(v.version!==DATA.version)refresh();else if(v.lastSync!==DATA.lastSync){DATA.lastSync=v.lastSync;var l=document.getElementById("lsync");if(l)l.textContent=v.lastSync;}}).catch(function(){});}
function background(){quiet("apiSync",TOKEN).then(function(r){if(setData(r.data))render();analyseLoop();}).catch(function(){analyseLoop();});}
var AIRUN=false;
function analyseLoop(){
  if(AIRUN||!DATA)return;var total=DATA.inquiries.filter(function(r){return r["Analysis State"]==="Queued"||r["Analysis State"]==="Analysing";}).length;
  if(!total)return;AIRUN=true;var done=0,pill=document.getElementById("aipill");
  var step=function(){pill.style.display="block";pill.textContent="AI reading "+Math.min(done+1,total)+" of "+total+"...";
    quiet("apiAnalyseNext",TOKEN).then(function(r){
      if(r.busy){pill.textContent="AI is reading in the background ("+r.left+" left)...";refresh();if(r.left>0)setTimeout(step,10000);else{AIRUN=false;pill.style.display="none";}return;}
      if(r.id){done++;total=Math.max(total,done+r.left);refresh();}
      if(r.id&&r.left>0)step();else{AIRUN=false;pill.style.display="none";refresh();if(done)toast("AI read "+plural(done,"enquiry","enquiries"));}
    }).catch(function(e){AIRUN=false;pill.style.display="none";fail(e);});};
  step();
}

/* ---------- drill-down ---------- */
function dk(t,v,label){DK.push({t:t,v:v,label:label});return DK.length-1;}
function dd(i,sel){var d=DK[i];if(!d)return;DRILL=d;CUST="";FILT="All";Q="";SEL=sel||null;PAGE="inbox";save();render();}
function groupOf(r){return r["Status"]===PENDING?"Not identified":(r["Primary Group"]||"Not identified");}
function autoIds(){var s={};DATA.shares.forEach(function(x){if(x["Method"]===AUTO)s[x["Inquiry ID"]]=1;});return s;}
function drillOk(r){var d=DRILL;if(!d)return true;var id=r["Inquiry ID"],st=r["Status"];
  if(d.t==="all")return true;
  if(d.t==="auto")return !!autoIds()[id];
  if(d.t==="status")return st===d.v;
  if(d.t==="eng")return DATA.shares.some(function(s){return s["Inquiry ID"]===id&&s["Email"]===d.v;});
  if(d.t==="reason")return st===NOTI&&reasonOf(r)===d.v;
  if(d.t==="cust")return r["Customer"]===d.v;
  if(d.t==="group")return groupOf(r)===d.v;
  if(d.t==="custst")return r["Customer"]===d.v.c&&st===d.v.s;
  return true;}
function reasonOf(r){return String(r["Not Interested Reason"]||"No reason given").split(" | ")[0];}

/* ---------- top bar ---------- */
var IC={
  sync:'<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/></svg>',
  play:'<svg viewBox="0 0 24 24" class="fillic"><path d="M7 4l13 8-13 8z"/></svg>',
  bell:'<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  chev:'<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  dash:'<svg viewBox="0 0 24 24" class="fillic"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>',
  inbox:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  shares:'<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/></svg>',
  audit:'<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  total:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  auto:'<svg viewBox="0 0 24 24"><path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4"/></svg>',
  pend:'<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h2"/><circle cx="16" cy="17" r="3"/><path d="M15 17l.8.8 1.5-1.5"/></svg>',
  shared:'<svg viewBox="0 0 24 24"><path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/></svg>',
  time:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  pc:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/></svg>',
  dl:'<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
  moon:'<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  sun:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
};
var LOGO_SVG='<svg class="lg" viewBox="0 0 64 36" aria-hidden="true"><path d="M4 34L24 4l6 9" fill="none" stroke="#c9a227" stroke-width="3.2" stroke-linejoin="round"/><path d="M14 34L32 8l18 26" fill="none" stroke="#c9a227" stroke-width="3.2" stroke-linejoin="round"/><path d="M34 13l6-9 20 30" fill="none" stroke="#c9a227" stroke-width="3.2" stroke-linejoin="round"/><path d="M24 34l8-12 8 12" fill="none" stroke="#c9a227" stroke-width="2.4"/></svg>';
function pendN(){return DATA.inquiries.filter(function(r){return r["Status"]===PENDING;}).length;}
function hdrBtns(){var pe=pendN();
  return '<span class="ls">Last Sync: <span id="lsync">'+h(DATA.lastSync||"not yet")+'</span> <a class="ico" title="Sync now" aria-label="Sync now" onclick="doSync(document.getElementById(\'syncb\'))">'+IC.sync+'</a></span><span class="tbb">'+
    '<button class="btn tbtn" onclick="openBots()">'+IC.play+'Run Bots</button>'+
    '<button class="btn tbtn" id="syncb" onclick="doSync(this)">'+IC.sync+'Sync Drive</button>'+
    '<button class="btn tbtn rp" onclick="reviewPending()">'+IC.bell+'Pending <span class="pc">'+pe+'</span></button>'+
    '<a class="thm" id="thm" role="button" tabindex="0" onclick="toggleTheme()" onkeydown="if(event.key===\'Enter\')toggleTheme()">'+themeBtn()+'</a>'+
    '<a class="bell" title="Pending review" aria-label="Pending review" onclick="reviewPending()">'+IC.bell+(pe?'<i>'+pe+'</i>':'')+'</a>'+
    '<span class="avt" title="Manager">MG</span><span class="chev">'+IC.chev+'</span></span>';}
function shell(inner){
  var toDo=DATA.inquiries.filter(isOpen).length;
  var nav=[["dash","Dashboard",""],["inbox","Enquiries",toDo],["shares","Shared Log",DATA.shares.length],["audit","Audit Log",""]];
  var note=DATA.ai==="nokey"?"AI key not set, using keyword rules. Enquiry Centre &gt; Set Gemini API key":(DATA.ai==="invalid"?"Gemini key invalid, using keyword rules. Enquiry Centre &gt; Set Gemini API key":"");
  return '<div class="app2"><div class="mainw"><header class="tb2"><div class="ttl">'+LOGO_SVG+'<div><div class="ps">MUSCAT &amp; COMPANY</div><div class="pt">Enquiry Control Centre</div></div></div><nav class="tnav" aria-label="Pages">'+
    nav.map(function(n){return '<a class="'+(PAGE===n[0]?"on":"")+'" title="'+n[1]+'" onclick="go(\''+n[0]+'\')">'+IC[n[0]]+'<span class="tx">'+n[1]+'</span>'+(n[2]!==""&&n[2]>0?'<span class="n">'+n[2]+'</span>':'')+'</a>';}).join("")+
    '</nav><div class="tbr">'+hdrBtns()+'</div></header><main>'+(note?'<div class="notice">'+note+'</div>':'')+inner+'</main></div></div>';}
function go(p,id){DRILL=null;if(p==="inbox"){FILT=id?"All":"New";if(id){SEL=id;CUST="";}}PAGE=p;save();render();}
function render(){if(!DATA)return;if(PAGE==="dash")dash();else if(PAGE==="shares")sharesPage();else if(PAGE==="audit")auditPage();else{PAGE="inbox";inbox();}}
function reviewPending(){DRILL={t:"status",v:PENDING,label:"Pending review"};CUST="";FILT="All";Q="";SEL=null;PAGE="inbox";save();render();}
function doSync(b){if(!b||b.disabled)return;b.disabled=true;var old=b.innerHTML;b.innerHTML=IC.sync+"Syncing...";
  run("apiSync",TOKEN).then(function(r){setData(r.data);render();
    if(r.sync.busy){toast("Sync already running");return;}
    var n=r.sync.added.length;toast(n?("Sync done: "+plural(n,"new enquiry","new enquiries")):"Drive checked: nothing new");analyseLoop();
  }).catch(function(e){fail(e);b.disabled=false;b.innerHTML=old;});}

/* ---------- dashboard ---------- */
function spark(rows,dark){
  var days=[],t=new Date();for(var i=13;i>=0;i--){days.push(new Date(t.getTime()-i*864e5).toLocaleDateString("en-CA",{timeZone:"Asia/Muscat"}));}
  var v=days.map(function(d){return rows.filter(function(r){return String(r["Received"]).slice(0,10)<=d;}).length;});
  var mx=Math.max.apply(null,v)||1,w=90,ht=30,pts=v.map(function(x,i){return [i/(v.length-1)*w,ht-2-(x/mx)*(ht-6)];});
  var line=pts.map(function(p,i){return (i?"L":"M")+p[0].toFixed(1)+" "+p[1].toFixed(1);}).join(" ");var c=dark?"#9fc0f0":"#4f86d9";
  return '<svg class="spk" viewBox="0 0 90 30" preserveAspectRatio="none" aria-hidden="true"><path d="'+line+' L90 30 L0 30Z" fill="'+c+'" opacity=".15"/><path d="'+line+'" fill="none" stroke="'+c+'" stroke-width="1.6"/></svg>';}
function pct(list){var tot=list.reduce(function(a,x){return a+x.n;},0);if(!tot)return list.map(function(){return 0;});
  var raw=list.map(function(x){return x.n/tot*100;}),fl=raw.map(Math.floor),left=100-fl.reduce(function(a,b){return a+b;},0);
  raw.map(function(x,i){return [x-fl[i],i];}).sort(function(a,b){return b[0]-a[0];}).slice(0,left).forEach(function(p){fl[p[1]]++;});return fl;}
function pie(sl,centre,cl,head){
  var tot=sl.reduce(function(a,x){return a+x.n;},0),R=62,C=2*Math.PI*R,off=0,P=pct(sl);
  var arcs=tot?sl.filter(function(x){return x.n>0;}).map(function(x){var len=x.n/tot*C;
    var a='<circle class="slice" r="'+R+'" cx="90" cy="90" fill="none" stroke="'+x.color+'" stroke-width="34" stroke-dasharray="'+len+' '+(C-len)+'" stroke-dashoffset="'+(-off)+'" transform="rotate(-90 90 90)" onclick="dd('+x.k+')"><title>'+h(x.name)+': '+x.n+'</title></circle>';off+=len;return a;}).join("")
    :'<circle r="'+R+'" cx="90" cy="90" fill="none" stroke="#e3e7ef" stroke-width="34"/>';
  var leg=sl.map(function(x,i){return '<div class="pl c" onclick="dd('+x.k+')"><i style="background:'+x.color+'"></i><span class="pn">'+h(x.name)+'</span><b>'+x.n+'</b><span class="pp">'+P[i]+'%</span></div>';}).join("");
  leg='<div class="pl ph"><i></i><span>'+h(head)+'</span><b>Count</b><span class="pp">Share</span></div>'+leg;
  return '<div class="pie"><svg viewBox="0 0 180 180" role="img" aria-label="'+h(head)+' chart">'+arcs+'<circle r="44" cx="90" cy="90" fill="#fff"/><text x="90" y="88" text-anchor="middle" class="pv1">'+(tot?centre:"0")+'</text><text x="90" y="108" text-anchor="middle" class="pv2">'+(tot?cl:"No enquiries yet")+'</text></svg><div class="plg">'+leg+'</div></div>';}
function bars(rows,max){
  return rows.map(function(x){
    var parts=x.parts.map(function(p){var w=p[0]/max*100;return p[0]>0?'<div class="fill '+p[1]+'"'+(p[2]!=null?' title="'+p[0]+'" onclick="event.stopPropagation();dd('+p[2]+')"':'')+' style="width:'+w+'%">'+(w>=6?'<i>'+p[0]+'</i>':'')+'</div>':'';}).join("");
    var ini=x.av?'<span class="av">'+h(x.av)+'</span>':'';
    return '<div class="bar'+(x.av?' wav':'')+(x.k!=null?' c" onclick="dd('+x.k+')" title="Open these enquiries':'')+'">'+ini+'<span class="nm"><span class="nn">'+h(x.name)+'</span>'+(x.small?'<small>'+x.small+'</small>':'')+'</span><div class="track">'+parts+'</div><b class="cnt">'+x.total+'</b></div>';
  }).join("")||'<div class="sub">No data yet</div>';}
function custList(){var c=(DATA.customers||[]).map(function(x){return x.name;});DATA.inquiries.forEach(function(r){if(r["Customer"]&&c.indexOf(r["Customer"])<0)c.push(r["Customer"]);});return c;}
function dash(){
  DK=[];var inq=DATA.inquiries,n=inq.length,cnt=function(s){return inq.filter(function(r){return r["Status"]===s;}).length;};
  var K={all:dk("all","","All enquiries"),auto:dk("auto","","Auto-shared by AI"),pend:dk("status",PENDING,"Pending review"),shared:dk("status",SHARED,"Shared"),nw:dk("status",NEWS,"New"),ni:dk("status",NOTI,"Not interested")};
  var sh=cnt(SHARED),pe=cnt(PENDING),A=autoIds(),autoRows=inq.filter(function(r){return A[r["Inquiry ID"]];}),autoN=autoRows.length;
  var hrs=(n*DATA.minutesPerFile/60).toFixed(1),custs=custList();
  var cmax=1,crows=custs.map(function(c){var rs=inq.filter(function(r){return r["Customer"]===c;});cmax=Math.max(cmax,rs.length);
    var k=function(s){return rs.filter(function(r){return r["Status"]===s;}).length;};
    return {name:c,total:rs.length,small:k(SHARED)+" shared &middot; "+k(PENDING)+" pending review",k:dk("cust",c,c),
      parts:[[k(SHARED),"g",dk("custst",{c:c,s:SHARED},c+" > Shared")],[k(PENDING),"w",dk("custst",{c:c,s:PENDING},c+" > Pending review")],[k(NEWS),"",dk("custst",{c:c,s:NEWS},c+" > New")],[k(NOTI),"r",dk("custst",{c:c,s:NOTI},c+" > Not interested")]]};});
  var pairs={};DATA.shares.forEach(function(s){pairs[s["Email"]+"|"+s["Inquiry ID"]]=1;});
  var emax=1,erows=DATA.engineers.map(function(e){var k=Object.keys(pairs).filter(function(p){return p.split("|")[0]===e.email;}).length;emax=Math.max(emax,k);
    return {name:e.name,av:e.initials,small:'<span class="tag g-tag">'+h(e.group)+'</span>',total:k,k:dk("eng",e.email,"Shared with "+e.name),parts:[[k,""]]};});
  var pend=inq.filter(function(r){return r["Status"]===PENDING;});
  var ptab=pend.length?'<table><tr><th>RFQ</th><th>Customer</th><th>Due</th><th>Reason</th></tr>'+pend.map(function(r){
    return '<tr class="r" onclick="dd('+K.pend+',\''+js(r["Inquiry ID"])+'\')"><td><b>'+h(r["RFQ No"]||r["File Name"])+'</b></td><td>'+h(r["Customer"])+'</td><td style="white-space:nowrap">'+h(r["Due Date"])+'</td><td><span class="tag s-Review">'+(Number(r["Unidentified Items"])>0?h(r["Unidentified Items"])+' item(s) outside the 4 groups':h(r["AI Summary"]||"Needs a look"))+'</span></td></tr>';}).join("")+'</table>':'<div class="sub">Nothing pending. Every enquiry has been routed.</div>';
  var ni=inq.filter(function(r){return r["Status"]===NOTI;}),rs=[];ni.forEach(function(r){var k=reasonOf(r);if(rs.indexOf(k)<0)rs.push(k);});
  var nmax=1,nrows=rs.map(function(k){var c=ni.filter(function(r){return reasonOf(r)===k;}).length;nmax=Math.max(nmax,c);return {name:k,total:c,k:dk("reason",k,"Not interested > "+k),parts:[[c,"r"]]};});
  var rec=DATA.shares.slice(0,6).map(function(s){return '<tr class="r" title="Open this enquiry" onclick="go(\'inbox\',\''+js(s["Inquiry ID"])+'\')"><td>'+h(s["RFQ No"])+'</td><td>'+h(s["Customer"])+'</td><td>'+h(s["Engineer"])+'</td><td><span class="tag g-tag">'+h(s["Product Group"])+'</span></td><td class="sub">'+h(String(s["Shared At"]).slice(0,16))+'</td></tr>';}).join("");
  var GC={"Valves":"#0f2347","Pumps":"#4f86d9","Pipes":"#c5cbd6","Pipe Fittings":"#8a93a6","Not identified":"#c9a227"},CC=["#0f2347","#4f86d9","#c5cbd6","#c9a227","#8a93a6","#2f5596","#d9b85c"];
  var gsl=["Valves","Pumps","Pipes","Pipe Fittings","Not identified"].map(function(g){return {name:g,n:inq.filter(function(r){return groupOf(r)===g;}).length,color:GC[g],k:dk("group",g,"Product group > "+g)};});
  var csl=custs.map(function(c,i){return {name:c,n:inq.filter(function(r){return r["Customer"]===c;}).length,color:CC[i%CC.length],k:dk("cust",c,c)};});
  var kt=function(cls,key,ic,label,val,sub,rows){return '<div class="kpi c'+cls+'" role="button" tabindex="0" onclick="dd('+key+')" onkeydown="if(event.key===\'Enter\')dd('+key+')"><div class="kh"><span class="ki">'+IC[ic]+'</span><div class="l">'+label+'</div></div><div class="kb"><div class="v">'+val+'</div>'+spark(rows,cls===" hi")+'</div><div class="d">'+sub+'</div></div>';};
`;
var DASHBOARD_HTML_3 = String.raw`  var empty=n?'':'<div class="card emptyc"><b>No enquiries yet</b><span>Run the bots to download the RFQs from the customer portals.</span><button class="btn" onclick="openBots()">Run Bots</button></div>';
  var day=new Date().toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Muscat"}).replace(",","");
  root.innerHTML=shell('<div class="banner"><img class="bimg" alt="Oman landmarks" src="'+h(DATA.bannerUrl||OMAN_IMG)+'" onerror="this.remove()"><div class="bsl"></div>'+
    '<div class="btxt"><div class="b0">'+greet().toUpperCase()+',</div><div class="b1">'+h(USER_NAME)+'</div><i class="bln"></i><div class="b3">'+h(day)+'</div></div></div>'+
    '<div class="kpis">'+kt("",K.all,"total","Total Enquiries",n,"Downloaded by the bot",inq)+
    kt("",K.auto,"auto","Auto-Shared by AI",autoN,(n?Math.round(autoN/n*100):0)+"% of total",autoRows)+
    kt("",K.pend,"pend","Pending Review",pe,"Not in the 4 groups",pend)+
    kt("",K.shared,"shared","Shared Enquiries",sh,plural(DATA.shares.length,"share","shares")+" in total",inq.filter(function(r){return r["Status"]===SHARED;}))+
    kt("",K.all,"time","Time Saved",hrs+" h","No manual downloading",inq)+'</div>'+empty+
    '<div class="grid2"><div class="card"><h2>Enquiry Mix by Product Group</h2>'+pie(gsl,n,"Enquiries","Product Group")+'</div>'+
    '<div class="card"><h2>Enquiries Received by Customer</h2>'+pie(csl,n,"Enquiries","Customer")+'</div></div>'+
    '<div class="grid2"><div class="card"><h2>Enquiries by Customer <span class="lk" onclick="dd('+K.all+')">'+n+' total</span></h2>'+bars(crows,cmax)+
    '<div class="legend"><span class="lk" onclick="dd('+K.shared+')"><i style="background:#1f9d63"></i>Shared</span><span class="lk" onclick="dd('+K.pend+')"><i style="background:#d9822b"></i>Pending review</span><span class="lk" onclick="dd('+K.nw+')"><i style="background:var(--navy)"></i>New</span><span class="lk" onclick="dd('+K.ni+')"><i style="background:#c43c3c"></i>Not interested</span></div></div>'+
    '<div class="card"><h2>Enquiries Shared per Sales Engineer <span class="lk" onclick="go(\'shares\')">'+plural(DATA.shares.length,"share","shares")+'</span></h2>'+bars(erows,emax)+'</div></div>'+
    '<div class="grid2"><div class="card"><h2>Pending Review <span class="lk" onclick="dd('+K.pend+')">'+pend.length+'</span></h2>'+ptab+'</div>'+
    '<div class="card"><h2>Not Interested, by Reason <span class="lk" onclick="dd('+K.ni+')">'+plural(ni.length,"enquiry","enquiries")+'</span></h2>'+bars(nrows,nmax)+'</div></div>'+
    '<div class="card"><h2>Recently Shared <a class="chip" onclick="go(\'shares\')">View all</a></h2>'+(rec?'<table><tr><th>RFQ</th><th>Customer</th><th>Engineer</th><th>Group</th><th>When</th></tr>'+rec+'</table>':'<div class="sub">Nothing shared yet</div>')+'</div>'+
    '<div class="note">Tip: click any number, tile, bar or row to open the matching enquiries. Sample data for demonstration only. All customers, engineers and enquiries are fictional.</div>');
}

/* ---------- enquiries page ---------- */
function stLabel(s){return s===PENDING?"Review":s;}
function stClass(s){return s===PENDING?"s-Review":(s===NOTI?"s-Not":"s-"+s);}
function overdue(r){return isOpen(r)&&r["Due Date"]&&r["Due Date"]<today();}
function baseRows(){return DATA.inquiries.filter(function(r){return (!CUST||r["Customer"]===CUST)&&drillOk(r);});}
function matchQ(r){if(!Q)return true;var q=Q.toLowerCase();return [r["RFQ No"],r["Subject"],r["Items"],r["Customer"],r["Shared With"],r["File Name"],r["Inquiry ID"],r["Product Groups"]].join(" ").toLowerCase().indexOf(q)>=0;}
function filtRows(){
  var rows=baseRows().filter(function(r){if(FILT==="New"&&!isOpen(r))return false;if(FILT==="Shared"&&r["Status"]!==SHARED)return false;if(FILT==="Not interested"&&r["Status"]!==NOTI)return false;return matchQ(r);});
  rows.sort(function(a,b){if(FILT==="New"){var ua=a["Priority"]==="High"?1:0,ub=b["Priority"]==="High"?1:0;if(ua!==ub)return ub-ua;}return a["Received"]<b["Received"]?1:(a["Received"]>b["Received"]?-1:(a["Inquiry ID"]<b["Inquiry ID"]?1:-1));});
  return rows;}
function inbox(){
  root.innerHTML=shell('<div class="enq"><div class="card cucol" id="ccol"></div><div class="card lcol" id="lcol"></div><div class="card pv" id="vcol"></div></div>');
  renderCust();renderList(true);renderDetail();}
function renderCust(){
  var inq=DATA.inquiries,miss={};(DATA.customers||[]).forEach(function(c){if(c.missing)miss[c.name]=1;});
  var cl=function(name,label){var rs=inq.filter(function(r){return !name||r["Customer"]===name;}),p=rs.filter(isOpen).length;
    return '<div class="cu'+(CUST===name&&!DRILL?" on":"")+(miss[name]?" miss":"")+'" role="button" tabindex="0" onclick="pickCust(\''+js(name)+'\')"><span class="ell">'+h(label)+(miss[name]?" (folder missing)":"")+'</span><span style="flex:none">'+(p?'<span class="pb">'+p+'</span>':'')+'<span class="tb">'+rs.length+'</span></span></div>';};
  document.getElementById("ccol").innerHTML='<div class="ptitle"><span class="pnum">1</span>Customers</div>'+cl("","All customers")+custList().map(function(c){return cl(c,c);}).join("");}
function pickCust(n){DRILL=null;CUST=n;FILT="New";SEL=null;renderCust();renderList(true);renderDetail();}
function renderList(full){
  var base=baseRows(),rows=filtRows();window.ROWS=rows;
  if(!SEL||!rows.some(function(r){return r["Inquiry ID"]===SEL;}))SEL=rows.length?rows[0]["Inquiry ID"]:null;
  var cnt=function(f){return base.filter(function(r){return f==="All"||(f==="New"?isOpen(r):(f==="Shared"?r["Status"]===SHARED:r["Status"]===NOTI));}).length;};
  var chips=[["New","New"],["All","All"],["Shared","Shared"],["Not interested","Not interested"]].filter(function(x){return x[0]==="All"||cnt(x[0])>0;});
  var items=rows.map(function(r){var id=r["Inquiry ID"],pdf=r["File Type"]==="PDF";
    return '<div class="li'+(SEL===id?" sel":"")+'" data-id="'+h(id)+'" onclick="pick(\''+js(id)+'\')"><div class="ic '+(pdf?"pdf":"xls")+'">'+(pdf?"PDF":"XLS")+'</div><div style="flex:1;min-width:0">'+
      '<div style="display:flex;justify-content:space-between;gap:6px"><span class="t ell">'+h(r["RFQ No"]||r["File Name"])+'</span><span style="flex:none">'+(r["Priority"]==="High"&&isOpen(r)?'<span class="tag urg">Urgent</span>':'')+(overdue(r)?'<span class="tag ovd">Overdue</span>':'')+'<span class="tag '+stClass(r["Status"])+'">'+h(stLabel(r["Status"]))+'</span></span></div>'+
      '<div class="s ell">'+h(r["Subject"]||r["File Name"])+'</div><div class="s ell">'+h(String(r["Received"]).slice(0,16))+' &middot; '+h(r["Analysis State"]==="Done"||r["Analysis State"]==="Failed"?(r["Product Groups"]||"-"):"AI reading...")+'</div></div></div>';}).join("")||
    '<div class="empty"><div>No enquiries here<br><a class="lk" onclick="clearF()">Clear filters</a></div></div>';
  var head='<div class="ptitle"><span class="pnum">2</span>Enquiry list</div>'+(DRILL?'<div class="crumb"><a onclick="go(\'dash\')">Dashboard</a><span>&rsaquo;</span><b>'+h(DRILL.label)+'</b><a class="x" title="Clear this filter" onclick="clearF()">&#10005; Clear</a></div>':'')+
    '<div class="colh" style="display:flex;justify-content:space-between;gap:8px"><span class="ltitle ell" style="color:var(--ink);text-transform:none;letter-spacing:0">'+h(CUST||"All customers")+'</span><span style="flex:none">'+plural(rows.length,"ENQUIRY","ENQUIRIES")+'</span></div>'+
    '<div class="filters">'+chips.map(function(x){return '<button class="chip'+(FILT===x[0]?" on":"")+'" onclick="FILT=\''+x[0]+'\';SEL=null;renderList(false);renderDetail()">'+x[1]+' <b>'+cnt(x[0])+'</b></button>';}).join("")+'</div>';
  var l=document.getElementById("lcol");
  if(full||!document.getElementById("fq")){
    l.innerHTML='<div id="lhead">'+head+'</div><input id="fq" aria-label="Search" placeholder="Search enquiry, item, engineer..." value="'+h(Q)+'" style="margin-bottom:8px"><div class="lscroll" id="lsc" tabindex="0">'+items+'</div>';
    var tmr=null;document.getElementById("fq").oninput=function(){var v=this.value;clearTimeout(tmr);tmr=setTimeout(function(){Q=v;var before=SEL;renderList(false);if(SEL!==before)renderDetail();else syncNav();},150);};
    document.getElementById("lsc").onkeydown=function(e){if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();step(e.key==="ArrowDown"?1:-1);}else if(e.key==="Enter"&&SEL)renderDetail();};
  }else{document.getElementById("lhead").innerHTML=head;document.getElementById("lsc").innerHTML=items;}
  var se=document.querySelector("#lsc .li.sel");if(se&&se.scrollIntoView)se.scrollIntoView({block:"nearest"});}
function clearF(){DRILL=null;FILT="New";Q="";SEL=null;renderCust();renderList(true);renderDetail();}
function pick(id){SEL=id;document.querySelectorAll("#lsc .li").forEach(function(x){x.classList.toggle("sel",x.getAttribute("data-id")===id);});renderDetail();}
function step(d){var rows=window.ROWS||[],i=rows.map(function(r){return r["Inquiry ID"];}).indexOf(SEL)+d;if(i>=0&&i<rows.length){pick(rows[i]["Inquiry ID"]);var se=document.querySelector("#lsc .li.sel");if(se&&se.scrollIntoView)se.scrollIntoView({block:"nearest"});}}
function syncNav(){var rows=window.ROWS||[],i=rows.map(function(r){return r["Inquiry ID"];}).indexOf(SEL),p=document.getElementById("pos");if(p)p.textContent=(i+1)+" of "+rows.length;
  var a=document.getElementById("bprev"),b=document.getElementById("bnext");if(a)a.disabled=i<=0;if(b)b.disabled=i>=rows.length-1;}
function renderDetail(){
  var v=document.getElementById("vcol");if(!v)return;var r=SEL?byId(SEL):null;
  if(!r){v.innerHTML='<div class="ptitle"><span class="pnum">3</span>Enquiry details</div><div class="empty">Nothing selected. Pick an enquiry from the list.</div>';return;}
  var rows=window.ROWS||[],idx=rows.indexOf(r),pdf=r["File Type"]==="PDF",ni=r["Status"]===NOTI;
  var hd='<div class="ptitle"><span class="pnum">3</span>Enquiry details</div><div class="vh vh2"><div class="ic big '+(pdf?"pdf":"xls")+'">'+(pdf?"PDF":"XLS")+'</div><div class="vtitle ell">'+h(r["RFQ No"]||r["File Name"])+'</div>'+
    '<span class="vbtns"><button class="btn share" onclick="openShare()">&#10148; Share with engineer</button>'+
    (ni?'<button class="btn reo" onclick="doReopen()">&#8634; Reopen</button>':'<button class="btn nint" onclick="openNI()">&#10005; Not interested</button>')+
    '<span class="navg"><button class="btn dark step" id="bprev" onclick="step(-1)"'+(idx<=0?' disabled':'')+'>&lsaquo; Previous</button><button class="btn dark step" id="bnext" onclick="step(1)"'+(idx<0||idx>=rows.length-1?' disabled':'')+'>Next &rsaquo;</button><span class="sub" id="pos" style="margin:0 4px;white-space:nowrap">'+(idx+1)+' of '+rows.length+'</span></span></span></div>';
  var body;
  if(DATA.missing[r["Inquiry ID"]])body='<div class="empty"><div><b>File missing in Drive</b><br><span class="sub">It was deleted from the customer folder.</span><br><button class="btn" style="margin-top:10px" onclick="restore(this)">Restore from portal</button></div></div>';
  else if(pdf||r["File Type"]!=="Excel")body='<iframe title="RFQ document" src="https://drive.google.com/file/d/'+h(r["Drive File ID"])+'/preview"></iframe>';
  else body='<div class="docx" id="docx">Loading the Excel sheet...</div>';
  v.innerHTML=hd+body;
  if(!pdf&&r["File Type"]==="Excel"&&!DATA.missing[r["Inquiry ID"]])showExcel(r);}
function showExcel(r){
  var id=r["Inquiry ID"],paint=function(d){var el=document.getElementById("docx");if(!el||SEL!==id)return;
    if(d.rows&&d.rows.length&&d.rows.join("").replace(/[ ,|]/g,"")){var w=Math.max.apply(null,d.rows.map(function(x){return x.length;}));
      el.innerHTML='<table>'+d.rows.map(function(x){var c="";for(var i=0;i<w;i++)c+='<td>'+h(x[i]||"")+'</td>';return '<tr>'+c+'</tr>';}).join("")+'</table>';}
    else el.innerHTML='<p><a target="_blank" href="'+h("https://drive.google.com/file/d/"+r["Drive File ID"]+"/view")+'">Open in Google Drive</a></p><pre>'+h(d.text||"The text of this file is not available yet.")+'</pre>';};
  if(DOCS[id]){paint(DOCS[id]);return;}
  quiet("apiDocument",TOKEN,id).then(function(d){if(d.rows&&d.rows.length>1)DOCS[id]=d;paint(d);}).catch(function(e){var el=document.getElementById("docx");if(el)el.innerHTML='<p><a target="_blank" href="'+h("https://drive.google.com/file/d/"+r["Drive File ID"]+"/view")+'">Open in Google Drive</a></p><p class="sub">'+h(human(e))+'</p>';});}
function restore(b){b.disabled=true;b.textContent="Restoring...";run("apiRestore",TOKEN,SEL).then(function(r){if(!r.ok){toast(r.error,"err");b.disabled=false;b.textContent="Restore from portal";return;}delete DATA.missing[SEL];toast("File restored from the portal");refresh();}).catch(function(e){fail(e);b.disabled=false;b.textContent="Restore from portal";});}

/* ---------- modals ---------- */
function modal(html,cls){var m=document.getElementById("modal");m.innerHTML='<div class="mbox'+(cls?" "+cls:"")+'">'+html+'</div>';m.style.display="flex";m.onclick=function(e){if(e.target===m)closeM();};
  var f=m.querySelector("input:not([disabled]),select,textarea,button");if(f)f.focus();}
function closeM(){var m=document.getElementById("modal");m.style.display="none";m.innerHTML="";}
document.addEventListener("keydown",function(e){var m=document.getElementById("modal");if(m.style.display!=="flex")return;
  if(e.key==="Escape"){if(!BOT.running)closeM();return;}
  if(e.key==="Tab"){var f=Array.prototype.slice.call(m.querySelectorAll("a[href],a[onclick],button:not([disabled]),input:not([disabled]),select,textarea"));if(!f.length)return;
    var first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
function afterAction(id){var rows=window.ROWS||[],i=rows.map(function(r){return r["Inquiry ID"];}).indexOf(id),next=rows[i+1]||rows[i-1];
  SEL=next?next["Inquiry ID"]:null;renderCust();renderList(false);renderDetail();refreshHeader();}
function refreshHeader(){var hd=document.querySelector(".tb2");if(!hd)return;var tmp=document.createElement("div");tmp.innerHTML=shell("");var nw=tmp.querySelector(".tb2");if(nw)hd.parentNode.replaceChild(nw,hd);}

function openShare(){
  var r=byId(SEL);if(!r)return;var groups=String(r["Product Groups"]).split(", ");
  var engs=DATA.engineers.filter(function(e){return e.active;}).map(function(e){var on=groups.indexOf(e.group)>=0;
    return '<label class="eng"><input type="checkbox" class="engchk" value="'+h(e.email)+'"'+(on?" checked":"")+'><span><b>'+h(e.name)+'</b><small>'+h(e.group)+' &middot; '+h(e.email)+'</small></span>'+(on?'<span class="tag s-New" style="margin-left:auto">AI suggested</span>':'')+'</label>';}).join("");
  modal('<h2>Share with engineer</h2><div class="sub" style="margin-bottom:10px"><b>'+h(r["RFQ No"])+'</b> &middot; '+h(r["Subject"])+'</div>'+
    (r["Status"]===NOTI?'<div class="warnbox">This enquiry is marked Not interested. Share anyway?</div>':'')+
    (r["Status"]===PENDING&&Number(r["Unidentified Items"])>0?'<div class="flag" style="margin-bottom:10px">The AI could not place '+h(r["Unidentified Items"])+' item(s) in a product group. Please choose the engineer.</div>':'')+engs+
    '<textarea id="note" rows="2" maxlength="500" placeholder="Note for the engineer (optional, max 500 characters)" style="margin-top:8px"></textarea><div class="err" id="serr"></div>'+
    '<div class="row" style="margin-top:10px;justify-content:flex-end"><button class="btn dark" onclick="closeM()">Cancel</button><button class="btn share" id="sb" onclick="doShare()">'+(r["Status"]===NOTI?"Share anyway":"Share")+'</button></div>');
  var upd=function(){document.getElementById("sb").disabled=!document.querySelectorAll(".engchk:checked").length;};
  document.querySelectorAll(".engchk").forEach(function(c){c.onchange=upd;});upd();}
function doShare(){
  var r=byId(SEL);if(!r)return;var id=SEL,em=Array.prototype.slice.call(document.querySelectorAll(".engchk:checked")).map(function(c){return c.value;});
  if(!em.length){document.getElementById("serr").textContent="Tick at least one engineer";return;}
  var note=document.getElementById("note").value,seen=r["Status"],confirmed=seen===NOTI,old={s:r["Status"],w:r["Shared With"]};
  var names=DATA.engineers.filter(function(e){return em.indexOf(e.email)>=0;}).map(function(e){return e.name;});
  closeM();r["Status"]=SHARED;r["Shared With"]=names.join(", ");afterAction(id);
  run("apiShare",TOKEN,id,em,note,seen,confirmed).then(function(res){
    if(!res.ok){r["Status"]=old.s;r["Shared With"]=old.w;toast(res.error,"err");refresh();return;}
    toast("Shared with "+res.names.join(", ")+(res.emailed?" (email sent)":""));(res.warnings||[]).forEach(function(w){toast(w,"warn");});refresh();
  }).catch(function(e){r["Status"]=old.s;r["Shared With"]=old.w;render();fail(e);});}
function openNI(){
  var r=byId(SEL);if(!r)return;
  modal('<h2>Not interested</h2><div class="sub" style="margin-bottom:10px"><b>'+h(r["RFQ No"])+'</b> &middot; '+h(r["Subject"])+'</div>'+
    '<label class="sub" for="rs">Reason</label><select id="rs"><option value="">Choose a reason</option>'+DATA.reasons.map(function(x){return '<option>'+h(x)+'</option>';}).join("")+'</select>'+
    '<label class="sub" for="rm" style="display:block;margin-top:8px">Remark <span id="rmq">(optional)</span></label><textarea id="rm" rows="2" maxlength="500"></textarea><div class="err" id="nerr"></div>'+
    '<div class="row" style="margin-top:10px;justify-content:flex-end"><button class="btn dark" onclick="closeM()">Cancel</button><button class="btn" style="background:#c43c3c" id="nb" onclick="doNI()">Confirm</button></div>');
  document.getElementById("rs").onchange=function(){document.getElementById("rmq").textContent=this.value==="Other"?"(required, at least 5 characters)":"(optional)";};}
function doNI(){
  var r=byId(SEL);if(!r)return;var id=SEL,v=document.getElementById("rs").value,o=document.getElementById("rm").value.trim(),err=document.getElementById("nerr");
  if(!v){err.textContent="Choose a reason";return;}if(v==="Other"&&o.length<5){err.textContent="Please write a remark of at least 5 characters";return;}
  var old=r["Status"];closeM();r["Status"]=NOTI;r["Not Interested Reason"]=v+(o?" | "+o:"");afterAction(id);
  run("apiNotInterested",TOKEN,id,v,o,old).then(function(res){if(!res.ok){r["Status"]=old;toast(res.error,"err");refresh();return;}toast("Marked Not interested");refresh();})
    .catch(function(e){r["Status"]=old;render();fail(e);});}
function doReopen(){var id=SEL;run("apiReopen",TOKEN,id).then(function(res){toast("Reopened ("+res.status+")");var r=byId(id);if(r)r["Status"]=res.status;FILT="All";SEL=id;renderList(false);renderDetail();refresh();}).catch(fail);}

/* ---------- Run Bots window ---------- */
var BOT={running:false,stop:false,runId:null,poll:null,link:null};
function pcKnown(){try{return !!localStorage.getItem("ecc_pcbot");}catch(e){return false;}}
function openBots(){
  var cs=DATA.customers||[];
  modal('<h2>Run download bots</h2><div class="sub">Each bot opens one customer website (no login needed), compares the enquiries with that customer\'s folder in Drive, downloads only the new ones, then closes the website. Bots run one after another, never together.</div>'+
    '<div class="sec" style="display:flex;justify-content:space-between"><span>Customers</span><a class="lk" onclick="selAll()">Select all / none</a></div>'+
    cs.map(function(c,i){var res=c.lastRun?'last run: '+h(c.lastRun)+' ('+h(String(c.lastResult||"").replace(/^Failed: /,"failed: "))+')':'not run yet';
      return '<div class="bcard'+(c.bot?'':' off')+'"><input type="checkbox" aria-label="'+h(c.name)+'" class="bc" value="'+i+'"'+(c.bot?' checked':' disabled')+'><div style="flex:1;min-width:200px"><b>'+h(c.name)+'</b><small>'+(c.bot?h(c.portal)+' &middot; '+res:(c.missing?"Folder missing in Drive, skipped":"No customer website set, skipped"))+'</small></div><span class="bst" id="bst'+i+'"></span><div class="blog" id="blog'+i+'" style="flex-basis:100%"></div></div>';}).join("")+
    '<div class="bbar"><label class="sub" for="pace">Pace (PC bot)</label><select id="pace" style="width:auto"><option value="slow">Slow (class demo)</option><option value="normal">Normal</option><option value="fast">Fast</option></select><span class="sp"></span>'+
    '<button class="btn dark" id="bstop" style="display:none" onclick="BOT.stop=true;this.disabled=true;this.textContent=\'Stopping after this customer...\'">Stop after this customer</button>'+
    '<button class="btn" id="bcloud" onclick="runCloud()">'+IC.play.replace('class="fillic"','class="fillic" style="width:13px;height:13px;fill:#fff;margin-right:6px"')+'Run in cloud</button>'+
    '<a class="btn dark" id="bpc" href="#" title="Opens a visible Chrome window on this Windows PC" onclick="return runPc(this)">&#128421;&nbsp; Run on this PC</a></div>'+
    '<div class="pcbox"><div><b>Install bot on this PC</b><small>One time per PC, about 3 minutes. A web page cannot install programs by itself, so you open one downloaded file once; after that Run on this PC starts the bot directly.</small><div class="blog" id="pclog"></div></div>'+
    '<button class="btn dark'+(pcKnown()?'':' hl')+'" id="binst" onclick="installBot(this)">&#11015;&nbsp; Install bot on this PC</button><a class="lk hint" href="rfqbot://selftest" target="_top">Test PC bot</a></div>'+
    '<div id="bsum" class="sub" style="margin-top:10px"></div><div class="row" style="justify-content:space-between;margin-top:10px"><a class="chip" target="_blank" href="'+h(DATA.portalsUrl||"#")+'">Open customer portals &#8599;</a><span><button class="btn dark" onclick="postDemo(this)">Post a new demo RFQ</button> <button class="btn dark" id="bclose" onclick="if(!BOT.running)closeM()">Close</button></span></div>',"wide");
  document.getElementById("pace").value=DATA.pace||"slow";
  quiet("apiBotLink",TOKEN).then(function(l){BOT.link=l;if(l.running)document.getElementById("bsum").textContent="A bot run is already in progress (started "+new Date(l.running.started).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Muscat"})+")";}).catch(function(){});
}
function selAll(){var bs=Array.prototype.slice.call(document.querySelectorAll(".bc:not([disabled])")),on=bs.some(function(b){return !b.checked;});bs.forEach(function(b){b.checked=on;});}
function picked(){return Array.prototype.slice.call(document.querySelectorAll(".bc")).filter(function(b){return !b.disabled&&b.checked;}).map(function(b){return +b.value;});}
function botLog(i,t){var l=document.getElementById("blog"+i);if(l)l.innerHTML+='<div>'+h(t)+'</div>';}
function botSt(i,cls,t){var s=document.getElementById("bst"+i);if(s){s.className="bst "+cls;s.textContent=t;}}
function botBtns(on){BOT.running=on;["bcloud","binst"].forEach(function(id){var b=document.getElementById(id);if(b)b.disabled=on;});var p=document.getElementById("bpc");if(p)p.style.pointerEvents=on?"none":"";
  var s=document.getElementById("bstop");if(s){s.style.display=on?"":"none";s.disabled=false;s.textContent="Stop after this customer";}var c=document.getElementById("bclose");if(c)c.disabled=on;}
function runCloud(){
  var idx=picked();if(!idx.length){toast("Tick at least one customer","warn");return;}
  run("apiBotRunStart",TOKEN,"cloud").then(function(r){
    if(!r.ok){toast(r.error,"err");return;}
    BOT.runId=r.runId;BOT.stop=false;botBtns(true);idx.forEach(function(i){document.getElementById("blog"+i).innerHTML="";botSt(i,"","Waiting...");});
    var total=0,chain=Promise.resolve();
    idx.forEach(function(i){chain=chain.then(function(){if(BOT.stop){botSt(i,"","Not run (stopped)");return;}return runOneBot(i).then(function(n){total+=n;});});});
    chain.then(function(){return endRun(total,"cloud");}).catch(function(e){botBtns(false);fail(e);});
  }).catch(fail);}
function runOneBot(i){var c=DATA.customers[i],added=0,sess=null;
  botSt(i,"run","Running...");botLog(i,"Opening "+(c.portal||"customer website")+"...");
  return quiet("apiBotStart",TOKEN,c.name,BOT.runId).then(function(r){
    if(!r.ok)throw new Error(r.error);
    sess=r.session;botLog(i,"Website open");
    botLog(i,r.onPortal+" enquiries on the portal: "+r.already+" already in Drive (skipped), "+r.fresh.length+" new");
    var ch=Promise.resolve();
    r.fresh.forEach(function(f,k){ch=ch.then(function(){botSt(i,"run","Downloading "+(k+1)+" of "+r.fresh.length);
      return quiet("apiBotDownload",TOKEN,c.name,sess,f,BOT.runId).then(function(d){if(!d.ok)throw new Error(d.error);if(d.session)sess=d.session;if(!d.duplicate)added++;botLog(i,"Downloaded "+f.name+" to Drive");});});});
    return ch;
  }).then(function(){return quiet("apiBotFinish",TOKEN,c.name,sess,added,"");}).then(function(){
    botLog(i,"Closed the website");botSt(i,"ok",added?"✓ "+added+" new":"✓ nothing new");return added;
  }).catch(function(e){var m=human(e);quiet("apiBotFinish",TOKEN,c.name,sess,added,m).catch(function(){});botLog(i,m);botSt(i,"bad","✗ failed: "+m.slice(0,60));return added;});}
function endRun(total,mode){
  var fin=function(){botBtns(false);var s=document.getElementById("bsum");if(s)s.innerHTML="<b>All bots finished: "+plural(total,"new enquiry","new enquiries")+"</b>";toast("All bots finished: "+plural(total,"new enquiry","new enquiries"));
    quiet("apiData",TOKEN).then(function(d){setData(d);if(PAGE!=="inbox"||!document.getElementById("modal").innerHTML)render();analyseLoop();}).catch(function(){});};
  if(mode==="cloud")return quiet("apiBotRunEnd",TOKEN,BOT.runId).then(fin).catch(fin);fin();}
function b64url(s){return btoa(unescape(encodeURIComponent(s))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
function runPc(a){
  if(BOT.running)return false;var l=BOT.link;if(!l||!l.url){toast(l&&!l.url?"Deploy the web app first":"One moment, preparing the link...","warn");return false;}
  var idx=picked();if(!idx.length){toast("Tick at least one customer","warn");return false;}
  var names=idx.map(function(i){return DATA.customers[i].name;}),pace=document.getElementById("pace").value;
  a.href="rfqbot://run/?d="+b64url(JSON.stringify({url:l.url,key:l.key,customers:names.join("|"),pace:pace}));
  idx.forEach(function(i){document.getElementById("blog"+i).innerHTML="";botSt(i,"","Waiting...");});
  quiet("apiBotRunStart",TOKEN,"pc").then(function(r){if(!r.ok&&r.mode!=="pc")toast(r.error,"err");}).catch(function(){});
  BOT.stop=false;botBtns(true);var s=document.getElementById("bstop");if(s)s.style.display="none";
  pollPc(l.now,idx);return true;}
function pollPc(since,idx){
  var t0=Date.now(),heard=false,total=0;var cardOf=function(name){var k=-1;DATA.customers.forEach(function(c,i){if(c.name===name)k=i;});return k;};
  clearInterval(BOT.poll);
  BOT.poll=setInterval(function(){
    if(!document.getElementById("bsum")){clearInterval(BOT.poll);BOT.running=false;return;}
    quiet("apiBotStatus",TOKEN,since).then(function(xs){
      xs.forEach(function(x){since=Math.max(since,x.t);if(x.state!=="installed")heard=true;var i=cardOf(x.customer);
        if(x.state==="installed"){try{localStorage.setItem("ecc_pcbot","1");}catch(e){}var p=document.getElementById("pclog");if(p)p.innerHTML+='<div class="ok">PC bot installed on this PC</div>';var b=document.getElementById("binst");if(b)b.classList.remove("hl");return;}
        if(i>=0){botLog(i,x.text);if(x.state==="done"){botSt(i,"ok",x.added?"✓ "+x.added+" new":"✓ nothing new");total+=x.added;}else if(x.state==="failed")botSt(i,"bad","✗ failed: "+String(x.text).replace(/^Stopped:\s*/,"").slice(0,60));else botSt(i,"run","Running...");}
        else{var s=document.getElementById("bsum");if(s)s.textContent=x.text;if(x.state==="failed"){clearInterval(BOT.poll);endRun(total,"pc");}}
        if(x.state==="all_done"){clearInterval(BOT.poll);try{localStorage.setItem("ecc_pcbot","1");}catch(e){}endRun(total,"pc");}});
      if(!heard&&Date.now()-t0>20000){heard=true;var p=document.getElementById("pclog");if(p)p.innerHTML+='<div class="bad">The PC bot did not start. If this is the first time on this PC, click Install bot on this PC.</div>';
        var b=document.getElementById("binst");if(b){b.classList.add("hl");b.disabled=false;}botBtns(false);var bp=document.getElementById("bpc");if(bp)bp.style.pointerEvents="";}
    }).catch(function(){});
    if(Date.now()-t0>30*60000){clearInterval(BOT.poll);botBtns(false);}
  },1500);}
function installBot(b){
  b.disabled=true;var old=b.innerHTML;b.textContent="Preparing...";
  run("apiBotInstaller",TOKEN).then(function(r){b.disabled=false;b.innerHTML=old;
    if(!r.ok){toast(r.error,"err");return;}
    var bin=atob(r.base64),bytes=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    var url=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"})),a=document.createElement("a");a.href=url;a.download=r.name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},4000);
    document.getElementById("pclog").innerHTML='<div>Open RFQ-Bot-Setup.cmd from your Downloads. If Windows shows "Windows protected your PC", click More info &gt; Run anyway. It takes about 3 minutes the first time.</div>';
    var l=BOT.link;if(l)pollPc(l.now,[]);
  }).catch(function(e){b.disabled=false;b.innerHTML=old;fail(e);});}
function postDemo(b){b.disabled=true;run("apiPostDemo",TOKEN).then(function(r){b.disabled=false;toast("New demo RFQ "+r.name+" posted on "+r.portal+". Run the bots to download it.");}).catch(function(e){b.disabled=false;fail(e);});}

/* ---------- Shared Log page ---------- */
var SF={eng:"",cust:"",method:"",from:"",to:"",q:""};
function shareRows(){return DATA.allShares.filter(function(s){var d=String(s["Shared At"]).slice(0,10);
  if(SF.eng&&s["Engineer"]!==SF.eng)return false;if(SF.cust&&s["Customer"]!==SF.cust)return false;if(SF.method&&s["Method"]!==SF.method)return false;
  if(SF.from&&d<SF.from)return false;if(SF.to&&d>SF.to)return false;if(SF.q&&JSON.stringify(s).toLowerCase().indexOf(SF.q.toLowerCase())<0)return false;return true;});}
function opt(list,cur,label){return '<option value="">'+label+'</option>'+list.map(function(x){return '<option'+(x===cur?' selected':'')+'>'+h(x)+'</option>';}).join("");}
function uniq(a){return a.filter(function(x,i){return x&&a.indexOf(x)===i;});}
function sharesPage(){
  var all=DATA.allShares;
  root.innerHTML=shell('<div class="card"><h2>Shared Log <span>'+plural(DATA.shares.length,"share","shares")+'</span></h2><div class="flt">'+
    '<select id="f_eng">'+opt(uniq(all.map(function(s){return s["Engineer"];})).filter(function(x){return x!=="-";}),SF.eng,"All engineers")+'</select>'+
    '<select id="f_cust">'+opt(uniq(all.map(function(s){return s["Customer"];})),SF.cust,"All customers")+'</select>'+
    '<select id="f_method">'+opt(uniq(all.map(function(s){return s["Method"];})),SF.method,"All methods")+'</select>'+
    '<input type="date" id="f_from" aria-label="From date" value="'+h(SF.from)+'"><input type="date" id="f_to" aria-label="To date" value="'+h(SF.to)+'">'+
    '<input id="f_q" placeholder="Search..." value="'+h(SF.q)+'"><span style="flex:1"></span><button class="btn dark" onclick="csv(\'shared-log.csv\',DATA.shareCols,shareRows())">Export CSV</button></div><div id="stbl"></div></div>');
  ["eng","cust","method","from","to"].forEach(function(k){document.getElementById("f_"+k).onchange=function(){SF[k]=this.value;LOG_PAGE=0;shareTable();};});
  var t=null;document.getElementById("f_q").oninput=function(){var v=this.value;clearTimeout(t);t=setTimeout(function(){SF.q=v;LOG_PAGE=0;shareTable();},150);};
  shareTable();}
function shareTable(){
  var rows=shareRows(),pages=Math.max(1,Math.ceil(rows.length/50));LOG_PAGE=Math.min(LOG_PAGE,pages-1);var part=rows.slice(LOG_PAGE*50,LOG_PAGE*50+50);
  document.getElementById("stbl").innerHTML=rows.length?'<div class="tblw"><table><tr>'+DATA.shareCols.map(function(c){return '<th>'+h(c)+'</th>';}).join("")+'</tr>'+
    part.map(function(s){return '<tr class="r" title="Open this enquiry" onclick="go(\'inbox\',\''+js(s["Inquiry ID"])+'\')">'+DATA.shareCols.map(function(c){var v=s[c];if(c==="Shared At")v=String(v).slice(0,16);return '<td'+(c==="Shared At"?' class="sub" style="white-space:nowrap"':'')+'>'+(c==="RFQ No"?'<b>'+h(v)+'</b>':h(v))+'</td>';}).join("")+'</tr>';}).join("")+'</table></div>'+
    '<div class="pager"><span class="sub">'+rows.length+' rows</span><button class="btn dark sm" onclick="LOG_PAGE--;shareTable()"'+(LOG_PAGE<=0?' disabled':'')+'>&lsaquo; Previous</button><span class="sub">Page '+(LOG_PAGE+1)+' of '+pages+'</span><button class="btn dark sm" onclick="LOG_PAGE++;shareTable()"'+(LOG_PAGE>=pages-1?' disabled':'')+'>Next &rsaquo;</button></div>'
    :'<div class="sub">Nothing shared yet'+(DATA.allShares.length?' for these filters':'')+'.</div>';}
function csv(name,cols,rows){
  var q=function(v){v=String(v==null?"":v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
  var text=[cols.map(q).join(",")].concat(rows.map(function(r){return cols.map(function(c){return q(r[c]);}).join(",");})).join("\r\n");
  var url=URL.createObjectURL(new Blob(["﻿"+text],{type:"text/csv"})),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},4000);}

/* ---------- Audit Log page ---------- */
var AF={act:"",q:""};
function auditPage(){
  root.innerHTML=shell('<div class="card"><h2>Audit Log <span id="acount"></span></h2><div class="flt"><select id="a_act"><option value="">All actions</option></select><input id="a_q" placeholder="Search..." value="'+h(AF.q)+'"><span style="flex:1"></span><button class="btn dark" onclick="csv(\'audit-log.csv\',[\'Timestamp\',\'Inquiry ID\',\'Action\',\'By\',\'Details\'],auditRows())">Export CSV</button></div><div id="atbl">Loading...</div></div>');
  document.getElementById("a_act").onchange=function(){AF.act=this.value;auditTable();};
  var t=null;document.getElementById("a_q").oninput=function(){var v=this.value;clearTimeout(t);t=setTimeout(function(){AF.q=v;auditTable();},150);};
  run("apiAuditAll",TOKEN,0).then(function(r){AUD=r;auditTable();}).catch(fail);}
function actType(a){return String(a["Action"]).replace(/ with .*$/,"").replace(/: \d+ new$/,"");}
function auditRows(){if(!AUD)return [];return AUD.rows.filter(function(a){if(AF.act&&actType(a)!==AF.act)return false;if(AF.q&&JSON.stringify(a).toLowerCase().indexOf(AF.q.toLowerCase())<0)return false;return true;});}
function auditTable(){
  if(!AUD||!document.getElementById("atbl"))return;var sel=document.getElementById("a_act"),types=uniq(AUD.rows.map(actType)).sort();
  sel.innerHTML='<option value="">All actions</option>'+types.map(function(x){return '<option'+(x===AF.act?' selected':'')+'>'+h(x)+'</option>';}).join("");
  var rows=auditRows();document.getElementById("acount").textContent=AUD.rows.length+" of "+AUD.total+" rows";
  document.getElementById("atbl").innerHTML=(rows.length?'<div class="tblw"><table><tr><th>Timestamp</th><th>Inquiry ID</th><th>Action</th><th>By</th><th>Details</th></tr>'+rows.map(function(a){var id=a["Inquiry ID"];
    return '<tr><td class="sub" style="white-space:nowrap">'+h(String(a["Timestamp"]).slice(0,16))+'</td><td>'+(id?'<a class="lk" onclick="go(\'inbox\',\''+js(id)+'\')">'+h(id)+'</a>':'')+'</td><td><b>'+h(a["Action"])+'</b></td><td>'+h(a["By"])+'</td><td class="sub">'+h(a["Details"])+'</td></tr>';}).join("")+'</table></div>':'<div class="sub">No rows for these filters.</div>')+
    (AUD.next!=null?'<div class="pager"><button class="btn dark sm" onclick="olderAudit(this)">Load older</button></div>':'');}
function olderAudit(b){b.disabled=true;run("apiAuditAll",TOKEN,AUD.next).then(function(r){AUD.rows=AUD.rows.concat(r.rows);AUD.next=r.next;auditTable();}).catch(fail);}

if(TOKEN)start();else boot();
</script>
</body></html>
`;

var PORTAL_HTML = String.raw`<!DOCTYPE html>
<html lang="en"><head><base target="_top"><meta charset="utf-8">
<style>
*{box-sizing:border-box}
body{margin:0;font:14px Arial,Helvetica,sans-serif;background:#f3f4f6;color:#1f2937}
.top{color:#fff;padding:18px 28px}.top h1{margin:0;font-size:22px}.top div{opacity:.9;font-size:13px;margin-top:4px}
.wrap{max-width:1000px;margin:24px auto;padding:0 16px}
.card{background:#fff;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.08);padding:22px;margin-bottom:18px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
.portal{border-top:6px solid;display:block}
label{display:block;font-size:13px;margin:12px 0 4px;color:#4b5563}
input{width:100%;padding:10px;border:1px solid #d1d5db;border-radius:6px;font-size:14px}
button,a.btn{border:0;color:#fff;padding:9px 16px;border-radius:6px;font-size:14px;cursor:pointer;text-decoration:none;display:inline-block}
button.light{background:#e5e7eb;color:#111}button:disabled{opacity:.6;cursor:wait}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid #eee;vertical-align:middle}
th{font-size:12px;text-transform:uppercase;color:#6b7280}
.fmt{font-size:11px;font-weight:bold;padding:2px 8px;border-radius:10px;background:#fde8e8;color:#b91c1c}.fmt.XLS{background:#e3f6ea;color:#15803d}
#err,.err{color:#b91c1c;font-size:13px;margin-top:10px;min-height:16px}
.foot{font-size:11px;color:#9ca3af;text-align:center;margin:30px 0;letter-spacing:.05em}
.row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.sub{font-size:12px;color:#6b7280}
</style></head>
<body>
<div id="app"></div>
<div class="foot">DEMO PORTAL - fictional company</div>
<script>
var BASE="{{BASE_URL}}";
var SITE={{SITE_JSON}};
var ALL={{ALL_JSON}};
var TOKEN=null;
var app=document.getElementById("app");
function h(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function topBar(sub){return '<div class="top" style="background:'+SITE.color+'"><h1>'+h(SITE.name)+'</h1><div>'+h(sub||SITE.tagline)+'</div></div>';}
function landing(){
  app.innerHTML='<div class="top" style="background:#0f2347"><h1>Demo Customer Portals</h1><div>Three fictional customer websites where RFQs (enquiries) are published for suppliers. Open to everyone, no login</div></div>'+
    '<div class="wrap"><div class="grid">'+ALL.map(function(c){
      return '<div class="card portal" style="border-color:'+c.color+'"><div style="font-weight:bold;font-size:17px;color:'+c.color+'">'+h(c.portalName)+'</div>'+
        '<div style="margin:6px 0 4px">'+h(c.name)+'</div><div class="sub" style="margin-bottom:14px">'+h(c.tagline)+'</div>'+
        '<a class="btn" style="background:'+c.color+'" href="'+h(BASE)+'?site='+h(c.id)+'">Open website</a></div>';}).join("")+'</div></div>';}
function openPage(){
  document.title=SITE.portalName;
  app.innerHTML=topBar()+'<div class="wrap"><div class="card" id="opening">Opening '+h(SITE.portalName)+'...<div id="err"></div></div></div>';
  google.script.run.withSuccessHandler(function(r){
    if(!r.ok){document.getElementById("err").textContent=r.error;return;}
    TOKEN=r.token;listPage(r.files);
  }).withFailureHandler(function(e){document.getElementById("err").textContent=e&&e.message?e.message:"Could not open the website, please refresh";})
  .portalOpen(SITE.id);}
function listPage(files){
  var rows=files.map(function(f){
    return '<tr class="rfq" data-id="'+h(f.id)+'" data-name="'+h(f.name)+'"><td><b>'+h(f.rfqNo)+'</b></td><td>'+h(f.subject)+'</td><td>'+h(f.issued)+'</td><td>'+h(f.due)+'</td>'+
      '<td><span class="fmt '+f.format+'">'+f.format+'</span></td><td><button class="dlb" style="background:'+SITE.color+'" data-id="'+h(f.id)+'">Download</button><div class="err"></div></td></tr>';}).join("");
  if(!files.length)rows='<tr><td colspan="6">No open RFQs right now.</td></tr>';
  app.innerHTML=topBar("Supplier area")+'<div class="wrap"><div class="card"><div class="row"><div><h3 style="margin:0">Welcome, '+h(SITE.buyer)+'</h3><div class="sub">Open RFQs for your company ('+files.length+')</div></div>'+
    '<div><button class="light" id="post">+ Post a new demo RFQ</button> <button class="light" id="logout">Close</button></div></div>'+
    '<table style="margin-top:12px"><tr><th>RFQ No</th><th>Subject</th><th>Issued</th><th>Due</th><th>Format</th><th></th></tr>'+rows+'</table></div></div>';
  document.getElementById("logout").onclick=doLogout;
  document.getElementById("post").onclick=postDemo;
  Array.prototype.forEach.call(document.querySelectorAll(".dlb"),function(b){b.onclick=function(){dl(b);};});}
function dl(btn){
  var msg=btn.nextElementSibling;msg.textContent="";btn.disabled=true;btn.textContent="Downloading...";
  google.script.run.withSuccessHandler(function(r){
    btn.disabled=false;btn.textContent="Download";
    if(!r.ok){msg.textContent=r.error;return;}
    var bin=atob(r.base64),bytes=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    var url=URL.createObjectURL(new Blob([bytes],{type:r.mimeType})),a=document.createElement("a");a.href=url;a.download=r.name;document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},4000);
  }).withFailureHandler(function(e){btn.disabled=false;btn.textContent="Download";msg.textContent=e&&e.message?e.message:"Download failed";}).portalDownload(TOKEN,btn.getAttribute("data-id"));}
function doLogout(){var t=TOKEN;TOKEN=null;
  var back=function(){SITE=null;document.title="Demo Customer Portals";landing();};
  google.script.run.withSuccessHandler(back).withFailureHandler(back).portalLogout(t);}
function postDemo(){var b=document.getElementById("post");b.disabled=true;b.textContent="Posting...";
  google.script.run.withSuccessHandler(function(r){listPage(r.files);}).withFailureHandler(function(e){b.disabled=false;b.textContent="+ Post a new demo RFQ";alertBox(e);}).portalPostDemoRfq(TOKEN);}
function alertBox(e){var d=document.createElement("div");d.className="err";d.style.textAlign="center";d.textContent=e&&e.message?e.message:"Something went wrong";app.appendChild(d);}
if(SITE)openPage();else landing();
</script>
</body></html>
`;

/** Golden Omani landmarks panorama for the dashboard banner (JPEG, base64). */
var BANNER_JPG_BASE64 = String.raw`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`;

/* =====================================================================
 * SECTION 12 PC BOT
 *   BOT_PY: the Python source of the visible Chrome bot (installed as rfq_bot.py)
 *   BOT_SETUP_CMD: Windows installer template (RFQ-Bot-Setup.cmd)
 * ===================================================================== */

var BOT_PY = String.raw`"""
RFQ BOT - visible Chrome bot for the Enquiry Control Centre (Windows)
=====================================================================
Generated by Code.gs (constant BOT_PY). Do not edit this file on the PC:
it updates itself from the dashboard whenever BOT_VERSION changes.

Opens each customer portal in a Chrome window on the RIGHT half of the
screen (the websites are open, no login), lists the RFQs, compares them with the customer's folder in Google Drive, downloads
only the new ones, sends them to the dashboard and closes the website.
Customers run strictly one after another.

Start it from the dashboard (Run Bots > Run on this PC), from the desktop
shortcut "RFQ Bot", or with:  python rfq_bot.py --selftest

All companies, people and documents in this demo are fictional.
"""
import base64
import json
import logging
import logging.handlers
import os
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(HERE, "config.json")
DOWNLOADS = os.path.join(HERE, "downloads")
LOCK = os.path.join(HERE, "bot.lock")
LOGFILE = os.path.join(HERE, "rfq_bot.log")

# pace: (ms per key, pause between steps in seconds); fast types with fill()
PACE = {"slow": (140, 1.6), "normal": (60, 0.6), "fast": (0, 0.0)}

log = logging.getLogger("rfqbot")


# ---------------------------------------------------------------- helpers
def setup_log():
    """Rotating log file next to the bot (1 MB) plus console output."""
    log.setLevel(logging.INFO)
    if not log.handlers:
        fh = logging.handlers.RotatingFileHandler(LOGFILE, maxBytes=1000000, backupCount=2, encoding="utf-8")
        fh.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
        log.addHandler(fh)


def say(msg):
    """Prints a timestamped line and writes it to the log."""
    print(time.strftime("%H:%M:%S"), msg, flush=True)
    log.info(msg)


def load_config():
    """Reads config.json (empty values when missing)."""
    cfg = {"web_app_url": "", "ingest_key": "", "pace": "slow", "screen_side": "right", "bot_version": "0"}
    if os.path.exists(CONFIG):
        with open(CONFIG, encoding="utf-8") as f:
            cfg.update(json.load(f))
    return cfg


def save_config(cfg):
    """Writes config.json."""
    with open(CONFIG, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)


def parse_link(argv, cfg):
    """rfqbot://run/?d=<base64url JSON {url,key,customers:"A|B",pace}> ; returns (mode, customers)."""
    mode, wanted = "run", []
    for a in argv[1:]:
        if a == "--selftest":
            mode = "selftest"
        if not a.lower().startswith("rfqbot:"):
            continue
        u = urllib.parse.urlparse(a)
        if "selftest" in (u.netloc + u.path).lower():
            mode = "selftest"
        q = urllib.parse.parse_qs(u.query)
        if q.get("d"):
            raw = q["d"][0].strip().rstrip("/")
            d = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)).decode("utf-8"))
            if d.get("url"):
                cfg["web_app_url"] = d["url"]
            if d.get("key"):
                cfg["ingest_key"] = d["key"]
            if d.get("pace") in PACE:
                cfg["pace"] = d["pace"]
            if d.get("customers"):
                wanted = [c for c in str(d["customers"]).split("|") if c]
            save_config(cfg)
    return mode, wanted


def pid_alive(pid):
    """True when a process with this id is running."""
    if pid <= 0:
        return False
    if os.name == "nt":
        import ctypes
        h = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)
        if not h:
            return False
        code = ctypes.c_ulong()
        ctypes.windll.kernel32.GetExitCodeProcess(h, ctypes.byref(code))
        ctypes.windll.kernel32.CloseHandle(h)
        return code.value == 259
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def take_lock():
    """Only one bot at a time: bot.lock holds the process id."""
    if os.path.exists(LOCK):
        try:
            with open(LOCK) as f:
                if pid_alive(int(f.read().strip() or 0)):
                    return False
        except (OSError, ValueError):
            pass
    with open(LOCK, "w") as f:
        f.write(str(os.getpid()))
    return True


def drop_lock():
    """Removes bot.lock."""
    try:
        os.remove(LOCK)
    except OSError:
        pass


def screen_size():
    """Screen width and height (Windows), 1920x1080 elsewhere."""
    try:
        import ctypes
        u = ctypes.windll.user32
        return u.GetSystemMetrics(0), u.GetSystemMetrics(1)
    except Exception:
        return 1920, 1080


class Dashboard:
    """Talks to the Apps Script web app (JSON with the ingest key)."""

    def __init__(self, cfg):
        import requests
        self.requests = requests
        self.url = cfg["web_app_url"]
        self.key = cfg["ingest_key"]
        self.s = requests.Session()

    def call(self, timeout=60, **body):
        body["key"] = self.key
        r = self.s.post(self.url, json=body, timeout=timeout)
        r.raise_for_status()
        try:
            out = r.json()
        except ValueError:
            raise RuntimeError("The dashboard link did not answer with data. Check the web app link (it must end with /exec).")
        if not out.get("ok"):
            raise RuntimeError(out.get("error") or "Dashboard error")
        return out

    def call_retry(self, timeout=120, **body):
        """Upload with retries (2 s, 4 s, 8 s) on network errors."""
        for i, wait in enumerate([2, 4, 8, 0]):
            try:
                return self.call(timeout=timeout, **body)
            except (self.requests.ConnectionError, self.requests.Timeout) as e:
                if not wait:
                    raise RuntimeError("Network problem: " + str(e))
                say("   network problem, trying again in %d s" % wait)
                time.sleep(wait)

    def portal(self, **form):
        """Portal API (form post), used when the browser cannot save downloads."""
        r = self.s.post(self.url, data=form, timeout=120)
        return r.json()

    def status(self, customer, text, state="step", added=0):
        """Fire-and-forget status line for the Run Bots window."""
        say("[%s] %s" % (customer or "bot", text))
        try:
            return self.call(timeout=20, action="status", customer=customer, text=text, state=state, added=added)
        except Exception as e:
            say("   (could not update the dashboard: %s)" % e)
            return {"ok": True}


def self_update(dash, cfg):
    """Replaces this file with the newest BOT_PY from Code.gs and restarts when BOT_VERSION changed."""
    try:
        v = dash.call(timeout=30, action="bot_version")["version"]
    except Exception as e:
        say("Version check skipped: %s" % e)
        return
    if str(v) == str(cfg.get("bot_version")):
        return
    code = dash.call(timeout=60, action="bot_code")
    src = base64.b64decode(code["base64"])
    with open(os.path.abspath(__file__), "wb") as f:
        f.write(src)
    cfg["bot_version"] = str(code["version"])
    save_config(cfg)
    say("Bot updated to version %s, restarting..." % code["version"])
    drop_lock()
    os.execv(sys.executable, [sys.executable, os.path.abspath(__file__)] + sys.argv[1:])


def find_frame(page, selector, timeout=40):
    """Apps Script pages live inside nested iframes: look in every frame."""
    end = time.time() + timeout
    while time.time() < end:
        for fr in page.frames:
            try:
                if fr.query_selector(selector):
                    return fr
            except Exception:
                pass
        time.sleep(0.3)
    raise RuntimeError("Page element %s did not appear" % selector)


def show_banner(page, text):
    """Big caption at the top of the bot window so the class can follow."""
    js = ("t => { let b = document.getElementById('rfqbot-banner');"
          " if (!b) { b = document.createElement('div'); b.id = 'rfqbot-banner';"
          " b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:2147483647;background:#0f2347;color:#fff;'"
          " + 'font:bold 15px Arial;padding:10px 16px;border-bottom:3px solid #c9a227;box-shadow:0 2px 8px rgba(0,0,0,.3)';"
          " document.body.appendChild(b); }"
          " b.textContent = 'RFQ Bot: ' + t; }")
    try:
        page.evaluate(js, text)
    except Exception:
        pass


def flash(frame, selector):
    """Gold outline on an element."""
    try:
        frame.eval_on_selector(selector, "e => { e.scrollIntoView({block:'center'});"
                               " e.style.outline='3px solid #c9a227'; e.style.outlineOffset='2px'; }")
    except Exception:
        pass


def run_customer(browser, dash, job, pace, state):
    """Open the website (no login), compare, download new files, close. Returns the number added."""
    name, site = job["name"], job["site"]
    pause = pace[1]
    added = 0
    ctx = browser.new_context(accept_downloads=True, no_viewport=True)
    page = ctx.new_page()
    try:
        dash.status(name, "Opening %s..." % job.get("portal", "the customer website"))
        page.goto(dash.url + "?site=" + urllib.parse.quote(site), wait_until="domcontentloaded", timeout=60000)
        fr = find_frame(page, "#logout", timeout=60)  # the RFQ list is shown straight away, no login
        err = fr.query_selector("#err")
        if err and err.inner_text().strip():
            raise RuntimeError("Could not open the website: " + err.inner_text().strip())
        dash.status(name, "Website open, reading the RFQ list")
        show_banner(page, "%s: website open, reading the RFQ list" % name)
        time.sleep(pause)

        rows = fr.eval_on_selector_all("tr.rfq", "rs => rs.map(r => ({id: r.dataset.id, name: r.dataset.name,"
                                                 " rfq: (r.querySelector('b')||{}).textContent || ''}))")
        drive = dash.call(action="list_drive", customerName=name)
        names, keys = set(drive.get("names", [])), set(drive.get("keys", []))
        fresh = [r for r in rows if r["name"] not in names and ("%s:%s" % (site, r["id"])) not in keys]
        dash.status(name, "%d enquiries on the portal: %d already in Drive (skipped), %d new" % (len(rows), len(rows) - len(fresh), len(fresh)))
        fresh_ids = set(r["id"] for r in fresh)

        for r in reversed(rows):  # portal lists newest first; oldest first keeps IDs in RFQ date order
            sel = 'tr.rfq[data-id="%s"]' % r["id"]
            if r["id"] not in fresh_ids:
                flash(fr, sel)
                show_banner(page, "%s: %s already in Drive, skipped" % (name, r["rfq"]))
                time.sleep(pause / 3)
                continue
            show_banner(page, "%s: downloading %s" % (name, r["rfq"]))
            flash(fr, sel + " .dlb")
            time.sleep(pause / 2)
            content = None
            if not state["api_only"]:
                try:
                    with page.expect_download(timeout=15000) as dl_info:
                        fr.click(sel + " .dlb")
                    with open(dl_info.value.path(), "rb") as f:
                        content = f.read()
                except Exception as e:
                    say("   browser download not available (%s), using the portal API from now on" % type(e).__name__)
                    state["api_only"] = True
            else:
                fr.click(sel + " .dlb")  # still click, so the class sees it
            if content is None:
                content = api_download(dash, fr, job, r["id"], state)
            os.makedirs(os.path.join(DOWNLOADS, name), exist_ok=True)
            with open(os.path.join(DOWNLOADS, name, r["name"]), "wb") as f:
                f.write(content)
            mime = "application/pdf" if r["name"].lower().endswith(".pdf") else \
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            out = dash.call_retry(action="ingest", customerName=name, site=site, portalFileId=r["id"], portalName=r["rfq"],
                                  fileName=r["name"], mimeType=mime, base64=base64.b64encode(content).decode())
            if not out.get("duplicate"):
                added += 1
            dash.status(name, "Downloaded %s to Drive" % r["name"])

        show_banner(page, "%s: all done, closing the website" % name)
        time.sleep(pause)
        flash(fr, "#logout")
        fr.click("#logout")
        try:
            find_frame(page, ".portal", timeout=20)  # back on the list of demo websites
        except Exception:
            pass
        dash.status(name, "Closed the website", state="done", added=added)
        time.sleep(pause)
    finally:
        ctx.close()
    return added


def api_download(dash, fr, job, file_id, state):
    """Portal API download with the page's session token; opens the website again once if the session expired."""
    token = state.get("token") or fr.evaluate("typeof TOKEN !== 'undefined' ? TOKEN : null")
    res = dash.portal(action="download", token=token, fileId=file_id)
    if not res.get("ok") and "expired" in str(res.get("error", "")).lower():
        again = dash.portal(action="open", site=job["site"])
        if not again.get("ok"):
            raise RuntimeError("Could not open the website: " + str(again.get("error")))
        state["token"] = again["token"]
        res = dash.portal(action="download", token=state["token"], fileId=file_id)
    if not res.get("ok"):
        raise RuntimeError(res.get("error") or "Download failed")
    return base64.b64decode(res["base64"])


def run_jobs(dash, jobs, cfg, headless=False):
    """Runs the customers strictly one after another in one browser. Returns the total added."""
    from playwright.sync_api import sync_playwright
    pace = PACE.get(cfg.get("pace"), PACE["slow"])
    sw, sh = screen_size()
    half = sw // 2
    x = half if cfg.get("screen_side", "right") == "right" else 0
    args = ["--window-position=%d,0" % x, "--window-size=%d,%d" % (half, sh - 40)]
    total = 0
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome", headless=headless, args=args)
        except Exception:
            browser = p.chromium.launch(headless=headless, args=args)
        try:
            for job in jobs:
                state = {"api_only": False, "token": None}
                try:
                    total += run_customer(browser, dash, job, pace, state)
                except Exception as e:
                    log.exception("customer failed")
                    dash.status(job["name"], "Stopped: %s" % e, state="failed")
        finally:
            browser.close()
    return total


# ---------------------------------------------------------------- self-test
def selftest(dash, cfg):
    """Checks link parsing, config, ping, jobs, Drive list, and a headless run twice (second downloads 0)."""
    ok = True

    def check(label, fn):
        nonlocal ok
        try:
            detail = fn()
            say("PASS  %s %s" % (label, detail or ""))
        except Exception as e:
            ok = False
            say("FAIL  %s: %s" % (label, e))

    def t_link():
        d = base64.urlsafe_b64encode(json.dumps({"url": "https://x/exec", "key": "k", "customers": "A|B", "pace": "fast"}).encode()).decode().rstrip("=")
        c = {"web_app_url": "", "ingest_key": "", "pace": "slow"}
        global CONFIG
        keep, CONFIG = CONFIG, CONFIG + ".test"
        try:
            mode, wanted = parse_link(["x", "rfqbot://run/?d=" + d + "/"], c)
            assert c["web_app_url"] == "https://x/exec" and c["ingest_key"] == "k" and wanted == ["A", "B"] and c["pace"] == "fast", "parse"
            again = load_config()
            assert again["web_app_url"] == "https://x/exec", "config save/load"
        finally:
            try:
                os.remove(CONFIG)
            except OSError:
                pass
            CONFIG = keep
        return "(link + config)"

    check("rfqbot link and config", t_link)
    check("dashboard ping", lambda: dash.call(action="ping") and "")
    jobs = []

    def t_jobs():
        jobs.extend(dash.call(action="bot_jobs", customers=[])["jobs"])
        assert len(jobs) >= 3, "%d jobs" % len(jobs)
        return "(%d jobs)" % len(jobs)

    check("bot_jobs", t_jobs)
    check("list_drive", lambda: "(%d files)" % len(dash.call(action="list_drive", customerName=jobs[0]["name"])["names"]) if jobs else "(no jobs)")
    if ok and jobs and "--quick" not in sys.argv:
        fast = dict(cfg, pace="fast")
        check("headless run 1", lambda: "(%d new)" % run_jobs(dash, jobs[:1], fast, headless=True))

        def t_second():
            n = run_jobs(dash, jobs[:1], fast, headless=True)
            assert n == 0, "second run downloaded %d" % n
            return "(0 new, de-duplication works)"

        check("headless run 2", t_second)
    dash.status("", "PC bot installed on this PC" if ok else "PC bot self-test found a problem, see the bot window", state="installed" if ok else "failed")
    return ok


# ---------------------------------------------------------------- main
def main():
    setup_log()
    cfg = load_config()
    mode, wanted = parse_link(sys.argv, cfg)
    if not cfg["web_app_url"].startswith("http") or not cfg["ingest_key"]:
        say("Start the bot once from the dashboard: Run Bots > Run on this PC")
        input("Press Enter to close")
        return
    try:
        import requests  # noqa: F401
        import playwright  # noqa: F401
    except ImportError:
        say("Python packages are missing. Run RFQ-Bot-Setup.cmd again (Run Bots > Install bot on this PC).")
        input("Press Enter to close")
        return
    if not take_lock():
        say("A bot is already running")
        time.sleep(5)
        return
    try:
        dash = Dashboard(cfg)
        try:
            dash.call(timeout=30, action="ping")
        except Exception as e:
            say("Cannot reach the dashboard: %s" % e)
            say("Check the internet connection. If it keeps failing, click Run Bots > Install bot on this PC again (new link or key).")
            input("Press Enter to close")
            return
        self_update(dash, cfg)
        if mode == "selftest":
            good = selftest(dash, cfg)
            say("Self-test " + ("passed" if good else "FAILED"))
            if not good:
                input("Press Enter to close")
            else:
                time.sleep(5)
            return
        jobs = dash.call(action="bot_jobs", customers=wanted)["jobs"]
        if not jobs:
            dash.status("", "No customers with a website (Portal site) in the Customers sheet", state="all_done")
            time.sleep(3)
            return
        st = dash.status("", "PC bot started: %d customer(s), one after another" % len(jobs), state="start")
        if st and st.get("ok") is False:
            say(st.get("error") or "A bot run is already in progress")
            time.sleep(5)
            return
        total = run_jobs(dash, jobs, cfg)
        dash.status("", "All bots finished: %d new enquir%s" % (total, "y" if total == 1 else "ies"), state="all_done", added=total)
        if total:
            say("Asking the AI to read the new enquiries (the dashboard shows the progress)...")
            try:
                q = dash.call(timeout=300, action="analyse_queue")
                say("AI read %s, %s left for the next run" % (q.get("done"), q.get("left")))
            except Exception as e:
                say("AI will read them in the background (%s)" % e)
        time.sleep(3)
    finally:
        drop_lock()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        drop_lock()
    except Exception as e:
        log.exception("unexpected error")
        say("ERROR: %s" % e)
        try:
            cfg = load_config()
            Dashboard(cfg).status("", "PC bot stopped: %s" % e, state="failed")
        except Exception:
            pass
        drop_lock()
        input("Press Enter to close")
`;

var BOT_SETUP_CMD = String.raw`@echo off
setlocal EnableExtensions DisableDelayedExpansion
title RFQ Bot Setup
set "APPURL={{WEB_APP_URL}}"
set "KEY={{INGEST_KEY}}"
set "BOTVER={{BOT_VERSION}}"
set "PACE={{BOT_PACE}}"
set "DIR=%LOCALAPPDATA%\RFQBot"
set "SELF=%~f0"
echo.
echo   RFQ Bot setup for the Enquiry Control Centre
echo   About 3 minutes the first time. No admin rights needed.
echo.

echo [1/11] Creating the bot folder %DIR%
if not exist "%DIR%" mkdir "%DIR%"
if not exist "%DIR%" call :fail 1 "Could not create the folder %DIR%"

echo [2/11] Unpacking the bot
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:SELF); $m='::BOT_'+'PAYLOAD::'; $i=$t.IndexOf($m); if($i -lt 0){exit 2}; $b=($t.Substring($i+$m.Length) -replace '\s',''); [IO.File]::WriteAllBytes((Join-Path $env:DIR 'rfq_bot.py'),[Convert]::FromBase64String($b))"
if errorlevel 1 call :fail 2 "Could not unpack the bot. Download RFQ-Bot-Setup.cmd again from the dashboard."

echo [3/11] Saving the dashboard link and key
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c=[ordered]@{web_app_url=$env:APPURL; ingest_key=$env:KEY; pace=$env:PACE; screen_side='right'; bot_version=$env:BOTVER}; [IO.File]::WriteAllText((Join-Path $env:DIR 'config.json'), ($c | ConvertTo-Json))"
if errorlevel 1 call :fail 3 "Could not write config.json"

echo [4/11] Looking for Python 3.10 or newer
call :findpy
if defined PY goto :havepy
echo        Python not found, installing Python 3.12 for this user only...
where winget >nul 2>nul
if not errorlevel 1 winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
call :findpy
if defined PY goto :havepy
echo        Downloading the official installer from python.org...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest -UseBasicParsing 'https://www.python.org/ftp/python/3.12.7/python-3.12.7-amd64.exe' -OutFile (Join-Path $env:TEMP 'rfqbot-python-setup.exe')"
if exist "%TEMP%\rfqbot-python-setup.exe" "%TEMP%\rfqbot-python-setup.exe" /quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1
call :findpy
if not defined PY call :fail 4 "Python could not be installed. Install Python 3.12 from python.org, then run this file again."
:havepy
echo        Using %PY%

echo [5/11] Installing the Python packages requests and playwright
"%PY%" -m pip install --user --upgrade --disable-pip-version-check -q requests playwright
if errorlevel 1 call :fail 5 "pip could not install the packages. Check the internet connection and run this file again."

echo [6/11] Checking for Google Chrome
set "CHROME="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "CHROME=1"
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "CHROME=1"
if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "CHROME=1"
if defined CHROME echo        Google Chrome found
if not defined CHROME echo        Chrome not found, installing the Playwright browser instead...
if not defined CHROME "%PY%" -m playwright install chromium
if errorlevel 1 call :fail 6 "The backup browser could not be installed."

echo [7/11] Writing run_bot.cmd
echo @echo off> "%DIR%\run_bot.cmd"
echo cd /d "%%~dp0">> "%DIR%\run_bot.cmd"
echo title RFQ Bot>> "%DIR%\run_bot.cmd"
echo "%PY%" rfq_bot.py %%*>> "%DIR%\run_bot.cmd"
if not exist "%DIR%\run_bot.cmd" call :fail 7 "Could not write run_bot.cmd"

echo [8/11] Registering the rfqbot:// link so the dashboard can start the bot
reg add "HKCU\Software\Classes\rfqbot" /ve /d "URL:RFQ Bot" /f >nul
reg add "HKCU\Software\Classes\rfqbot" /v "URL Protocol" /d "" /f >nul
reg add "HKCU\Software\Classes\rfqbot\shell\open\command" /ve /d "\"%DIR%\run_bot.cmd\" \"%%1\"" /f >nul
if errorlevel 1 call :fail 8 "Could not register the rfqbot:// link"

echo [9/11] Creating the desktop shortcut "RFQ Bot"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'RFQ Bot.lnk')); $s.TargetPath=(Join-Path $env:DIR 'run_bot.cmd'); $s.WorkingDirectory=$env:DIR; $s.Save()"
if errorlevel 1 echo        The shortcut could not be created. Start the bot from the dashboard instead.

echo [10/11] Testing the bot (it talks to the dashboard and does one quick hidden run)
cd /d "%DIR%"
"%PY%" rfq_bot.py --selftest
if errorlevel 1 echo        The self-test reported a problem. The bot is installed; details are in %DIR%\rfq_bot.log

echo [11/11] Done. Go back to the dashboard and click Run on this PC.
timeout /t 10 >nul
exit /b 0

:findpy
set "PY="
for /f "delims=" %%I in ('py -3 -c "import sys;print(sys.executable)" 2^>nul') do set "PY=%%I"
if defined PY call :checkpy
if defined PY exit /b 0
for /f "delims=" %%I in ('python -c "import sys;print(sys.executable)" 2^>nul') do set "PY=%%I"
if defined PY call :checkpy
if defined PY exit /b 0
for %%V in (313 312 311 310) do if not defined PY if exist "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe" set "PY=%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe"
if defined PY call :checkpy
exit /b 0

:checkpy
"%PY%" -c "import sys;sys.exit(0 if sys.version_info>=(3,10) else 1)" >nul 2>nul
if errorlevel 1 set "PY="
exit /b 0

:fail
echo.
echo   SETUP STOPPED at step %~1: %~2
echo.
pause
exit 1
`;
