import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { validEmail } from './agreement.js';
import { charterEvent, reserve } from './schedule.js';

export async function publishTrip(db, ref, input, fallbackZone) {
  const fields = input.lockedFields;
  if (!fields || !validEmail(fields.email) || !fields.timeZone || !fields.charterStartDate || !fields.charterEndDate ||
    !Number.isInteger(fields.partySize) || fields.partySize < 1 || fields.partySize > 14 ||
    !Number.isFinite(fields.totalAmount) || fields.totalAmount < 0 || fields.totalAmount >= 100000000 ||
    !Number.isFinite(fields.depositDue) || fields.depositDue < 0 || fields.depositDue > fields.totalAmount ||
    !fields.addOns || Object.keys(fields.addOns).some(k => !['scuba', 'snorkeling', 'sup', 'starlink'].includes(k)) ||
    Object.keys(fields).length > 64 || JSON.stringify(fields).length > 50000) {
    throw new HttpsError('invalid-argument', 'Check the charter itinerary, contact details and amounts.');
  }
  return db.runTransaction(async tx => {
    const prior = (await tx.get(ref)).data();
    if ((prior?.revision || 0) !== input.revision || (prior?.status || 'new') !== input.status ||
        (prior && (!['draft', 'sent'].includes(prior.status) || Object.keys(prior.guestData ?? {}).length))) {
      throw new HttpsError('failed-precondition', 'This charter has changed. Refresh to review it.');
    }
    const inquiryId = prior ? prior.inquiryId : input.inquiryId;
    if (inquiryId && !/^[\w-]{1,128}$/.test(inquiryId)) throw new HttpsError('invalid-argument', 'Invalid inquiry.');
    const inquiry = inquiryId ? await tx.get(db.collection('charterInquiries').doc(inquiryId)) : null;
    const token = prior?.status === 'sent' && prior.guestEmail === fields.email ? prior.linkToken : randomUUID();
    const data = {
      lockedFields: fields, guestEmail: fields.email, status: 'sent', revision: input.revision + 1,
      updatedAt: FieldValue.serverTimestamp(), emailedAt: null, ...(token ? { linkToken: token } : {}),
    };
    await reserve(db, tx, [charterEvent(ref.id, data, fallbackZone)], fallbackZone);
    if (inquiry?.exists && inquiry.get('status') === 'new') tx.update(inquiry.ref, { status: 'contacted' });
    if (prior) tx.update(ref, data);
    else tx.create(ref, { ...data, inquiryId: inquiryId || null, createdAt: FieldValue.serverTimestamp(), guestData: {} });
    return { token: token || null };
  });
}

const digest = token => createHash('sha256').update(token).digest('hex');

export async function calendarAccess(db, uid, action) {
  const operator = db.collection('operators').doc(uid);
  if (!['status', 'create', 'revoke'].includes(action)) throw new HttpsError('invalid-argument', 'Unknown calendar action.');
  return db.runTransaction(async tx => {
    const user = await tx.get(operator);
    if (!user.exists) throw new HttpsError('permission-denied', 'Operator access required.');
    const current = user.get('calendarDigest');
    if (action === 'status') return { enabled: !!current };
    if (current) tx.delete(db.collection('calendarFeeds').doc(current));
    if (action === 'revoke') {
      tx.update(operator, { calendarDigest: FieldValue.delete() });
      return { enabled: false };
    }
    const token = randomBytes(32).toString('hex');
    const hash = digest(token);
    tx.create(db.collection('calendarFeeds').doc(hash), { uid });
    tx.update(operator, { calendarDigest: hash });
    return { enabled: true, token };
  });
}

export async function canReadCalendar(db, token) {
  if (!/^[a-f0-9]{64}$/.test(token)) return false;
  const hash = digest(token);
  const feed = await db.collection('calendarFeeds').doc(hash).get();
  if (!feed.exists) return false;
  const operator = await db.collection('operators').doc(feed.get('uid')).get();
  return operator.exists && operator.get('calendarDigest') === hash;
}
