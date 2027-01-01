/** INNOVIXA backend: Google sign-in, chat by email, tester requests. Data lives in a Google Sheet.
 *  Script properties needed: OWNER_EMAIL, GOOGLE_CLIENT_ID. Then run setup() once. */
const SHEETS = {
  Logins: ['Time', 'Name', 'Email'],
  Testers: ['Time', 'Play Store email', 'App', 'Name', 'Login email', 'Added to Play Console?'],
  Messages: ['Time', 'Thread', 'Email', 'Name', 'From', 'Message', 'Gmail ID']
};
const SESSION_DAYS = 7;
const MAX_MESSAGE = 1000;
const DAILY_MESSAGES = 20;

const props = () => PropertiesService.getScriptProperties();

function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach(name => {
    const sheet = book.getSheetByName(name) || book.insertSheet(name);
    if (sheet.getLastRow() === 0) sheet.appendRow(SHEETS[name]);
  });
  if (!props().getProperty('SECRET')) props().setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'checkReplies')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkReplies').timeBased().everyMinutes(1).create();
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.action === 'login') return reply(login(data));
    const user = readSession(data.session);
    if (!user) return reply({ ok: false, error: 'signin' });
    if (data.action === 'send') return reply(locked(() => sendMessage(user, data)));
    if (data.action === 'messages') return reply({ ok: true, messages: history(user.email) });
    if (data.action === 'tester') return reply(locked(() => addTester(user, data)));
    return reply({ ok: false, error: 'Unknown request' });
  } catch (error) {
    console.error(error);
    return reply({ ok: false, error: 'Something went wrong. Please try again.' });
  }
}

function reply(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON);
}

function locked(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return work(); } finally { lock.releaseLock(); }
}

/* Sheet helpers. safe() stops visitors from injecting spreadsheet formulas. */
const safe = value => /^[=+\-@\t\r]/.test(String(value)) ? "'" + value : value;
const sheet = name => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
const append = (name, row) => sheet(name).appendRow(row.map(v => v instanceof Date ? v : safe(v)));
const rows = name => sheet(name).getDataRange().getValues().slice(1);

/* Sign-in */
function login(data) {
  const response = UrlFetchApp.fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(data.credential || ''),
    { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) return { ok: false, error: 'Sign-in failed. Please try again.' };
  const token = JSON.parse(response.getContentText());
  if (token.aud !== props().getProperty('GOOGLE_CLIENT_ID') || String(token.email_verified) !== 'true') {
    return { ok: false, error: 'Sign-in failed. Please try again.' };
  }
  const user = { email: token.email, name: token.name || token.email, exp: Date.now() + SESSION_DAYS * 864e5 };
  append('Logins', [new Date(), user.name, user.email]);
  const body = Utilities.base64EncodeWebSafe(JSON.stringify(user), Utilities.Charset.UTF_8);
  return { ok: true, session: body + '.' + sign(body), name: user.name, email: user.email };
}

function sign(text) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, props().getProperty('SECRET')));
}

function readSession(session) {
  const parts = String(session || '').split('.');
  if (parts.length !== 2 || sign(parts[0]) !== parts[1]) return null;
  const user = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  return user.exp > Date.now() ? user : null;
}

/* Chat */
function threadId(email) {
  return sign('thread:' + email).replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
}

function history(email) {
  return rows('Messages')
    .filter(r => r[2] === email)
    .slice(-50)
    .map(r => ({ time: new Date(r[0]).getTime(), from: r[4], text: String(r[5]) }));
}

function sendMessage(user, data) {
  const text = String(data.text || '').trim();
  if (!text) return { ok: false, error: 'Write a message first.' };
  if (text.length > MAX_MESSAGE) return { ok: false, error: 'Please keep it under ' + MAX_MESSAGE + ' characters.' };
  const today = rows('Messages').filter(r => r[2] === user.email && r[4] === 'user' && Date.now() - new Date(r[0]).getTime() < 864e5);
  if (today.length >= DAILY_MESSAGES) return { ok: false, error: 'Daily message limit reached. Try again tomorrow.' };

  const thread = threadId(user.email);
  const owner = props().getProperty('OWNER_EMAIL');
  MailApp.sendEmail({
    to: owner,
    replyTo: owner,
    name: 'INNOVIXA chat',
    subject: 'Website chat from ' + user.name.replace(/[\r\n\[\]]/g, '') + ' [IVX-' + thread + ']',
    body: text + '\n\nFrom: ' + user.name + ' <' + user.email + '>\n' +
      'Reply to this email to answer. Your reply appears in their website chat and is emailed to them.'
  });
  append('Messages', [new Date(), thread, user.email, user.name, 'user', text, '']);
  return { ok: true, messages: history(user.email) };
}

/* Runs every minute: copies your email replies into the chat and emails the visitor. */
function checkReplies() {
  locked(() => {
    const owner = props().getProperty('OWNER_EMAIL').toLowerCase();
    const all = rows('Messages');
    const done = {};
    all.forEach(r => { if (r[6]) done[r[6]] = true; });

    GmailApp.search('subject:IVX newer_than:7d', 0, 50).forEach(conversation => {
      conversation.getMessages().forEach(message => {
        const match = message.getSubject().match(/^re:.*\[IVX-([A-Za-z0-9]+)\]/i);
        const from = message.getFrom().toLowerCase();
        const address = (from.match(/<([^>]+)>/) || [null, from])[1].trim();
        if (!match || address !== owner || done[message.getId()] || message.isDraft()) return;
        const person = all.find(r => r[1] === match[1]);
        const text = stripQuoted(message.getPlainBody());
        if (!person || !text) return;
        append('Messages', [message.getDate(), match[1], person[2], person[3], 'owner', text, message.getId()]);
        done[message.getId()] = true;
        MailApp.sendEmail({
          to: person[2],
          name: 'INNOVIXA',
          replyTo: owner,
          subject: 'INNOVIXA replied to your message',
          body: text + '\n\nOpen the chat on the INNOVIXA website to continue.'
        });
      });
    });
  });
}

function stripQuoted(body) {
  const lines = [];
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*>/.test(line) || /^On .*\d{4}.*(wrote:|<[^>]*)$/.test(line) ||
        /^-{2,}\s*Original Message/i.test(line) || line.trim() === '--') break;
    lines.push(line);
  }
  return lines.join('\n').trim().slice(0, 4000);
}

/* Tester requests */
function addTester(user, data) {
  const email = String(data.playEmail || '').trim().toLowerCase();
  const app = String(data.app || '').trim().slice(0, 80);
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) || email.length > 120) return { ok: false, error: 'Enter a valid email address.' };
  if (!app) return { ok: false, error: 'Choose an app.' };
  const existing = rows('Testers');
  if (existing.some(r => String(r[1]) === email && String(r[2]) === app)) return { ok: true, already: true };
  if (existing.filter(r => r[4] === user.email && Date.now() - new Date(r[0]).getTime() < 864e5).length >= 5) {
    return { ok: false, error: 'Too many requests today. Try again tomorrow.' };
  }
  append('Testers', [new Date(), email, app, user.name, user.email, '']);
  MailApp.sendEmail({
    to: props().getProperty('OWNER_EMAIL'),
    name: 'INNOVIXA testers',
    subject: 'New tester for ' + app.replace(/[\r\n]/g, ' '),
    body: 'Add this email in Play Console: ' + email + '\nApp: ' + app + '\nName: ' + user.name
  });
  return { ok: true };
}
