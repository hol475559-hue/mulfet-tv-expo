import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { GENRE_LIST } from '@/lib/catalog';
import {
  BUILTIN_TMDB_KEY,
  discoverTmdb,
  searchTmdb,
  STUDIOS_LIST,
  type DiscoverFilters,
} from '@/lib/tmdb';
import { MediaCard } from '@/components/MediaCard';
import type { MediaItem } from '@/lib/types';

export default function SearchScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    lang,
    isRTL,
    t,
    getGenreLabel,
    catalog,
    settings,
    activeProfile,
    searchHistory,
    addSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
  } = useApp();

  const [query, setQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('الكل');
  const [showFilters, setShowFilters] = useState(false);
  const [minRating, setMinRating] = useState<number>(0);
  const [era, setEra] = useState<DiscoverFilters['era']>('all');
  const [origLang, setOrigLang] = useState<DiscoverFilters['origLang']>('all');

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);
  const trimmed = query.trim();

  const activeKey = BUILTIN_TMDB_KEY || settings.tmdbApiKey.trim();
  const hasAdvancedFilters =
    minRating > 0 || era !== 'all' || origLang !== 'all' || selectedGenre !== 'الكل';

  const { data: liveSearch, isFetching: isSearching } = useQuery({
    queryKey: ['tmdb-search', trimmed, activeKey, settings.language],
    queryFn: () => searchTmdb(activeKey, trimmed, settings.language),
    enabled: activeKey.length > 0 && trimmed.length >= 2,
    staleTime: 1000 * 60 * 5,
  });

  const { data: liveDiscover, isFetching: isDiscovering } = useQuery({
    queryKey: [
      'tmdb-discover',
      selectedGenre,
      minRating,
      era,
      origLang,
      settings.language,
    ],
    queryFn: () =>
      discoverTmdb(
        activeKey,
        { genreAr: selectedGenre, minRating, era, origLang },
        settings.language
      ),
    enabled: activeKey.length > 0 && trimmed.length < 2 && hasAdvancedFilters,
    staleTime: 1000 * 60 * 10,
  });

  const isFetching = isSearching || isDiscovering;

  const results: MediaItem[] = useMemo(() => {
    let base: MediaItem[];
    if (trimmed.length >= 2 && liveSearch && liveSearch.length > 0) {
      base = liveSearch;
    } else if (trimmed.length < 2 && hasAdvancedFilters && liveDiscover) {
      base = liveDiscover;
    } else {
      base = catalog;
    }

    return base.filter((item) => {
      if (activeProfile.isKids && !item.isKidsSafe) return false;
      if (selectedGenre !== 'الكل' && !item.genres.includes(selectedGenre)) return false;
      if (minRating > 0 && item.rating < minRating) return false;
      if (era === '2024+' && item.year < 2024) return false;
      if (era === '2020+' && item.year < 2020) return false;
      if (era === 'classic' && item.year > 2010) return false;

      if (!trimmed) return true;
      if (liveSearch && liveSearch.length > 0) return true;
      const q = trimmed.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.arabicTitle.toLowerCase().includes(q) ||
        item.genres.some(
          (g) => g.toLowerCase().includes(q) || getGenreLabel(g).toLowerCase().includes(q)
        ) ||
        item.cast.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [
    catalog,
    liveSearch,
    liveDiscover,
    hasAdvancedFilters,
    selectedGenre,
    minRating,
    era,
    trimmed,
    activeProfile.isKids,
    getGenreLabel,
  ]);

  const activeFilterCount =
    (minRating > 0 ? 1 : 0) + (era !== 'all' ? 1 : 0) + (origLang !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    Haptics.selectionAsync().catch(() => {});
    setMinRating(0);
    setEra('all');
    setOrigLang('all');
    setSelectedGenre('الكل');
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 10 }]}>
      <View style={[styles.header, { flexDirection: rowDir }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          {t.searchTitle}
        </Text>
        <Pressable
          testID="toggle-filters-btn"
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            setShowFilters((v) => !v);
          }}
          style={[
            styles.filterToggleBtn,
            {
              flexDirection: rowDir,
              backgroundColor:
                showFilters || activeFilterCount > 0 ? colors.primarySoft : colors.card,
              borderColor:
                showFilters || activeFilterCount > 0 ? colors.primary : colors.border,
            },
          ]}
        >
          <Feather
            name="sliders"
            size={14}
            color={showFilters || activeFilterCount > 0 ? colors.primary : colors.foreground}
          />
          <Text
            style={[
              styles.filterToggleText,
              {
                color: showFilters || activeFilterCount > 0 ? colors.primary : colors.foreground,
              },
            ]}
          >
            {t.filtersBtn}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Text>
        </Pressable>
      </View>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBox,
            { flexDirection: rowDir, backgroundColor: colors.input, borderColor: colors.border },
          ]}
        >
          <Feather name="search" size={18} color={colors.mutedForeground} />
          <TextInput
            testID="search-input"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => {
              if (trimmed.length >= 2) addSearchHistory(trimmed);
            }}
            placeholder={t.searchPlaceholder}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { color: colors.foreground, textAlign }]}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable
              testID="clear-search-btn"
              onPress={() => setQuery('')}
              hitSlop={10}
            >
              <Feather name="x-circle" size={18} color={colors.mutedForeground} />
            </Pressable>
          ) : (
            <View style={{ width: 18 }} />
          )}
        </View>
      </View>

      {/* Recent Search History (shown when search input is empty) */}
      {trimmed.length === 0 && searchHistory.length > 0 && (
        <View style={styles.historyWrap}>
          <View style={[styles.historyHeader, { flexDirection: rowDir }]}>
            <Text style={[styles.historyTitle, { color: colors.mutedForeground }]}>
              {t.recentSearches}
            </Text>
            <Pressable
              testID="clear-search-history-btn"
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                clearSearchHistory();
              }}
            >
              <Text style={[styles.clearHistoryText, { color: colors.primary }]}>
                {t.clearHistory}
              </Text>
            </Pressable>
          </View>
          <View style={[styles.historyChips, { flexDirection: rowDir }]}>
            {searchHistory.map((term) => (
              <View
                key={term}
                style={[
                  styles.historyChip,
                  { flexDirection: rowDir, backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setQuery(term);
                  }}
                  style={[styles.historyChipTap, { flexDirection: rowDir }]}
                >
                  <Feather name="clock" size={12} color={colors.mutedForeground} />
                  <Text style={[styles.historyChipText, { color: colors.foreground }]} numberOfLines={1}>
                    {term}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    removeSearchHistory(term);
                  }}
                  hitSlop={6}
                >
                  <Feather name="x" size={13} color={colors.mutedForeground} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Collapsible Smart Filters Panel */}
      {showFilters && (
        <View style={[styles.filtersPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {/* Rating */}
          <View style={[styles.filterGroupHeader, { flexDirection: rowDir }]}>
            <Text style={[styles.filterGroupLabel, { color: colors.mutedForeground }]}>
              {t.filterRating}
            </Text>
            {activeFilterCount > 0 && (
              <Pressable onPress={resetAllFilters}>
                <Text style={[styles.resetLink, { color: colors.primary }]}>
                  {t.resetFilters}
                </Text>
              </Pressable>
            )}
          </View>
          <View style={[styles.chipRow, { flexDirection: rowDir }]}>
            {[
              { val: 0, label: t.eraAll },
              { val: 7, label: '7.0+' },
              { val: 8, label: '8.0+' },
            ].map((opt) => {
              const active = minRating === opt.val;
              return (
                <Pressable
                  key={opt.val}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setMinRating(opt.val);
                  }}
                  style={[
                    styles.smallChip,
                    {
                      backgroundColor: active ? colors.primary : colors.secondary,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.smallChipText,
                      { color: active ? colors.primaryForeground : colors.foreground },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Year / Era */}
          <Text style={[styles.filterGroupLabel, { color: colors.mutedForeground, textAlign, marginTop: 10 }]}>
            {t.filterYear}
          </Text>
          <View style={[styles.chipRow, { flexDirection: rowDir }]}>
            {(
              [
                { val: 'all', label: t.eraAll },
                { val: '2024+', label: t.era2024 },
                { val: '2020+', label: t.era2020 },
                { val: 'classic', label: t.eraClassic },
              ] as const
            ).map((opt) => {
              const active = era === opt.val;
              return (
                <Pressable
                  key={opt.val}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setEra(opt.val);
                  }}
                  style={[
                    styles.smallChip,
                    {
                      backgroundColor: active ? colors.primary : colors.secondary,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.smallChipText,
                      { color: active ? colors.primaryForeground : colors.foreground },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Original Language */}
          <Text style={[styles.filterGroupLabel, { color: colors.mutedForeground, textAlign, marginTop: 10 }]}>
            {t.filterLang}
          </Text>
          <View style={[styles.chipRow, { flexDirection: rowDir }]}>
            {(
              [
                { val: 'all', label: t.langAll },
                { val: 'en', label: t.langEn },
                { val: 'ar', label: t.langAr },
                { val: 'ko', label: t.langKo },
                { val: 'ja', label: t.langJa },
              ] as const
            ).map((opt) => {
              const active = origLang === opt.val;
              return (
                <Pressable
                  key={opt.val}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setOrigLang(opt.val);
                  }}
                  style={[
                    styles.smallChip,
                    {
                      backgroundColor: active ? colors.primary : colors.secondary,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.smallChipText,
                      { color: active ? colors.primaryForeground : colors.foreground },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Genre Chips */}
      <View style={styles.genreBar}>
        <FlatList
          key={`genres-${isRTL ? 'rtl' : 'ltr'}`}
          horizontal
          inverted={isRTL}
          data={[...GENRE_LIST]}
          keyExtractor={(g) => g}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.genreList}
          ItemSeparatorComponent={() => <View style={{ width: 8 }} />}
          renderItem={({ item: genre }) => {
            const active = selectedGenre === genre;
            return (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSelectedGenre(genre);
                }}
                style={[
                  styles.genreChip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.genreText,
                    { color: active ? colors.primaryForeground : colors.foreground },
                  ]}
                >
                  {getGenreLabel(genre)}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      {/* Studios & Networks Row (shown in discovery mode when search input is empty) */}
      {trimmed.length === 0 && (
        <View style={styles.studiosWrap}>
          <Text style={[styles.studiosTitle, { color: colors.mutedForeground, textAlign }]}>
            {t.studiosTitle}
          </Text>
          <FlatList
            key={`search-studios-${isRTL ? 'rtl' : 'ltr'}`}
            horizontal
            inverted={isRTL}
            data={STUDIOS_LIST}
            keyExtractor={(s) => s.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.genreList}
            ItemSeparatorComponent={() => <View style={{ width: 9 }} />}
            renderItem={({ item: studio }) => (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  router.push({ pathname: '/studio/[id]', params: { id: studio.id } });
                }}
                style={({ pressed }) => [
                  styles.studioCard,
                  {
                    backgroundColor: studio.bg,
                    borderColor: studio.accent,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.studioCardName, { color: studio.accent }]}>
                  {lang === 'ar' ? studio.arName : studio.name}
                </Text>
              </Pressable>
            )}
          />
        </View>
      )}

      {isFetching && (
        <View style={styles.fetchingRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.fetchingText, { color: colors.mutedForeground }]}>
            {t.searchingTmdb}
          </Text>
        </View>
      )}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        numColumns={2}
        scrollEnabled={results.length > 0}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={[styles.gridRow, { flexDirection: rowDir }]}
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            width={162}
            height={232}
            noMargin
            onPress={() => {
              if (trimmed.length >= 2) addSearchHistory(trimmed);
              router.push({ pathname: '/title/[id]', params: { id: item.id } });
            }}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Feather name="film" size={38} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {t.noResults}
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              {t.noResultsSub}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 18,
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
  },
  filterToggleBtn: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterToggleText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  searchWrap: {
    paddingHorizontal: 18,
  },
  searchBox: {
    alignItems: 'center',
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },
  historyWrap: {
    paddingHorizontal: 18,
    marginTop: 10,
  },
  historyHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  historyTitle: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  clearHistoryText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  historyChips: {
    flexWrap: 'wrap',
    gap: 7,
  },
  historyChip: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  historyChipTap: {
    alignItems: 'center',
    gap: 5,
    maxWidth: 160,
  },
  historyChipText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  filtersPanel: {
    marginHorizontal: 18,
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  filterGroupHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  filterGroupLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 6,
  },
  resetLink: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  chipRow: {
    flexWrap: 'wrap',
    gap: 7,
  },
  smallChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  smallChipText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  genreBar: {
    marginTop: 12,
    marginBottom: 8,
  },
  genreList: {
    paddingHorizontal: 18,
  },
  genreChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  genreText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  studiosWrap: {
    marginTop: 4,
    marginBottom: 8,
  },
  studiosTitle: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    paddingHorizontal: 18,
    marginBottom: 7,
  },
  studioCard: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioCardName: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.4,
  },
  fetchingRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  fetchingText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  grid: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 110,
    gap: 18,
  },
  gridRow: {
    justifyContent: 'space-between',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: 'Inter_700Bold',
  },
  emptySub: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
});
