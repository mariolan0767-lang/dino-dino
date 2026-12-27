export type Language = 'tr' | 'en';

export type ItemCategory =
  | 'species'
  | 'hair'
  | 'hat'
  | 'mask'
  | 'glasses'
  | 'neck'
  | 'back'
  | 'costume'
  | 'color'
  | 'legendary';

export type RarityKey = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export interface RarityInfo {
  key: RarityKey;
  label_tr: string;
  label_en: string;
  color: string;
  weight: number;
  duplicateCoins: number;
}

export interface CatalogItem {
  id: string;
  category: ItemCategory;
  rarity: RarityKey;
  name_tr: string;
  name_en: string;
  description_tr: string;
  description_en: string;
  price: number | null;
  unlock_source: 'starter' | 'shop' | 'box' | 'both';
  visual_key: string;
  primary_color: string | null;
  secondary_color: string | null;
  accent_color: string | null;
  sort_order: number;
}

export interface UserLoadout {
  species_id: string;
  hair_id: string | null;
  hat_id: string | null;
  mask_id: string | null;
  glasses_id: string | null;
  neck_id: string | null;
  back_id: string | null;
  costume_id: string | null;
  legendary_id: string | null;
  color_preset_id: string | null;
  custom_primary: string | null;
  custom_belly: string | null;
  custom_accent: string | null;
}

export interface InventoryEntry {
  itemId: string;
  source: string;
  acquiredAt: string;
}

export interface UserProfile {
  id: number;
  username: string;
  email: string | null;
  language: Language;
  coins: number;
  xp: number;
  level: number;
  highScore: number;
  totalScore: number;
  totalDistance: number;
  totalGames: number;
  totalObstacles: number;
  bestStreak: number;
  mpWins: number;
  createdAt: string;
  inventory: InventoryEntry[];
  loadout: UserLoadout;
}

export interface PublicRoomSummary {
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
}

export interface RoomPlayer {
  userId: number;
  username: string;
  level: number;
  loadout: UserLoadout | null;
  connected: boolean;
  ready: boolean;
  alive: boolean;
  finished: boolean;
  score: number;
  distance: number;
  obstaclesPassed: number;
  y: number;
  ducking: boolean;
  speed: number;
}

export interface RoomState {
  code: string;
  name: string;
  isPrivate: boolean;
  maxPlayers: number;
  hostId: number;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
  seed: number;
  startedAt: number | null;
  countdownEndsAt: number | null;
  players: RoomPlayer[];
}

export interface StandingEntry {
  placement: number;
  userId: number;
  username: string;
  level: number;
  loadout: UserLoadout | null;
  score: number;
  distance: number;
  obstaclesPassed: number;
  alive: boolean;
  connected: boolean;
}

export interface ChallengeTask {
  id: string;
  type: string;
  target: number;
  label_tr: string;
  label_en: string;
  progress: number;
  rawProgress: number;
  done: boolean;
}

export interface WeeklyChallengeData {
  weekKey: string;
  templateId: string;
  title_tr: string;
  title_en: string;
  description_tr: string;
  description_en: string;
  startsAt: string;
  endsAt: string;
  tasks: ChallengeTask[];
  completed: boolean;
  rewardClaimed: boolean;
  rewardItemId: string | null;
  rewardRarity: RarityKey | null;
  rewardDuplicateCoins: number;
  dropRates: { rarity: RarityKey; percent: number }[];
}

export interface DailyMissionData {
  id: string;
  type: string;
  target: number;
  coins: number;
  label_tr: string;
  label_en: string;
  progress: number;
  done: boolean;
  claimed: boolean;
}

export interface ChallengesPayload {
  weekly: WeeklyChallengeData;
  daily: {
    dayKey: string;
    missions: DailyMissionData[];
  };
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  username: string;
  level: number;
  mpWins: number;
  value: number;
  speciesId: string;
  hatId: string | null;
  customPrimary: string | null;
}

export interface RunResult {
  runId: string;
  verifiedScore: number;
  verifiedDistance: number;
  verifiedObstacles: number;
  verifiedStreak: number;
  coinsEarned: number;
  xpEarned: number;
  newCoins: number;
  newXp: number;
  newLevel: number;
  newHighScore: boolean;
  isNewRecord: boolean;
  user?: UserProfile;
  weeklyUpdate?: { newlyCompleted?: boolean; completed?: boolean } | null;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface LocalSettings {
  language: Language;
  muted: boolean;
  volume: number;
  quality: GraphicsQuality;
}

export type ActiveModal =
  | null
  | 'multiplayer'
  | 'customize'
  | 'shop'
  | 'challenge'
  | 'inventory'
  | 'leaderboard'
  | 'settings';
