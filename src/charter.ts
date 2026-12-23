import { registrationLink } from '../functions/customerEmail.js';
import { addOnLabels, priceLines } from '../functions/charterInvoice.js';
export { addOnLabels, priceLines, readAddOns, money, formatTime, formatDate } from '../functions/charterInvoice.js';

export const siteOrigin = import.meta.env.VITE_SITE_ORIGIN || 'https://www.briankendzor.com';
export const charterTypes = [
  'Sunset Sail', 'Half-Day', 'Full-Day', 'Six-Day', 'Private Lesson / Coaching', 'Special Event', 'Custom',
];

export const checkInNote = 'Charter begins on Monday; however, you will be able to check in Sunday afternoon and stay on the yacht Sunday night.';

export type AddOn = keyof typeof addOnLabels;
export const addOnKeys = Object.keys(addOnLabels) as AddOn[];
export type AddOns = Partial<Record<AddOn, number>>;

type Pricing = Partial<Record<'charterFee' | 'provisioning' | 'nationalParksFee' | 'cruisingPermit' |
  'fuelSurcharge' | 'instructorFee' | 'otherAdditions' | 'hotel' | 'visarDonation' |
  'depositDue' | 'totalAmount' | 'balanceDue', number>> & { addOns?: AddOns };

export interface TripFields {
  timeZone?: string;
  charterStartDate?: string; charterStartTime?: string; charterEndDate?: string; charterEndTime?: string;
  charterType?: string; location?: string; partySize?: number;
  fullName?: string; email?: string; phone?: string; address?: string;
  charterDate?: string; startTime?: string;
}

export interface AgreementFields extends TripFields, Pricing {
  agreementDateText?: string; yachtName?: string; yachtModel?: string;
  companyName?: string; chartererName?: string; charterFromDate?: string; charterFromTime?: string;
  sleepFromDate?: string; sleepToDate?: string; sleepAboard?: boolean;
}

export interface GuestAnswers extends TripFields {
  guests?: string[]; emgName?: string; emgPhone?: string; emgRelation?: string;
  experience?: string; allergies?: string; medical?: string; lifejackets?: string;
  agreePolicies?: boolean; agreeWaiver?: boolean; photoConsent?: boolean; notes?: string;
}

export function totals(data: Pricing) {
  const cents = priceLines(data).reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  const due = cents - Math.round((data.depositDue || 0) * 100);
  return { totalAmount: cents / 100, balanceDue: Math.max(0, due) / 100 };
}

export function registrationStatus(data: { status?: string; guestData?: object }) {
  if (data.status === 'completed' || Object.keys(data.guestData ?? {}).length) return 'completed';
  return data.status === 'sent' ? 'sent' : 'draft';
}

export function guestLink(id: string, token?: string) {
  return registrationLink(siteOrigin, 'charterRegistrations', id, token);
}
