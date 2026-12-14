import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { CURATED_CATALOG } from '@/lib/catalog';
import { BUILTIN_TMDB_KEY, fetchTmdbCatalog } from '@/lib/tmdb';
import {
  EN_SYNOPSES,
  getTranslations,
  translateGenre,
  type AppLang,
} from '@/lib/i18n';
import type { AppSettings, MediaItem, UserProfile, WatchProgress } from '@/lib/types';

const STORAGE_KEY = 'mulfet_tv_state_v1';

const DEFAULT_PROFILES: UserProfile[] = [
  { id: 'main', name: 'الرئيسي', isKids: false, avatarColor: '#E50914', avatarIcon: 'user' },
  { id: 'cinema', name: 'سينما', isKids: false, avatarColor: '#F59E0B', avatarIcon: 'film' },
  { id: 'kids', name: 'أطفال', isKids: true, avatarColor: '#38BDF8', avatarIcon: 'smile' },
];

const DEFAULT_SETTINGS: AppSettings = {
  tmdbApiKey: '',
  region: 'SA',
  language: 'ar-SA',
};

interface PersistedState {
  profiles: UserProfile[];
  activeProfileId: string;
  watchlists: Record<string, string[]>;
  likedIds: Record<string, string[]>;
  hiddenIds: Record<string, string[]>;
  progress: Record<string, Record<string, WatchProgress>>;
  settings: AppSettings;
  kidsPin: string | null;
  searchHistory: string[];
}

interface AppContextValue {
  isHydrated: boolean;
  lang: AppLang;
  isRTL: boolean;
  t: ReturnType<typeof getTranslations>;
  toggleLanguage: () => void;
  getMediaTitle: (item: MediaItem) => string;
  getMediaSecondaryTitle: (item: MediaItem) => string | null;
  getMediaSynopsis: (item: MediaItem) => string;
  getGenreLabel: (genreAr: string) => string;
  getProfileDisplayName: (profile: UserProfile) => string;
  profiles: UserProfile[];
  activeProfile: UserProfile;
  setActiveProfileId: (id: string) => void;
  addProfile: (name: string, isKids: boolean) => void;
  deleteProfile: (id: string) => void;
  hiddenCount: number;
  restoreHiddenTitles: () => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  kidsPin: string | null;
  setKidsPin: (pin: string | null) => void;
  searchHistory: string[];
  addSearchHistory: (term: string) => void;
  removeSearchHistory: (term: string) => void;
  clearSearchHistory: () => void;
  catalog: MediaItem[];
  isLiveTmdb: boolean;
  isCatalogLoading: boolean;
  refetchCatalog: () => void;
  watchlistIds: string[];
  toggleWatchlist: (itemId: string) => void;
  isInWatchlist: (itemId: string) => boolean;
  likedIds: string[];
  toggleLike: (itemId: string) => void;
  isLiked: (itemId: string) => boolean;
  hideTitle: (itemId: string) => void;
  progressMap: Record<string, WatchProgress>;
  markProgress: (itemId: string, percent: number) => void;
  toggleEpisodeWatched: (itemId: string, episodeKey: string, totalEpisodes: number) => void;
  markSeasonEpisodes: (
    itemId: string,
    episodeKeys: string[],
    watched: boolean,
    totalEpisodes: number
  ) => void;
  getItemById: (id: string) => MediaItem | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [state, setState] = useState<PersistedState>({
    profiles: DEFAULT_PROFILES,
    activeProfileId: 'main',
    watchlists: {
      main: ['movie-693134', 'tv-1399', 'movie-157336'],
      kids: ['movie-1022789', 'movie-1184918'],
    },
    likedIds: {},
    hiddenIds: {},
    progress: {
      main: {
        'tv-95396': {
          itemId: 'tv-95396',
          percent: 45,
          lastUpdated: Date.now() - 3600000,
          watchedEpisodes: ['S1E1'],
        },
        'movie-157336': {
          itemId: 'movie-157336',
          percent: 62,
          lastUpdated: Date.now() - 7200000,
        },
      },
    },
    settings: DEFAULT_SETTINGS,
    kidsPin: null,
    searchHistory: [],
  });

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<PersistedState>;
        setState((prev) => ({
          profiles: parsed.profiles?.length ? parsed.profiles : prev.profiles,
          activeProfileId: parsed.activeProfileId ?? prev.activeProfileId,
          watchlists: parsed.watchlists ?? prev.watchlists,
          likedIds: parsed.likedIds ?? prev.likedIds,
          hiddenIds: parsed.hiddenIds ?? prev.hiddenIds,
          progress: parsed.progress ?? prev.progress,
          settings: { ...prev.settings, ...(parsed.settings ?? {}) },
          kidsPin: parsed.kidsPin ?? prev.kidsPin,
          searchHistory: Array.isArray(parsed.searchHistory)
            ? parsed.searchHistory
            : prev.searchHistory,
        }));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const persist = (updater: (prev: PersistedState) => PersistedState) => {
    setState((prev) => {
      const next = updater(prev);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const tmdbKey = BUILTIN_TMDB_KEY || state.settings.tmdbApiKey.trim();
  const lang: AppLang = state.settings.language === 'en-US' ? 'en' : 'ar';
  const isRTL = lang === 'ar';
  const t = useMemo(() => getTranslations(lang), [lang]);

  const {
    data: liveCatalog,
    isLoading: isCatalogLoading,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: ['tmdb-catalog', tmdbKey, state.settings.language],
    queryFn: () => fetchTmdbCatalog(tmdbKey, state.settings.language),
    enabled: tmdbKey.length > 0,
    staleTime: 1000 * 60 * 15,
    retry: 1,
  });

  const activeProfile = useMemo(
    () =>
      state.profiles.find((p) => p.id === state.activeProfileId) ??
      state.profiles[0] ??
      DEFAULT_PROFILES[0],
    [state.profiles, state.activeProfileId]
  );

  const rawCatalog = liveCatalog && liveCatalog.length > 0 ? liveCatalog : CURATED_CATALOG;
  const isLiveTmdb = Boolean(liveCatalog && liveCatalog.length > 0);

  const hiddenForProfile = state.hiddenIds[activeProfile.id] ?? [];

  const catalog = useMemo(() => {
    return rawCatalog.filter((item) => {
      if (hiddenForProfile.includes(item.id)) return false;
      if (activeProfile.isKids && !item.isKidsSafe) return false;
      return true;
    });
  }, [rawCatalog, hiddenForProfile, activeProfile.isKids]);

  const watchlistIds = state.watchlists[activeProfile.id] ?? [];
  const likedIds = state.likedIds[activeProfile.id] ?? [];
  const progressMap = state.progress[activeProfile.id] ?? {};

  const value = useMemo<AppContextValue>(
    () => ({
      isHydrated,
      lang,
      isRTL,
      t,
      toggleLanguage: () =>
        persist((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            language: prev.settings.language === 'ar-SA' ? 'en-US' : 'ar-SA',
          },
        })),
      getMediaTitle: (item) => (lang === 'ar' ? item.arabicTitle : item.title),
      getMediaSecondaryTitle: (item) => {
        if (item.title === item.arabicTitle) return null;
        return lang === 'ar' ? item.title : item.arabicTitle;
      },
      getMediaSynopsis: (item) => {
        if (lang === 'en' && EN_SYNOPSES[item.id]) return EN_SYNOPSES[item.id];
        return item.synopsis;
      },
      getGenreLabel: (genreAr) => translateGenre(genreAr, lang),
      getProfileDisplayName: (prof) => {
        if (lang === 'ar') return prof.name;
        if (prof.id === 'main' && prof.name === 'الرئيسي') return 'Main';
        if (prof.id === 'cinema' && prof.name === 'سينما') return 'Cinema';
        if (prof.id === 'kids' && prof.name === 'أطفال') return 'Kids';
        return prof.name;
      },
      profiles: state.profiles,
      activeProfile,
      setActiveProfileId: (id) =>
        persist((prev) => ({ ...prev, activeProfileId: id })),
      addProfile: (name, isKids) => {
        const clean = name.trim();
        if (!clean) return;
        const palette = ['#E50914', '#8B5CF6', '#10B981', '#F59E0B', '#38BDF8'];
        const newProfile: UserProfile = {
          id: `prof-${Date.now().toString(36)}`,
          name: clean,
          isKids,
          avatarColor: isKids ? '#38BDF8' : palette[state.profiles.length % palette.length],
          avatarIcon: isKids ? 'smile' : 'star',
        };
        persist((prev) => ({
          ...prev,
          profiles: [...prev.profiles, newProfile],
          activeProfileId: newProfile.id,
        }));
      },
      deleteProfile: (id) => {
        if (id === 'main') return;
        persist((prev) => {
          const remaining = prev.profiles.filter((p) => p.id !== id);
          if (remaining.length === 0) return prev;
          return {
            ...prev,
            profiles: remaining,
            activeProfileId:
              prev.activeProfileId === id ? remaining[0].id : prev.activeProfileId,
          };
        });
      },
      hiddenCount: hiddenForProfile.length,
      restoreHiddenTitles: () =>
        persist((prev) => ({
          ...prev,
          hiddenIds: { ...prev.hiddenIds, [activeProfile.id]: [] },
        })),
      settings: state.settings,
      updateSettings: (patch) =>
        persist((prev) => ({
          ...prev,
          settings: { ...prev.settings, ...patch },
        })),
      kidsPin: state.kidsPin,
      setKidsPin: (pin) =>
        persist((prev) => ({
          ...prev,
          kidsPin: pin && /^\d{4}$/.test(pin) ? pin : null,
        })),
      searchHistory: state.searchHistory,
      addSearchHistory: (term) => {
        const clean = term.trim();
        if (clean.length < 2) return;
        persist((prev) => {
          const filtered = prev.searchHistory.filter(
            (h) => h.toLowerCase() !== clean.toLowerCase()
          );
          return {
            ...prev,
            searchHistory: [clean, ...filtered].slice(0, 10),
          };
        });
      },
      removeSearchHistory: (term) =>
        persist((prev) => ({
          ...prev,
          searchHistory: prev.searchHistory.filter((h) => h !== term),
        })),
      clearSearchHistory: () =>
        persist((prev) => ({
          ...prev,
          searchHistory: [],
        })),
      catalog,
      isLiveTmdb,
      isCatalogLoading,
      refetchCatalog: () => {
        refetchCatalog();
      },
      watchlistIds,
      toggleWatchlist: (itemId) =>
        persist((prev) => {
          const current = prev.watchlists[activeProfile.id] ?? [];
          const nextList = current.includes(itemId)
            ? current.filter((x) => x !== itemId)
            : [itemId, ...current];
          return {
            ...prev,
            watchlists: { ...prev.watchlists, [activeProfile.id]: nextList },
          };
        }),
      isInWatchlist: (itemId) => watchlistIds.includes(itemId),
      likedIds,
      toggleLike: (itemId) =>
        persist((prev) => {
          const current = prev.likedIds[activeProfile.id] ?? [];
          const nextList = current.includes(itemId)
            ? current.filter((x) => x !== itemId)
            : [itemId, ...current];
          return {
            ...prev,
            likedIds: { ...prev.likedIds, [activeProfile.id]: nextList },
          };
        }),
      isLiked: (itemId) => likedIds.includes(itemId),
      hideTitle: (itemId) =>
        persist((prev) => {
          const current = prev.hiddenIds[activeProfile.id] ?? [];
          if (current.includes(itemId)) return prev;
          return {
            ...prev,
            hiddenIds: {
              ...prev.hiddenIds,
              [activeProfile.id]: [...current, itemId],
            },
          };
        }),
      progressMap,
      markProgress: (itemId, percent) =>
        persist((prev) => {
          const profileProgress = prev.progress[activeProfile.id] ?? {};
          const existing = profileProgress[itemId];
          return {
            ...prev,
            progress: {
              ...prev.progress,
              [activeProfile.id]: {
                ...profileProgress,
                [itemId]: {
                  itemId,
                  percent: Math.max(0, Math.min(100, percent)),
                  lastUpdated: Date.now(),
                  watchedEpisodes: existing?.watchedEpisodes ?? [],
                },
              },
            },
          };
        }),
      toggleEpisodeWatched: (itemId, episodeKey, totalEpisodes) =>
        persist((prev) => {
          const profileProgress = prev.progress[activeProfile.id] ?? {};
          const existing = profileProgress[itemId];
          const currentEps = existing?.watchedEpisodes ?? [];
          const nextEps = currentEps.includes(episodeKey)
            ? currentEps.filter((e) => e !== episodeKey)
            : [...currentEps, episodeKey];
          const pct =
            totalEpisodes > 0
              ? Math.min(100, Math.round((nextEps.length / totalEpisodes) * 100))
              : 0;
          return {
            ...prev,
            progress: {
              ...prev.progress,
              [activeProfile.id]: {
                ...profileProgress,
                [itemId]: {
                  itemId,
                  percent: pct,
                  lastUpdated: Date.now(),
                  watchedEpisodes: nextEps,
                },
              },
            },
          };
        }),
      markSeasonEpisodes: (itemId, episodeKeys, watched, totalEpisodes) =>
        persist((prev) => {
          const profileProgress = prev.progress[activeProfile.id] ?? {};
          const existing = profileProgress[itemId];
          const currentEps = new Set(existing?.watchedEpisodes ?? []);
          if (watched) {
            episodeKeys.forEach((k) => currentEps.add(k));
          } else {
            episodeKeys.forEach((k) => currentEps.delete(k));
          }
          const nextEps = Array.from(currentEps);
          const pct =
            totalEpisodes > 0
              ? Math.min(100, Math.round((nextEps.length / totalEpisodes) * 100))
              : 0;
          return {
            ...prev,
            progress: {
              ...prev.progress,
              [activeProfile.id]: {
                ...profileProgress,
                [itemId]: {
                  itemId,
                  percent: pct,
                  lastUpdated: Date.now(),
                  watchedEpisodes: nextEps,
                },
              },
            },
          };
        }),
      getItemById: (id) =>
        rawCatalog.find((item) => item.id === id) ??
        CURATED_CATALOG.find((item) => item.id === id),
    }),
    [
      isHydrated,
      lang,
      isRTL,
      t,
      state.profiles,
      state.settings,
      state.kidsPin,
      state.searchHistory,
      activeProfile,
      catalog,
      rawCatalog,
      isLiveTmdb,
      isCatalogLoading,
      refetchCatalog,
      watchlistIds,
      likedIds,
      progressMap,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
