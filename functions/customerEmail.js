// Shared by the dashboard preview and Functions. Only Functions chooses the recipient
// and builds the private URL from the current saved registration before delivery.
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const lines = value => escape(value).replace(/\r?\n/g, '<br>');
const captain = 'Captain Brian Kendzor';
const questions = 'You can reply directly to this email with any questions.';
const privacy = 'This link is just for you and closes after you submit the form.';
const replies = {
  charterInquiries: 'your charter inquiry',
  lessonInquiries: 'your sailing lesson inquiry',
  contactMessages: 'your message to Smart Living',
};

export function registrationLink(origin, source, id, token) {
  const route = source === 'lessons' ? 'lesson-registration' : 'charter-form';
  return `${origin.replace(/\/$/, '')}/${route}/${encodeURIComponent(id)}${token ? `#${encodeURIComponent(token)}` : ''}`;
}

function date(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return '';
  const day = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(day.getTime())) return '';
  // Keep the preview identical across browser and Node locale data versions.
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[day.getUTCMonth()];
  return `${month} ${day.getUTCDate()}, ${day.getUTCFullYear()}`;
}

function time(value) {
  const match = /^(\d{1,2}):(\d{2})(?::00)?$/.exec(value);
  if (!match) return '';
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

function invitation(source, f) {
  if (source === 'lessons') {
    const multiple = f.startDate !== f.endDate;
    return {
      subject: `Your sailing lesson · ${f.course}`,
      title: 'Welcome to your sailing lesson',
      intro: 'I’m looking forward to working with you. Please review your lesson details, add an emergency contact and sign your waiver before class.',
      button: 'Complete registration & waiver',
      details: [
        ['Course', f.course],
        ['Dates', multiple ? `${date(f.startDate)} – ${date(f.endDate)}` : date(f.startDate)],
        [multiple ? 'Each day' : 'Time', `${time(f.startTime)} – ${time(f.endTime)} (${f.timeZone})`],
        ['Meet at', f.location],
      ],
    };
  }
  return {
    subject: 'Your charter agreement · Captain Brian Kendzor',
    title: 'Welcome aboard',
    intro: 'I’m looking forward to sailing with you. Please review your charter details and pricing, then complete your guest registration and waiver.',
    button: 'Review charter agreement',
    details: [
      ['Charter', f.charterType],
      ['Starts', [date(f.charterStartDate || f.charterDate || f.charterFromDate), time(f.charterStartTime || f.startTime || f.charterFromTime)].filter(Boolean).join(' · ')],
      ['Ends', [date(f.charterEndDate), time(f.charterEndTime)].filter(Boolean).join(' · ')],
      ['Time zone', f.timeZone],
      ['Meet at', f.location],
    ],
  };
}

export function customerEmail({ source, email, message = '', original = '', fields = {}, link }) {
  const invite = link ? invitation(source, fields) : null;
  const subject = invite?.subject ?? `Re: ${replies[source]}`;
  const first = String(fields.preferredName || fields.fullName || fields.name || '').trim().split(/\s+/)[0];
  const body = invite ? [first ? `Hi ${first},` : 'Hello,', message.trim(), invite.intro].filter(Boolean).join('\n\n') : message.trim();
  const details = invite?.details.filter(([, value]) => value) ?? [];
  const quote = !invite && typeof original === 'string' ? original.slice(0, 8000).trim() : '';
  const text = [invite?.title, body, details.map(([label, value]) => `${label}: ${value}`).join('\n'),
    invite && `${invite.button}:\n${link}\n\n${privacy}`, invite && questions, captain,
    quote && `Original inquiry:\n${quote}`].filter(Boolean).join('\n\n');
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(subject)}</title></head>
<body style="margin:0;background:#eef3f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f5"><tr><td align="center" style="padding:18px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:white;border-radius:14px;overflow:hidden;text-align:left;font:16px/1.6 Arial,sans-serif;color:#193749;overflow-wrap:anywhere">
<tr><td style="padding:18px 6%;background:#102f42;color:white;border-bottom:4px solid #57b9aa;font:24px Georgia,serif">Smart Living</td></tr>
<tr><td style="padding:26px 6%">
${invite ? `<h1 style="margin:0 0 18px;color:#102f42;font:30px/1.2 Georgia,serif">${escape(invite.title)}</h1>` : ''}
<div style="line-height:1.6">${lines(body)}</div>
${details.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;padding:10px 14px;border-radius:8px;background:#f3f7f8;font:14px/1.5 Arial,sans-serif;color:#193749">
${details.map(([label, value]) => `<tr><td valign="top" style="padding:5px 14px 5px 0;color:#536b79">${label}</td><td style="padding:5px 0;font-weight:bold">${escape(value)}</td></tr>`).join('')}</table>` : ''}
${invite ? `<p style="margin:22px 0 12px"><a target="_blank" rel="noreferrer" href="${escape(link)}" style="display:inline-block;background:#08756e;border:12px solid #08756e;border-left-width:20px;border-right-width:20px;border-radius:8px;color:white;text-decoration:none;font:bold 15px/1.4 Arial,sans-serif">${escape(invite.button)}</a></p>
<p style="font-size:13px;color:#536b79;margin:0 0 20px">${privacy}</p>
<p style="margin:0">${questions}</p>` : ''}
<p style="margin:20px 0 0;font:bold 16px/1.6 Arial,sans-serif;color:#075e59">${captain}</p>
${quote ? `<div style="margin-top:24px;border-top:1px solid #dbe4e8;padding-top:16px;font-size:14px;color:#536b79"><strong>Original inquiry</strong><p style="margin:6px 0 0">${lines(quote)}</p></div>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  return { to: email, subject, text, html };
}

// A version check, not authorization. Reject changed records or mismatched template deployments.
export async function previewId(mail) {
  const bytes = new TextEncoder().encode(JSON.stringify([mail.to, mail.subject, mail.text, mail.html]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
