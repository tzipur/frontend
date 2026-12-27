import { api } from './api';
import { REQUEST_TIMEOUT_MS } from '../lib/requestTimeout';
import { parseChildrenList, type FamilyChild, type Gender } from './registration';

/**
 * The calls of the children screens (KIDS 4.2, 4.3), the contact form
 * (PROF 4.2) and account deletion (ACC 4.3). Each flow maps 401 and 403
 * itself, so the app-wide logout is skipped.
 */
const config = { timeout: REQUEST_TIMEOUT_MS, handlesAuthErrors: true };

/** Deleting the account may take a while on the server (ACC 3.3): 30 seconds. */
export const DELETION_TIMEOUT_MS = 30_000;

/** KIDS 4.2: all five fields, which replace the stored ones. */
export interface ChildFields {
  child_nickname: string;
  birth_year: number;
  gender: Gender | null;
  avatar_id: string;
  interests: string[];
}

/** What happens to a removed child's stories (KIDS 2.3). */
export type StoriesChoice = 'move' | 'delete';

export const CONTACT_TOPICS = ['question', 'technical', 'my_data', 'feedback', 'other'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export interface ContactMessage {
  topic: ContactTopic;
  message: string;
  reply: boolean;
  reply_email: string | null;
  client_message_id: string;
  app_version: string | null;
  platform: 'web' | 'ios' | 'android' | 'other';
  captcha_token: string | null;
}

export const accountRequests = {
  /** KIDS 4.2: replaces one child's details and answers with the child as stored. */
  updateChild: async (childId: string, fields: ChildFields): Promise<FamilyChild> => {
    const response = await api.put<unknown>(`/users/me/children/${encodeURIComponent(childId)}`, fields, config);
    const [child] = parseChildrenList({ children: [response.data] }).children;
    return child ?? { child_user_id: childId, ...fields };
  },
  /** KIDS 4.4 from 14: one new child. Answers with its id. */
  addChild: async (fields: ChildFields): Promise<string | null> => {
    const { gender, ...rest } = fields;
    const response = await api.post<{ children?: { child_user_id?: unknown }[] }>(
      '/users/me/children',
      { children: [{ ...rest, ...(gender ? { gender } : {}) }] },
      config,
    );
    const id = response.data?.children?.[0]?.child_user_id;
    return typeof id === 'string' && id ? id : null;
  },
  /** KIDS 4.3: erases the child, and moves or deletes their stories. */
  removeChild: async (childId: string, stories: StoriesChoice): Promise<void> => {
    await api.delete(`/users/me/children/${encodeURIComponent(childId)}`, { ...config, params: { stories } });
  },
  /** PROF 4.2: the contact form, sent as an email to support. 204. */
  sendContact: async (message: ContactMessage): Promise<void> => {
    await api.post('/contact', message, config);
  },
  /** ACC 4.3: deletes the account. "pending" when the server finishes it later (202). */
  deleteAccount: async (): Promise<'deleted' | 'pending'> => {
    const response = await api.delete<{ status?: unknown }>('/users/me', { ...config, timeout: DELETION_TIMEOUT_MS });
    return response.status === 202 || response.data?.status === 'pending' ? 'pending' : 'deleted';
  },
};
