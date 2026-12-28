export type Phase = 'lobby' | 'incident' | 'investigation' | 'discussion' | 'voting' | 'reveal';
export type Role = 'culprit' | 'detective' | 'witness' | 'insider' | 'informant' | 'innocent';
export type Colour = 'maroon' | 'mustard' | 'teal';
export type Footwear = 'sandals' | 'sneakers' | 'nagra shoes';
export type Scent = 'rose attar' | 'sandalwood attar' | 'lemon hair oil';

export interface Settings { investigationMin: number; discussionMin: number; privateChat: boolean; events: boolean; filter: boolean }
export interface Clue { id: string; title: string; text: string; source: string; sharedBy?: string }
export interface Message { id: number; at: number; from: string; name: string; text: string; channel: 'public' | 'private' | 'system'; to?: string; reactions: Record<string, string[]> }
export interface Suspect { id: string; name: string; bio: string; colour: Colour; isPlayer: boolean }
export interface PlayerView { id: string; nick: string; avatar: number; host: boolean; ready: boolean; online: boolean; suspectId?: string }

export interface View {
  code: string; phase: Phase; endsAt: number | null; now: number; you: string; settings: Settings;
  players: PlayerView[]; suspects: Suspect[]; messages: Message[]; publicClues: Clue[];
  mine?: {
    role: Role; roleName: string; brief: string; objective: string; alibi: string; points: number;
    clues: Clue[]; checked: boolean; traded: boolean; rumoured: boolean;
    inspected: string[]; allies: string[]; allyRequests: string[]; vote?: string;
  };
  votedCount: number;
  result?: Result;
}
export interface Result {
  culpritId: string; accusedId: string | null; caught: boolean; tieNote: string; story: string;
  chain: string[]; votes: { voter: string; target: string }[];
  scores: { playerId: string; nick: string; role: Role; points: number; notes: string[] }[];
  winners: string;
}
export const AVATARS = ['🦉', '🐯', '🦊', '🐘', '🐒', '🦚', '🐊', '🐐', '🦜', '🐢'];
export const QUICK = ['Tor kotha bishash hocche na!', 'Proof koi?', 'Ami kichui jani na!', 'Ekhane kichu ekta golmal ache.', 'Suspect confirmed!', 'Bhai, tui dhora khaiso!'];
export const LOCATIONS = [
  { id: 'almirah', name: 'Almirah Room', bn: 'আলমারির ঘর', icon: '🗄️' },
  { id: 'verandah', name: 'Back Verandah', bn: 'পেছনের বারান্দা', icon: '👣' },
  { id: 'club', name: 'Community Club', bn: 'ক্লাব ঘর', icon: '🎲' },
  { id: 'tea', name: 'Tea Stall', bn: 'চায়ের দোকান', icon: '🫖' },
  { id: 'grocery', name: 'Grocery Shop', bn: 'মুদি দোকান', icon: '🧺' },
  { id: 'rooftop', name: 'Rooftop', bn: 'ছাদ', icon: '🌙' },
  { id: 'alley', name: 'Local Alley', bn: 'গলি', icon: '🏮' },
];
