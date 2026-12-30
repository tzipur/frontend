import { api } from './api';
import { isOffline } from '../lib/supabase';
import { mockState } from '../lib/mockState';
import { getUserId } from '../contexts/AuthContext';
import type { components } from './schema';

// Response shapes come from the backend's OpenAPI schema (src/api/schema.d.ts,
// regenerated with `npm run gen:api`), never hand-written: if the backend stops
// sending a field the frontend reads, `tsc` fails instead of prod.
type Schemas = components['schemas'];

/** A story as generate/edit return it (POST/PUT /users/me/stories...). */
export type GeneratedStory = Schemas['Story'];
/** A story as GET /users/me/stories/{id} returns it. */
export type FetchedStory = Schemas['StoryOut'];
/** What the preview and reader render: handed over from generate/edit, or fetched. */
export type ReadableStory = GeneratedStory | FetchedStory;
export type StoryChapter = ReadableStory['chapters'] extends (infer C)[] | null | undefined ? C : never;
/** One saved story in the library listing (LIB 4.1 `stories`). */
export type StorySummary = Schemas['StorySummary'];
/** One of the parent's own unsaved stories, "ready to read" for 7 days (LIB 4.1 `ready`). */
export type ReadyStory = Schemas['ReadyStory'];
/** GET /users/me/stories: the family's saved stories and the caller's ready ones. */
export type LibraryList = Schemas['LibraryStoriesOut'];
export type SaveStoryResponse = Schemas['SaveStoryResponse'];
/** What LIB 4.3 can change on a saved story: any of these, at least one. */
export interface StoryChanges {
  is_favorite?: boolean;
  /** The whole list of tags, which replaces the story's. */
  labels?: string[];
  /** A child's user_id, or null for the general shelf. */
  created_for?: string | null;
}
export type GenerateStoryResponse = Schemas['GenerateStoryResponse'];
/** GEN 4.1: the age groups, the lengths a parent may pick, and a guest's defaults. */
export type StoryOptions = Schemas['StoryOptionsOut'];
export type AgeGroup = Schemas['AgeGroupOut'];

export interface GenerateStoryPayload {
  user_id: string | null;
  story_brief: {
    selected_tags: string[];
    incident_description: string | null;
    created_for: string | null;
    /** A general story's age group (GEN 4.2). A child's comes from the birth year. */
    age_group?: string | null;
    /** 5, 7 or 10. Missing: the age group's own length. */
    chapter_count?: number;
  };
}

export interface EditStoryPayload {
  edit_request: string;
  user_id: string | null;
}

export const storyRequests = {
  /** LIB 4.1. The caller is the bearer token; no user id is sent. */
  getLibrary: async (): Promise<LibraryList> => {
    if (isOffline) return mockState.getLibrary();
    const response = await api.get<LibraryList>('/users/me/stories');
    return response.data;
  },

  /** GEN 4.1. No token: the answer holds no user data. */
  getStoryOptions: async (): Promise<StoryOptions> => {
    const response = await api.get<StoryOptions>('/story-options');
    return response.data;
  },

  getStory: async (storyId: string): Promise<FetchedStory> => {
    if (isOffline) return mockState.getStory(storyId);
    const response = await api.get<FetchedStory>(`/users/me/stories/${storyId}`);
    return response.data;
  },

  generateStory: async (data: GenerateStoryPayload): Promise<GenerateStoryResponse> => {
    if (isOffline) return mockState.generateStory(data.story_brief);
    const response = await api.post<GenerateStoryResponse>('/users/me/stories', data);
    return response.data;
  },

  editStory: async ({ storyId, data }: { storyId: string; data: EditStoryPayload }): Promise<GenerateStoryResponse> => {
    if (isOffline) return mockState.editStory(storyId, data);
    const response = await api.put<GenerateStoryResponse>(`/users/me/stories/${storyId}`, data);
    return response.data;
  },

  // Approve (finalize) a story so it can be read, and trigger its illustrations.
  // This is the read-gate, open to guests and registered users alike -- NOT the
  // registered-only "save to a child's shelf" feature.
  approveStory: async (storyId: string): Promise<void> => {
    if (isOffline) return mockState.approveStory(storyId);
    const userId = getUserId();
    await api.post(`/users/me/stories/${storyId}/approve`, { user_id: userId });
  },

  /**
   * Save a ready story to a shelf (LIB 4.2): registered parents only. With no
   * `createdFor` the story goes to the shelf it was made for; a string or null
   * (the general shelf) is the parent's own choice. The answer's created_for
   * is where it went: null when that child is no longer active.
   */
  saveStory: async ({ storyId, createdFor }: { storyId: string; createdFor?: string | null }): Promise<SaveStoryResponse> => {
    if (isOffline) return mockState.saveStory(storyId, createdFor);
    const body = createdFor === undefined ? undefined : { created_for: createdFor };
    // A 403 here is a chosen child gone (E-60), not a lost session: the save flow handles it.
    const response = await api.post<SaveStoryResponse>(`/users/me/stories/${storyId}/save`, body, { handlesAuthErrors: true });
    return response.data;
  },

  /** Change a saved story's favorite, tags or shelf (LIB 4.3). The answer is its new row. */
  updateStory: async ({ storyId, changes }: { storyId: string; changes: StoryChanges }): Promise<StorySummary> => {
    if (isOffline) return mockState.updateStory(storyId, changes);
    // A 403 here is a chosen child gone (E-60), not a lost session: the caller handles it.
    const response = await api.patch<StorySummary>(`/users/me/stories/${storyId}`, changes, { handlesAuthErrors: true });
    return response.data;
  },

  /** Copy a saved story onto a shelf (LIB 4.4); null is the general shelf. The answer is the copy's row. */
  duplicateStory: async ({ storyId, createdFor }: { storyId: string; createdFor: string | null }): Promise<StorySummary> => {
    if (isOffline) return mockState.duplicateStory(storyId, createdFor);
    const response = await api.post<StorySummary>(`/users/me/stories/${storyId}/duplicate`, { created_for: createdFor }, { handlesAuthErrors: true });
    return response.data;
  },

  /** Count one read to the end (LIB 4.6). Returns the new count. */
  countRead: async (storyId: string): Promise<number> => {
    if (isOffline) return mockState.countRead(storyId);
    // Silent (LIB 4.6): a failed count never signs the reader out.
    const response = await api.post<Schemas['ReadCountOut']>(`/users/me/stories/${storyId}/reads`, undefined, { handlesAuthErrors: true });
    return response.data.read_count;
  },

  /** Take a saved story, or the caller's own ready one, out of the library (LIB 4.5). */
  deleteStory: async (storyId: string): Promise<void> => {
    if (isOffline) return mockState.deleteStory(storyId);
    await api.delete(`/users/me/stories/${storyId}`, { handlesAuthErrors: true });
  },
};
