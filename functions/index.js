import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { defineSecret, defineString } from 'firebase-functions/params';
import { guestView, isOpen, submission, validEmail } from './agreement.js';
import { storeLesson, registrationView, registerStudent } from './lessons.js';
import { deliveryInquiry, inquiryView, storeDelivery, previewInvoice, sendInvoice } from './deliveries.js';
import { schedule, calendar } from './schedule.js';
import { calendarAccess, canReadCalendar, publishTrip } from './bookings.js';
import { customerEmail, previewId, registrationLink } from './customerEmail.js';
import { charterInvoice, invoiceEmail } from './charterInvoice.js';

initializeApp();
const db = getFirestore();
const registrations = 'charterRegistrations';
const inboxes = {
  charterInquiries: { title: 'Charter inquiry' },
  lessonInquiries: { title: 'Lesson inquiry' },
  contactMessages: { title: 'Contact message' },
};
const key = defineSecret('RESEND_API_KEY');
const sender = defineString('MAIL_FROM');
const captain = defineString('CAPTAIN_EMAIL');
const site = defineString('SITE_ORIGIN', { default: 'https://www.briankendzor.com' });
const legacyZone = defineString('LEGACY_CHARTER_TIME_ZONE', { default: 'America/Tortola' });
const mailConfig = { secrets: [key], maxInstances: 5 };

function documentRef(source, id) {
  if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) throw new HttpsError('invalid-argument', 'Invalid record.');
  return db.collection(source).doc(id);
}

export const openAgreement = onCall(async ({ data }) => {
  const snapshot = await documentRef(registrations, data?.id).get();
  return guestView(snapshot.data(), data.token);
});

export const submitAgreement = onCall(async ({ data }) => {
  const ref = documentRef(registrations, data?.id);
  await db.runTransaction(async tx => {
    const record = (await tx.get(ref)).data();
    const guestData = submission(record, data);
    const inquiry = record.inquiryId ? documentRef('charterInquiries', record.inquiryId) : null;
    if (inquiry && (await tx.get(inquiry)).exists) tx.update(inquiry, { status: 'completed' });
    tx.update(ref, {
      guestData, status: 'completed', updatedAt: FieldValue.serverTimestamp(),
      linkToken: FieldValue.delete(),
    });
  });
  return { submitted: true };
});

async function deliver(id, email) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key.value()}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': id,
    },
    body: JSON.stringify({ from: sender.value(), ...email }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new HttpsError('unavailable', `Mail service returned ${response.status}.`);
}

function newInquiry(source) {
  const { title } = inboxes[source];
  return onDocumentCreated({ ...mailConfig, retry: true, document: `${source}/{id}` }, async event => {
    const data = event.data.data();
    const info = [data.name, data.email, data.phone, data.subject, data.lessonType, data.charterType,
      data.charterDate, data.partySize && `Guests: ${data.partySize}`, data.message]
      .filter(item => typeof item === 'string' && item).join('\n').slice(0, 8000);
    await deliver(`new-${source}-${event.id}`, {
      to: captain.value(), subject: `New ${data.subject === 'Boat Deliveries' ? 'boat delivery inquiry' : title.toLowerCase()} · Smart Living`,
      ...(validEmail(data.email) ? { reply_to: data.email } : {}),
      text: `Reply in your dashboard: ${site.value()}/admin/dashboard?tab=inbox&thread=${source}:${encodeURIComponent(event.data.id)}\n\n${info}`,
    });
  });
}

export const charterInquiryReceived = newInquiry('charterInquiries');
export const lessonInquiryReceived = newInquiry('lessonInquiries');
export const contactReceived = newInquiry('contactMessages');
export const registrationReceived = onDocumentUpdated({
  ...mailConfig, retry: true, document: `${registrations}/{id}`,
}, async event => {
  const after = event.data.after.data();
  if (after.status !== 'completed' || event.data.before.data().status === 'completed') return;
  // Do not email medical, emergency contact or waiver details.
  await deliver(`registration-${event.id}`, {
    to: captain.value(), subject: 'Charter registration received · Smart Living',
    text: `A guest submitted their charter agreement for ${after.lockedFields.charterStartDate || 'your trip'}.\n\nReview in your dashboard: ${site.value()}/admin/dashboard?tab=charters&view=registrations`,
  });
});

async function requireOperator(auth) {
  if (!auth || !(await db.collection('operators').doc(auth.uid).get()).exists) {
    throw new HttpsError('permission-denied', 'Operator access required.');
  }
}

async function deliverPreview(data, target) {
  const message = data.message ?? '';
  const reply = !target.link && !target.invoice;
  if (typeof message !== 'string' || message.length > (reply ? 5000 : 1500) ||
      (reply && !message.trim())) throw new HttpsError('invalid-argument', 'Check the email message.');
  const email = target.invoice ? invoiceEmail(target.invoice, message) : customerEmail({ ...target, message });
  if (data.previewId !== await previewId(email)) {
    throw new HttpsError('failed-precondition', 'The email changed. Refresh the record and preview it again.');
  }
  await deliver(`outbound-${data.requestId}`, { ...email, reply_to: captain.value() });
}

export const sendCustomerMail = onCall(mailConfig, async ({ auth, data }) => {
  await requireOperator(auth);
  const { source, id, requestId, message } = data ?? {};
  const billing = source === 'charterInvoice';
  if (typeof source !== 'string' || (!billing && source !== registrations && !Object.hasOwn(inboxes, source)) ||
      typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(requestId)) {
    throw new HttpsError('invalid-argument', 'Invalid request.');
  }
  const ref = documentRef(billing ? registrations : source, id);
  const snapshot = await ref.get();
  const record = snapshot.data();
  const invite = source === registrations;
  const invoice = billing && record ? charterInvoice({ ...record, id }) : null;
  const to = billing ? invoice?.email : invite ? record?.guestEmail : record?.email;
  if (!validEmail(to) || data.email !== to || invoice?.problem || (invite && !isOpen(record))) {
    throw new HttpsError('failed-precondition', 'Check the recipient and record status.');
  }
  await deliverPreview(data, invoice ? { invoice } : {
    source, email: to, original: record.message,
    ...(invite && { fields: record.lockedFields, link: registrationLink(site.value(), source, id, record.linkToken) }),
  });

  // Email acceptance is independent of recording its receipt. Never prompt a
  // duplicate send just because the record changed while the mail was in flight.
  try {
    await db.runTransaction(async tx => {
      const current = (await tx.get(ref)).data();
      if (!current) return;
      if (invoice) {
        if (current.revision !== record.revision) return;
        tx.update(ref, { invoiceEmailedAt: FieldValue.serverTimestamp() });
      } else if (invite) {
        if (!isOpen(current) || current.revision !== record.revision) return;
        tx.update(ref, { emailedAt: FieldValue.serverTimestamp() });
      } else {
        const seen = source === 'charterInquiries' ? 'contacted' : 'read';
        tx.update(ref, {
          lastReply: message.trim(), repliedAt: FieldValue.serverTimestamp(),
          ...(current.status === 'new' ? { status: seen } : {}),
        });
      }
    });
  } catch {
    console.warn('Could not record outgoing mail receipt.', requestId);
  }
  return { sent: true };
});

export const submitDeliveryInquiry = onCall({ maxInstances: 5 }, async ({ data }) => {
  await db.collection('contactMessages').add(deliveryInquiry(data));
  return { submitted: true };
});

export const listDeliveries = onCall(async ({ auth, data }) => {
  await requireOperator(auth);
  const result = await db.collection('deliveries').orderBy('startDate').get();
  const deliveries = result.docs.map(doc => doc.data());
  if (!data?.inquiryId) return { deliveries };
  const source = await documentRef('contactMessages', data.inquiryId).get();
  return { deliveries, inquiry: inquiryView(source) };
});

export const saveDelivery = onCall(async ({ auth, data }) => {
  await requireOperator(auth);
  return storeDelivery(db, documentRef('deliveries', data?.id), data, legacyZone.value());
});

export const previewDeliveryInvoice = onCall(async ({ auth, data }) => {
  await requireOperator(auth);
  return previewInvoice(db, documentRef('deliveries', data?.id), data.revision);
});

export const sendDeliveryInvoice = onCall(mailConfig, async ({ auth, data }) => {
  await requireOperator(auth);
  return sendInvoice(db, documentRef('deliveries', data?.id), data.previewId,
    (id, email) => deliver(id, { ...email, reply_to: captain.value() }));
});

export const listLessons = onCall(async ({ auth, data }) => {
  await requireOperator(auth);
  const result = await db.collection('lessons').orderBy('startDate').get();
  const lessons = result.docs.map(doc => doc.data());
  if (!data?.inquiryId) return { lessons };
  const source = await documentRef('lessonInquiries', data.inquiryId).get();
  if (!source.exists) throw new HttpsError('failed-precondition', 'This inquiry no longer exists.');
  const { name, email, phone, lessonType } = source.data();
  return { lessons, inquiry: { id: source.id, name, email, phone, lessonType } };
});

export const saveLesson = onCall(async ({ auth, data }) => {
  await requireOperator(auth);
  return storeLesson(db, documentRef('lessons', data?.id), data, legacyZone.value());
});

export const publishCharter = onCall(async ({ auth, data }) => {
  await requireOperator(auth);
  return publishTrip(db, documentRef(registrations, data?.id), data, legacyZone.value());
});

export const openLessonRegistration = onCall(async ({ data }) => {
  const lesson = await documentRef('lessons', data?.id).get();
  return registrationView(lesson.data(), data.token);
});

export const submitLessonRegistration = onCall(({ data }) =>
  registerStudent(db, documentRef('lessons', data?.id), data));

export const sendLessonInvite = onCall(mailConfig, async ({ auth, data }) => {
  await requireOperator(auth);
  const ref = documentRef('lessons', data?.id);
  const lesson = (await ref.get()).data();
  const view = registrationView(lesson, data.token);
  if (!lesson.students.some(s => s.id === data.studentId && s.token === data.token) ||
    !/^[a-f0-9-]{36}$/.test(data.requestId)) throw new HttpsError('failed-precondition', 'Refresh the roster.');
  await deliverPreview(data, {
    source: 'lessons', email: view.email, fields: view,
    link: registrationLink(site.value(), 'lessons', ref.id, data.token),
  });
  try {
    await db.runTransaction(async tx => {
      const current = (await tx.get(ref)).data();
      const student = current?.students.find(s => s.token === data.token);
      if (!student) return;
      student.emailedAt = new Date().toISOString();
      tx.update(ref, { students: current.students });
    });
  } catch {
    console.warn('Could not record lesson invitation receipt.', data.requestId);
  }
  return { sent: true };
});

export const getSchedule = onCall(async ({ auth }) => {
  await requireOperator(auth);
  return { ...await schedule(db, legacyZone.value()), fallbackZone: legacyZone.value() };
});

export const manageCalendar = onCall(async ({ auth, data }) => {
  if (!auth) throw new HttpsError('permission-denied', 'Operator access required.');
  return calendarAccess(db, auth.uid, data?.action);
});

export const bookingCalendar = onRequest({ maxInstances: 5 }, async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const token = /^\/([a-f0-9]{64})\.ics$/.exec(req.path)?.[1];
  if (!['GET', 'HEAD'].includes(req.method) || !token || !(await canReadCalendar(db, token))) {
    res.status(404).end();
    return;
  }
  const { events } = await schedule(db, legacyZone.value());
  res.set('Content-Type', 'text/calendar; charset=utf-8').send(calendar(events));
});
