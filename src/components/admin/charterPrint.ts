import { formatTime, money, priceLines } from '../../charter';
import type { Invoice } from '../../../functions/charterInvoice.js';
import type { CharterRegistration } from './CharterManagement';
import invoiceStyles from './invoice.css?inline';

function printText(value: unknown) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function invoiceDocument(invoice: Invoice) {
  const { number, issued, name, contact, title, party, start, end, lines, terms, totals, provider } = invoice;
  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Invoice - ${printText(number)}</title>
        <style>${invoiceStyles}</style>
      </head>
      <body>
        <main>
          <header>
            <img src="/logo.avif" alt="Smart Living">
            <div>
              <h1>Invoice</h1>
              <strong>${printText(number)}</strong>
              <p>Issued ${printText(issued)}</p>
            </div>
          </header>
          <div class="columns details">
            <section>
              <h2>Bill to</h2>
              <h3>${printText(name)}</h3>
              ${contact.map(value => `<p>${printText(value)}</p>`).join('')}
            </section>
            <section>
              <h2>Charter details</h2>
              <h3>${printText(title)}</h3>
              <p>${printText(party)}</p>
              <p><b>Start</b> ${printText(start)}</p>
              <p><b>End</b> ${printText(end)}</p>
            </section>
          </div>
          ${lines.length ? `
            <table>
              <thead><tr><th scope="col">Description</th><th scope="col">Amount</th></tr></thead>
              <tbody>
                ${lines.map(([label, amount]) => `<tr><td>${printText(label)}</td><td>${printText(amount)}</td></tr>`).join('')}
              </tbody>
            </table>` : ''}
          <div class="columns payment">
            <section>
              <h2>Payment terms</h2>
              ${terms.map(term => `<p>${printText(term)}</p>`).join('')}
            </section>
            <dl>
              ${totals.map(([label, amount], index) => `<div${index === 0 ? ' class="total"' : ''}><dt>${printText(label)}</dt><dd>${printText(amount)}</dd></div>`).join('')}
            </dl>
          </div>
          <footer>
            <strong>Thank you for sailing with us!</strong>
            <p>${printText(provider)} · <a href="mailto:healthywealthyandwise@briankendzor.com">healthywealthyandwise@briankendzor.com</a></p>
          </footer>
        </main>
      </body>
    </html>
  `;
}

export const printTrip = (selectedRegistration: CharterRegistration, summaryText: string) => {
  const locked = selectedRegistration.lockedFields || {};
  const guest = selectedRegistration.guestData || {};

  const printWindow = window.open('', '_blank', 'width=900,height=1000');
  if (!printWindow) return;

  const format = (value: unknown) => {
    if (value === undefined || value === null || value === '') return 'N/A';
    const str = String(value).trim();
    if (str.toLowerCase() === 'none') return 'None';
    return printText(str);
  };
  const startTime = formatTime(locked.charterStartTime || locked.startTime || locked.charterFromTime || guest.charterStartTime || guest.startTime);
  const endTime = formatTime(locked.charterEndTime || guest.charterEndTime);

  printWindow.document.write(`
    <html>
      <head>
        <title>Charter Trip Summary</title>
        <style>
          body {
            font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            margin: 0.75in;
            font-size: 12px;
            color: #222;
          }
          h1 {
            font-size: 20px;
            margin-bottom: 4px;
          }
          h2 {
            font-size: 16px;
            margin-top: 18px;
            margin-bottom: 6px;
            border-bottom: 1px solid #ddd;
            padding-bottom: 2px;
          }
          p {
            margin: 2px 0;
          }
          ul {
            margin: 4px 0 4px 18px;
          }
          .section {
            margin-bottom: 10px;
          }
          .pill-row span {
            display: inline-block;
            padding: 2px 6px;
            margin-right: 4px;
            border-radius: 999px;
            background: #e3f2fd;
            font-size: 11px;
          }
          .invoice p {
            font-weight: 500;
          }
          .small {
            font-size: 11px;
            color: #666;
          }
        </style>
      </head>
      <body>
        <h1>Charter Trip Summary</h1>
        <p class="small">Generated: ${new Date().toLocaleString()}</p>

        <div class="section">
          <h2>Vessel & Operator</h2>
          <p><strong>Company:</strong> ${format(locked.companyName)}</p>
          <p><strong>Charterer:</strong> ${format(locked.chartererName)}</p>
          <p><strong>Yacht Name:</strong> ${format(locked.yachtName)}</p>
          <p><strong>Yacht Model:</strong> ${format(locked.yachtModel)}</p>
        </div>

        <div class="section">
          <h2>Charter Details</h2>
          <p><strong>Charter Type:</strong> ${format(locked.charterType || guest.charterType)}</p>
          <p><strong>Date:</strong> ${format(locked.charterStartDate || locked.charterDate || locked.charterFromDate || guest.charterStartDate || guest.charterDate)}</p>
          <p><strong>Start Time:</strong> ${printText(startTime)}</p>
          <p><strong>End Date:</strong> ${format(locked.charterEndDate || guest.charterEndDate)}</p>
          <p><strong>End Time:</strong> ${printText(endTime)}</p>
          <p><strong>Party Size:</strong> ${format(locked.partySize || guest.partySize || 1)}</p>
          <p><strong>Location:</strong> ${format(locked.location || guest.location)}</p>
        </div>

        <div class="section">
          <h2>Lead Guest</h2>
          <p><strong>Name:</strong> ${format(guest.fullName || locked.chartererName)}</p>
          <p><strong>Email:</strong> ${format(guest.email || locked.email || selectedRegistration.guestEmail)}</p>
          <p><strong>Phone:</strong> ${format(guest.phone || locked.phone)}</p>
          <p><strong>Address:</strong> ${format(guest.address)}</p>
        </div>

        <div class="section">
          <h2>Guest Roster</h2>
          ${
            Array.isArray(guest.guests) && guest.guests.filter(Boolean).length
              ? `<ul>${guest.guests
                  .filter(Boolean)
                  .map((g: string) => `<li>${printText(g)}</li>`)
                  .join('')}</ul>`
              : '<p>No additional guests listed.</p>'
          }
        </div>

        <div class="section">
          <h2>Health & Safety</h2>
          <p><strong>Allergies:</strong> ${
            guest.allergies && String(guest.allergies).trim().toLowerCase() !== 'none'
              ? format(guest.allergies)
              : 'None'
          }</p>
          <p><strong>Medical Notes:</strong> ${
            guest.medical && String(guest.medical).trim().toLowerCase() !== 'none'
              ? format(guest.medical)
              : 'None'
          }</p>
          <p><strong>Emergency Contact:</strong> ${
            [guest.emgName, guest.emgRelation, guest.emgPhone]
              .filter(v => v && String(v).trim() !== '' && String(v).trim().toLowerCase() !== 'none')
              .map(printText).join(' • ') || 'N/A'
          }</p>
        </div>

        <div class="section">
          <h2>Experience & Preferences</h2>
          <p><strong>Experience:</strong> ${format(guest.experience)}</p>
        </div>

        <div class="section">
          <h2>Agreements & Notes</h2>
          <div class="pill-row">
            ${guest.agreePolicies ? '<span>Policies Agreed</span>' : ''}
            ${guest.agreeWaiver ? '<span>Waiver Signed</span>' : ''}
            ${
              typeof guest.photoConsent === 'boolean'
                ? `<span>Photo Consent: ${guest.photoConsent ? 'Yes' : 'No'}</span>`
                : ''
            }
          </div>
          <p><strong>Guest Notes:</strong> ${format(guest.notes)}</p>
        </div>

        <div class="section invoice">
          <h2>Invoice Summary</h2>
          ${priceLines(locked).map(({ label, amount }) => `<p>${label}: ${amount ? money(amount) : 'Included'}</p>`).join('')}
          <p><strong>Total Amount:</strong> ${locked.totalAmount !== undefined ? money(locked.totalAmount) : 'N/A'}</p>
          <p><strong>Deposit Due:</strong> ${locked.depositDue !== undefined ? money(locked.depositDue) : 'N/A'}</p>
          <p><strong>Balance after deposit:</strong> ${locked.balanceDue !== undefined ? money(locked.balanceDue) : 'N/A'}</p>
        </div>

        <div class="section">
          <h2>Admin Summary</h2>
          <p>${summaryText ? printText(summaryText).replace(/\n/g, '<br/>') : '<em>No admin summary entered.</em>'}</p>
        </div>
      </body>
    </html>
  `);

  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
    printWindow.close();
  }, 300);
};
