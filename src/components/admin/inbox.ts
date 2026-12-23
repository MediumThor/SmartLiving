import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query, type Timestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';

export const sources = ['charterInquiries', 'lessonInquiries', 'contactMessages'] as const;
export type Source = typeof sources[number];
export const kinds = { charterInquiries: 'Charter', lessonInquiries: 'Lesson', contactMessages: 'Contact' };

export interface Inquiry {
  id: string;
  source: Source;
  key: string;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  lessonType?: string;
  lessonId?: string;
  deliveryId?: string;
  delivery?: { pickup: string; destination: string };
  charterType?: string;
  charterDate?: string;
  partySize?: number;
  message?: string;
  lastReply?: string;
  repliedAt?: Timestamp;
  createdAt?: Timestamp;
  status?: 'new' | 'read' | 'contacted' | 'attn' | 'form-sent' | 'completed';
}

export function isDelivery(item: Inquiry) {
  return item.source === 'contactMessages' && item.subject === 'Boat Deliveries';
}

export function topic(item: Inquiry) {
  if (isDelivery(item) && item.delivery) return `${item.delivery.pickup} → ${item.delivery.destination}`;
  if (item.source === 'charterInquiries') return item.charterType ? `${item.charterType} charter` : 'Charter inquiry';
  return item.lessonType || item.subject || kinds[item.source];
}

export function useInquiries() {
  const [groups, setGroups] = useState<Partial<Record<Source, Inquiry[] | null>>>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const subscriptions = sources.map(source => {
      const feed = query(collection(db, source), orderBy('createdAt', 'desc'));
      return onSnapshot(feed, snapshot => {
        const items = snapshot.docs.map(row => ({
          ...row.data(), id: row.id, source, key: `${source}:${row.id}`,
        })) as Inquiry[];
        setGroups(current => ({ ...current, [source]: items }));
      }, () => setGroups(current => ({ ...current, [source]: null })));
    });
    return () => subscriptions.forEach(unsubscribe => unsubscribe());
  }, [attempt]);
  const items = sources.flatMap(source => groups[source] ?? [])
    .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  return {
    items,
    loading: sources.some(source => groups[source] === undefined),
    failed: sources.filter(source => groups[source] === null).map(source => kinds[source]),
    retry: () => setAttempt(n => n + 1),
  };
}
