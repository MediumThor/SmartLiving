import { randomUUID } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import courses from './courses.json' with { type: 'json' };
import { validEmail } from './agreement.js';
import { lessonEvents, reserve } from './schedule.js';

const waiver = 'I understand that sailing and boating involve risks including falls, motion sickness, changing weather and injury. I agree to follow the captain’s safety instructions, confirm I am physically able to participate, and voluntarily assume these risks. I release the vessel, captain and crew from liability for injury, loss or damage except in cases of gross negligence or willful misconduct.';
const details = ['course', 'startDate', 'endDate', 'startTime', 'endTime', 'timeZone', 'location', 'price', 'deposit'];
const active = lesson => ['pending', 'confirmed'].includes(lesson?.status);

function requireValid(condition, message) {
  if (!condition) throw new HttpsError('invalid-argument', message);
}

function text(value, max, optional = false) {
  requireValid(typeof value === 'string' && value.length <= max && (optional || value.trim()),
    'Check the required fields and their lengths.');
  return value.trim();
}

function amount(value, max) {
  requireValid(Number.isFinite(value) && value >= 0 && value <= max && Math.round(value * 100) / 100 === value,
    'Check the price, deposit and payments. Use dollars and cents up to the course price.');
  return value;
}

export function buildLesson(input, previous) {
  if ((previous?.revision ?? 0) !== input.revision) {
    throw new HttpsError('failed-precondition', 'The roster or lesson changed. Refresh before saving.');
  }
  requireValid(courses.some(c => c.name === input.course), 'Select a course.');
  requireValid(['pending', 'confirmed', 'completed', 'cancelled'].includes(input.status), 'Select a status.');
  requireValid(Number.isInteger(input.capacity) && input.capacity >= 1 && input.capacity <= 30
    && Array.isArray(input.students) && input.students.length <= input.capacity, 'Check the class size and available seats.');
  const lesson = {
    id: input.id, revision: input.revision + 1, course: input.course, capacity: input.capacity, status: input.status,
    startDate: text(input.startDate, 10), endDate: text(input.endDate, 10),
    startTime: text(input.startTime, 5), endTime: text(input.endTime, 5),
    timeZone: text(input.timeZone, 100), location: text(input.location, 500),
    price: amount(input.price, 1000000), deposit: amount(input.deposit, input.price), updatedAt: Date.now(),
  };
  lessonEvents(lesson);
  const changed = details.some(key => previous?.[key] !== lesson[key]);
  const emails = new Set();
  const ids = new Set();
  const sources = new Set();
  lesson.students = input.students.map(row => {
    requireValid(typeof row?.id === 'string' && /^[\w-]{1,128}$/.test(row.id) && !ids.has(row.id), 'Invalid student ID.');
    ids.add(row.id);
    const student = {
      id: row.id, name: text(row.name, 200), email: text(row.email, 254).toLowerCase(),
      phone: text(row.phone ?? '', 60, true), paid: amount(row.paid, lesson.price),
    };
    requireValid(validEmail(student.email) && !emails.has(student.email), 'Use a unique, valid email for each student.');
    emails.add(student.email);
    if (row.inquiryId) {
      requireValid(typeof row.inquiryId === 'string' && /^[\w-]{1,128}$/.test(row.inquiryId) &&
        !sources.has(row.inquiryId), 'Check the linked inquiry.');
      sources.add(row.inquiryId);
      student.inquiryId = row.inquiryId;
    }
    const old = previous?.students.find(s => s.id === student.id);
    const same = !changed && old?.email === student.email && old.name === student.name;
    if (same && old.registration) student.registration = old.registration;
    else if (active(lesson)) {
      student.token = same && old.token ? old.token : randomUUID();
      // Another student signing or a payment update must not invalidate a form in progress.
      student.inviteRevision = same && old.token ? old.inviteRevision : lesson.revision;
      if (same && old.emailedAt) student.emailedAt = old.emailedAt;
    }
    return student;
  });
  return lesson;
}

export async function storeLesson(db, ref, input, fallbackZone) {
  return db.runTransaction(async tx => {
    const previous = (await tx.get(ref)).data();
    const lesson = buildLesson(input, previous);
    const links = record => new Set(record && record.status !== 'cancelled'
      ? record.students.map(s => s.inquiryId).filter(Boolean) : []);
    const before = links(previous);
    const after = links(lesson);
    const inquiries = [...new Set([...before, ...after])].filter(id => before.has(id) !== after.has(id));
    const records = await Promise.all(inquiries.map(id => tx.get(db.collection('lessonInquiries').doc(id))));
    if (lesson.status !== 'cancelled') await reserve(db, tx, lessonEvents(lesson), fallbackZone);
    for (const record of records) {
      if (after.has(record.id)) {
        if (!record.exists || (record.get('lessonId') && record.get('lessonId') !== ref.id)) {
          throw new HttpsError('failed-precondition', 'This inquiry is unavailable or already booked. Refresh the inbox.');
        }
        tx.update(record.ref, { lessonId: ref.id, status: 'completed' });
      } else if (record.exists && record.get('lessonId') === ref.id) {
        tx.update(record.ref, { lessonId: null, status: 'read' });
      }
    }
    tx.set(ref, lesson);
    return lesson;
  });
}

export function registrationView(lesson, token) {
  const student = active(lesson) && typeof token === 'string' && token && lesson.students.find(s => s.token === token);
  if (!student) throw new HttpsError('failed-precondition', 'Registration unavailable.');
  const { name, email, phone } = student;
  const terms = Object.fromEntries(details.map(key => [key, lesson[key]]));
  return { ...terms, name, email, phone, revision: student.inviteRevision, waiver };
}

export async function registerStudent(db, ref, input) {
  await db.runTransaction(async tx => {
    const lesson = (await tx.get(ref)).data();
    const view = registrationView(lesson, input.token);
    if (input.revision !== view.revision) throw new HttpsError('failed-precondition', 'Please reload and review the current lesson.');
    const student = lesson.students.find(s => s.token === input.token);
    const registration = {
      signature: text(input.signature, 200), phone: text(input.phone, 60),
      emergencyName: text(input.emergencyName, 200), emergencyPhone: text(input.emergencyPhone, 60),
      experience: text(input.experience, 200), signedAt: new Date().toISOString(), waiver,
    };
    requireValid(input.agree === true && [registration.phone, registration.emergencyPhone]
      .every(phone => phone.replace(/\D/g, '').length >= 10), 'Accept the waiver and check both phone numbers.');
    student.registration = registration;
    student.phone = registration.phone;
    delete student.token;
    delete student.inviteRevision;
    // Keep the exact signed terms even if Brian later reschedules or removes a seat.
    tx.create(ref.collection('signedRegistrations').doc(), { ...view, ...registration, studentId: student.id });
    tx.update(ref, { students: lesson.students, revision: lesson.revision + 1 });
  });
  return { submitted: true };
}
