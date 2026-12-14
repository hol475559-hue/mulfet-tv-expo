import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { getFallbackSource, MediaCard } from '@/components/MediaCard';
import { BUILTIN_TMDB_KEY, fetchTmdbForYou } from '@/lib/tmdb';
import type { MediaItem } from '@/lib/types';

type FilterTab = 'all' | 'movie' | 'tv';

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    lang,
    isRTL,
    t,
    toggleLanguage,
    getMediaTitle,
    getMediaSynopsis,
    getGenreLabel,
    getProfileDisplayName,
    catalog,
    activeProfile,
    isInWatchlist,
    toggleWatchlist,
    watchlistIds,
    likedIds,
    progressMap,
    settings,
    isCatalogLoading,
    refetchCatalog,
    isLiveTmdb,
  } = useApp();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroImgErr, setHeroImgErr] = useState(false);

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  const filteredCatalog = useMemo(() => {
    if (filter === 'all') return catalog;
    return catalog.filter((item) => item.mediaType === filter);
  }, [catalog, filter]);

  const heroPool = useMemo(() => {
    const featured = filteredCatalog.filter((item) => item.featured);
    return featured.length > 0 ? featured : filteredCatalog.slice(0, 4);
  }, [filteredCatalog]);

  const heroItem: MediaItem | undefined = heroPool[heroIndex % Math.max(heroPool.length, 1)];

  // Smooth auto-rotate hero banner every 7 seconds
  useEffect(() => {
    if (heroPool.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroPool.length);
      setHeroImgErr(false);
    }, 7000);
    return () => clearInterval(timer);
  }, [heroPool.length]);

  const top10Items = useMemo(
    () =>
      filteredCatalog
        .filter((i) => i.top10Rank !== undefined)
        .sort((a, b) => (a.top10Rank ?? 99) - (b.top10Rank ?? 99)),
    [filteredCatalog]
  );

  const continueWatching = useMemo(() => {
    return Object.values(progressMap)
      .filter((p) => p.percent > 0 && p.percent < 85)
      .sort((a, b) => b.lastUpdated - a.lastUpdated)
      .map((p) => ({
        progress: p.percent,
        item: catalog.find((c) => c.id === p.itemId),
      }))
      .filter((entry): entry is { progress: number; item: MediaItem } => Boolean(entry.item));
  }, [progressMap, catalog]);

  const myListItems = useMemo(
    () =>
      watchlistIds
        .map((id) => catalog.find((c) => c.id === id))
        .filter((x): x is MediaItem => Boolean(x)),
    [watchlistIds, catalog]
  );

  // "For You" personalized recommendations seeded by liked, completed, or saved titles
  const forYouSeeds = useMemo(() => {
    const watched = Object.values(progressMap)
      .filter((p) => p.percent >= 50)
      .map((p) => p.itemId);
    const combined = Array.from(new Set([...likedIds, ...watched, ...watchlistIds]));
    return combined.slice(0, 3);
  }, [likedIds, progressMap, watchlistIds]);

  const activeTmdbKey = BUILTIN_TMDB_KEY || settings.tmdbApiKey.trim();

  const { data: forYouLive } = useQuery({
    queryKey: ['tmdb-foryou', forYouSeeds.join(','), settings.language],
    queryFn: () => fetchTmdbForYou(activeTmdbKey, forYouSeeds, settings.language),
    enabled: Boolean(activeTmdbKey && forYouSeeds.length > 0),
    staleTime: 1000 * 60 * 15,
  });

  const forYouItems = useMemo(() => {
    const raw = forYouLive ?? [];
    return raw.filter((item) => {
      if (activeProfile.isKids && !item.isKidsSafe) return false;
      if (filter !== 'all' && item.mediaType !== filter) return false;
      return true;
    });
  }, [forYouLive, activeProfile.isKids, filter]);

  const actionScifi = useMemo(
    () =>
      filteredCatalog.filter(
        (i) => i.genres.includes('أكشن') || i.genres.includes('خيال علمي')
      ),
    [filteredCatalog]
  );

  const dramaThriller = useMemo(
    () =>
      filteredCatalog.filter(
        (i) => i.genres.includes('دراما') || i.genres.includes('إثارة')
      ),
    [filteredCatalog]
  );

  const openDetail = (id: string) => {
    router.push({ pathname: '/title/[id]', params: { id } });
  };

  const handleOpenTrailer = async (item: MediaItem) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await WebBrowser.openBrowserAsync(item.trailerUrl).catch(() => {});
  };

  const handleToggleList = (itemId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    toggleWatchlist(itemId);
  };

  const horizontalContainerStyle = {
    paddingHorizontal: 18,
  };

  const renderSeparator = () => <View style={{ width: 12 }} />;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={
          <RefreshControl
            refreshing={isCatalogLoading}
            onRefresh={refetchCatalog}
            tintColor={colors.primary}
          />
        }
      >
        {/* Hero Banner */}
        {heroItem ? (
          <View style={styles.heroContainer}>
            <Image
              source={
                heroImgErr
                  ? getFallbackSource(heroItem.fallbackImage)
                  : { uri: heroItem.backdropUrl }
              }
              style={styles.heroImage}
              contentFit="cover"
              transition={300}
              onError={() => setHeroImgErr(true)}
            />
            <LinearGradient
              colors={['rgba(9,9,11,0.78)', 'rgba(9,9,11,0.18)', 'rgba(9,9,11,0.92)', '#09090B']}
              locations={[0, 0.35, 0.78, 1]}
              style={StyleSheet.absoluteFill}
            />

            {/* Top Floating Header: Brand on leading edge, controls on trailing edge */}
            <View style={[styles.topBar, { paddingTop: topInset + 10, flexDirection: rowDir }]}>
              <View style={styles.brandRow}>
                <Text style={[styles.brandPrimary, { color: colors.primary }]}>mulfet</Text>
                <Text style={[styles.brandSecondary, { color: colors.foreground }]}> Tv</Text>
                {isLiveTmdb && (
                  <View style={[styles.livePill, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.livePillText, { color: colors.primary }]}>TMDB</Text>
                  </View>
                )}
              </View>

              <View style={[styles.topControls, { flexDirection: rowDir }]}>
                <Pressable
                  testID="lang-toggle-btn"
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    toggleLanguage();
                  }}
                  style={[styles.langBtn, { backgroundColor: colors.overlay, borderColor: colors.border }]}
                >
                  <Text style={[styles.langBtnText, { color: colors.foreground }]}>
                    {lang === 'ar' ? 'EN' : 'عربي'}
                  </Text>
                </Pressable>

                <Pressable
                  testID="profile-shortcut"
                  onPress={() => router.push('/(tabs)/profile')}
                  style={[
                    styles.profileChip,
                    { backgroundColor: colors.overlay, borderColor: colors.border, flexDirection: rowDir },
                  ]}
                >
                  <View style={[styles.avatarDot, { backgroundColor: activeProfile.avatarColor }]}>
                    <Feather name={activeProfile.avatarIcon} size={13} color={colors.primaryForeground} />
                  </View>
                  <Text style={[styles.profileChipText, { color: colors.foreground }]}>
                    {getProfileDisplayName(activeProfile)}
                  </Text>
                  {activeProfile.isKids && (
                    <View style={[styles.kidsTag, { backgroundColor: colors.kids }]}>
                      <Text style={[styles.kidsTagText, { color: colors.accentForeground }]}>
                        {t.kidsTag}
                      </Text>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>

            {/* Filter Pills */}
            <View style={[styles.filterRow, { flexDirection: rowDir }]}>
              {(
                [
                  { key: 'all', label: t.filterAll },
                  { key: 'movie', label: t.filterMovies },
                  { key: 'tv', label: t.filterSeries },
                ] as const
              ).map((tab) => {
                const active = filter === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    testID={`filter-${tab.key}`}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setFilter(tab.key);
                      setHeroIndex(0);
                      setHeroImgErr(false);
                    }}
                    style={[
                      styles.filterPill,
                      {
                        backgroundColor: active ? colors.foreground : colors.overlay,
                        borderColor: active ? colors.foreground : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterLabel,
                        { color: active ? colors.background : colors.foreground },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Hero Details */}
            <View style={styles.heroContent}>
              <View style={[styles.heroMetaRow, { flexDirection: rowDir }]}>
                <View style={styles.heroStarRow}>
                  <Feather name="star" size={13} color={colors.accent} />
                  <Text style={[styles.heroRating, { color: colors.accent }]}>
                    {heroItem.rating.toFixed(1)}
                  </Text>
                </View>
                <Text style={[styles.heroMetaText, { color: colors.mutedForeground }]}>
                  {heroItem.year} •{' '}
                  {heroItem.genres
                    .slice(0, 2)
                    .map(getGenreLabel)
                    .join(' • ')}
                </Text>
                <View style={[styles.certBadge, { borderColor: colors.border, backgroundColor: colors.overlay }]}>
                  <Text style={[styles.certText, { color: colors.foreground }]}>
                    {heroItem.certification}
                  </Text>
                </View>
              </View>

              <Text style={[styles.heroTitle, { color: colors.foreground, textAlign }]} numberOfLines={2}>
                {getMediaTitle(heroItem)}
              </Text>
              <Text style={[styles.heroSubtitle, { color: colors.mutedForeground, textAlign }]} numberOfLines={2}>
                {getMediaSynopsis(heroItem)}
              </Text>

              <View style={[styles.heroActions, { flexDirection: rowDir }]}>
                <Pressable
                  testID="hero-trailer-btn"
                  onPress={() => handleOpenTrailer(heroItem)}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1, flexDirection: rowDir },
                  ]}
                >
                  <Feather name="play" size={16} color={colors.primaryForeground} />
                  <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                    {t.trailer}
                  </Text>
                </Pressable>

                <Pressable
                  testID="hero-details-btn"
                  onPress={() => openDetail(heroItem.id)}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    { backgroundColor: colors.secondary, opacity: pressed ? 0.85 : 1, flexDirection: rowDir },
                  ]}
                >
                  <Feather name="info" size={16} color={colors.foreground} />
                  <Text style={[styles.secondaryBtnText, { color: colors.foreground }]}>
                    {t.details}
                  </Text>
                </Pressable>

                <Pressable
                  testID="hero-watchlist-btn"
                  onPress={() => handleToggleList(heroItem.id)}
                  style={({ pressed }) => [
                    styles.iconOnlyBtn,
                    {
                      backgroundColor: isInWatchlist(heroItem.id)
                        ? colors.primarySoft
                        : colors.secondary,
                      borderColor: isInWatchlist(heroItem.id) ? colors.primary : colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Feather
                    name={isInWatchlist(heroItem.id) ? 'check' : 'plus'}
                    size={19}
                    color={isInWatchlist(heroItem.id) ? colors.primary : colors.foreground}
                  />
                </Pressable>
              </View>

              {heroPool.length > 1 && (
                <View style={[styles.dotsRow, { flexDirection: rowDir }]}>
                  {heroPool.map((item, idx) => (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setHeroIndex(idx);
                        setHeroImgErr(false);
                      }}
                      style={[
                        styles.dot,
                        {
                          width: idx === heroIndex % heroPool.length ? 20 : 6,
                          backgroundColor:
                            idx === heroIndex % heroPool.length
                              ? colors.primary
                              : colors.whiteSoft,
                        },
                      ]}
                    />
                  ))}
                </View>
              )}
            </View>
          </View>
        ) : (
          <View style={[styles.loadingHero, { paddingTop: topInset + 40 }]}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        )}

        {/* "What to watch today?" Card */}
        <View style={styles.sectionPad}>
          <Pressable
            testID="what-to-watch-banner"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              router.push('/picker');
            }}
            style={({ pressed }) => [
              styles.pickerCard,
              {
                flexDirection: rowDir,
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View style={[styles.pickerIconBox, { backgroundColor: colors.primarySoft }]}>
              <Feather name="shuffle" size={20} color={colors.primary} />
            </View>
            <View style={[styles.pickerTextCol, { alignItems: isRTL ? 'flex-end' : 'flex-start' }]}>
              <Text style={[styles.pickerTitle, { color: colors.foreground, textAlign }]}>
                {t.whatToWatch}
              </Text>
              <Text style={[styles.pickerSub, { color: colors.mutedForeground, textAlign }]}>
                {t.whatToWatchSub}
              </Text>
            </View>
            <Feather
              name={isRTL ? 'chevron-left' : 'chevron-right'}
              size={20}
              color={colors.mutedForeground}
            />
          </Pressable>

          {/* Telegram Channel Card */}
          <Pressable
            testID="telegram-channel-banner"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              Linking.openURL('https://t.me/mulfet1').catch(() => {});
            }}
            style={({ pressed }) => [
              styles.pickerCard,
              {
                marginTop: 10,
                flexDirection: rowDir,
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View style={[styles.pickerIconBox, { backgroundColor: colors.telegramSoft }]}>
              <Feather name="send" size={19} color={colors.telegram} />
            </View>
            <View style={[styles.pickerTextCol, { alignItems: isRTL ? 'flex-end' : 'flex-start' }]}>
              <Text style={[styles.pickerTitle, { color: colors.foreground, textAlign }]}>
                {t.telegramTitle}
              </Text>
              <Text style={[styles.pickerSub, { color: colors.mutedForeground, textAlign }]}>
                {t.telegramSub}
              </Text>
            </View>
            <Feather
              name={isRTL ? 'chevron-left' : 'chevron-right'}
              size={20}
              color={colors.mutedForeground}
            />
          </Pressable>
        </View>

        {/* Smart "For You" Row */}
        {forYouItems.length > 0 && (
          <View style={styles.rowSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign }]}>
              {t.forYouTitle}
            </Text>
            <FlatList
              key={`foryou-${isRTL ? 'rtl' : 'ltr'}`}
              horizontal
              inverted={isRTL}
              data={forYouItems}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={horizontalContainerStyle}
              ItemSeparatorComponent={renderSeparator}
              renderItem={({ item }) => (
                <MediaCard item={item} onPress={() => openDetail(item.id)} />
              )}
            />
          </View>
        )}

        {/* Continue Watching */}
        {continueWatching.length > 0 && (
          <View style={styles.rowSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign }]}>
              {t.continueWatching}
            </Text>
            <FlatList
              key={`cw-${isRTL ? 'rtl' : 'ltr'}`}
              horizontal
              inverted={isRTL}
              data={continueWatching}
              keyExtractor={(entry) => entry.item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={horizontalContainerStyle}
              ItemSeparatorComponent={renderSeparator}
              renderItem={({ item: entry }) => (
                <MediaCard
                  item={entry.item}
                  progressPercent={entry.progress}
                  onPress={() => openDetail(entry.item.id)}
                />
              )}
            />
          </View>
        )}

        {/* Top 10 Today */}
        {top10Items.length > 0 && (
          <View style={styles.rowSection}>
            <View style={[styles.sectionHeaderRow, { flexDirection: rowDir }]}>
              <Text style={[styles.sectionTitleInline, { color: colors.foreground }]}>
                {t.top10Today}
              </Text>
              <View style={[styles.top10Badge, { backgroundColor: colors.primary }]}>
                <Text style={[styles.top10BadgeText, { color: colors.primaryForeground }]}>
                  TOP 10
                </Text>
              </View>
            </View>
            <FlatList
              key={`top10-${isRTL ? 'rtl' : 'ltr'}`}
              horizontal
              inverted={isRTL}
              data={top10Items}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={horizontalContainerStyle}
              ItemSeparatorComponent={renderSeparator}
              renderItem={({ item, index }) => (
                <MediaCard
                  item={item}
                  rank={index + 1}
                  onPress={() => openDetail(item.id)}
                />
              )}
            />
          </View>
        )}

        {/* My List Row */}
        {myListItems.length > 0 && (
          <View style={styles.rowSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign }]}>
              {t.myList}
            </Text>
            <FlatList
              key={`mylist-${isRTL ? 'rtl' : 'ltr'}`}
              horizontal
              inverted={isRTL}
              data={myListItems}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={horizontalContainerStyle}
              ItemSeparatorComponent={renderSeparator}
              renderItem={({ item }) => (
                <MediaCard item={item} onPress={() => openDetail(item.id)} />
              )}
            />
          </View>
        )}

        {/* Action & Sci-Fi */}
        {actionScifi.length > 0 && (
          <View style={styles.rowSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign }]}>
              {t.actionScifi}
            </Text>
            <FlatList
              key={`action-${isRTL ? 'rtl' : 'ltr'}`}
              horizontal
              inverted={isRTL}
              data={actionScifi}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={horizontalContainerStyle}
              ItemSeparatorComponent={renderSeparator}
              renderItem={({ item }) => (
                <MediaCard item={item} onPress={() => openDetail(item.id)} />
              )}
            />
          </View>
        )}

        {/* Drama & Thriller */}
        {dramaThriller.length > 0 && (
          <View style={styles.rowSection}>
            <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign }]}>
              {t.dramaThriller}
            </Text>
            <FlatList
              key={`drama-${isRTL ? 'rtl' : 'ltr'}`}
              horizontal
              inverted={isRTL}
              data={dramaThriller}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={horizontalContainerStyle}
              ItemSeparatorComponent={renderSeparator}
              renderItem={({ item }) => (
                <MediaCard item={item} onPress={() => openDetail(item.id)} />
              )}
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  heroContainer: {
    width: '100%',
    height: 490,
    position: 'relative',
    justifyContent: 'space-between',
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  loadingHero: {
    height: 360,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandPrimary: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.5,
  },
  brandSecondary: {
    fontSize: 22,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: -0.3,
  },
  livePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 8,
  },
  livePillText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  topControls: {
    alignItems: 'center',
    gap: 8,
  },
  langBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  langBtnText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  profileChip: {
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  avatarDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileChipText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  kidsTag: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  kidsTagText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
  },
  filterRow: {
    gap: 8,
    paddingHorizontal: 18,
    marginTop: 12,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterLabel: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  heroContent: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    marginTop: 'auto',
  },
  heroMetaRow: {
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  certBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
  },
  certText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
  },
  heroMetaText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  heroStarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroRating: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  heroTitle: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    lineHeight: 34,
  },
  heroSubtitle: {
    marginTop: 6,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 19,
  },
  heroActions: {
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  primaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: 11,
  },
  primaryBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  secondaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: 11,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  iconOnlyBtn: {
    width: 44,
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
  },
  dot: {
    height: 5,
    borderRadius: 3,
  },
  sectionPad: {
    paddingHorizontal: 18,
    marginTop: 12,
  },
  pickerCard: {
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  pickerIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerTextCol: {
    flex: 1,
  },
  pickerTitle: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
  pickerSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  rowSection: {
    marginTop: 24,
  },
  sectionHeaderRow: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  top10Badge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  top10BadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  sectionTitleInline: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
  },
  studioCard: {
    minWidth: 96,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioCardName: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.6,
  },
});
