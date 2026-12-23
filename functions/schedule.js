import { DateTime, IANAZone } from 'luxon';
import { HttpsError } from 'firebase-functions/v2/https';
import courses from './courses.json' with { type: 'json' };

function instant(date, time, zone) {
  if (!IANAZone.isValidZone(zone) || !/^\d{4}-\d\d-\d\d$/.test(date) || !/^\d\d:\d\d$/.test(time)) return null;
  const local = `${date}T${time}`;
  const value = DateTime.fromISO(local, { zone });
  // Reject both skipped and ambiguous local times during daylight saving transitions.
  if (!value.isValid || value.toFormat("yyyy-MM-dd'T'HH:mm") !== local || value.getPossibleOffsets().length !== 1) return null;
  return value.toMillis();
}

function interval(start, end) {
  if (start == null || end == null || end <= start) {
    throw new HttpsError('invalid-argument', 'Choose valid, unambiguous local times with the end after the start.');
  }
  return { start, end };
}

export function lessonEvents(lesson) {
  const { id, course, startDate, endDate, startTime, endTime, timeZone, location, status, updatedAt } = lesson;
  const first = DateTime.fromISO(startDate, { zone: 'UTC' });
  const days = DateTime.fromISO(endDate, { zone: 'UTC' }).diff(first, 'days').days + 1;
  if (first.toISODate() !== startDate || !Number.isInteger(days) || days < 1 || days > 14 ||
    !/^\d{4}-\d\d-\d\d$/.test(endDate)) {
    throw new HttpsError('invalid-argument', 'Choose 1–14 consecutive lesson days.');
  }
  return Array.from({ length: days }, (_, index) => {
    const date = first.plus({ days: index }).toISODate();
    return {
      kind: 'lesson', id, uid: `lesson-${id}-${index}`, title: course, timeZone, location, status, updatedAt,
      ...interval(instant(date, startTime, timeZone), instant(date, endTime, timeZone)),
    };
  });
}

export function deliveryEvent(record) {
  const { id, startDate, startTime, endDate, endTime, timeZone, pickup, destination, status, updatedAt } = record;
  return {
    kind: 'delivery', id, uid: `delivery-${id}`, title: 'Boat delivery', timeZone, status, updatedAt,
    location: `${pickup} → ${destination}`,
    ...interval(instant(startDate, startTime, timeZone), instant(endDate, endTime, timeZone)),
  };
}

export function charterEvent(id, record, fallbackZone) {
  const f = record.lockedFields || {};
  const timeZone = f.timeZone || fallbackZone;
  const date = f.charterStartDate || f.charterDate || f.charterFromDate;
  const start = f.charterStartTime || f.startTime || f.charterFromTime;
  const end = f.charterEndTime || f.endTime || f.charterToTime;
  return {
    kind: 'charter', id, uid: `charter-${id}`, title: f.charterType || 'Charter', timeZone,
    status: record.status, location: f.location || '', updatedAt: record.updatedAt?.toMillis?.() || 0,
    ...interval(instant(date, start, timeZone), instant(f.charterEndDate || f.charterToDate || date, end, timeZone)),
  };
}

// Select just the schedule, not answers, student contact details or private links.
export async function schedule(db, fallbackZone, tx) {
  const lessons = db.collection('lessons').select('course', 'startDate', 'endDate', 'startTime', 'endTime',
    'timeZone', 'location', 'status', 'updatedAt');
  const charters = db.collection('charterRegistrations').where('status', 'in', ['sent', 'completed'])
    .select('status', 'updatedAt', ...['timeZone', 'charterStartDate', 'charterDate', 'charterFromDate',
      'charterStartTime', 'startTime', 'charterFromTime', 'charterEndDate', 'charterToDate', 'charterEndTime',
      'endTime', 'charterToTime', 'charterType', 'location'].map(field => `lockedFields.${field}`));
  const deliveries = db.collection('deliveries').select('startDate', 'endDate', 'startTime', 'endTime',
    'timeZone', 'pickup', 'destination', 'status', 'updatedAt');
  const [classes, trips, passages] = await Promise.all([lessons, charters, deliveries].map(query => tx ? tx.get(query) : query.get()));
  const events = [];
  const skipped = [];
  for (const doc of classes.docs) {
    if (doc.get('status') !== 'cancelled') events.push(...lessonEvents({ ...doc.data(), id: doc.id }));
  }
  for (const doc of passages.docs) {
    if (doc.get('status') !== 'cancelled') events.push(deliveryEvent({ ...doc.data(), id: doc.id }));
  }
  for (const doc of trips.docs) {
    try {
      events.push(charterEvent(doc.id, doc.data(), fallbackZone));
    } catch (error) {
      if (!(error instanceof HttpsError)) throw error;
      skipped.push(doc.id);
    }
  }
  return { events: events.sort((a, b) => a.start - b.start), skipped };
}

export function checkConflicts(next, events) {
  for (const event of next) {
    const hit = events.find(other => (other.kind !== event.kind || other.id !== event.id)
      && event.start < other.end && event.end > other.start);
    if (hit) {
      const when = DateTime.fromMillis(hit.start, { zone: event.timeZone }).toFormat('MMM d, yyyy h:mm a');
      throw new HttpsError('already-exists', `Overlaps ${hit.kind}: ${hit.title} starting ${when} (${event.timeZone}). Choose another time.`);
    }
  }
}

export async function reserve(db, tx, next, fallbackZone) {
  // Reading and writing one shared document serializes even two simultaneous
  // inserts when neither query has an existing row to lock.
  const guard = db.doc('bookingState/schedule');
  await tx.get(guard);
  const { events } = await schedule(db, fallbackZone, tx);
  checkConflicts(next, events);
  tx.set(guard, { updatedAt: Date.now() });
}

function utc(ms) {
  return new Date(ms).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

function fold(line) {
  let bytes = 0;
  let output = '';
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (bytes + size > 75) {
      output += '\r\n ';
      bytes = 1;
    }
    bytes += size;
    output += char;
  }
  return output;
}

export function calendar(events) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Smart Living//Bookings//EN',
    'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Smart Living', 'X-PUBLISHED-TTL:PT1H'];
  for (const event of events) {
    // No free-form location, names, notes, meeting URLs, or payment data in a bearer feed.
    const title = event.kind === 'lesson' && courses.some(c => c.name === event.title)
      ? `Lesson: ${event.title}` : event.kind === 'delivery' ? 'Boat delivery' : 'Sailing charter';
    const stamp = utc(event.updatedAt || event.start);
    lines.push('BEGIN:VEVENT', `UID:${encodeURIComponent(event.uid)}@briankendzor.com`,
      `DTSTAMP:${stamp}`, `LAST-MODIFIED:${stamp}`, `DTSTART:${utc(event.start)}`, `DTEND:${utc(event.end)}`,
      `SUMMARY:${title}`, `STATUS:${event.status === 'pending' || event.status === 'sent' ? 'TENTATIVE' : 'CONFIRMED'}`,
      'CLASS:PRIVATE', 'END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
