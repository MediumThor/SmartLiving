import test from 'node:test';
import assert from 'node:assert/strict';
import { getFirestore } from 'firebase-admin/firestore';
import { buildLesson, registrationView } from './lessons.js';
import { calendar, checkConflicts, deliveryEvent, lessonEvents } from './schedule.js';
import { buildDelivery, deliveryInquiry, invoiceEmail } from './deliveries.js';
import { canReadCalendar } from './bookings.js';
import { customerEmail, previewId, registrationLink } from './customerEmail.js';
import { bookingCalendar, getSchedule, listLessons, manageCalendar, openLessonRegistration, publishCharter, saveLesson,
  sendLessonInvite, submitLessonRegistration, submitDeliveryInquiry, listDeliveries, saveDelivery,
  previewDeliveryInvoice, sendDeliveryInvoice } from './index.js';

const student = { id: 'seat', name: 'Example', phone: '', email: 'example@example.org', paid: 50 };
const lesson = {
  id: 'class1', revision: 0, course: '101 Basic Keelboat', startDate: '2027-03-13', endDate: '2027-03-14',
  startTime: '09:00', endTime: '15:00', timeZone: 'America/Chicago', location: 'Dock 3',
  price: 375, deposit: 100, capacity: 3, students: [student], status: 'pending',
};

test('daily teaching hours keep local time across DST and leave evenings free', () => {
  const events = lessonEvents(lesson);
  assert.equal(events.length, 2);
  assert.equal(events[1].start - events[0].start, 23 * 3600000);
  const other = { id: 'other', kind: 'charter', start: events[0].end, end: events[1].start };
  checkConflicts([other], events);
  assert.throws(() => checkConflicts([{ ...other, end: other.end + 1 }], events), /Overlaps/);
  assert.throws(() => lessonEvents({ ...lesson, startTime: '02:30' }));
  assert.throws(() => lessonEvents({ ...lesson, endDate: '2027-03-30' }));
  assert.throws(() => lessonEvents({ ...lesson, timeZone: 'bad' }));
});

test('calendar is private, stable across edits, UTC and CRLF folded', () => {
  const events = lessonEvents({ ...lesson, course: '106 Advanced Cruising & Seamanship' });
  const feed = calendar([...events, { ...events[0], uid: 'charter-long'.repeat(12), kind: 'charter', title: 'Private notes' }]);
  assert.match(feed, /DTSTART:20270313T150000Z\r\n/);
  assert.match(feed, /DTSTART:20270314T140000Z\r\n/);
  assert.match(feed, /STATUS:TENTATIVE/);
  assert.doesNotMatch(feed, /Dock|Example|example.org|Private notes/);
  assert.ok(feed.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  assert.equal(events[0].uid, lessonEvents({ ...lesson, startTime: '10:00' })[0].uid);
  assert.ok(feed.endsWith('END:VCALENDAR\r\n'));
});

test('capacity, payment and email limits; invitation scope, rescheduling and cancellation', () => {
  for (const patch of [{ capacity: 0 }, { deposit: 400 }, { price: 100.001 }, { students: [{ ...student, paid: -1 }] },
    { students: [student, { ...student, id: 'second' }] }, { capacity: 1, students: [student, { ...student, id: 'b', email: 'b@example.org' }] }]) {
    assert.throws(() => buildLesson({ ...lesson, ...patch }));
  }
  const saved = buildLesson(lesson);
  const { token } = saved.students[0];
  const view = registrationView(saved, token);
  assert.equal(view.name, student.name);
  assert.equal(view.students, undefined);
  assert.equal(view.paid, undefined);
  assert.throws(() => buildLesson(lesson, saved));
  for (const patch of [{ startTime: '10:00' }, { status: 'cancelled' }, { students: [{ ...student, email: 'b@example.org' }] }]) {
    assert.throws(() => registrationView(buildLesson({ ...saved, ...patch }, saved), token));
  }
});

test('operator actions require sign-in', async () => {
  for (const call of [listLessons, saveLesson, sendLessonInvite, getSchedule, manageCalendar, publishCharter,
    listDeliveries, saveDelivery, previewDeliveryInvoice, sendDeliveryInvoice]) {
    await assert.rejects(call.run({ data: {} }), { code: 'permission-denied' });
  }
});

test('emulator: inbox to roster, invitation, signed record, schedule, conflict protection and feed revocation',
  { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async t => {
    assert.match(process.env.FIRESTORE_EMULATOR_HOST, /^(localhost|127\.0\.0\.1):\d+$/);
    assert.equal(process.env.GCLOUD_PROJECT, 'demo-smart-living');
    const db = getFirestore();
    const auth = { uid: 'operator' };
    const call = (fn, data = {}) => fn.run({ auth, data });
    await db.doc('operators/operator').set({ name: 'Test' });
    const inquiry = db.doc('lessonInquiries/source');
    await inquiry.set({ name: student.name, email: student.email, lessonType: lesson.course, phone: '', status: 'new' });
    const original = await call(listLessons, { inquiryId: 'source' });
    assert.equal(original.inquiry.name, student.name);
    const saved = await call(saveLesson, { ...lesson, students: [
      { ...student, inquiryId: 'source' }, { ...student, id: 'other', email: 'other@example.org' },
    ] });
    assert.equal((await inquiry.get()).get('lessonId'), saved.id);
    const invitation = { id: saved.id, token: saved.students[0].token };
    const view = await openLessonRegistration.run({ data: invitation });
    process.env.RESEND_API_KEY = 'local-only';
    process.env.MAIL_FROM = 'from@example.org';
    process.env.CAPTAIN_EMAIL = 'captain@example.org';
    process.env.SITE_ORIGIN = 'https://example.org';
    const mock = t.mock.method(globalThis, 'fetch', async () => ({ ok: true }));
    const preview = customerEmail({
      source: 'lessons', fields: { ...saved, name: student.name }, email: student.email,
      link: registrationLink(process.env.SITE_ORIGIN, 'lessons', saved.id, invitation.token),
    });
    const request = { ...invitation, studentId: student.id, requestId: crypto.randomUUID() };
    await assert.rejects(call(sendLessonInvite, request));
    await call(sendLessonInvite, { ...request, previewId: await previewId(preview) });
    const email = JSON.parse(mock.mock.calls[0].arguments[1].body);
    assert.equal(email.html, preview.html);
    assert.match(email.html, /Complete registration &amp; waiver/);
    assert.doesNotMatch(email.html, /other@example.org/);
    assert.equal(email.to, student.email);
    assert.ok(email.text.includes(`/lesson-registration/${saved.id}#${invitation.token}`));
    mock.mock.restore();
    const registration = { ...invitation, revision: view.revision, signature: student.name, agree: true,
      emergencyName: 'Family', phone: '5555555555', emergencyPhone: '5555555556', experience: 'New' };
    await assert.rejects(submitLessonRegistration.run({ data: { ...registration, agree: false } }));
    await submitLessonRegistration.run({ data: registration });
    await assert.rejects(submitLessonRegistration.run({ data: registration }));
    await submitLessonRegistration.run({ data: { ...registration, token: saved.students[1].token } });
    const current = (await call(listLessons)).lessons[0];
    assert.equal(current.students[0].registration.signature, student.name);
    assert.equal((await db.collection('lessons/class1/signedRegistrations').get()).size, 2);
    const charter = { id: 'charter', status: 'new', revision: 0, lockedFields: {
      charterStartDate: lesson.startDate, charterEndDate: lesson.startDate, charterStartTime: '10:00',
      charterEndTime: '11:00', charterType: 'Half-Day', timeZone: lesson.timeZone,
      email: student.email, addOns: {}, partySize: 1, totalAmount: 100, depositDue: 10,
    } };
    await assert.rejects(call(publishCharter, charter), { code: 'already-exists' });
    await call(saveLesson, { ...current, status: 'cancelled' });
    assert.equal((await inquiry.get()).get('lessonId'), null);
    assert.equal((await call(getSchedule)).events.length, 0);
    const simultaneous = await Promise.allSettled([call(publishCharter, charter), call(publishCharter, { ...charter, id: 'alt' })]);
    assert.equal(simultaneous.filter(r => r.status === 'fulfilled').length, 1);
    await assert.rejects(call(saveLesson, { ...lesson, id: 'second' }), { code: 'already-exists' });
    const agenda = await call(getSchedule);
    assert.equal(agenda.events.length, 1);
    assert.equal(agenda.events[0].title, 'Half-Day');
    const access = await call(manageCalendar, { action: 'create' });
    assert.ok(await canReadCalendar(db, access.token));
    const response = {
      set(name, value) { this[name] = value; return this; },
      send(body) { this.body = body; },
    };
    await bookingCalendar({ method: 'GET', path: `/${access.token}.ics` }, response);
    assert.match(response['Content-Type'], /^text\/calendar/);
    assert.match(response.body, /SUMMARY:Sailing charter/);
    assert.doesNotMatch(response.body, /Example|Dock|example.org|Basic Keelboat/);
    const replacement = await call(manageCalendar, { action: 'create' });
    assert.equal(await canReadCalendar(db, access.token), false);
    await call(manageCalendar, { action: 'revoke' });
    assert.equal(await canReadCalendar(db, replacement.token), false);
  });

const delivery = {
  id: 'passage', revision: 0, name: student.name, email: student.email, phone: '',
  vessel: 'Catalina <36>', pickup: 'Dock A', destination: 'Port B', startDate: '2027-05-01', endDate: '2027-05-03',
  startTime: '11:00', endTime: '09:00', timeZone: 'America/Chicago', status: 'pending',
  charges: [{ description: 'Delivery', amount: 1000.10 }, { description: 'Fuel & oil', amount: 20.20 }],
  paid: 100, dueDate: '', instructions: 'Reply for instructions.',
};

test('delivery inquiry, continuous overnight booking, private calendar and invoice calculations', () => {
  const source = deliveryInquiry({ ...delivery, message: 'Flexible' });
  assert.equal(source.status, 'new');
  assert.equal(source.delivery.pickup, delivery.pickup);
  assert.equal(source.paid, undefined);
  assert.throws(() => deliveryInquiry({ ...delivery, message: '', endDate: '2027-04-01' }));
  const record = buildDelivery(delivery);
  const event = deliveryEvent(record);
  assert.equal(event.end - event.start, 46 * 3600000);
  assert.match(calendar([event]), /SUMMARY:Boat delivery/);
  assert.doesNotMatch(calendar([event]), /Dock A|Port B|Catalina|Example|920/);
  const mail = invoiceEmail(record);
  assert.equal(record.balance, 920.30);
  assert.match(mail.html, /Catalina &lt;36&gt;/);
  assert.match(mail.html, /Fuel &amp; oil/);
  assert.match(mail.text, /Balance due \(USD\): \$920\.30/);
  assert.match(invoiceEmail({ ...record, balance: 0 }).html, /Paid in full/);
  assert.throws(() => invoiceEmail({ ...record, status: 'cancelled' }));
  assert.throws(() => invoiceEmail({ ...record, total: 0 }));
  for (const patch of [{ paid: 1020.31 }, { charges: [] }, { paid: -1 }, { paid: 1.111 }, { dueDate: '2027-02-30' },
    { endDate: delivery.startDate }, { timeZone: 'Bad' }, { email: 'invalid' }, { charges: [{ description: 'Fuel', amount: -1 }] }]) {
    assert.throws(() => buildDelivery({ ...delivery, ...patch }));
  }
});

test('emulator: delivery inquiry to booking, conflict checks, preview, retry and accepted email',
  { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async t => {
    assert.match(process.env.FIRESTORE_EMULATOR_HOST, /^(localhost|127\.0\.0\.1):\d+$/);
    assert.equal(process.env.GCLOUD_PROJECT, 'demo-smart-living');
    const db = getFirestore();
    await db.doc('operators/captain').set({ name: 'Test' });
    const call = (fn, data = {}) => fn.run({ auth: { uid: 'captain' }, data });
    await submitDeliveryInquiry.run({ data: { ...delivery, message: 'Check the rigging' } });
    const source = (await db.collection('contactMessages').where('subject', '==', 'Boat Deliveries').get()).docs[0];
    const inquiryId = source.id;
    const { inquiry } = await call(listDeliveries, { inquiryId });
    assert.equal(inquiry.destination, delivery.destination);
    await assert.rejects(call(saveDelivery, { ...delivery, inquiryId, email: 'other@example.org' }));
    const saved = await call(saveDelivery, { ...delivery, inquiryId });
    assert.equal((await source.ref.get()).get('deliveryId'), saved.id);
    await assert.rejects(call(saveDelivery, { ...delivery, id: 'duplicate', inquiryId }));
    await assert.rejects(call(saveDelivery, delivery));
    const other = { ...lesson, id: 'overlap', startDate: '2027-05-02', endDate: '2027-05-02' };
    await assert.rejects(call(saveLesson, other), { code: 'already-exists' });
    assert.ok((await call(getSchedule)).events.some(e => e.kind === 'delivery'));
    process.env.RESEND_API_KEY = 'local-only';
    process.env.MAIL_FROM = 'from@example.org';
    process.env.CAPTAIN_EMAIL = 'captain@example.org';
    const mock = t.mock.method(globalThis, 'fetch', async () => ({ ok: true }));
    const { id } = saved;
    await assert.rejects(call(sendDeliveryInvoice, { id }));
    const old = await call(previewDeliveryInvoice, saved);
    const updated = await call(saveDelivery, { ...saved, paid: 200 });
    await assert.rejects(call(sendDeliveryInvoice, { id, previewId: old.previewId }));
    await assert.rejects(call(previewDeliveryInvoice, saved));
    const preview = await call(previewDeliveryInvoice, updated);
    assert.equal(mock.mock.calls.length, 0);
    const request = { id, previewId: preview.previewId, to: 'other@example.org', html: 'ignored' };
    mock.mock.mockImplementationOnce(async () => ({ ok: false, status: 503 }));
    await assert.rejects(call(sendDeliveryInvoice, request));
    assert.equal((await call(listDeliveries)).deliveries[0].lastInvoice, null);
    const receipt = await call(sendDeliveryInvoice, request);
    assert.equal(receipt.to, delivery.email);
    const [first, retry] = mock.mock.calls.map(c => c.arguments[1]);
    assert.equal(first.headers['Idempotency-Key'], retry.headers['Idempotency-Key']);
    const mail = JSON.parse(retry.body);
    assert.equal(mail.to, delivery.email);
    assert.equal(mail.html, preview.html);
    assert.equal(mail.subject, preview.subject);
    assert.match(mail.text, /\$820\.30/);
    await assert.rejects(call(sendDeliveryInvoice, request));
    assert.equal(mock.mock.calls.length, 2);
    mock.mock.restore();
    assert.deepEqual((await call(listDeliveries)).deliveries[0].lastInvoice, receipt);
    await call(saveDelivery, { ...updated, status: 'cancelled' });
    await call(saveLesson, other);
    assert.ok(!(await call(getSchedule)).events.some(e => e.kind === 'delivery'));
  });
