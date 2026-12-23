type Source = 'charterRegistrations' | 'lessons' | 'charterInquiries' | 'lessonInquiries' | 'contactMessages';
export function registrationLink(origin: string, source: 'charterRegistrations' | 'lessons', id: string, token?: string): string;
export function customerEmail(input: {
  source: Source;
  email: string;
  message?: string;
  original?: string;
  fields?: object;
  link?: string;
}): { to: string; subject: string; text: string; html: string };
export function previewId(mail: ReturnType<typeof customerEmail>): Promise<string>;
