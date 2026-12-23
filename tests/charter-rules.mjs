// Run with firebase emulators:exec --only firestore --project demo-smart-living.
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  collection, connectFirestoreEmulator, doc, getDocFromServer, getDocsFromServer,
  getFirestore, orderBy, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where,
} from 'firebase/firestore';

const endpoint = process.env.FIRESTORE_EMULATOR_HOST || '';
assert.match(endpoint, /^(127\.0\.0\.1|localhost):\d+$/, 'Requires a local emulator');
const [host, port] = endpoint.split(':');
setLogLevel('silent');
const apps = [];
function client(name, uid) {
  const app = initializeApp({ projectId: 'demo-smart-living' }, name);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(port), uid ? { mockUserToken: { sub: uid } } : {});
  return db;
}
const operator = client('operator', 'GyLKfRgPGBSUTVDKDoJpgnC1T6m2');
const guest = client('guest');
const unrelated = client('other', 'not-an-operator');
const denied = promise => assert.rejects(promise, { code: 'permission-denied' });
const now = serverTimestamp();
const email = 'guest@example.org';
const message = { name: 'Guest', email, phone: '5555555555', message: 'Hello', createdAt: now, status: 'new' };
const lockedFields = { email, partySize: 2, charterStartTime: '12:00', charterEndTime: '12:00' };
const draft = {
  guestEmail: email, lockedFields, status: 'draft', guestData: {}, inquiryId: null,
  createdAt: now, updatedAt: now,
};
const guestData = {
  ...lockedFields, fullName: 'Guest', phone: message.phone, address: '', allergies: '', medical: '',
  experience: 'First time', nonSlip: false, emgName: 'Test', emgPhone: message.phone, emgRelation: '',
  agreePolicies: true, agreeWaiver: true, photoConsent: false, signature: '', notes: '',
  guests: ['Second guest'], charterType: 'Custom', charterStartDate: '2027-02-08',
  charterEndDate: '2027-02-13', location: 'Marina',
};
try {
  for (const source of ['lessons', 'lessons/class1/signedRegistrations', 'deliveries', 'deliveries/passage/invoiceMail',
    'calendarFeeds', 'bookingState']) {
    for (const client of [guest, unrelated, operator]) {
      await denied(getDocsFromServer(collection(client, source)));
      await denied(setDoc(doc(client, source, 'sample'), { status: 'confirmed' }));
    }
  }
  console.log('PASS: lesson, delivery, invoice and calendar records are server-only');
  for (const [source, fields] of Object.entries({
    contactMessages: { subject: 'General Question' },
    lessonInquiries: { lessonType: 'Beginner' },
    charterInquiries: { charterDate: '2027-02-08', partySize: 2 },
  })) {
    const entry = doc(collection(guest, source));
    await setDoc(entry, { ...message, ...fields });
    await denied(getDocFromServer(entry));
    await denied(getDocsFromServer(collection(unrelated, source)));
    await getDocsFromServer(query(collection(operator, source), orderBy('createdAt', 'desc')));
    await getDocsFromServer(query(collection(operator, source), where('status', '==', 'new')));
    await updateDoc(doc(operator, entry.path), { status: 'attn' });
  }
  console.log('PASS: public inquiries, operator inbox, counts and flags');

  const forms = 'charterRegistrations';
  const ref = doc(collection(operator, forms));
  const invite = doc(guest, ref.path);
  await setDoc(ref, draft);
  await denied(getDocFromServer(invite));
  await setDoc(ref, { status: 'sent', updatedAt: now }, { merge: true });
  const customerLinkPath = `/charter-form/${ref.id}`;
  await setDoc(ref, { customerLinkPath, customerLink: `https://www.briankendzor.com${customerLinkPath}` }, { merge: true });
  await getDocFromServer(invite);
  await getDocsFromServer(collection(operator, forms));
  await denied(getDocsFromServer(collection(guest, forms)));
  await denied(getDocsFromServer(collection(unrelated, forms)));
  const submit = { guestData, status: 'completed', updatedAt: now };
  await setDoc(invite, submit, { merge: true });
  assert.equal((await getDocFromServer(ref)).data().status, 'completed');
  await denied(getDocFromServer(invite));
  await denied(getDocFromServer(doc(unrelated, ref.path)));
  await denied(setDoc(invite, submit, { merge: true }));
  await updateDoc(ref, { adminSummary: 'Reviewed', updatedAt: now });
  await denied(updateDoc(ref, { guestData: {}, status: 'draft', updatedAt: now }));
  console.log('PASS: private drafts, old invitation generation, one submission and operator-only completed forms');

  const next = doc(collection(operator, forms));
  await setDoc(next, {
    ...draft, revision: 1, status: 'sent', linkToken: crypto.randomUUID(),
    lockedFields: { ...lockedFields, addOns: {}, totalAmount: 100, depositDue: 50 },
  });
  await denied(getDocFromServer(doc(guest, next.path)));
  await denied(setDoc(doc(guest, next.path), submit, { merge: true }));
  await getDocsFromServer(query(collection(operator, forms), where('inquiryId', '==', 'test')));
  await getDocsFromServer(query(collection(guest, 'blogPosts'), where('published', '==', true)));
  for (const source of ['images', 'slideshowImages', 'homeSlideshowImages', 'headshots', 'pageContent']) {
    await getDocsFromServer(collection(guest, source));
  }
  console.log('PASS: token links require backend; public content queries preserved');
} finally {
  await Promise.all(apps.map(app => deleteApp(app)));
}
