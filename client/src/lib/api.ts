import { getSavedToken } from './storage';
import {
  CatalogItem,
  ChallengesPayload,
  LeaderboardEntry,
  RarityInfo,
  RarityKey,
  RunResult,
  UserLoadout,
  UserProfile,
} from '../types/game';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getSavedToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`) as Error & { code?: string; status?: number };
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  register(payload: { username: string; email?: string; password: string; language?: string }) {
    return request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { username: string; password: string }) {
    return request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  me() {
    return request<{ user: UserProfile }>('/api/auth/me');
  },
  updateProfile(payload: { language?: string; username?: string }) {
    return request<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  getCatalog() {
    return request<{
      categories: string[];
      rarities: Record<RarityKey, RarityInfo>;
      dropRates: { rarity: RarityKey; percent: number }[];
      items: CatalogItem[];
    }>('/api/catalog');
  },
  buyItem(itemId: string) {
    return request<{ success: boolean; itemId: string; price: number; remainingCoins: number; user: UserProfile }>(
      '/api/shop/buy',
      { method: 'POST', body: JSON.stringify({ itemId }) }
    );
  },
  saveLoadout(loadout: Partial<UserLoadout>) {
    return request<{ success: boolean; user: UserProfile }>('/api/inventory/loadout', {
      method: 'PUT',
      body: JSON.stringify(loadout),
    });
  },
  startRun(payload: { mode?: 'solo' | 'multiplayer'; roomCode?: string | null; seed?: number }) {
    return request<{ runId: string; runToken: string; seed: number; startedAtMs: number; weekKey: string }>(
      '/api/runs/start',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },
  finishRun(payload: {
    runToken: string;
    score: number;
    distance: number;
    obstaclesPassed: number;
    maxStreak: number;
    jumpCount?: number;
    placement?: number | null;
  }) {
    return request<RunResult>('/api/runs/finish', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getChallenges() {
    return request<ChallengesPayload>('/api/challenges/current');
  },
  claimWeeklyBox() {
    return request<{
      success: boolean;
      weekKey: string;
      rarity: RarityKey;
      item: CatalogItem;
      isDuplicate: boolean;
      duplicateCoins: number;
      newCoins: number;
      user: UserProfile;
    }>('/api/challenges/weekly/claim', { method: 'POST' });
  },
  claimDailyMission(missionId: string) {
    return request<{ success: boolean; missionId: string; coinsEarned: number; newCoins: number; user: UserProfile }>(
      '/api/challenges/daily/claim',
      { method: 'POST', body: JSON.stringify({ missionId }) }
    );
  },
  getLeaderboard(type: 'high_score' | 'weekly' | 'most_played' | 'total_distance') {
    return request<{ type: string; weekKey: string; entries: LeaderboardEntry[] }>(`/api/leaderboard?type=${type}`);
  },
  getPlayerProfile(userId: number) {
    return request<{
      profile: {
        id: number;
        username: string;
        level: number;
        highScore: number;
        totalScore: number;
        totalDistance: number;
        totalGames: number;
        totalObstacles: number;
        bestStreak: number;
        mpWins: number;
        itemCount: number;
        createdAt: string;
        loadout: UserLoadout;
      };
    }>(`/api/leaderboard/player/${userId}`);
  },
};
