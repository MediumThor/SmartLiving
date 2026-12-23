import { HttpsError } from 'firebase-functions/v2/https';

const guestVisible = [
  'charterStartDate', 'charterStartTime', 'charterEndDate', 'charterEndTime', 'charterType',
  'partySize', 'location', 'timeZone', 'companyName', 'chartererName', 'agreementDateText', 'yachtName',
  'yachtModel', 'fullName', 'email', 'phone', 'address', 'charterFee', 'provisioning',
  'nationalParksFee', 'cruisingPermit', 'fuelSurcharge', 'instructorFee', 'otherAdditions',
  'hotel', 'visarDonation', 'addOns', 'totalAmount', 'depositDue', 'balanceDue',
];

export function isOpen(record) {
  return record?.status === 'sent' && !Object.keys(record.guestData ?? {}).length;
}

export function guestView(record, token) {
  // Pre-token invitations use the original Firestore auto-ID as their bearer link.
  if (!isOpen(record) || (record.linkToken ?? '') !== token) {
    throw new HttpsError('failed-precondition', 'Agreement unavailable.');
  }
  const fields = record.lockedFields ?? {};
  const lockedFields = Object.fromEntries(guestVisible.filter(key => key in fields).map(key => [key, fields[key]]));
  lockedFields.email ||= record.guestEmail || '';
  lockedFields.charterStartDate ||= fields.charterDate || fields.charterFromDate || '';
  lockedFields.charterStartTime ||= fields.startTime || fields.charterFromTime || '';
  lockedFields.partySize = Math.min(14, Math.max(1, Number(fields.partySize) || 1));
  return { lockedFields, revision: String(record.revision || 0) };
}

export function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 && /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/.test(value);
}

export function submission(record, input) {
  const { lockedFields, revision } = guestView(record, input.token);
  if (revision !== input.revision) throw new HttpsError('failed-precondition', 'Agreement changed.');
  const guest = input.guest;
  const invalid = () => { throw new HttpsError('invalid-argument', 'Invalid registration.'); };
  function text(value, max = 200) {
    if (typeof value !== 'string' || value.length > max) invalid();
    return value.trim();
  }
  if (!guest || guest.agreePolicies !== true || guest.agreeWaiver !== true ||
      !['First time', 'Some experience', 'Experienced sailor'].includes(guest.experience) ||
      !Array.isArray(guest.guests) || guest.guests.length >= lockedFields.partySize) invalid();
  const data = {
    fullName: text(guest.fullName), email: lockedFields.email || text(guest.email, 254),
    phone: text(guest.phone, 60), address: text(guest.address, 500),
    emgName: text(guest.emgName), emgPhone: text(guest.emgPhone, 60), emgRelation: text(guest.emgRelation),
    allergies: text(guest.allergies, 4000), medical: text(guest.medical, 4000), notes: text(guest.notes, 4000),
    experience: guest.experience, agreePolicies: true, agreeWaiver: true, photoConsent: guest.photoConsent === true,
    guests: guest.guests.map(name => text(name ?? '', 160)).filter(Boolean),
  };
  if (!data.fullName || !data.emgName || !validEmail(data.email) ||
      [data.phone, data.emgPhone].some(phone => phone.replace(/\D/g, '').length < 10)) invalid();
  // Itinerary and pricing live exclusively in lockedFields. Never accept guest copies.
  return data;
}
