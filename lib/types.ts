export type MediaType = 'movie' | 'tv';

export interface WatchProvider {
  name: string;
  url: string;
  color: string;
}

export interface EpisodeItem {
  number: number;
  title: string;
  durationMin: number;
  synopsis: string;
  stillUrl?: string;
}

export interface SeasonData {
  seasonNumber: number;
  episodes: EpisodeItem[];
}

export interface CastMember {
  id: string;
  name: string;
  character?: string;
  photoUrl?: string;
}

export interface MediaItem {
  id: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  arabicTitle: string;
  year: number;
  rating: number;
  certification: 'G' | 'PG' | 'PG-13' | 'R' | 'TV-Y' | 'TV-PG' | 'TV-14' | 'TV-MA';
  isKidsSafe: boolean;
  runtimeMin: number;
  seasonsCount?: number;
  genres: string[];
  synopsis: string;
  posterUrl: string;
  backdropUrl: string;
  fallbackImage?: 'scifi' | 'noir';
  trailerUrl: string;
  cast: string[];
  castMembers?: CastMember[];
  providers: WatchProvider[];
  seasons?: SeasonData[];
  top10Rank?: number;
  featured?: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  isKids: boolean;
  avatarColor: string;
  avatarIcon: 'user' | 'smile' | 'film' | 'star';
}

export interface WatchProgress {
  itemId: string;
  percent: number; // 0-100; >= 85 counts as completed
  lastUpdated: number;
  watchedEpisodes?: string[]; // e.g. "S1E1"
}

export interface AppSettings {
  tmdbApiKey: string;
  region: 'SA' | 'AE' | 'EG' | 'US';
  language: 'ar-SA' | 'en-US';
}
