import type { EpisodeItem, MediaItem, MediaType, SeasonData, WatchProvider } from './types';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMG_POSTER = 'https://image.tmdb.org/t/p/w500';
const IMG_BACKDROP = 'https://image.tmdb.org/t/p/w780';
const IMG_PROFILE = 'https://image.tmdb.org/t/p/w185';

export const BUILTIN_TMDB_KEY = (process.env.EXPO_PUBLIC_TMDB_API_KEY ?? '').trim();

const GENRE_ID_MAP: Record<number, string> = {
  28: 'أكشن',
  12: 'مغامرة',
  16: 'رسوم متحركة',
  35: 'كوميديا',
  80: 'إثارة',
  18: 'دراما',
  10751: 'رسوم متحركة',
  14: 'مغامرة',
  878: 'خيال علمي',
  53: 'إثارة',
  10759: 'أكشن',
  10765: 'خيال علمي',
};

const PROVIDER_COLORS: Record<string, string> = {
  Netflix: '#E50914',
  'Disney Plus': '#1D4ED8',
  'Disney+': '#1D4ED8',
  'Apple TV': '#3F3F46',
  'Apple TV+': '#3F3F46',
  'Apple TV Plus': '#3F3F46',
  'Amazon Prime Video': '#0284C7',
  Shahid: '#16A34A',
  'Shahid VIP': '#16A34A',
  OSN: '#E50914',
  'OSN+': '#E50914',
  STARZPLAY: '#F59E0B',
};

interface TmdbRawItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  genres?: Array<{ id: number; name: string }>;
  adult?: boolean;
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
}

function buildAuth(apiKey: string): { headers: Record<string, string>; querySuffix: string } {
  const trimmed = apiKey.trim();
  if (trimmed.length > 50 && trimmed.includes('.')) {
    return {
      headers: {
        Authorization: `Bearer ${trimmed}`,
        Accept: 'application/json',
      },
      querySuffix: '',
    };
  }
  return {
    headers: { Accept: 'application/json' },
    querySuffix: `&api_key=${encodeURIComponent(trimmed)}`,
  };
}

function mapTmdbItem(raw: TmdbRawItem, forcedType?: MediaType): MediaItem | null {
  const mType: MediaType =
    forcedType ?? (raw.media_type === 'tv' ? 'tv' : 'movie');
  if (!raw.poster_path && !raw.backdrop_path) return null;

  const dateStr = raw.release_date || raw.first_air_date || '2024-01-01';
  const year = Number(dateStr.slice(0, 4)) || 2024;
  const rawGenreIds = raw.genre_ids ?? (raw.genres ? raw.genres.map((g) => g.id) : []);
  const genres = rawGenreIds
    .map((id) => GENRE_ID_MAP[id])
    .filter((g): g is string => Boolean(g));
  const uniqueGenres = Array.from(new Set(genres));
  const isFamily =
    rawGenreIds.includes(10751) ||
    (rawGenreIds.includes(16) && !raw.adult);

  const displayTitle =
    raw.title || raw.name || raw.original_title || raw.original_name || 'Untitled';
  const engTitle = raw.original_title || raw.original_name || displayTitle;

  const runtimeMin =
    raw.runtime ??
    (raw.episode_run_time && raw.episode_run_time.length > 0
      ? raw.episode_run_time[0]
      : mType === 'tv'
        ? 48
        : 118);

  return {
    id: `${mType}-${raw.id}`,
    tmdbId: raw.id,
    mediaType: mType,
    title: engTitle,
    arabicTitle: displayTitle,
    year,
    rating: Number((raw.vote_average ?? 7.2).toFixed(1)),
    certification: isFamily ? 'PG' : mType === 'tv' ? 'TV-14' : 'PG-13',
    isKidsSafe: isFamily,
    runtimeMin,
    seasonsCount: mType === 'tv' ? (raw.number_of_seasons ?? 1) : undefined,
    genres: uniqueGenres.length > 0 ? uniqueGenres : ['دراما'],
    synopsis: raw.overview?.trim() || '',
    posterUrl: raw.poster_path
      ? `${IMG_POSTER}${raw.poster_path}`
      : `${IMG_BACKDROP}${raw.backdrop_path}`,
    backdropUrl: raw.backdrop_path
      ? `${IMG_BACKDROP}${raw.backdrop_path}`
      : `${IMG_POSTER}${raw.poster_path}`,
    fallbackImage: mType === 'tv' ? 'noir' : 'scifi',
    trailerUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${engTitle} ${year} official trailer`)}`,
    cast: [],
    providers: [
      {
        name: 'TMDB Watch',
        url: `https://www.themoviedb.org/${mType}/${raw.id}/watch`,
        color: '#E50914',
      },
    ],
  };
}

export async function fetchTmdbCatalog(
  apiKey: string,
  language: string
): Promise<MediaItem[]> {
  if (!apiKey.trim()) return [];
  const { headers, querySuffix } = buildAuth(apiKey);
  const [trendingRes, moviesRes, tvRes] = await Promise.all([
    fetch(`${TMDB_BASE}/trending/all/week?language=${language}${querySuffix}`, { headers }),
    fetch(`${TMDB_BASE}/movie/popular?language=${language}${querySuffix}`, { headers }),
    fetch(`${TMDB_BASE}/tv/popular?language=${language}${querySuffix}`, { headers }),
  ]);

  if (!trendingRes.ok) {
    throw new Error('Failed to reach TMDB');
  }

  const [trendingJson, moviesJson, tvJson] = await Promise.all([
    trendingRes.json(),
    moviesRes.ok ? moviesRes.json() : { results: [] },
    tvRes.ok ? tvRes.json() : { results: [] },
  ]);

  const seen = new Set<string>();
  const items: MediaItem[] = [];

  const pushMapped = (list: TmdbRawItem[], forced?: MediaType, markTop10?: boolean) => {
    let rank = 1;
    for (const raw of list) {
      if (raw.media_type === 'person') continue;
      const mapped = mapTmdbItem(raw, forced);
      if (!mapped || seen.has(mapped.id)) continue;
      if (markTop10 && rank <= 10) {
        mapped.top10Rank = rank;
        if (rank <= 4) mapped.featured = true;
        rank += 1;
      }
      seen.add(mapped.id);
      items.push(mapped);
    }
  };

  pushMapped(trendingJson.results ?? [], undefined, true);
  pushMapped(moviesJson.results ?? [], 'movie', false);
  pushMapped(tvJson.results ?? [], 'tv', false);

  return items;
}

export async function searchTmdb(
  apiKey: string,
  query: string,
  language: string
): Promise<MediaItem[]> {
  if (!apiKey.trim() || !query.trim()) return [];
  const { headers, querySuffix } = buildAuth(apiKey);
  const url = `${TMDB_BASE}/search/multi?query=${encodeURIComponent(query)}&language=${language}&include_adult=false${querySuffix}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return [];
  const json = await res.json();
  const list: TmdbRawItem[] = json.results ?? [];
  return list
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .map((r) => mapTmdbItem(r))
    .filter((x): x is MediaItem => x !== null);
}

export async function fetchTmdbItemDetails(
  apiKey: string,
  mediaType: MediaType,
  tmdbId: number,
  language: string,
  region: string
): Promise<{ item: MediaItem; similar: MediaItem[] } | null> {
  if (!apiKey.trim()) return null;
  const { headers, querySuffix } = buildAuth(apiKey);
  const url = `${TMDB_BASE}/${mediaType}/${tmdbId}?language=${language}&append_to_response=credits,videos,watch/providers,similar${querySuffix}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  const raw = await res.json();
  const base = mapTmdbItem(raw, mediaType);
  if (!base) return null;

  // Fallback English overview if Arabic overview is empty
  if (!base.synopsis && language !== 'en-US') {
    try {
      const enRes = await fetch(
        `${TMDB_BASE}/${mediaType}/${tmdbId}?language=en-US${querySuffix}`,
        { headers }
      );
      if (enRes.ok) {
        const enJson = await enRes.json();
        if (enJson.overview) base.synopsis = enJson.overview;
      }
    } catch {
      // ignore fallback errors
    }
  }

  // Cast with profile photos & character names
  const castList: Array<{
    id: number;
    name: string;
    character?: string;
    profile_path?: string | null;
  }> = raw.credits?.cast ?? [];
  const topCast = castList.slice(0, 12);
  base.cast = topCast.map((c) => c.name);
  base.castMembers = topCast.map((c) => ({
    id: String(c.id),
    name: c.name,
    character: c.character?.trim() || undefined,
    photoUrl: c.profile_path ? `${IMG_PROFILE}${c.profile_path}` : undefined,
  }));

  // Trailer (prefer YouTube Trailer, fallback to English videos if localized has none)
  let videos: Array<{ site: string; type: string; key: string }> = raw.videos?.results ?? [];
  if (!videos.some((v) => v.site === 'YouTube')) {
    try {
      const vidRes = await fetch(
        `${TMDB_BASE}/${mediaType}/${tmdbId}/videos?language=en-US${querySuffix}`,
        { headers }
      );
      if (vidRes.ok) {
        const vidJson = await vidRes.json();
        videos = vidJson.results ?? [];
      }
    } catch {
      // ignore
    }
  }
  const ytTrailer =
    videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ??
    videos.find((v) => v.site === 'YouTube');
  if (ytTrailer) {
    base.trailerUrl = `https://www.youtube.com/watch?v=${ytTrailer.key}`;
  }

  // Watch Providers for user's region (fallback to US)
  const wpResults = raw['watch/providers']?.results ?? {};
  const regional = wpResults[region] ?? wpResults['US'];
  if (regional) {
    const watchLink = regional.link ?? `https://www.themoviedb.org/${mediaType}/${tmdbId}/watch`;
    const flatrate: Array<{ provider_name: string }> = [
      ...(regional.flatrate ?? []),
      ...(regional.rent ?? []),
    ];
    const uniqueNames = Array.from(new Set(flatrate.map((p) => p.provider_name))).slice(0, 5);
    if (uniqueNames.length > 0) {
      base.providers = uniqueNames.map<WatchProvider>((name) => ({
        name,
        url: watchLink,
        color: PROVIDER_COLORS[name] ?? '#E50914',
      }));
    }
  }

  // Seasons skeleton for TV
  if (mediaType === 'tv' && Array.isArray(raw.seasons)) {
    const validSeasons = (raw.seasons as Array<{ season_number: number }>)
      .filter((s) => s.season_number > 0)
      .slice(0, 8);
    if (validSeasons.length > 0) {
      base.seasonsCount = validSeasons.length;
      base.seasons = validSeasons.map<SeasonData>((s) => ({
        seasonNumber: s.season_number,
        episodes: [],
      }));
    }
  }

  // Similar titles
  const similarRaw: TmdbRawItem[] = raw.similar?.results ?? [];
  const similar = similarRaw
    .map((r) => mapTmdbItem(r, mediaType))
    .filter((x): x is MediaItem => x !== null)
    .slice(0, 10);

  return { item: base, similar };
}

export interface StudioDef {
  id: string;
  name: string;
  arName: string;
  accent: string;
  bg: string;
  mediaType: MediaType;
  queryParams: string;
}

export const STUDIOS_LIST: StudioDef[] = [
  {
    id: 'marvel',
    name: 'MARVEL',
    arName: 'مارفل',
    accent: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.16)',
    mediaType: 'movie',
    queryParams: 'with_companies=420&sort_by=popularity.desc',
  },
  {
    id: 'a24',
    name: 'A24',
    arName: 'A24',
    accent: '#F4F4F5',
    bg: 'rgba(244, 244, 245, 0.12)',
    mediaType: 'movie',
    queryParams: 'with_companies=41077&sort_by=vote_count.desc',
  },
  {
    id: 'pixar',
    name: 'PIXAR',
    arName: 'بيكسار',
    accent: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.16)',
    mediaType: 'movie',
    queryParams: 'with_companies=3&sort_by=popularity.desc',
  },
  {
    id: 'hbo',
    name: 'HBO',
    arName: 'HBO',
    accent: '#A78BFA',
    bg: 'rgba(167, 139, 250, 0.16)',
    mediaType: 'tv',
    queryParams: 'with_networks=49&sort_by=popularity.desc',
  },
  {
    id: 'netflix',
    name: 'NETFLIX',
    arName: 'نتفليكس',
    accent: '#E50914',
    bg: 'rgba(229, 9, 20, 0.16)',
    mediaType: 'tv',
    queryParams: 'with_networks=213&sort_by=popularity.desc',
  },
  {
    id: 'anime',
    name: 'ANIME',
    arName: 'أنمي',
    accent: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.16)',
    mediaType: 'tv',
    queryParams: 'with_genres=16&with_original_language=ja&sort_by=popularity.desc',
  },
];

export const GENRE_AR_TO_TMDB_ID: Record<string, number> = {
  'أكشن': 28,
  'مغامرة': 12,
  'رسوم متحركة': 16,
  'كوميديا': 35,
  'إثارة': 53,
  'دراما': 18,
  'خيال علمي': 878,
};

export async function fetchTmdbByStudio(
  apiKey: string,
  studio: StudioDef,
  language: string
): Promise<MediaItem[]> {
  if (!apiKey.trim()) return [];
  const { headers, querySuffix } = buildAuth(apiKey);
  const url = `${TMDB_BASE}/discover/${studio.mediaType}?${studio.queryParams}&language=${language}&include_adult=false${querySuffix}`;
  const res = await fetch(url, { headers });
  if (!res.ok) return [];
  const json = await res.json();
  const list: TmdbRawItem[] = json.results ?? [];
  return list
    .map((r) => mapTmdbItem(r, studio.mediaType))
    .filter((x): x is MediaItem => x !== null);
}

export async function fetchTmdbForYou(
  apiKey: string,
  seedIds: string[],
  language: string
): Promise<MediaItem[]> {
  if (!apiKey.trim() || seedIds.length === 0) return [];
  const { headers, querySuffix } = buildAuth(apiKey);
  const parsedSeeds = seedIds
    .slice(0, 3)
    .map((id) => {
      const m = /^(movie|tv)-(\d+)$/.exec(id);
      return m ? { mediaType: m[1] as MediaType, tmdbId: Number(m[2]) } : null;
    })
    .filter((x): x is { mediaType: MediaType; tmdbId: number } => Boolean(x));

  if (parsedSeeds.length === 0) return [];

  const buckets = await Promise.all(
    parsedSeeds.map(async (seed) => {
      try {
        const res = await fetch(
          `${TMDB_BASE}/${seed.mediaType}/${seed.tmdbId}/recommendations?language=${language}${querySuffix}`,
          { headers }
        );
        if (!res.ok) return [];
        const json = await res.json();
        const list: TmdbRawItem[] = json.results ?? [];
        return list
          .map((r) => mapTmdbItem(r, seed.mediaType))
          .filter((x): x is MediaItem => x !== null)
          .slice(0, 8);
      } catch {
        return [];
      }
    })
  );

  // Interleave smoothly across seeds (Notflix 1.0.8 style)
  const seen = new Set<string>(seedIds);
  const merged: MediaItem[] = [];
  const maxLen = Math.max(...buckets.map((b) => b.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of buckets) {
      const candidate = bucket[i];
      if (candidate && !seen.has(candidate.id)) {
        seen.add(candidate.id);
        merged.push(candidate);
      }
    }
  }
  return merged.slice(0, 14);
}

export interface DiscoverFilters {
  genreAr: string;
  minRating: number;
  era: 'all' | '2024+' | '2020+' | 'classic';
  origLang: 'all' | 'en' | 'ar' | 'ko' | 'ja';
}

export async function discoverTmdb(
  apiKey: string,
  filters: DiscoverFilters,
  language: string
): Promise<MediaItem[]> {
  if (!apiKey.trim()) return [];
  const { headers, querySuffix } = buildAuth(apiKey);
  const params: string[] = [
    `language=${language}`,
    'include_adult=false',
    'sort_by=popularity.desc',
    'vote_count.gte=40',
  ];

  const genreId = GENRE_AR_TO_TMDB_ID[filters.genreAr];
  if (genreId) params.push(`with_genres=${genreId}`);
  if (filters.minRating > 0) params.push(`vote_average.gte=${filters.minRating}`);
  if (filters.origLang !== 'all') params.push(`with_original_language=${filters.origLang}`);

  const movieParams = [...params];
  const tvParams = [...params];
  if (filters.era === '2024+') {
    movieParams.push('primary_release_date.gte=2024-01-01');
    tvParams.push('first_air_date.gte=2024-01-01');
  } else if (filters.era === '2020+') {
    movieParams.push('primary_release_date.gte=2020-01-01');
    tvParams.push('first_air_date.gte=2020-01-01');
  } else if (filters.era === 'classic') {
    movieParams.push('primary_release_date.lte=2010-12-31');
    tvParams.push('first_air_date.lte=2010-12-31');
  }

  const [mRes, tvRes] = await Promise.all([
    fetch(`${TMDB_BASE}/discover/movie?${movieParams.join('&')}${querySuffix}`, { headers }),
    fetch(`${TMDB_BASE}/discover/tv?${tvParams.join('&')}${querySuffix}`, { headers }),
  ]);

  const [mJson, tvJson] = await Promise.all([
    mRes.ok ? mRes.json() : { results: [] },
    tvRes.ok ? tvRes.json() : { results: [] },
  ]);

  const movies = ((mJson.results ?? []) as TmdbRawItem[])
    .map((r) => mapTmdbItem(r, 'movie'))
    .filter((x): x is MediaItem => x !== null)
    .slice(0, 12);

  const shows = ((tvJson.results ?? []) as TmdbRawItem[])
    .map((r) => mapTmdbItem(r, 'tv'))
    .filter((x): x is MediaItem => x !== null)
    .slice(0, 12);

  // Interleave movies and series
  const combined: MediaItem[] = [];
  const max = Math.max(movies.length, shows.length);
  for (let i = 0; i < max; i += 1) {
    if (movies[i]) combined.push(movies[i]);
    if (shows[i]) combined.push(shows[i]);
  }
  return combined;
}

export async function fetchTmdbSeasonEpisodes(
  apiKey: string,
  tmdbId: number,
  seasonNumber: number,
  language: string
): Promise<EpisodeItem[]> {
  if (!apiKey.trim()) return [];
  const { headers, querySuffix } = buildAuth(apiKey);
  const res = await fetch(
    `${TMDB_BASE}/tv/${tmdbId}/season/${seasonNumber}?language=${language}${querySuffix}`,
    { headers }
  );
  if (!res.ok) return [];
  const json = await res.json();
  const eps: Array<{
    episode_number: number;
    name: string;
    runtime?: number;
    overview?: string;
    still_path?: string | null;
  }> = json.episodes ?? [];
  return eps.map((ep) => ({
    number: ep.episode_number,
    title: ep.name || `Episode ${ep.episode_number}`,
    durationMin: ep.runtime ?? 45,
    synopsis: ep.overview?.trim() || '',
    stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : undefined,
  }));
}
