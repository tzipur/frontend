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
/** One row of the library listing. */
export type StorySummary = Schemas['StorySummary'];
export type GenerateStoryResponse = Schemas['GenerateStoryResponse'];

export interface GenerateStoryPayload {
  user_id: string | null;
  story_brief: {
    selected_tags: string[];
    incident_description: string | null;
    created_for: string | null;
  };
}

export interface EditStoryPayload {
  edit_request: string;
  user_id: string | null;
}

export const storyRequests = {
  // The server wraps the list as {user_id, stories}; callers only need the rows.
  getLibrary: async (userId: string): Promise<StorySummary[]> => {
    if (isOffline) return mockState.getLibrary();
    const response = await api.get<Schemas['LibraryStoriesOut']>('/users/me/stories', {
      params: { user_id: userId },
    });
    return response.data.stories;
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

  deleteStory: async (storyId: string): Promise<void> => {
    if (isOffline) return mockState.deleteStory(storyId);
    await api.delete(`/users/me/stories/${storyId}`);
  },
};
