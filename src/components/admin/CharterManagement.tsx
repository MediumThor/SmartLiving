import { useState, useEffect } from 'react';
import { collection, getDocs, query, orderBy, doc, deleteDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useNavigate } from 'react-router-dom';
import './CharterManagement.css';

interface CharterInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  charterDate: string;
  partySize: number;
  message: string;
  createdAt: any;
  status: 'new' | 'contacted' | 'attn' | 'form-sent' | 'completed';
}

interface CharterRegistration {
  id: string;
  inquiryId?: string;
  guestEmail: string;
  lockedFields: { [key: string]: any };
  guestData: { [key: string]: any };
  status: 'draft' | 'sent' | 'completed';
  createdAt: any;
  updatedAt: any;
  customerLinkPath?: string;
  customerLink?: string;
  adminSummary?: string;
}

interface CustomerSummary {
  email: string;
  name?: string;
  inquiries: CharterInquiry[];
  registrations: CharterRegistration[];
}

const CharterManagement = () => {
  const [inquiries, setInquiries] = useState<CharterInquiry[]>([]);
  const [registrations, setRegistrations] = useState<CharterRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<'inquiries' | 'registrations' | 'customers'>('inquiries');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);
  const [selectedRegistration, setSelectedRegistration] = useState<CharterRegistration | null>(null);
  const [summaryText, setSummaryText] = useState('');
  const [savingSummary, setSavingSummary] = useState(false);
  const navigate = useNavigate();

  const getLatestCompletedRegistration = (customer: CustomerSummary): CharterRegistration | null => {
    const completed = customer.registrations.filter((reg) => {
      const hasGuestData = reg.guestData && Object.keys(reg.guestData).length > 0;
      return reg.status === 'completed' || hasGuestData;
    });

    if (completed.length === 0) return null;

    completed.sort((a, b) => {
      const aTime = a.updatedAt?.toDate ? a.updatedAt.toDate().getTime() : 0;
      const bTime = b.updatedAt?.toDate ? b.updatedAt.toDate().getTime() : 0;
      return bTime - aTime;
    });

    return completed[0];
  };

  const formatTime = (value?: string) => {
    if (!value) return 'N/A';
    // Expecting "HH:MM" from inputs; convert to 12-hour am/pm
    const [h, m] = value.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return value;
    const date = new Date();
    date.setHours(h, m, 0, 0);
    return date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch inquiries
      const inquiriesRef = collection(db, 'charterInquiries');
      const inquiriesQuery = query(inquiriesRef, orderBy('createdAt', 'desc'));
      const inquiriesSnapshot = await getDocs(inquiriesQuery);
      const inquiriesData = inquiriesSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as CharterInquiry[];

      // Fetch registrations (include all docs, even if they don't have createdAt yet)
      const registrationsRef = collection(db, 'charterRegistrations');
      const registrationsSnapshot = await getDocs(registrationsRef);
      const registrationsData = registrationsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as CharterRegistration[];

      setInquiries(inquiriesData);
      setRegistrations(registrationsData);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateForm = (inquiryId: string) => {
    navigate(`/admin/charter-form/new?inquiryId=${inquiryId}`);
  };

  const handleEditForm = (registrationId: string) => {
    navigate(`/admin/charter-form/${registrationId}`);
  };

  const handleDeleteRegistration = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this registration form? This cannot be undone.')) return;
    try {
      await deleteDoc(doc(db, 'charterRegistrations', id));
      setRegistrations(registrations.filter(r => r.id !== id));
    } catch (error) {
      console.error('Error deleting registration:', error);
      alert('Failed to delete registration form');
    }
  };

  const handleSaveSummary = async () => {
    if (!selectedRegistration) return;
    setSavingSummary(true);
    try {
      await setDoc(
        doc(db, 'charterRegistrations', selectedRegistration.id),
        { adminSummary: summaryText, updatedAt: serverTimestamp() },
        { merge: true }
      );

      setRegistrations(prev =>
        prev.map(reg =>
          reg.id === selectedRegistration.id ? { ...reg, adminSummary: summaryText } : reg
        )
      );
      alert('Summary saved.');
    } catch (error) {
      console.error('Error saving summary:', error);
      alert('Failed to save summary.');
    } finally {
      setSavingSummary(false);
    }
  };

  const handleGenerateInvoice = (registration: CharterRegistration) => {
    const locked = registration.lockedFields || {};
    const guest = registration.guestData || {};
    
    const format = (value: any) => (value === undefined || value === null || value === '' ? 'N/A' : String(value));
    const formatCurrency = (value: any) => {
      if (value === undefined || value === null || value === '') return '$0.00';
      const num = typeof value === 'number' ? value : parseFloat(value);
      return isNaN(num) ? '$0.00' : `$${num.toFixed(2)}`;
    };
    
    const invoiceDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const charterDate = locked.charterDate || locked.charterFromDate || guest.charterDate || 'N/A';
    const invoiceNumber = `INV-${registration.id.substring(0, 8).toUpperCase()}-${new Date().getFullYear()}`;
    
    const printWindow = window.open('', '_blank', 'width=900,height=1200');
    if (!printWindow) return;
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Invoice - ${invoiceNumber}</title>
          <style>
            @media print {
              @page {
                margin: 0.5in;
              }
              body {
                margin: 0;
              }
            }
            body {
              font-family: 'Times New Roman', serif;
              margin: 0;
              padding: 40px;
              color: #000;
              font-size: 12pt;
              line-height: 1.4;
            }
            .invoice-header {
              border-bottom: 3px solid #000;
              padding-bottom: 20px;
              margin-bottom: 30px;
            }
            .invoice-header h1 {
              margin: 0;
              font-size: 28pt;
              font-weight: bold;
              text-transform: uppercase;
              letter-spacing: 2px;
            }
            .invoice-meta {
              display: flex;
              justify-content: space-between;
              margin-top: 20px;
            }
            .invoice-meta div {
              flex: 1;
            }
            .invoice-meta strong {
              display: block;
              margin-bottom: 5px;
              font-size: 10pt;
              text-transform: uppercase;
            }
            .invoice-body {
              margin: 30px 0;
            }
            .section {
              margin-bottom: 25px;
            }
            .section h2 {
              font-size: 14pt;
              font-weight: bold;
              margin: 0 0 10px 0;
              text-transform: uppercase;
              border-bottom: 1px solid #000;
              padding-bottom: 5px;
            }
            .section p {
              margin: 5px 0;
            }
            .section strong {
              font-weight: bold;
            }
            .invoice-table {
              width: 100%;
              border-collapse: collapse;
              margin: 20px 0;
            }
            .invoice-table th,
            .invoice-table td {
              border: 1px solid #000;
              padding: 10px;
              text-align: left;
            }
            .invoice-table th {
              background-color: #f0f0f0;
              font-weight: bold;
              text-transform: uppercase;
            }
            .invoice-table .text-right {
              text-align: right;
            }
            .invoice-totals {
              margin-top: 20px;
              width: 100%;
            }
            .invoice-totals table {
              width: 300px;
              margin-left: auto;
              border-collapse: collapse;
            }
            .invoice-totals td {
              padding: 8px 15px;
              border: 1px solid #000;
            }
            .invoice-totals td:first-child {
              font-weight: bold;
              background-color: #f0f0f0;
            }
            .invoice-totals .total-row {
              font-weight: bold;
              font-size: 14pt;
              border-top: 2px solid #000;
            }
            .invoice-footer {
              margin-top: 50px;
              padding-top: 20px;
              border-top: 1px solid #000;
              font-size: 10pt;
              text-align: center;
            }
            .invoice-footer p {
              margin: 5px 0;
            }
          </style>
        </head>
        <body>
          <div class="invoice-header">
            <h1>Invoice</h1>
            <div class="invoice-meta">
              <div>
                <strong>Invoice Number</strong>
                ${invoiceNumber}
              </div>
              <div>
                <strong>Date</strong>
                ${invoiceDate}
              </div>
            </div>
          </div>
          
          <div class="invoice-body">
            <div class="section">
              <h2>Bill To</h2>
              <p><strong>${format(guest.fullName || locked.chartererName || 'Guest')}</strong></p>
              ${guest.email || locked.email || registration.guestEmail ? `<p>${format(guest.email || locked.email || registration.guestEmail)}</p>` : ''}
              ${guest.phone ? `<p>${format(guest.phone)}</p>` : ''}
              ${guest.address ? `<p>${format(guest.address)}</p>` : ''}
            </div>
            
            <div class="section">
              <h2>Service Provider</h2>
              <p><strong>${format(locked.companyName || 'Captain Brian Kendzor')}</strong></p>
              ${locked.chartererName ? `<p>Captain: ${format(locked.chartererName)}</p>` : ''}
            </div>
            
            <div class="section">
              <h2>Charter Details</h2>
              <p><strong>Charter Type:</strong> ${format(locked.charterType || guest.charterType)}</p>
              <p><strong>Charter Date:</strong> ${format(charterDate)}</p>
              <p><strong>Start Time:</strong> ${formatTime(locked.charterStartTime || locked.charterFromTime)}</p>
              ${locked.yachtName ? `<p><strong>Vessel:</strong> ${format(locked.yachtName)} (${format(locked.yachtModel)})</p>` : ''}
              <p><strong>Party Size:</strong> ${format(locked.partySize || guest.partySize || 1)}</p>
            </div>
            
            <div class="section">
              <h2>Invoice Items</h2>
              <table class="invoice-table">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th class="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  ${locked.charterFee ? `<tr><td>Charter Fee</td><td class="text-right">${formatCurrency(locked.charterFee)}</td></tr>` : ''}
                  ${locked.provisioning ? `<tr><td>Provisioning</td><td class="text-right">${formatCurrency(locked.provisioning)}</td></tr>` : ''}
                  ${locked.nationalParksFee ? `<tr><td>National Parks Fee</td><td class="text-right">${formatCurrency(locked.nationalParksFee)}</td></tr>` : ''}
                  ${locked.cruisingPermit ? `<tr><td>Cruising Permit</td><td class="text-right">${formatCurrency(locked.cruisingPermit)}</td></tr>` : ''}
                  ${locked.fuelSurcharge ? `<tr><td>Fuel Surcharge</td><td class="text-right">${formatCurrency(locked.fuelSurcharge)}</td></tr>` : ''}
                  ${locked.visarDonation ? `<tr><td>Starlink High-Speed Internet Access</td><td class="text-right">${formatCurrency(locked.visarDonation)}</td></tr>` : ''}
                  ${locked.hotel ? `<tr><td>Stand Up Paddle Boards</td><td class="text-right">${formatCurrency(locked.hotel)}</td></tr>` : ''}
                  ${locked.instructorFee ? `<tr><td>ASA Certification Classes</td><td class="text-right">${formatCurrency(locked.instructorFee)}</td></tr>` : ''}
                  ${locked.otherAdditions ? `<tr><td>Other Additions</td><td class="text-right">${formatCurrency(locked.otherAdditions)}</td></tr>` : ''}
                </tbody>
              </table>
              
              <div class="invoice-totals">
                <table>
                  ${locked.depositDue ? `<tr><td>Deposit Paid</td><td class="text-right">${formatCurrency(locked.depositDue)}</td></tr>` : ''}
                  <tr class="total-row">
                    <td>Total Amount</td>
                    <td class="text-right">${formatCurrency(locked.totalAmount)}</td>
                  </tr>
                  ${locked.balanceDue ? `<tr><td>Balance Due</td><td class="text-right">${formatCurrency(locked.balanceDue)}</td></tr>` : ''}
                </table>
              </div>
            </div>
          </div>
          
          <div class="invoice-footer">
            <p><strong>Thank you for your business!</strong></p>
            <p>Payment Terms: ${locked.depositDue ? `Deposit of ${formatCurrency(locked.depositDue)} due upon booking. ` : ''}${locked.balanceDue ? `Balance of ${formatCurrency(locked.balanceDue)} due before charter date.` : 'Full payment due before charter date.'}</p>
            <p>Questions? Contact ${format(locked.companyName || 'Captain Brian Kendzor')} at ${format(guest.email || locked.email || registration.guestEmail)}</p>
          </div>
        </body>
      </html>
    `);
    
    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  const handlePrintSummary = () => {
    if (!selectedRegistration) return;
    const locked = selectedRegistration.lockedFields || {};
    const guest = selectedRegistration.guestData || {};

    const printWindow = window.open('', '_blank', 'width=900,height=1000');
    if (!printWindow) return;

    const format = (value: any) => {
      if (value === undefined || value === null || value === '') return 'N/A';
      const str = String(value).trim();
      if (str.toLowerCase() === 'none') return 'None';
      return str;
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
            <p><strong>Captain / Charterer:</strong> ${format(locked.chartererName)}</p>
            <p><strong>Yacht Name:</strong> ${format(locked.yachtName)}</p>
            <p><strong>Yacht Model:</strong> ${format(locked.yachtModel)}</p>
          </div>

          <div class="section">
            <h2>Charter Details</h2>
            <p><strong>Charter Type:</strong> ${format(locked.charterType || guest.charterType)}</p>
            <p><strong>Date:</strong> ${format(locked.charterStartDate || locked.charterDate || locked.charterFromDate || guest.charterStartDate || guest.charterDate)}</p>
            <p><strong>Start Time:</strong> ${startTime}</p>
            <p><strong>End Date:</strong> ${format(locked.charterEndDate || guest.charterEndDate)}</p>
            <p><strong>End Time:</strong> ${endTime}</p>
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
                    .map((g: string) => `<li>${g}</li>`)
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
                .join(' • ') || 'N/A'
            }</p>
          </div>

          <div class="section">
            <h2>Experience & Preferences</h2>
            <p><strong>Experience:</strong> ${format(guest.experience)}</p>
            <p><strong>Non-slip Shoes:</strong> ${
              typeof guest.nonSlip === 'boolean' ? (guest.nonSlip ? 'Yes' : 'No') : 'N/A'
            }</p>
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
            <p><strong>Total Amount:</strong> ${locked.totalAmount !== undefined ? `$${locked.totalAmount}` : 'N/A'}</p>
            <p><strong>Deposit Due:</strong> ${locked.depositDue !== undefined ? `$${locked.depositDue}` : 'N/A'}</p>
            <p><strong>Balance Due:</strong> ${locked.balanceDue !== undefined ? `$${locked.balanceDue}` : 'N/A'}</p>
          </div>

          <div class="section">
            <h2>Admin Summary</h2>
            <p>${summaryText ? summaryText.replace(/\n/g, '<br/>') : '<em>No admin summary entered.</em>'}</p>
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

  // Build combined customer view keyed by email
  const customerSummaries: CustomerSummary[] = (() => {
    const map: { [email: string]: CustomerSummary } = {};

    inquiries.forEach((inq) => {
      const email = inq.email?.trim().toLowerCase();
      if (!email) return;
      if (!map[email]) {
        map[email] = {
          email,
          name: inq.name,
          inquiries: [],
          registrations: [],
        };
      }
      map[email].inquiries.push(inq);
      // Prefer first non-empty name
      if (!map[email].name && inq.name) {
        map[email].name = inq.name;
      }
    });

    registrations.forEach((reg) => {
      const email =
        reg.guestEmail?.trim().toLowerCase() ||
        (reg.lockedFields?.email && String(reg.lockedFields.email).trim().toLowerCase());
      if (!email) return;
      if (!map[email]) {
        map[email] = {
          email,
          name: reg.lockedFields?.chartererName || undefined,
          inquiries: [],
          registrations: [],
        };
      }
      map[email].registrations.push(reg);
      if (!map[email].name && reg.lockedFields?.chartererName) {
        map[email].name = reg.lockedFields.chartererName;
      }
    });

    return Object.values(map).sort((a, b) => {
      const nameA = (a.name || a.email).toLowerCase();
      const nameB = (b.name || b.email).toLowerCase();
      return nameA.localeCompare(nameB);
    });
  })();

  const handleDeleteInquiry = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this inquiry?')) return;
    try {
      await deleteDoc(doc(db, 'charterInquiries', id));
      setInquiries(inquiries.filter(i => i.id !== id));
    } catch (error) {
      console.error('Error deleting inquiry:', error);
      alert('Failed to delete inquiry');
    }
  };

  const handleStatusChange = async (inq: CharterInquiry) => {
    let newStatus: 'contacted' | 'attn' = 'contacted';
    
    // Cycle: new → contacted, contacted → attn, attn → contacted
    if (inq.status === 'new' || !inq.status) {
      newStatus = 'contacted';
    } else if (inq.status === 'contacted') {
      newStatus = 'attn';
    } else if (inq.status === 'attn') {
      newStatus = 'contacted';
    } else {
      // Don't change status for form-sent or completed
      return;
    }
    
    try {
      await setDoc(
        doc(db, 'charterInquiries', inq.id),
        { status: newStatus },
        { merge: true }
      );
      setInquiries(prev =>
        prev.map(i => (i.id === inq.id ? { ...i, status: newStatus } : i))
      );
    } catch (error) {
      console.error('Error updating inquiry status:', error);
      alert('Failed to update inquiry status.');
    }
  };

  const getStatusLabel = (status?: string) => {
    if (!status || status === 'new') return 'New';
    if (status === 'contacted') return 'Seen';
    if (status === 'attn') return 'Attn';
    if (status === 'form-sent') return 'Form Sent';
    if (status === 'completed') return 'Completed';
    if (status === 'draft') return 'Draft';
    if (status === 'sent') return 'Sent';
    return status;
  };

  const getStatusClass = (status?: string) => {
    if (!status || status === 'new') return 'status-new';
    if (status === 'contacted') return 'status-contacted';
    if (status === 'attn') return 'status-attn';
    if (status === 'form-sent') return 'status-sent';
    if (status === 'completed') return 'status-completed';
    if (status === 'draft') return 'status-draft';
    return 'status-default';
  };

  if (loading) {
    return <div className="loading">Loading charter data...</div>;
  }

  return (
    <div className="charter-management">
      <div className="section-header">
        <h2>Charter Management</h2>
        <button
          className="btn-refresh"
          type="button"
          onClick={fetchData}
        >
          Refresh
        </button>
        <div className="view-tabs">
          <button
            className={`view-tab ${activeView === 'inquiries' ? 'active' : ''}`}
            onClick={() => setActiveView('inquiries')}
          >
            Inquiries ({inquiries.length})
          </button>
          <button
            className={`view-tab ${activeView === 'registrations' ? 'active' : ''}`}
            onClick={() => setActiveView('registrations')}
          >
            Registrations ({registrations.length})
          </button>
          <button
            className={`view-tab ${activeView === 'customers' ? 'active' : ''}`}
            onClick={() => setActiveView('customers')}
          >
            Customers ({customerSummaries.length})
          </button>
        </div>
      </div>

      {activeView === 'inquiries' && (
        <div className="inquiries-section">
          {inquiries.length === 0 ? (
            <div className="empty-state">
              <p>No charter inquiries yet.</p>
            </div>
          ) : (
            <div className="inquiries-list">
              {inquiries.map(inquiry => (
                <div key={inquiry.id} className="inquiry-card">
                  <div className="inquiry-header">
                    <div>
                      <h3>{inquiry.name}</h3>
                      <p className="inquiry-email">{inquiry.email}</p>
                    </div>
                    <button
                      type="button"
                      className={`status-badge-button ${getStatusClass(inquiry.status)}`}
                      onClick={() => handleStatusChange(inquiry)}
                      disabled={inquiry.status === 'form-sent' || inquiry.status === 'completed'}
                    >
                      {getStatusLabel(inquiry.status)}
                    </button>
                  </div>
                  <div className="inquiry-details">
                    <p><strong>Phone:</strong> {inquiry.phone}</p>
                    <p><strong>Charter Date:</strong> {inquiry.charterDate}</p>
                    <p><strong>Party Size:</strong> {inquiry.partySize} guests</p>
                    {inquiry.message && (
                      <p><strong>Message:</strong> {inquiry.message}</p>
                    )}
                    <p className="inquiry-date">
                      Submitted: {inquiry.createdAt?.toDate ? 
                        new Date(inquiry.createdAt.toDate()).toLocaleString() : 'N/A'}
                    </p>
                  </div>
                  <div className="inquiry-actions">
                    <button 
                      onClick={() => handleCreateForm(inquiry.id)}
                      className="btn-primary"
                    >
                      Create Registration Form
                    </button>
                    <button 
                      onClick={() => handleDeleteInquiry(inquiry.id)}
                      className="btn-delete"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeView === 'registrations' && (
        <div className="registrations-section">
          <button 
            onClick={() => navigate('/admin/charter-form/new')}
            className="btn-primary btn-new"
          >
            + New Registration Form
          </button>
          {registrations.length === 0 ? (
            <div className="empty-state">
              <p>No registration forms yet. Create one from an inquiry or start fresh.</p>
            </div>
          ) : (
            <div className="registrations-list">
              {registrations.map(reg => {
                // Treat any registration with guestData as completed, even if status didn't update
                const hasGuestData = reg.guestData && Object.keys(reg.guestData).length > 0;
                const effectiveStatus: CharterRegistration['status'] =
                  (reg.status as CharterRegistration['status']) || (hasGuestData ? 'completed' : 'draft');

                const guest = reg.guestData || {};
                const locked = reg.lockedFields || {};
                const displayEmail = guest.email || locked.email || reg.guestEmail || 'No email set';
                const displayPhone = guest.phone || locked.phone || 'N/A';
                const displayName = guest.fullName || locked.chartererName || 'Guest';

                return (
                  <div key={reg.id} className="registration-card">
                    <div className="registration-header">
                      <div>
                        <h3>Registration Form</h3>
                        <p className="registration-email">{displayEmail}</p>
                        {displayPhone !== 'N/A' && (
                          <p style={{ margin: '4px 0 0 0', fontSize: '0.9rem', color: '#666' }}>
                            📞 {displayPhone}
                          </p>
                        )}
                      </div>
                      <span className={`status-badge-button ${getStatusClass(effectiveStatus)}`} style={{ pointerEvents: 'none' }}>
                        {getStatusLabel(effectiveStatus)}
                      </span>
                    </div>
                    <div className="registration-details">
                      <p>
                        <strong>Created:</strong> {
                          (() => {
                            // If createdAt doesn't exist, fall back to updatedAt (for older forms)
                            const timestamp = reg.createdAt || reg.updatedAt;
                            if (!timestamp) return 'N/A';
                            
                            // Handle Firestore Timestamp
                            if (timestamp.toDate && typeof timestamp.toDate === 'function') {
                              return new Date(timestamp.toDate()).toLocaleString();
                            }
                            // Handle regular Date object
                            if (timestamp instanceof Date) {
                              return timestamp.toLocaleString();
                            }
                            // Handle timestamp number
                            if (typeof timestamp === 'number') {
                              return new Date(timestamp).toLocaleString();
                            }
                            // Handle string date
                            if (typeof timestamp === 'string') {
                              return new Date(timestamp).toLocaleString();
                            }
                            return 'N/A';
                          })()
                        }
                      </p>
                      {reg.updatedAt && (
                        <p>
                          <strong>Updated:</strong> {
                            (() => {
                              if (!reg.updatedAt) return 'N/A';
                              // Handle Firestore Timestamp
                              if (reg.updatedAt.toDate && typeof reg.updatedAt.toDate === 'function') {
                                return new Date(reg.updatedAt.toDate()).toLocaleString();
                              }
                              // Handle regular Date object
                              if (reg.updatedAt instanceof Date) {
                                return reg.updatedAt.toLocaleString();
                              }
                              // Handle timestamp number
                              if (typeof reg.updatedAt === 'number') {
                                return new Date(reg.updatedAt).toLocaleString();
                              }
                              // Handle string date
                              if (typeof reg.updatedAt === 'string') {
                                return new Date(reg.updatedAt).toLocaleString();
                              }
                              return 'N/A';
                            })()
                          }
                        </p>
                      )}
                    </div>
                    <div className="registration-details">
                      <div className="locked-fields-preview">
                        <p><strong>Guest Name:</strong> {displayName}</p>
                        <p><strong>Email:</strong> {displayEmail}</p>
                        <p><strong>Phone:</strong> {displayPhone}</p>
                        {reg.lockedFields && (
                          <>
                            <p><strong>Charter Date:</strong> {locked.charterStartDate || locked.charterDate || locked.charterFromDate || 'Not set'}</p>
                            <p><strong>Start Time:</strong> {formatTime(locked.charterStartTime || locked.startTime || locked.charterFromTime)}</p>
                            {locked.charterType && (
                              <p><strong>Charter Type:</strong> {locked.charterType}</p>
                            )}
                            {locked.partySize && (
                              <p><strong>Party Size:</strong> {locked.partySize}</p>
                            )}
                          </>
                        )}
                        {(reg.customerLink || reg.customerLinkPath) && (
                          <p style={{ fontSize: '0.85rem', color: '#555', marginTop: '8px' }}>
                            <strong>Customer Link:</strong>{' '}
                            <a 
                              href={reg.customerLink || `https://www.briankendzor.com${reg.customerLinkPath}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#1a73e8', textDecoration: 'underline' }}
                            >
                              {reg.customerLink || `https://www.briankendzor.com${reg.customerLinkPath}`}
                            </a>
                          </p>
                        )}
                      </div>
                      {hasGuestData && (
                        <div className="completed-form-preview" style={{
                          background: '#f0f7ff',
                          border: '2px solid #4CAF50',
                          borderRadius: '8px',
                          padding: '12px',
                          marginTop: '12px'
                        }}>
                          <p style={{ marginTop: 0, color: '#4CAF50', fontWeight: 'bold' }}>
                            ✅ Form Completed - Click "View Full Details" to see all guest information
                          </p>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                            {guest.experience && (
                              <p><strong>Sailing Experience:</strong> {guest.experience}</p>
                            )}
                            {guest.allergies && String(guest.allergies).trim().toLowerCase() !== 'none' && (
                              <p><strong>Allergies:</strong> {guest.allergies}</p>
                            )}
                            {guest.medical && String(guest.medical).trim().toLowerCase() !== 'none' && (
                              <p><strong>Medical Notes:</strong> {guest.medical}</p>
                            )}
                            {Array.isArray(guest.guests) && guest.guests.filter(Boolean).length > 0 && (
                              <p><strong>Additional Guests:</strong> {guest.guests.filter(Boolean).length}</p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="registration-actions">
                      <button 
                        onClick={() => {
                          setSelectedRegistration(reg);
                          const locked = reg.lockedFields || {};
                          const guest = reg.guestData || {};
                          setSummaryText(
                            reg.adminSummary ||
                            `Charter for ${guest.fullName || locked.chartererName || 'Guest'} on ` +
                            `${locked.charterDate || locked.charterFromDate || 'N/A'} ` +
                            `(${locked.charterType || 'Charter'}) with ${locked.partySize || guest.partySize || 1} guests.`
                          );
                        }}
                        className="btn-view"
                      >
                        View Full Details
                      </button>
                      <button 
                        onClick={() => handleEditForm(reg.id)}
                        className="btn-edit"
                      >
                        Edit Form
                      </button>
                      <button
                        onClick={() => handleDeleteRegistration(reg.id)}
                        className="btn-delete"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}


      {activeView === 'customers' && (
        <div className="registrations-section">
          {customerSummaries.length === 0 ? (
            <div className="empty-state">
              <p>No customers yet. Customers will appear here once you receive inquiries or registrations.</p>
            </div>
          ) : (
            <div className="registrations-list">
              {customerSummaries.map((customer) => {
                const totalInquiries = customer.inquiries.length;
                const totalRegistrations = customer.registrations.length;
                const completedRegistrations = customer.registrations.filter(
                  (reg) => (reg.status === 'completed') || (reg.guestData && Object.keys(reg.guestData).length > 0)
                );

                return (
                  <div key={customer.email} className="registration-card">
                    <div className="registration-header">
                      <div>
                        <h3>{customer.name || 'Unknown Customer'}</h3>
                        <p className="registration-email">{customer.email}</p>
                      </div>
                      <div>
                        <p style={{ margin: 0, fontSize: '0.9rem' }}>
                          <strong>Inquiries:</strong> {totalInquiries} &nbsp;|&nbsp;
                          <strong>Registrations:</strong> {totalRegistrations} &nbsp;|&nbsp;
                          <strong>Completed:</strong> {completedRegistrations.length}
                        </p>
                      </div>
                    </div>
                    <div className="registration-details">
                      {customer.inquiries[0] && (
                        <p>
                          <strong>Latest Inquiry Date:</strong>{' '}
                          {customer.inquiries[0].createdAt?.toDate
                            ? new Date(customer.inquiries[0].createdAt.toDate()).toLocaleString()
                            : 'N/A'}
                        </p>
                      )}
                      {customer.registrations[0] && (
                        <p>
                          <strong>Latest Registration Updated:</strong>{' '}
                          {customer.registrations[0].updatedAt?.toDate
                            ? new Date(customer.registrations[0].updatedAt.toDate()).toLocaleString()
                            : 'N/A'}
                        </p>
                      )}
                    </div>
                    <div className="registration-actions">
                      <button
                        className="btn-primary"
                        onClick={() => setSelectedCustomer(customer)}
                      >
                        View Customer Timeline
                      </button>
                      {getLatestCompletedRegistration(customer) && (
                        <button
                          className="btn-view"
                          type="button"
                          onClick={() => {
                            const latest = getLatestCompletedRegistration(customer);
                            if (!latest) return;
                            setSelectedRegistration(latest);
                            const locked = latest.lockedFields || {};
                            const guest = latest.guestData || {};
                            setSummaryText(
                              latest.adminSummary ||
                              `Charter for ${guest.fullName || locked.chartererName || 'Guest'} on ` +
                              `${locked.charterDate || locked.charterFromDate || guest.charterDate || 'N/A'} ` +
                              `(${locked.charterType || guest.charterType || 'Charter'}) with ` +
                              `${locked.partySize || guest.partySize || 1} guests.`
                            );
                          }}
                        >
                          View Trip Summary
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {selectedCustomer && (
        <>
          <div className="cm-modal-backdrop" onClick={() => setSelectedCustomer(null)} />
          <div className="cm-modal">
            <div className="cm-modal-header">
              <h3>Customer Details</h3>
              <button
                className="cm-modal-close"
                onClick={() => setSelectedCustomer(null)}
              >
                ×
              </button>
            </div>
            <div className="cm-modal-body">
              <div className="cm-modal-section">
                <h4>Customer</h4>
                <p><strong>Name:</strong> {selectedCustomer.name || 'Unknown'}</p>
                <p><strong>Email:</strong> {selectedCustomer.email}</p>
              </div>

              {/* Latest completed registration summary */}
              {(() => {
                const latest = getLatestCompletedRegistration(selectedCustomer);
                if (!latest) return null;

                const locked = latest.lockedFields || {};
                const guest = latest.guestData || {};

                return (
                  <div className="cm-modal-section cm-summary-section">
                    <h4>Latest Completed Registration Summary</h4>
                    <div className="cm-summary-grid">
                      <div className="cm-summary-block">
                        <h5>Charter Details</h5>
                        <p><strong>Charter Type:</strong> {locked.charterType || 'N/A'}</p>
                        <p><strong>Date:</strong> {locked.charterStartDate || locked.charterDate || locked.charterFromDate || 'N/A'}</p>
                        <p><strong>Start Time:</strong> {formatTime(locked.charterStartTime || locked.startTime || locked.charterFromTime)}</p>
                        {locked.location && (
                          <p><strong>Location:</strong> {locked.location}</p>
                        )}
                        {locked.totalAmount !== undefined && (
                          <p><strong>Total Amount:</strong> ${locked.totalAmount}</p>
                        )}
                        {locked.depositDue !== undefined && (
                          <p><strong>Deposit Due:</strong> ${locked.depositDue}</p>
                        )}
                        {locked.partySize && (
                          <p><strong>Party Size:</strong> {locked.partySize}</p>
                        )}
                      </div>

                      <div className="cm-summary-block">
                        <h5>Lead Guest</h5>
                        <p><strong>Name:</strong> {guest.fullName || locked.chartererName || 'N/A'}</p>
                        <p><strong>Email:</strong> {guest.email || locked.email || selectedCustomer.email || 'N/A'}</p>
                        <p><strong>Phone:</strong> {guest.phone || locked.phone || 'N/A'}</p>
                        <p><strong>Address:</strong> {guest.address || 'N/A'}</p>
                      </div>

                      <div className="cm-summary-block">
                        <h5>Additional Guests</h5>
                        {Array.isArray(guest.guests) && guest.guests.filter(Boolean).length > 0 ? (
                          <ul className="cm-summary-list">
                            {guest.guests.filter(Boolean).map((g: string, idx: number) => (
                              <li key={idx}>{g}</li>
                            ))}
                          </ul>
                        ) : (
                          <p>No additional guests listed.</p>
                        )}
                      </div>

                      <div className="cm-summary-block">
                        <h5>Health & Safety</h5>
                        {guest.allergies && <p><strong>Allergies:</strong> {guest.allergies}</p>}
                        {guest.medical && <p><strong>Medical Notes:</strong> {guest.medical}</p>}
                        {(guest.emgName || guest.emgPhone || guest.emgRelation) && (
                          <p>
                            <strong>Emergency Contact:</strong>{' '}
                            {[guest.emgName, guest.emgRelation, guest.emgPhone]
                              .filter(v => v && String(v).trim() !== '' && String(v).trim().toLowerCase() !== 'none')
                              .join(' • ') || 'N/A'}
                          </p>
                        )}
                      </div>

                      <div className="cm-summary-block">
                        <h5>Experience & Preferences</h5>
                        {guest.experience && <p><strong>Experience:</strong> {guest.experience}</p>}
                        {typeof guest.nonSlip === 'boolean' && (
                          <p><strong>Non-slip shoes:</strong> {guest.nonSlip ? 'Yes' : 'No'}</p>
                        )}
                      </div>

                      <div className="cm-summary-block">
                        <h5>Agreements & Notes</h5>
                        <div className="cm-summary-pills">
                          {guest.agreePolicies && <span className="cm-pill">Policies Agreed</span>}
                          {guest.agreeWaiver && <span className="cm-pill">Waiver Signed</span>}
                          {typeof guest.photoConsent === 'boolean' && (
                            <span className="cm-pill">
                              Photo Consent: {guest.photoConsent ? 'Yes' : 'No'}
                            </span>
                          )}
                        </div>
                        {guest.notes && (
                          <p style={{ marginTop: '0.5rem' }}>
                            <strong>Additional Notes:</strong> {guest.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="cm-modal-section">
                <h4>Inquiries ({selectedCustomer.inquiries.length})</h4>
                {selectedCustomer.inquiries.length === 0 ? (
                  <p>No inquiries for this customer.</p>
                ) : (
                  selectedCustomer.inquiries.map((inq) => (
                    <div key={inq.id} className="cm-modal-card">
                      <p><strong>Date:</strong> {inq.createdAt?.toDate
                        ? new Date(inq.createdAt.toDate()).toLocaleString()
                        : 'N/A'}</p>
                      <p><strong>Charter Date:</strong> {inq.charterDate}</p>
                      <p><strong>Party Size:</strong> {inq.partySize}</p>
                      {inq.message && <p><strong>Message:</strong> {inq.message}</p>}
                      <div className="cm-modal-actions">
                        <button
                          className="btn-primary"
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(null);
                            handleCreateForm(inq.id);
                          }}
                        >
                          Create Registration Form
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="cm-modal-section">
                <h4>Registrations ({selectedCustomer.registrations.length})</h4>
                {selectedCustomer.registrations.length === 0 ? (
                  <p>No registrations for this customer.</p>
                ) : (
                  selectedCustomer.registrations.map((reg) => {
                    const hasGuestData = reg.guestData && Object.keys(reg.guestData).length > 0;
                    const effectiveStatus: CharterRegistration['status'] =
                      (reg.status as CharterRegistration['status']) || (hasGuestData ? 'completed' : 'draft');

                    return (
                      <div key={reg.id} className="cm-modal-card">
                        <p><strong>Status:</strong> {effectiveStatus}</p>
                        <p><strong>Charter Date:</strong> {reg.lockedFields?.charterDate || reg.lockedFields?.charterFromDate || 'Not set'}</p>
                        <p><strong>Start Time:</strong> {formatTime(reg.lockedFields?.startTime || reg.lockedFields?.charterFromTime)}</p>
                        {hasGuestData && reg.guestData.fullName && (
                          <p><strong>Guest Name (submitted):</strong> {reg.guestData.fullName}</p>
                        )}
                        {(reg.customerLink || reg.customerLinkPath) && (
                          <p>
                            <strong>Customer Link:</strong>{' '}
                            <a 
                              href={reg.customerLink || `https://www.briankendzor.com${reg.customerLinkPath}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#1a73e8', textDecoration: 'underline' }}
                            >
                              {reg.customerLink || `https://www.briankendzor.com${reg.customerLinkPath}`}
                            </a>
                          </p>
                        )}
                        <div className="cm-modal-actions">
                          <button
                            className="btn-edit"
                            onClick={() => {
                              navigate(`/admin/charter-form/${reg.id}`);
                              setSelectedCustomer(null);
                            }}
                          >
                            View Registration (Admin)
                          </button>
                          <button
                            className="btn-delete"
                            onClick={() => handleDeleteRegistration(reg.id)}
                          >
                            Delete Registration
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}
      {selectedRegistration && (
        <>
          <div className="cm-modal-backdrop" onClick={() => setSelectedRegistration(null)} />
          <div className="cm-modal">
            <div className="cm-modal-header">
              <h3>Guest Submission Summary</h3>
              <button
                type="button"
                className="cm-modal-close"
                onClick={() => setSelectedRegistration(null)}
              >
                ×
              </button>
            </div>
            <div className="cm-modal-body">
              {(() => {
                const locked = selectedRegistration.lockedFields || {};
                const guest = selectedRegistration.guestData || {};
                return (
                  <>
                    <div className="cm-modal-section">
                      <h4>Vessel & Operator</h4>
                      {locked.companyName && <p><strong>Company:</strong> {locked.companyName}</p>}
                      {locked.chartererName && <p><strong>Captain / Charterer:</strong> {locked.chartererName}</p>}
                      {locked.yachtName && <p><strong>Yacht Name:</strong> {locked.yachtName}</p>}
                      {locked.yachtModel && <p><strong>Yacht Model:</strong> {locked.yachtModel}</p>}
                      {(locked.sleepFromDate || locked.sleepToDate || locked.sleepAboard) && (
                        <p>
                          <strong>Sleep Aboard:</strong>{' '}
                          {locked.sleepAboard
                            ? `Yes (${locked.sleepFromDate || 'start'} night)`
                            : 'No'}
                        </p>
                      )}
                    </div>

                    <div className="cm-modal-section">
                      <h4>Charter Details</h4>
                      <p><strong>Charter Type:</strong> {locked.charterType || guest.charterType || 'N/A'}</p>
                      <p><strong>Date:</strong> {locked.charterStartDate || locked.charterDate || locked.charterFromDate || guest.charterStartDate || guest.charterDate || 'N/A'}</p>
                      <p><strong>Start Time:</strong> {formatTime(locked.charterStartTime || locked.startTime || locked.charterFromTime || guest.charterStartTime || guest.startTime)}</p>
                      <p><strong>End Date:</strong> {locked.charterEndDate || guest.charterEndDate || 'N/A'}</p>
                      <p><strong>End Time:</strong> {formatTime(locked.charterEndTime || guest.charterEndTime)}</p>
                      <p><strong>Party Size:</strong> {locked.partySize || guest.partySize || 1}</p>
                      <p><strong>Location:</strong> {locked.location || guest.location || 'N/A'}</p>
                    </div>

                    <div className="cm-modal-section">
                      <h4>Lead Guest</h4>
                      <p><strong>Name:</strong> {guest.fullName || locked.chartererName || 'N/A'}</p>
                      <p><strong>Email:</strong> {guest.email || locked.email || selectedRegistration.guestEmail || 'N/A'}</p>
                      <p><strong>Phone:</strong> {guest.phone || locked.phone || 'N/A'}</p>
                      <p><strong>Address:</strong> {guest.address || 'N/A'}</p>
                    </div>

                    <div className="cm-modal-section">
                      <h4>Additional Guests</h4>
                      {Array.isArray(guest.guests) && guest.guests.filter(Boolean).length > 0 ? (
                        <ul className="cm-summary-list">
                          {guest.guests.filter(Boolean).map((g: string, idx: number) => (
                            <li key={idx}>{g}</li>
                          ))}
                        </ul>
                      ) : (
                        <p>No additional guests listed.</p>
                      )}
                    </div>

                    <div className="cm-modal-section">
                      <h4>Health & Safety</h4>
                      <p><strong>Allergies:</strong> {
                        guest.allergies && 
                        String(guest.allergies).trim().toLowerCase() !== 'none' 
                          ? guest.allergies 
                          : 'None'
                      }</p>
                      <p><strong>Medical Notes:</strong> {
                        guest.medical && 
                        String(guest.medical).trim().toLowerCase() !== 'none' 
                          ? guest.medical 
                          : 'None'
                      }</p>
                      <p>
                        <strong>Emergency Contact:</strong>{' '}
                        {[guest.emgName, guest.emgRelation, guest.emgPhone]
                          .filter(v => v && String(v).trim() !== '' && String(v).trim().toLowerCase() !== 'none')
                          .join(' • ') || 'N/A'}
                      </p>
                    </div>

                    <div className="cm-modal-section">
                      <h4>Experience & Preferences</h4>
                      {guest.experience && <p><strong>Experience:</strong> {guest.experience}</p>}
                      {guest.lifejackets && <p><strong>Lifejackets:</strong> {guest.lifejackets}</p>}
                      {typeof guest.nonSlip === 'boolean' && (
                        <p><strong>Non-slip shoes:</strong> {guest.nonSlip ? 'Yes' : 'No'}</p>
                      )}
                    </div>

                    <div className="cm-modal-section">
                      <h4>Agreements & Notes</h4>
                      <div className="cm-summary-pills">
                        {guest.agreePolicies && <span className="cm-pill">Policies Agreed</span>}
                        {guest.agreeWaiver && <span className="cm-pill">Waiver Signed</span>}
                        {typeof guest.photoConsent === 'boolean' && (
                          <span className="cm-pill">
                            Photo Consent: {guest.photoConsent ? 'Yes' : 'No'}
                          </span>
                        )}
                      </div>
                      {guest.notes && (
                        <p style={{ marginTop: '0.5rem' }}>
                          <strong>Guest Notes:</strong> {guest.notes}
                        </p>
                      )}
                    </div>

                    <div className="cm-modal-section">
                      <h4>Invoice Summary</h4>
                      {locked.charterFee !== undefined && locked.charterFee !== 0 && (
                        <p><strong>Charter Fee:</strong> ${locked.charterFee}</p>
                      )}
                      {locked.provisioning !== undefined && locked.provisioning !== 0 && (
                        <p><strong>Provisioning:</strong> ${locked.provisioning}</p>
                      )}
                      {locked.nationalParksFee !== undefined && locked.nationalParksFee !== 0 && (
                        <p><strong>National Parks Fee:</strong> ${locked.nationalParksFee}</p>
                      )}
                      {locked.cruisingPermit !== undefined && locked.cruisingPermit !== 0 && (
                        <p><strong>Cruising Permit:</strong> ${locked.cruisingPermit}</p>
                      )}
                      {locked.fuelSurcharge !== undefined && locked.fuelSurcharge !== 0 && (
                        <p><strong>Fuel Surcharge:</strong> ${locked.fuelSurcharge}</p>
                      )}
                      {locked.visarDonation !== undefined && locked.visarDonation !== 0 && (
                        <p><strong>Starlink High-Speed Internet Access:</strong> ${locked.visarDonation}</p>
                      )}
                      {locked.hotel !== undefined && locked.hotel !== 0 && (
                        <p><strong>Stand Up Paddle Boards:</strong> ${locked.hotel}</p>
                      )}
                      {locked.instructorFee !== undefined && locked.instructorFee !== 0 && (
                        <p><strong>ASA Certification Classes:</strong> ${locked.instructorFee}</p>
                      )}
                      {locked.otherAdditions !== undefined && locked.otherAdditions !== 0 && (
                        <p><strong>Other Additions:</strong> ${locked.otherAdditions}</p>
                      )}
                      {locked.totalAmount !== undefined && (
                        <p style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #ddd' }}>
                          <strong>Total Amount:</strong> ${locked.totalAmount}
                        </p>
                      )}
                      {locked.depositDue !== undefined && (
                        <p><strong>Deposit Due:</strong> ${locked.depositDue}</p>
                      )}
                      {locked.balanceDue !== undefined && (
                        <p><strong>Balance Due:</strong> ${locked.balanceDue}</p>
                      )}
                      <div className="cm-modal-actions" style={{ marginTop: '1rem' }}>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => handleGenerateInvoice(selectedRegistration)}
                        >
                          Generate Invoice
                        </button>
                      </div>
                    </div>

                    <div className="cm-modal-section">
                      <h4>Admin Summary (Editable)</h4>
                      <textarea
                        value={summaryText}
                        onChange={(e) => setSummaryText(e.target.value)}
                        rows={5}
                        style={{ width: '100%', fontFamily: 'inherit', fontSize: '0.95rem' }}
                      />
                      <div className="cm-modal-actions" style={{ marginTop: '0.75rem' }}>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={handleSaveSummary}
                          disabled={savingSummary}
                        >
                          {savingSummary ? 'Saving...' : 'Save Summary'}
                        </button>
                        <button
                          type="button"
                          className="btn-view"
                          onClick={handlePrintSummary}
                        >
                          Print Summary
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default CharterManagement;

