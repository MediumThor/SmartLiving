import { randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { DateTime } from 'luxon';
import { validEmail } from './agreement.js';
import { deliveryEvent, reserve } from './schedule.js';

const subject = 'Boat Deliveries';
const invalid = message => { throw new HttpsError('invalid-argument', message); };
const stale = message => { throw new HttpsError('failed-precondition', message); };

function text(value, max = 200, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()) ||
      (required && /[\r\n]/.test(value))) invalid('Check the contact, boat, route and invoice fields.');
  return value.trim();
}

function optionalDate(value) {
  if (value === '') return '';
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) ||
      !DateTime.fromISO(value, { zone: 'UTC' }).isValid) invalid('Choose a valid date.');
  return value;
}

function details(data) {
  if (!validEmail(data?.email)) invalid('Enter a valid email address.');
  return {
    name: text(data.name), email: data.email, phone: text(data.phone, 60, false),
    vessel: text(data.vessel), pickup: text(data.pickup), destination: text(data.destination),
  };
}

// Keep the existing contact inbox, reply thread and notification trigger. Only
// the server adds structured trip fields; older free-form messages still work.
export function deliveryInquiry(data) {
  const { name, email, phone, ...route } = details(data);
  const startDate = optionalDate(data.startDate);
  const endDate = optionalDate(data.endDate);
  if (startDate && endDate && endDate < startDate) invalid('Arrival must be on or after pickup.');
  const message = [
    `Boat: ${route.vessel}`, `Pickup: ${route.pickup}`, `Destination: ${route.destination}`,
    `Ready: ${startDate || 'Flexible'}`, `Arrive by: ${endDate || 'Flexible'}`, '', text(data.message, 6000, false),
  ].join('\n').trim();
  return {
    name, email, phone, subject, message, delivery: { ...route, startDate, endDate },
    status: 'new', createdAt: FieldValue.serverTimestamp(),
  };
}

export function inquiryView(snapshot) {
  const record = snapshot.data();
  if (record?.subject !== subject) stale('This delivery inquiry is no longer available.');
  const { name, email, phone, message, delivery } = record;
  return { id: snapshot.id, name, email, phone, message, ...delivery };
}

function cents(amount) {
  const value = Math.round(amount * 100);
  if (!Number.isFinite(amount) || amount < 0 || amount >= 100000000 || value / 100 !== amount) {
    invalid('Use non-negative dollar amounts with at most two decimal places.');
  }
  return value;
}

export function buildDelivery(input, previous) {
  if ((previous?.revision ?? 0) !== input.revision) stale('This delivery has changed. Refresh to review it.');
  const { id, revision, status, startDate, startTime, endDate, endTime, timeZone, paid, charges } = input;
  if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(status)) invalid('Choose a delivery status.');
  if (![startDate, startTime, endDate, endTime, timeZone].every(v => typeof v === 'string')) invalid('Check the itinerary.');
  if (!Array.isArray(charges) || !charges.length || charges.length > 20) invalid('Enter 1–20 invoice items.');
  const items = charges.map(item => ({ description: text(item?.description), amount: item.amount }));
  const total = items.reduce((sum, item) => sum + cents(item.amount), 0);
  if (cents(paid) > total) invalid('Total paid cannot exceed the invoice total.');
  const inquiryId = input.inquiryId ?? null;
  if (inquiryId !== null && (typeof inquiryId !== 'string' || !/^[\w-]{1,128}$/.test(inquiryId))) invalid('Invalid inquiry.');
  if (previous && (previous.inquiryId !== inquiryId || (inquiryId && previous.email !== input.email))) {
    stale('The linked inquiry and its email cannot be changed.');
  }
  const record = {
    id, inquiryId, revision: revision + 1, status, startDate, startTime, endDate, endTime, timeZone,
    ...details(input), charges: items, paid, total: total / 100, balance: (total - cents(paid)) / 100,
    dueDate: optionalDate(input.dueDate), instructions: text(input.instructions, 2000, false),
    invoiceNumber: previous?.invoiceNumber ?? `BD-${randomUUID().slice(0, 8).toUpperCase()}`,
    lastInvoice: previous?.lastInvoice ?? null, updatedAt: Date.now(),
  };
  deliveryEvent(record);
  return record;
}

export function storeDelivery(db, ref, input, fallbackZone) {
  return db.runTransaction(async tx => {
    const previous = (await tx.get(ref)).data();
    const record = buildDelivery(input, previous);
    const inquiry = record.inquiryId ? await tx.get(db.collection('contactMessages').doc(record.inquiryId)) : null;
    if (inquiry && (inquiry.exists || !previous)) {
      if (inquiryView(inquiry).email !== record.email) stale('Use the original inquiry email.');
      if (inquiry.get('deliveryId') && inquiry.get('deliveryId') !== ref.id) stale('This inquiry is already booked.');
    }
    await reserve(db, tx, record.status === 'cancelled' ? [] : [deliveryEvent(record)], fallbackZone);
    if (inquiry?.exists) {
      tx.update(inquiry.ref, { deliveryId: ref.id, ...(inquiry.get('status') === 'new' && { status: 'read' }) });
    }
    tx.set(ref, record);
    return record;
  });
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const date = value => DateTime.fromISO(value, { zone: 'UTC' }).toFormat('MMM d, yyyy');

export function invoiceEmail(record) {
  if (record.status === 'cancelled' || !record.total) stale('Save a non-cancelled delivery with a positive invoice total.');
  const { name, email, invoiceNumber, vessel, pickup, destination, startDate, endDate, startTime, endTime, timeZone } = record;
  const issued = DateTime.now().setZone(timeZone).toFormat('MMM d, yyyy');
  const due = record.balance === 0 ? 'Paid in full' : `Due ${record.dueDate ? date(record.dueDate) : 'upon receipt'}`;
  const itinerary = [
    `Bill to: ${name} · ${email}`, `Vessel: ${vessel}`, `${pickup} → ${destination}`,
    `${date(startDate)} ${startTime} – ${date(endDate)} ${endTime} (${timeZone})`,
  ];
  const rows = [...record.charges, { description: 'Total', amount: record.total },
    { description: 'Paid', amount: record.paid }, { description: 'Balance due (USD)', amount: record.balance }];
  const note = record.balance ? record.instructions || 'Please reply to arrange payment.' : 'Thank you for your payment.';
  const title = `Boat delivery invoice ${invoiceNumber}`;
  const signature = 'Captain Brian Kendzor';
  const text = [title, signature, `Issued ${issued} · ${due}`, '', ...itinerary, '',
    ...rows.map(row => `${row.description}: ${usd.format(row.amount)}`), '', note].join('\n');
  const html = `<div style="max-width:600px;margin:auto;padding:18px;font:15px/1.55 Arial,sans-serif;color:#132f43;overflow-wrap:anywhere">
    <strong style="color:#08756e">${signature}</strong>
    <h1 style="font-size:22px;line-height:1.3;margin:8px 0">${title}</h1>
    Issued ${issued} · ${due}
    <p style="padding:14px;background:#f4f7f9">${itinerary.map(escape).join('<br>')}</p>
    <table style="width:100%;border-collapse:collapse;font:inherit;color:inherit">
    ${rows.map(({ description, amount }, index) => `<tr style="${index === rows.length - 1 ? 'font-weight:bold;color:#08756e;font-size:17px' : ''}">
      <td style="padding:9px 0;border-bottom:1px solid #dbe4e8">${escape(description)}</td>
      <td style="padding:9px 0 9px 6px;text-align:right;border-bottom:1px solid #dbe4e8">${usd.format(amount)}</td></tr>`).join('')}
    </table><p>${escape(note).replaceAll('\n', '<br>')}</p></div>`;
  return { to: email, subject: `${title} · ${signature}`, text, html };
}

// Freeze the exact email shown in the preview. Never accept an email body,
// recipient or price from the send action. Retrying uses the same Resend key.
export function previewInvoice(db, ref, revision) {
  const pending = ref.collection('invoiceMail').doc('preview');
  return db.runTransaction(async tx => {
    const record = (await tx.get(ref)).data();
    if (!record || record.revision !== revision) stale('Refresh this delivery before previewing.');
    let preview = (await tx.get(pending)).data();
    if (preview?.revision !== revision || preview.expires <= Date.now()) {
      preview = { id: randomUUID(), revision, expires: Date.now() + 3600000, email: invoiceEmail(record) };
      tx.set(pending, preview);
    }
    const { to, subject, html } = preview.email;
    return { previewId: preview.id, to, subject, html };
  });
}

export async function sendInvoice(db, ref, previewId, send) {
  const pending = ref.collection('invoiceMail').doc('preview');
  const [booking, snapshot] = await db.getAll(ref, pending);
  const preview = snapshot.data();
  if (!preview || preview.id !== previewId || preview.expires <= Date.now() || booking.get('revision') !== preview.revision) {
    stale('This preview is out of date. Refresh the delivery and preview again.');
  }
  await send(`delivery-${preview.id}`, preview.email);
  const receipt = { to: preview.email.to, sentAt: new Date().toISOString(), revision: preview.revision };
  try {
    await db.runTransaction(async tx => {
      const current = await tx.get(pending);
      const record = (await tx.get(ref)).data();
      if (current.get('id') === preview.id) tx.delete(pending);
      tx.set(ref.collection('invoiceMail').doc(preview.id), { ...receipt, email: preview.email });
      if (record && (!record.lastInvoice || record.lastInvoice.revision <= preview.revision)) tx.update(ref, { lastInvoice: receipt });
    });
  } catch {
    console.warn('Could not record delivery invoice receipt.', preview.id);
  }
  return receipt;
}
