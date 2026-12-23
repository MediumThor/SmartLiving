import test from 'node:test';
import assert from 'node:assert/strict';
import { guestView, submission } from './agreement.js';
import { customerEmail, previewId, registrationLink } from './customerEmail.js';
import { charterInvoice, invoiceEmail } from './charterInvoice.js';
import { openAgreement, submitAgreement, sendCustomerMail, registrationReceived, charterInquiryReceived, contactReceived, lessonInquiryReceived } from './index.js';
import { getFirestore } from 'firebase-admin/firestore';

const record = {
  status: 'sent', linkToken: 'private', revision: 4, guestEmail: 'guest@example.org',
  inquiryId: 'original', adminSummary: 'operator only', guestData: {},
  lockedFields: {
    partySize: 2, charterType: 'Six-Day', charterStartDate: '2027-02-08', charterEndDate: '2027-02-13',
    charterStartTime: '12:00', charterEndTime: '12:00', charterFee: 500, addOns: { sup: 12.5 },
  },
};
const input = {
  id: 'abc', token: 'private', revision: '4',
  guest: {
    fullName: ' Test Guest ', phone: '5555555555', emgName: 'Contact', emgPhone: '5555555555',
    email: 'ignored@example.org', experience: 'First time', guests: ['Second'], agreeWaiver: true,
    agreePolicies: true, address: '', allergies: '', medical: 'private', notes: '', emgRelation: '',
    charterStartTime: '14:30', charterEndTime: '09:00', totalAmount: 1,
  },
};

test('only an active invitation opens; existing sent links still work', () => {
  const view = guestView({ ...record, linkToken: undefined }, '');
  assert.equal(view.lockedFields.charterStartTime, '12:00');
  assert.equal(view.lockedFields.charterEndTime, '12:00');
  assert.equal(view.adminSummary, undefined);
  assert.throws(() => guestView(record, ''));
  for (const status of ['draft', 'completed']) assert.throws(() => guestView({ ...record, status }, 'private'));
  assert.throws(() => guestView({ ...record, guestData: { fullName: 'Guest' } }, 'private'));
});

test('submission accepts guest fields only, and requires current terms and both consents', () => {
  const data = submission(record, input);
  assert.equal(data.fullName, 'Test Guest');
  assert.equal(data.email, record.guestEmail);
  assert.equal(data.totalAmount, undefined);
  assert.equal(data.charterStartTime, undefined);
  assert.equal(data.charterEndTime, undefined);
  assert.throws(() => submission(record, { ...input, revision: '3' }));
  for (const change of [{ agreeWaiver: false }, { agreePolicies: false }, { guests: ['1', '2'] }]) {
    assert.throws(() => submission(record, { ...input, guest: { ...input.guest, ...change } }));
  }
});

function fixture(t) {
  const records = {
    'operators/brian': {},
    'charterRegistrations/abc': structuredClone(record),
    'charterInquiries/original': { status: 'new', email: record.guestEmail, message: 'When do we board?' },
  };
  const db = getFirestore();
  t.mock.method(db, 'collection', name => ({ doc(id) {
    const path = `${name}/${id}`;
    return { path, get: async () => ({ exists: path in records, data: () => records[path] }) };
  } }));
  t.mock.method(db, 'runTransaction', async run => run({
    get: ref => ref.get(),
    update: (ref, patch) => Object.assign(records[ref.path], patch),
  }));
  const emails = [];
  process.env.RESEND_API_KEY = 'test-only';
  process.env.MAIL_FROM = 'from@example.org';
  process.env.CAPTAIN_EMAIL = 'brian@example.org';
  process.env.SITE_ORIGIN = 'https://example.org';
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    emails.push(JSON.parse(options.body));
    return { ok: true };
  });
  return { records, emails };
}

test('guest submits once; linked inquiry and registration close together', async t => {
  const { records } = fixture(t);
  assert.equal((await openAgreement.run({ data: input })).revision, '4');
  await submitAgreement.run({ data: input });
  assert.equal(records['charterInquiries/original'].status, 'completed');
  assert.equal(records['charterRegistrations/abc'].lockedFields.charterEndTime, '12:00');
  await assert.rejects(submitAgreement.run({ data: input }));
});

test('invites and replies require an operator and use the recorded recipient', async t => {
  const { records, emails } = fixture(t);
  const data = { source: 'charterRegistrations', email: record.guestEmail, id: 'abc', requestId: crypto.randomUUID() };
  const auth = { uid: 'brian' };
  await assert.rejects(sendCustomerMail.run({ data }));
  await assert.rejects(sendCustomerMail.run({ auth: { uid: 'other' }, data }));
  await assert.rejects(sendCustomerMail.run({ auth, data: { ...data, email: 'other@example.org' } }));
  await assert.rejects(sendCustomerMail.run({ auth, data }), { code: 'failed-precondition' });
  const invite = customerEmail({ source: data.source, email: data.email, fields: record.lockedFields,
    link: registrationLink('https://example.org/', data.source, data.id, record.linkToken), message: 'Welcome, Sam & Lee!' });
  const approved = { ...data, message: 'Welcome, Sam & Lee!', previewId: await previewId(invite) };
  await assert.rejects(sendCustomerMail.run({ auth, data: { ...approved, message: 'Different note' } }));
  records['charterRegistrations/abc'].linkToken = 'changed';
  await assert.rejects(sendCustomerMail.run({ auth, data: approved }));
  records['charterRegistrations/abc'].linkToken = record.linkToken;
  assert.equal(emails.length, 0);
  await sendCustomerMail.run({ auth, data: approved });
  assert.equal(emails[0].html, invite.html);
  assert.equal(emails[0].subject, invite.subject);
  assert.match(emails[0].html, /Welcome, Sam &amp; Lee!/);
  assert.match(emails[0].html, /href="https:\/\/example.org\/charter-form\/abc#private"/);
  assert.ok(emails[0].text.includes('https://example.org/charter-form/abc#private'));
  const reply = { ...data, source: 'charterInquiries', id: 'original', message: 'Sunday afternoon.', requestId: crypto.randomUUID() };
  const preview = customerEmail({ ...reply, original: records['charterInquiries/original'].message });
  await sendCustomerMail.run({ auth, data: { ...reply, previewId: await previewId(preview), html: 'ignored' } });
  assert.equal(emails[1].html, preview.html);
  assert.doesNotMatch(preview.html, /charter-form|href=/);
  assert.equal(emails[1].to, record.guestEmail);
  assert.ok(emails[1].text.includes('When do we board?'));
  assert.equal(records['charterInquiries/original'].lastReply, 'Sunday afternoon.');
});

test('invoice email uses the saved billing address and only approved details, even after submission', async t => {
  const { records, emails } = fixture(t);
  const reg = records['charterRegistrations/abc'];
  Object.assign(reg.lockedFields, {
    yachtName: 'Wind & Waves', totalAmount: 512.5, depositDue: 100, balanceDue: 412.5,
    addOns: { sup: 12.5, snorkeling: 0 },
  });
  const auth = { uid: 'brian' };
  const message = 'Thanks <Sam>!';
  const request = async () => {
    const mail = invoiceEmail(charterInvoice({ ...reg, id: 'abc' }), message);
    return { id: 'abc', source: 'charterInvoice', email: mail.to, message, requestId: crypto.randomUUID(),
      previewId: await previewId(mail), html: 'ignored', totalAmount: 1 };
  };
  const data = await request();
  await assert.rejects(sendCustomerMail.run({ data }), { code: 'permission-denied' });
  await assert.rejects(sendCustomerMail.run({ auth, data: { ...data, email: 'other@example.org' } }));
  await assert.rejects(sendCustomerMail.run({ auth, data: { ...data, message: 'edited' } }));
  reg.status = 'draft';
  await assert.rejects(sendCustomerMail.run({ auth, data }));
  reg.status = 'sent';
  reg.lockedFields.totalAmount = 0;
  await assert.rejects(sendCustomerMail.run({ auth, data: await request() }));
  reg.lockedFields.totalAmount = 512.5;
  assert.equal(emails.length, 0);
  await sendCustomerMail.run({ auth, data });
  assert.ok(reg.invoiceEmailedAt);
  assert.equal(reg.emailedAt, undefined);
  assert.equal(reg.status, 'sent');
  reg.guestData = { ...input.guest, notes: 'guest-only', emgName: 'emergency-only' };
  reg.status = 'completed';
  await assert.rejects(sendCustomerMail.run({ auth, data }), { code: 'failed-precondition' });
  const updated = await request();
  reg.lockedFields.depositDue = 120;
  await assert.rejects(sendCustomerMail.run({ auth, data: updated }), { code: 'failed-precondition' });
  reg.lockedFields.depositDue = 100;
  await sendCustomerMail.run({ auth, data: updated });
  assert.equal(emails.length, 2);
  const mail = emails[1];
  assert.equal(mail.to, record.guestEmail);
  assert.equal(mail.reply_to, 'brian@example.org');
  assert.match(mail.subject, /Charter invoice INV-ABC-/);
  assert.match(mail.html, /Thanks &lt;Sam&gt;!/);
  assert.match(mail.html, /Wind &amp; Waves/);
  assert.match(mail.text, /Premium snorkeling gear: Included/);
  assert.match(mail.text, /Total \(USD\): \$512\.50/);
  assert.match(mail.text, /Balance after deposit: \$412\.50/);
  assert.doesNotMatch(JSON.stringify(mail), /private|operator only|guest-only|emergency-only|ignored|charter-form/);
});

test('escape customer and operator content; preserve readable plain text and legacy links', () => {
  const reply = customerEmail({ source: 'contactMessages', email: 'a@example.org', message: '<b>Hello</b>\nGood day',
    original: '<img src=x> & "Thanks"' });
  assert.match(reply.html, /&lt;b&gt;Hello&lt;\/b&gt;<br>Good day/);
  assert.doesNotMatch(reply.html, /<img/);
  assert.match(reply.text, /<img src=x>/);
  assert.equal(registrationLink('https://example.org', 'charterRegistrations', 'old'), 'https://example.org/charter-form/old');
});

test('notify Brian on three inquiry sources and only the transition to completed', async t => {
  const { records, emails } = fixture(t);
  const inquiry = { id: 'original', data: () => records['charterInquiries/original'] };
  for (const handler of [charterInquiryReceived, contactReceived, lessonInquiryReceived]) {
    await handler.run({ data: inquiry, id: 'test' });
  }
  const after = { data: () => ({ ...record, status: 'completed', guestData: input.guest }) };
  await registrationReceived.run({ data: { before: { data: () => record }, after }, id: 'test' });
  await registrationReceived.run({ data: { before: after, after }, id: 'later' });
  assert.equal(emails.length, 4);
  for (const [index, source] of ['charterInquiries', 'contactMessages', 'lessonInquiries'].entries()) {
    assert.ok(emails[index].text.includes(`?tab=inbox&thread=${source}:original`));
  }
  assert.ok(emails.every(email => email.to === 'brian@example.org'));
  assert.ok(!emails[3].text.includes('private'));
});
