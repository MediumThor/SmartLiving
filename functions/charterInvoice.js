// Shared by the agreement editor, printable invoice, email preview and Functions.
export const addOnLabels = {
  snorkeling: 'Premium snorkeling gear',
  sup: 'SUP Stand Up Paddle Boards',
  starlink: 'Starlink WiFi access',
  scuba: 'SCUBA gear',
};

const charges = {
  charterFee: 'Charter fee',
  provisioning: 'Provisioning',
  nationalParksFee: 'National parks fee',
  cruisingPermit: 'Cruising permit',
  fuelSurcharge: 'Fuel surcharge',
  instructorFee: 'ASA certification classes',
  otherAdditions: 'Other additions',
};

// Older agreements used these two unrelated field names for SUP and Starlink.
export function readAddOns(data) {
  return {
    ...(data.hotel ? { sup: data.hotel } : {}),
    ...(data.visarDonation ? { starlink: data.visarDonation } : {}),
    ...data.addOns,
  };
}

export function priceLines(data) {
  const extras = readAddOns(data);
  return [
    ...Object.keys(charges).filter(key => data[key])
      .map(key => ({ label: charges[key], amount: Number(data[key]) })),
    ...Object.keys(addOnLabels).filter(key => extras[key] != null)
      .map(key => ({ label: addOnLabels[key], amount: Number(extras[key]) })),
  ];
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const money = amount => usd.format(amount);

// These are marina wall-clock times, not instants in the viewer's timezone.
export function formatTime(value) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::00)?$/.exec(value ?? '');
  if (!match) return value || 'N/A';
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function formatDate(value) {
  if (!value || !/^\d{4}-\d\d-\d\d$/.test(value)) return value || 'N/A';
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric',
  });
}

function dateTime(date, time) {
  return [date && formatDate(date), time && formatTime(time)].filter(Boolean).join(' · ') || 'N/A';
}

export function charterInvoice(record, now = new Date()) {
  const locked = record.lockedFields || {};
  const guest = record.guestData || {};
  // Use the same business date on the dashboard and the UTC Functions host.
  const issued = now.toLocaleDateString('en-US', { timeZone: 'America/Chicago', dateStyle: 'long' });
  const number = `INV-${record.id.slice(0, 8).toUpperCase()}-${issued.slice(-4)}`;
  const name = guest.fullName || locked.chartererName || locked.fullName || 'Guest';
  const email = record.guestEmail || locked.email || '';
  const vessel = [locked.yachtName, locked.yachtModel].filter(Boolean).join(' · ');
  const type = locked.charterType || guest.charterType || 'Charter';
  const size = locked.partySize || guest.partySize || 1;
  const { totalAmount, depositDue, balanceDue } = locked;
  const lines = priceLines(locked);
  const problem = !['sent', 'completed'].includes(record.status) ? 'Publish the agreement before emailing an invoice.'
    : !email ? 'Add a billing email to the agreement before sending.'
    : !Number.isFinite(totalAmount) || totalAmount <= 0 ? 'Set a positive invoice total before emailing.'
    : lines.some(line => !Number.isFinite(line.amount)) ? 'Check the invoice charges before emailing.'
    : '';

  // Only billing and itinerary fields belong here. Never include the raw guest
  // submission, private invitation link, or internal notes in an invoice.
  return {
    number, issued, name, email, problem,
    contact: [email || guest.email, guest.phone || locked.phone, guest.address || locked.address,
      locked.chartererName && locked.chartererName !== name && `Charterer: ${locked.chartererName}`].filter(Boolean),
    provider: locked.companyName || 'Captain Brian Kendzor',
    title: vessel || type,
    party: `${vessel ? type + ' · ' : ''}${size} ${size === 1 ? 'guest' : 'guests'}`,
    start: dateTime(
      locked.charterStartDate || guest.charterStartDate || locked.charterDate || locked.charterFromDate || guest.charterDate,
      locked.charterStartTime || locked.startTime || locked.charterFromTime || guest.charterStartTime || guest.startTime,
    ),
    end: dateTime(locked.charterEndDate || guest.charterEndDate, locked.charterEndTime || guest.charterEndTime),
    lines: lines.map(({ label, amount }) => [label, amount ? money(amount) : 'Included']),
    totals: [
      ['Total (USD)', money(totalAmount ?? 0)],
      ...(depositDue ? [['Deposit due', money(depositDue)]] : []),
      ...(balanceDue ? [['Balance after deposit', money(balanceDue)]] : []),
    ],
    terms: [
      ...(depositDue ? [`Deposit of ${money(depositDue)} due upon booking.`] : []),
      balanceDue ? `Balance of ${money(balanceDue)} due before the charter date.`
        : depositDue ? 'No additional balance after deposit.' : 'Full payment due before the charter date.',
    ],
  };
}

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Use inline styles and tables for mail clients that strip the print stylesheet.
export function invoiceEmail(invoice, message = '') {
  const { email, number, issued, name, contact, title, party, start, end, lines, totals, terms, provider } = invoice;
  const subject = `Charter invoice ${number} · Smart Living`;
  const intro = [`Hi ${String(name).trim().split(/\s+/)[0]},`, message.trim()].filter(Boolean).join('\n\n');
  const billing = [name, ...contact];
  const trip = [title, party, `Start: ${start}`, `End: ${end}`];
  const signature = ['Thank you for sailing with us!', provider, 'You can reply to this email with any questions.'];
  const text = [subject, `Issued ${issued}`, intro, 'Bill to', ...billing, '', 'Charter details', ...trip, '',
    ...[...lines, ...totals].map(([label, amount]) => `${label}: ${amount}`), '', 'Payment terms', ...terms,
    '', ...signature].join('\n');
  const row = ([label, amount]) => `<tr>
    <td style="padding:9px 12px;border-bottom:1px solid #d7e4eb">${escape(label)}</td>
    <td align="right" style="padding:9px 12px;border-bottom:1px solid #d7e4eb;font-weight:bold">${escape(amount)}</td></tr>`;
  const html = `<div style="max-width:600px;margin:auto;background:white;padding:24px;font:15px/1.55 Arial,sans-serif;color:#112f46;overflow-wrap:anywhere">
    <strong style="color:#116887">Smart Living</strong>
    <h1 style="font-size:22px;margin:4px 0">Charter invoice ${escape(number)}</h1>
    <div style="border-bottom:2px solid #116887;padding-bottom:14px">Issued ${escape(issued)}</div>
    <p>${escape(intro).replaceAll('\n', '<br>')}</p>
    <p><strong style="color:#116887">Bill to</strong><br>${billing.map(escape).join('<br>')}</p>
    <p><strong style="color:#116887">Charter details</strong><br>${trip.map(escape).join('<br>')}</p>
    <table width="100%" cellspacing="0" style="font:inherit;color:inherit">
      <thead style="background:#112f46;color:white"><tr><th align="left" style="padding:10px 12px">Description</th>
      <th align="right" style="padding:10px 12px">Amount</th></tr></thead>
      <tbody>${lines.map(row).join('')}</tbody>
      <tbody style="background:#eff7fa;color:#116887;font-weight:bold">${totals.map(row).join('')}</tbody>
    </table>
    <p><strong>Payment terms</strong><br>${terms.map(escape).join('<br>')}</p>
    <p style="border-top:1px solid #d7e4eb;padding-top:16px">${signature.map(escape).join('<br>')}</p>
  </div>`;
  return { to: email, subject, text, html };
}
