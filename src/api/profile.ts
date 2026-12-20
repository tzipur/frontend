import { api } from './api';
import type { ChildProfile } from '../types';
import { isOffline } from '../lib/supabase';
import { mockState } from '../lib/mockState';
import { getUserId } from '../contexts/AuthContext';

export interface ChildProfilePayload extends Omit<ChildProfile, 'id'> {
  id: string | null;
}

export interface ProfileData {
  children: ChildProfilePayload[];
  // Include other user preferences if any
}

// Wire shape of GET /users/profile (snake_case, per app/schemas/profile.py).
// The backend speaks snake_case and groups the hobby under `interests`; the
// frontend form/type use camelCase + a single `hobby`, so we map on the way in.
interface BackendChildProfile {
  child_user_id: string;
  child_nickname: string | null;
  age: number | null;
  gender: string | null;
  favorite_animal: string | null;
  interests: string[] | null;
}
interface BackendProfileResponse {
  user_id: string;
  nickname: string | null;
  type: string | null;
  children: BackendChildProfile[];
}

export const profileRequests = {
  getProfile: async (): Promise<ProfileData> => {
    if (isOffline) return mockState.getProfile();
    const userId = getUserId() || 'guest';
    const response = await api.get<BackendProfileResponse>('/users/profile', {
      params: { user_id: userId }
    });
    const children: ChildProfilePayload[] = (response.data.children ?? []).map((c) => ({
      id: c.child_user_id,
      nickname: c.child_nickname ?? '',
      age: c.age ?? undefined,
      gender: c.gender ?? undefined,
      favoriteAnimal: c.favorite_animal ?? undefined,
      hobby: c.interests?.[0] ?? '',
    }));
    return { children };
  },

  updateProfile: async (data: ProfileData): Promise<ProfileData> => {
    if (isOffline) return mockState.updateProfile(data);
    
    const userId = getUserId() || 'guest';
    
    const backendPayload = {
      user_id: userId,
      children: data.children.map(c => ({
        child_nickname: c.nickname,
        child_user_id: c.id,
        age: c.age,
        gender: c.gender,
        favorite_animal: c.favoriteAnimal,
        interests: c.hobby ? [c.hobby] : [],
        action: "save"
      }))
    };

    await api.post('/users/profile', backendPayload);
    return data;
  },
};
