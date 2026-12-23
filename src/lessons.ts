import { getFunctions, httpsCallable } from 'firebase/functions';
import courses from '../functions/courses.json';
import { registrationLink } from '../functions/customerEmail.js';
import { siteOrigin } from './charter';

export { courses };
export const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const timeZones = [...new Set([localZone, 'America/Tortola', 'America/Chicago', 'America/New_York',
  'America/Denver', 'America/Los_Angeles', 'UTC', ...Intl.supportedValuesOf('timeZone')])];

export interface Student {
  id: string;
  name: string;
  email: string;
  phone: string;
  paid: number;
  inquiryId?: string;
  token?: string;
  emailedAt?: string;
  registration?: {
    signature: string;
    phone: string;
    emergencyName: string;
    emergencyPhone: string;
    experience: string;
    signedAt: string;
    waiver: string;
  };
}

export interface Lesson {
  id: string;
  revision: number;
  course: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timeZone: string;
  location: string;
  price: number;
  deposit: number;
  capacity: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  students: Student[];
}

export async function bookingRequest<T>(name: string, data: object = {}) {
  try {
    return (await httpsCallable<object, T>(getFunctions(), name)(data)).data;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'functions/permission-denied') throw new Error('This account needs operator access to manage bookings.');
    if (code && ['functions/failed-precondition', 'functions/invalid-argument', 'functions/already-exists'].includes(code)) throw error;
    throw new Error('Could not reach the booking service. Refresh to check for changes and try again.');
  }
}

type Inquiry = { id: string; name: string; email: string; phone: string; lessonType: string };
export function getLessons(inquiryId?: string) {
  return bookingRequest<{ lessons: Lesson[]; inquiry?: Inquiry }>('listLessons', { inquiryId: inquiryId || null });
}

export function saveLesson(lesson: Lesson) {
  const students = lesson.students.map(({ id, name, email, phone, paid, inquiryId }) =>
    ({ id, name, email, phone, paid, inquiryId: inquiryId || null }));
  return bookingRequest<Lesson>('saveLesson', { ...lesson, students });
}

export function lessonLink(lesson: Lesson, student: Student) {
  return registrationLink(siteOrigin, 'lessons', lesson.id, student.token);
}
