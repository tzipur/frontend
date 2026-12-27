export interface Chapter {
  id: string;
  order: number;
  title: string;
  content: string;
  illustrationUrl: string;
}

export interface Story {
  id: string;
  title: string;
  subtitle: string;
  coverImageUrl: string;
  childProfileId: string;
  createdAt: string;
  inputMethod: 'speak' | 'write';
  parentInput: string;
  chapters: Chapter[];
  coachingTip?: string;
}
