import type { Story } from '../types';
import type {
  FetchedStory, GeneratedStory, GenerateStoryResponse, LibraryList, ReadyStory,
  SaveStoryResponse, StoryChanges, StorySummary,
} from '../api/stories';
import type { ProfileData } from '../api/profile';
import { mockStories, mockParentProfile } from './mockData';

// Generate a random ID helper
const generateId = () => Math.random().toString(36).substring(2, 9);

const MOCK_USER_ID = 'mock-user';
const MOCK_LIBRARY_ID = 'mock-library';

// Offline mode must return exactly what the real backend returns (the types
// come from its OpenAPI schema), or local dev drifts from prod. The backend
// sends no chapter titles, so neither does the mock.
const toGeneratedStory = (story: Story, editsLeft: number): GeneratedStory => ({
  story_id: story.id,
  title: story.title,
  library_id: MOCK_LIBRARY_ID,
  created_for: story.childProfileId || null,
  created_at: story.createdAt,
  cover_image_url: story.coverImageUrl || '',
  chapters: story.chapters.map(ch => ({
    chapter_num: ch.order, text: ch.content, image_url: ch.illustrationUrl || '',
  })),
  coaching_tip: story.coachingTip || '',
  edits_left: editsLeft,
});

const toFetchedStory = (story: Story, status: FetchedStory['status'],
                        editsLeft?: number): FetchedStory => {
  const { edits_left: _omitted, ...rest } = toGeneratedStory(story, 0);
  return {
    ...rest,
    id: story.id,
    status,
    read_count: 0,
    // Like the server: only a draft still open for editing carries a budget.
    ...(editsLeft === undefined ? {} : { edits_left: editsLeft }),
  };
};

const toSummary = (story: Story, readCount: number, isFavorite = false, labels: string[] = []): StorySummary => ({
  story_id: story.id,
  title: story.title,
  created_for: story.childProfileId || null,
  created_at: story.createdAt,
  cover_image_url: story.coverImageUrl || '',
  read_count: readCount,
  is_favorite: isFavorite,
  labels,
});

// Like the server: a ready story is kept for 7 days from when it was made (READY_STORY_DAYS).
const READY_MS = 7 * 24 * 60 * 60 * 1000;

const toReady = (story: Story, readCount: number): ReadyStory => ({
  story_id: story.id,
  title: story.title,
  created_for: story.childProfileId || null,
  created_at: story.createdAt,
  expires_at: new Date(new Date(story.createdAt).getTime() + READY_MS).toISOString(),
  cover_image_url: story.coverImageUrl || '',
  read_count: readCount,
});

const notFound = (id: string) =>
  Object.assign(new Error(`Story ${id} not found`), { response: { status: 404, data: { detail: 'not found' } } });

const generated = (story: Story, editsLeft: number): GenerateStoryResponse => ({
  user: { user_id: MOCK_USER_ID },
  story: toGeneratedStory(story, editsLeft),
});

// Mirrors the server's edit budget (Config.MAX_EDITS).
const MAX_EDITS = 3;

class MockState {
  stories: Story[] = [...mockStories];
  drafts: Story[] = [];
  editsLeft: Record<string, number> = {};
  /** Drafts finalized in the preview: "ready to read" until saved. */
  finalized = new Set<string>();
  reads: Record<string, number> = {};
  favorites = new Set<string>();
  labels: Record<string, string[]> = {};
  profile: ProfileData = {
    children: mockParentProfile.children.map(child => ({
      id: child.id,
      nickname: child.nickname,
      age: child.age,
      hobby: child.hobby,
      favoriteAnimal: child.favoriteAnimal,
    })),
  };

  async delay(ms: number = 500) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Stories
  async getLibrary(): Promise<LibraryList> {
    await this.delay(300);
    return {
      stories: this.stories.map(s => this.summary(s)),
      ready: this.drafts.filter(s => this.finalized.has(s.id)).map(s => toReady(s, this.reads[s.id] ?? 0)),
    };
  }

  async getStory(id: string): Promise<FetchedStory> {
    await this.delay(300);
    const approved = this.stories.find(s => s.id === id);
    if (approved) return { ...toFetchedStory(approved, 'approved'), read_count: this.reads[id] ?? 0 };
    const draft = this.drafts.find(s => s.id === id);
    if (!draft) throw notFound(id);
    const editsLeft = this.finalized.has(id) ? undefined : (this.editsLeft[id] ?? MAX_EDITS);
    return { ...toFetchedStory(draft, 'pending', editsLeft), read_count: this.reads[id] ?? 0 };
  }

  async generateStory(brief: any): Promise<GenerateStoryResponse> {
    await this.delay(3000); // simulate generation time
    const newStory: Story = {
      id: `mock-${generateId()}`,
      title: `הסיפור של ${brief.created_for || 'ילד'} (Mock)`,
      subtitle: 'סיפור חדש שנוצר אופליין',
      coverImageUrl: '',
      childProfileId: brief.created_for === 'נועם' ? 'child-001' : 'child-002',
      createdAt: new Date().toISOString(),
      inputMethod: 'write',
      parentInput: brief.incident_description || '',
      coachingTip: 'טיפ: דברו על הרגשות שעלו בסיפור.',
      chapters: [
        {
          id: 'mock-ch1',
          order: 1,
          title: 'ההתחלה',
          content: `זהו סיפור שנוצר במצב לא מקוון. ${brief.incident_description || 'משהו מעניין קרה.'}`,
          illustrationUrl: ''
        }
      ]
    };
    this.drafts.unshift(newStory);
    this.editsLeft[newStory.id] = MAX_EDITS;
    return generated(newStory, MAX_EDITS);
  }

  // Like the server: finalizing keeps the story unsaved, under "ready to read".
  async approveStory(id: string): Promise<void> {
    await this.delay(300);
    if (this.drafts.some(s => s.id === id)) this.finalized.add(id);
  }

  async saveStory(id: string, createdFor?: string | null): Promise<SaveStoryResponse> {
    await this.delay(300);
    const saved = this.stories.find(s => s.id === id);
    if (saved) return { message: 'success', story_id: id, created_for: saved.childProfileId };
    const index = this.drafts.findIndex(s => s.id === id);
    if (index === -1) throw notFound(id);
    const story = this.drafts.splice(index, 1)[0];
    this.finalized.delete(id);
    if (createdFor !== undefined) story.childProfileId = createdFor ?? '';
    this.stories.unshift(story);
    return { message: 'success', story_id: id, created_for: story.childProfileId || null };
  }

  summary(story: Story): StorySummary {
    return toSummary(story, this.reads[story.id] ?? 0, this.favorites.has(story.id), this.labels[story.id] ?? []);
  }

  async updateStory(id: string, changes: StoryChanges): Promise<StorySummary> {
    await this.delay(300);
    const story = this.stories.find(s => s.id === id);
    if (!story) throw notFound(id);
    if (changes.created_for !== undefined) story.childProfileId = changes.created_for ?? '';
    if (changes.is_favorite !== undefined) {
      if (changes.is_favorite) this.favorites.add(id);
      else this.favorites.delete(id);
    }
    if (changes.labels !== undefined) this.labels[id] = [...changes.labels];
    return this.summary(story);
  }

  async duplicateStory(id: string, createdFor: string | null): Promise<StorySummary> {
    await this.delay(300);
    const source = this.stories.find(s => s.id === id);
    if (!source) throw notFound(id);
    const copy: Story = {
      ...source,
      id: `mock-${generateId()}`,
      childProfileId: createdFor ?? '',
      createdAt: new Date().toISOString(),
      chapters: source.chapters.map(ch => ({ ...ch })),
    };
    this.stories.unshift(copy);
    this.labels[copy.id] = [...(this.labels[id] ?? [])];
    return this.summary(copy);
  }

  async countRead(id: string): Promise<number> {
    await this.delay(100);
    if (!this.stories.some(s => s.id === id) && !this.drafts.some(s => s.id === id)) throw notFound(id);
    this.reads[id] = (this.reads[id] ?? 0) + 1;
    return this.reads[id];
  }

  async editStory(id: string, updates: { edit_request: string }): Promise<GenerateStoryResponse> {
    await this.delay(1000);
    let index = this.stories.findIndex(s => s.id === id);
    let list = this.stories;
    
    if (index === -1) {
      index = this.drafts.findIndex(s => s.id === id);
      list = this.drafts;
    }
    
    if (index === -1) throw new Error(`Story ${id} not found`);

    const editsLeft = this.editsLeft[id] ?? MAX_EDITS;
    if (editsLeft <= 0) {
      // Same shape as the server's 409, as axios would surface it.
      throw Object.assign(new Error('no edits left'), {
        response: { status: 409, data: { detail: 'no edits left', edits_left: 0 } },
      });
    }
    this.editsLeft[id] = editsLeft - 1;

    // Simplistic mock edit
    if (list[index].chapters && list[index].chapters.length > 0) {
      list[index].chapters[0].content = updates.edit_request;
    }

    return generated(list[index], this.editsLeft[id]);
  }

  async deleteStory(id: string): Promise<void> {
    await this.delay(500);
    this.stories = this.stories.filter(s => s.id !== id);
    this.drafts = this.drafts.filter(s => s.id !== id);
    this.finalized.delete(id);
  }

  // Profile
  async getProfile(): Promise<ProfileData> {
    await this.delay(300);
    return this.profile;
  }

  async updateProfile(data: ProfileData): Promise<ProfileData> {
    await this.delay(500);
    
    // Assign IDs to new children
    const newChildren = data.children.map(child => ({
      ...child,
      id: child.id || `child-${generateId()}`
    }));
    
    this.profile.children = newChildren;
    return this.profile;
  }
}

export const mockState = new MockState();
