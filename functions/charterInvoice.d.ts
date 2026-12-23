import type { AgreementFields, GuestAnswers } from '../src/charter';
import type { customerEmail } from './customerEmail.js';

export const addOnLabels: Record<'snorkeling' | 'sup' | 'starlink' | 'scuba', string>;
export function readAddOns(data: AgreementFields): NonNullable<AgreementFields['addOns']>;
export function priceLines(data: AgreementFields): { label: string; amount: number }[];
export function money(amount: number): string;
export function formatTime(value?: string): string;
export function formatDate(value?: string): string;

export interface Invoice {
  number: string;
  issued: string;
  name: string;
  email: string;
  problem: string;
  contact: string[];
  provider: string;
  title: string;
  party: string;
  start: string;
  end: string;
  lines: [string, string][];
  totals: [string, string][];
  terms: string[];
}

export function charterInvoice(record: {
  id: string; status: string; guestEmail: string; lockedFields: AgreementFields; guestData: GuestAnswers;
}, now?: Date): Invoice;
export function invoiceEmail(invoice: Invoice, message?: string): ReturnType<typeof customerEmail>;
