import { api } from './api';
import { isOffline } from '../lib/supabase';
import { mockState } from '../lib/mockState';
import { getUserId } from '../contexts/AuthContext';

export interface StoryChapter {
  chapter_num: number;
  title?: string;
  chapter_name?: string;
  text: string;
  image_url: string;
}

export interface StoryLibraryItem {
  story_id: string; // Used to be storyId
  status: string;
  title: string;
  cover_image_url: string; // Used to be coverImageLink
  created_for: string; // Used to be createdFor
  created_at: string; // Used to be createdAt
  coaching_tip?: string;
  chapters?: StoryChapter[];
  // Edits the server will still accept. Sent only while the story is a draft.
  edits_left?: number;
}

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
  getLibrary: async (userId: string): Promise<StoryLibraryItem[]> => {
    if (isOffline) return mockState.getLibrary();
    const response = await api.get<StoryLibraryItem[]>('/users/me/stories', {
      params: { user_id: userId },
    });
    return response.data;
  },

  getStory: async (storyId: string): Promise<any> => {
    if (isOffline) return mockState.getStory(storyId);
    const response = await api.get(`/users/me/stories/${storyId}`);
    return response.data;
  },

  generateStory: async (data: GenerateStoryPayload): Promise<any> => {
    if (isOffline) return mockState.generateStory(data.story_brief);
    const response = await api.post('/users/me/stories', data);
    return response.data;
  },

  editStory: async ({ storyId, data }: { storyId: string; data: EditStoryPayload }): Promise<any> => {
    if (isOffline) return mockState.editStory(storyId, data);
    const response = await api.put(`/users/me/stories/${storyId}`, data);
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
