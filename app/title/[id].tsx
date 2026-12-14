import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { WebView, type WebViewProps } from 'react-native-webview';

const TrailerWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { getFallbackSource, MediaCard } from '@/components/MediaCard';
import {
  BUILTIN_TMDB_KEY,
  fetchTmdbItemDetails,
  fetchTmdbSeasonEpisodes,
} from '@/lib/tmdb';
import type { CastMember, MediaType } from '@/lib/types';

function extractYouTubeId(url?: string): string | null {
  if (!url) return null;
  const match =
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(
      url
    );
  return match ? match[1] : null;
}

function buildYouTubeEmbedUrl(videoId: string, muted: boolean): string {
  return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=${muted ? 1 : 0}&playsinline=1&controls=0&disablekb=1&fs=0&rel=0&modestbranding=1&iv_load_policy=3&loop=1&playlist=${videoId}`;
}

function parseMediaId(rawId?: string): { mediaType: MediaType; tmdbId: number } | null {
  if (!rawId) return null;
  const match = /^(movie|tv)-(\d+)$/.exec(rawId);
  if (!match) return null;
  return {
    mediaType: match[1] as MediaType,
    tmdbId: Number(match[2]),
  };
}

export default function TitleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    isRTL,
    t,
    getMediaTitle,
    getMediaSecondaryTitle,
    getMediaSynopsis,
    getGenreLabel,
    getItemById,
    catalog,
    settings,
    isInWatchlist,
    toggleWatchlist,
    isLiked,
    toggleLike,
    hideTitle,
    progressMap,
    markProgress,
    toggleEpisodeWatched,
    markSeasonEpisodes,
  } = useApp();

  const localItem = id ? getItemById(id) : undefined;
  const parsed = parseMediaId(id);
  const activeKey = BUILTIN_TMDB_KEY || settings.tmdbApiKey.trim();

  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(0);
  const [imgErr, setImgErr] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [showPosterOnly, setShowPosterOnly] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const posterOpacity = useRef(new Animated.Value(1)).current;
  const webViewRef = useRef<WebView>(null);

  useEffect(() => {
    setIsMuted(true);
    setShowPosterOnly(false);
    setVideoPlaying(false);
    posterOpacity.setValue(1);
    setImgErr(false);
  }, [id, posterOpacity]);

  useEffect(() => {
    Animated.timing(posterOpacity, {
      toValue: !showPosterOnly && videoPlaying ? 0 : 1,
      duration: 450,
      useNativeDriver: true,
    }).start();
  }, [videoPlaying, showPosterOnly, posterOpacity]);

  const { data: liveDetails, isLoading: isDetailsLoading } = useQuery({
    queryKey: [
      'tmdb-detail',
      parsed?.mediaType,
      parsed?.tmdbId,
      settings.language,
      settings.region,
    ],
    queryFn: () =>
      fetchTmdbItemDetails(
        activeKey,
        parsed!.mediaType,
        parsed!.tmdbId,
        settings.language,
        settings.region
      ),
    enabled: Boolean(activeKey && parsed),
    staleTime: 1000 * 60 * 15,
  });

  const item = liveDetails?.item ?? localItem;
  const selectedSeasonNum =
    item?.seasons?.[selectedSeasonIdx]?.seasonNumber ?? selectedSeasonIdx + 1;

  const { data: liveEpisodes, isLoading: isEpisodesLoading } = useQuery({
    queryKey: [
      'tmdb-season',
      item?.tmdbId,
      selectedSeasonNum,
      settings.language,
    ],
    queryFn: () =>
      fetchTmdbSeasonEpisodes(
        activeKey,
        item!.tmdbId,
        selectedSeasonNum,
        settings.language
      ),
    enabled: Boolean(activeKey && item?.mediaType === 'tv'),
    staleTime: 1000 * 60 * 15,
  });

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);
  const alignEdge = isRTL ? ('flex-end' as const) : ('flex-start' as const);

  const similarItems = useMemo(() => {
    if (liveDetails?.similar && liveDetails.similar.length > 0) {
      return liveDetails.similar;
    }
    if (!item) return [];
    return catalog
      .filter(
        (c) =>
          c.id !== item.id &&
          c.genres.some((g) => item.genres.includes(g))
      )
      .slice(0, 8);
  }, [liveDetails?.similar, catalog, item]);

  const youtubeId = extractYouTubeId(item?.trailerUrl);
  const trailerEmbedUrl = useMemo(
    () => (youtubeId ? buildYouTubeEmbedUrl(youtubeId, true) : null),
    [youtubeId]
  );

  if (!item && isDetailsLoading) {
    return (
      <View style={[styles.notFound, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.notFound, { backgroundColor: colors.background }]}>
        <Feather name="alert-circle" size={40} color={colors.mutedForeground} />
        <Text style={[styles.notFoundText, { color: colors.foreground }]}>
          {t.notFound}
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backPill, { backgroundColor: colors.primary }]}
        >
          <Text style={[styles.backPillText, { color: colors.primaryForeground }]}>
            {t.back}
          </Text>
        </Pressable>
      </View>
    );
  }

  const saved = isInWatchlist(item.id);
  const liked = isLiked(item.id);
  const progress = progressMap[item.id];
  const completed = (progress?.percent ?? 0) >= 85;

  const episodesToShow =
    liveEpisodes && liveEpisodes.length > 0
      ? liveEpisodes
      : item.seasons?.[selectedSeasonIdx]?.episodes ?? [];
  const totalEpisodes = Math.max(episodesToShow.length, 1);
  const secondaryTitle = getMediaSecondaryTitle(item);

  // Plays the title from VidRift (app/watch/[id].tsx).
  const handleWatch = (season?: number, episode?: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    router.push({
      pathname: '/watch/[id]',
      params:
        item.mediaType === 'tv'
          ? {
              id: item.id,
              type: item.mediaType,
              tmdb: String(item.tmdbId),
              s: String(season ?? selectedSeasonNum),
              e: String(episode ?? 1),
              total: String(totalEpisodes),
            }
          : { id: item.id, type: item.mediaType, tmdb: String(item.tmdbId) },
    });
  };
  const nextEpisodeNumber =
    (
      episodesToShow.find(
        (ep) => !progress?.watchedEpisodes?.includes(`S${selectedSeasonNum}E${ep.number}`)
      ) ?? episodesToShow[0]
    )?.number ?? 1;
  const watchLabel =
    item.mediaType === 'tv'
      ? isRTL
        ? `مشاهدة · الموسم ${selectedSeasonNum} الحلقة ${nextEpisodeNumber}`
        : `Watch S${selectedSeasonNum} E${nextEpisodeNumber}`
      : isRTL
        ? 'مشاهدة الآن'
        : 'Watch now';

  const handlePlayTrailer = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    await WebBrowser.openBrowserAsync(item.trailerUrl).catch(() => {});
  };

  const handleToggleMute = () => {
    Haptics.selectionAsync().catch(() => {});
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (Platform.OS !== 'web') {
      webViewRef.current?.injectJavaScript(`
        (function() {
          var v = document.querySelector('video');
          if (v) {
            v.muted = ${nextMuted ? 'true' : 'false'};
            if (!v.muted) { v.volume = 1; }
            v.play().catch(function(){});
          }
        })();
        true;
      `);
    }
  };

  const handleShare = async () => {
    Haptics.selectionAsync().catch(() => {});
    const titleLabel = getMediaTitle(item);
    await Share.share({
      message: `${t.shareMessage} ${titleLabel} (${item.year}) — https://www.themoviedb.org/${item.mediaType}/${item.tmdbId}`,
    }).catch(() => {});
  };

  let endTimeLabel: string | null = null;
  if (item.mediaType === 'movie' && item.runtimeMin) {
    const end = new Date(Date.now() + item.runtimeMin * 60 * 1000);
    const hours = end.getHours();
    const mins = end.getMinutes().toString().padStart(2, '0');
    const isPm = hours >= 12;
    const h12 = hours % 12 || 12;
    const suffix = isRTL ? (isPm ? 'م' : 'ص') : isPm ? 'PM' : 'AM';
    endTimeLabel = `${t.endsAt} ${h12}:${mins} ${suffix}`;
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Platform.OS === 'web' ? 54 : insets.bottom + 36 }}
      >
        {/* Backdrop / Auto-Playing Trailer Hero */}
        <View style={styles.backdropWrap}>
          {youtubeId && !showPosterOnly && (
            <View pointerEvents="none" style={styles.trailerStage}>
              {Platform.OS === 'web' ? (
                <iframe
                  key={`${youtubeId}-${isMuted ? 'm' : 'u'}`}
                  src={buildYouTubeEmbedUrl(youtubeId, isMuted)}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  onLoad={() => setTimeout(() => setVideoPlaying(true), 1400)}
                  style={{
                    width: '100%',
                    height: '100%',
                    border: 0,
                    pointerEvents: 'none',
                  }}
                />
              ) : (
                trailerEmbedUrl && (
                  <TrailerWebView
                    ref={webViewRef}
                    source={{
                      uri: trailerEmbedUrl,
                      headers: { Referer: 'https://mulfet.tv' },
                    }}
                    style={styles.trailerWebView}
                    allowsInlineMediaPlayback
                    mediaPlaybackRequiresUserAction={false}
                    javaScriptEnabled
                    domStorageEnabled
                    scrollEnabled={false}
                    bounces={false}
                    onMessage={(e) => {
                      if (e.nativeEvent.data === 'playing') {
                        setVideoPlaying(true);
                      }
                    }}
                    onLoadEnd={() => {
                      webViewRef.current?.injectJavaScript(`
                        (function() {
                          var s = document.createElement('style');
                          s.textContent = '.ytp-chrome-top,.ytp-chrome-bottom,.ytp-gradient-top,.ytp-gradient-bottom,.ytp-watermark,.ytp-pause-overlay,.ytp-title,.ytp-ce-element,.ytp-spinner,.ytp-cued-thumbnail-overlay{display:none!important;opacity:0!important;}';
                          document.head.appendChild(s);
                          var notified = false;
                          var tries = 0;
                          var timer = setInterval(function() {
                            var v = document.querySelector('video');
                            if (v) {
                              v.muted = true;
                              v.playsInline = true;
                              v.play().catch(function(){});
                              if (!notified && !v.paused && v.currentTime > 0.15) {
                                notified = true;
                                window.ReactNativeWebView && window.ReactNativeWebView.postMessage('playing');
                                clearInterval(timer);
                              }
                            }
                            if (++tries > 40) clearInterval(timer);
                          }, 200);
                        })();
                        true;
                      `);
                    }}
                  />
                )
              )}
            </View>
          )}

          {/* Smooth Cross-Fade Backdrop Cover (hides YouTube loading/spinner completely) */}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { opacity: posterOpacity, zIndex: 2 },
            ]}
          >
            <Image
              source={
                imgErr
                  ? getFallbackSource(item.fallbackImage)
                  : { uri: item.backdropUrl }
              }
              style={styles.backdrop}
              contentFit="cover"
              onError={() => setImgErr(true)}
            />
          </Animated.View>

          <LinearGradient
            colors={[
              'rgba(9,9,11,0.58)',
              'rgba(9,9,11,0)',
              'rgba(9,9,11,0.45)',
              'rgba(9,9,11,0.9)',
              '#09090B',
            ]}
            locations={[0, 0.28, 0.62, 0.85, 1]}
            style={[StyleSheet.absoluteFill, { zIndex: 3 }]}
            pointerEvents="none"
          />

          {youtubeId && (
            <View
              style={[
                styles.playerControls,
                isRTL ? { left: 16 } : { right: 16 },
                { flexDirection: rowDir },
              ]}
            >
              {!showPosterOnly && (
                <Pressable
                  testID="trailer-mute-btn"
                  onPress={handleToggleMute}
                  style={[
                    styles.playerControlBtn,
                    { backgroundColor: colors.overlay, borderColor: colors.border },
                  ]}
                >
                  <Feather
                    name={isMuted ? 'volume-x' : 'volume-2'}
                    size={16}
                    color={colors.foreground}
                  />
                </Pressable>
              )}
              <Pressable
                testID="trailer-poster-toggle-btn"
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setShowPosterOnly((v) => !v);
                }}
                style={[
                  styles.playerControlBtn,
                  { backgroundColor: colors.overlay, borderColor: colors.border },
                ]}
              >
                <Feather
                  name={showPosterOnly ? 'play' : 'image'}
                  size={15}
                  color={colors.foreground}
                />
              </Pressable>
            </View>
          )}

          <Pressable
            testID="detail-back-btn"
            onPress={() => router.back()}
            style={[
              styles.floatingBack,
              isRTL ? { right: 16 } : { left: 16 },
              { top: topInset + 10, backgroundColor: colors.overlay, borderColor: colors.border },
            ]}
          >
            <Feather
              name={isRTL ? 'chevron-right' : 'chevron-left'}
              size={22}
              color={colors.foreground}
            />
          </Pressable>

          <Pressable
            testID="detail-share-btn"
            onPress={handleShare}
            style={[
              styles.floatingBack,
              isRTL ? { left: 16 } : { right: 16 },
              { top: topInset + 10, backgroundColor: colors.overlay, borderColor: colors.border },
            ]}
          >
            <Feather name="share" size={18} color={colors.foreground} />
          </Pressable>

          <Pressable
            testID="detail-story-card-btn"
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              router.push({ pathname: '/share/[id]', params: { id: item.id } });
            }}
            style={[
              styles.floatingBack,
              isRTL ? { left: 64 } : { right: 64 },
              { top: topInset + 10, backgroundColor: colors.overlay, borderColor: colors.border },
            ]}
          >
            <Feather name="image" size={18} color={colors.foreground} />
          </Pressable>
        </View>

        <View style={styles.body}>
          {/* Meta */}
          <View style={[styles.metaRow, { flexDirection: rowDir }]}>
            <View style={styles.starRow}>
              <Feather name="star" size={14} color={colors.accent} />
              <Text style={[styles.ratingNum, { color: colors.accent }]}>
                {item.rating.toFixed(1)}
              </Text>
            </View>
            <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
              {item.year} •{' '}
              {item.mediaType === 'tv'
                ? `${item.seasonsCount ?? 1} ${t.seasons}`
                : `${item.runtimeMin} ${t.minutes}`}
              {endTimeLabel ? ` • ${endTimeLabel}` : ''}
            </Text>
            <View style={[styles.certBadge, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={[styles.certText, { color: colors.foreground }]}>
                {item.certification}
              </Text>
            </View>
          </View>

          <Text style={[styles.title, { color: colors.foreground, textAlign }]}>
            {getMediaTitle(item)}
          </Text>
          {secondaryTitle && (
            <Text style={[styles.origTitle, { color: colors.mutedForeground, textAlign }]}>
              {secondaryTitle}
            </Text>
          )}

          {/* Genres */}
          <View style={[styles.genreRow, { flexDirection: rowDir }]}>
            {item.genres.map((g) => (
              <View
                key={g}
                style={[styles.genrePill, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.genreText, { color: colors.mutedForeground }]}>
                  {getGenreLabel(g)}
                </Text>
              </View>
            ))}
          </View>

          {/* Watch (VidRift) */}
          <Pressable
            testID="detail-watch-btn"
            onPress={() => handleWatch(selectedSeasonNum, nextEpisodeNumber)}
            style={({ pressed }) => [
              styles.playCta,
              {
                flexDirection: rowDir,
                backgroundColor: colors.foreground,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Feather name="play" size={18} color={colors.background} />
            <Text style={[styles.playCtaText, { color: colors.background }]}>
              {watchLabel}
            </Text>
          </Pressable>

          {/* Primary Trailer CTA */}
          {item.trailerUrl ? (
            <Pressable
              testID="detail-trailer-btn"
              onPress={handlePlayTrailer}
              style={({ pressed }) => [
                styles.playCta,
                { flexDirection: rowDir, backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Feather name="play" size={18} color={colors.primaryForeground} />
              <Text style={[styles.playCtaText, { color: colors.primaryForeground }]}>
                {t.officialTrailer}
              </Text>
            </Pressable>
          ) : null}

          {/* Action Bar */}
          <View style={[styles.actionGrid, { flexDirection: rowDir }]}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                toggleWatchlist(item.id);
              }}
              style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Feather
                name={saved ? 'check' : 'plus'}
                size={18}
                color={saved ? colors.primary : colors.foreground}
              />
              <Text style={[styles.actionLabel, { color: saved ? colors.primary : colors.foreground }]}>
                {saved ? t.inMyList : t.myList}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                toggleLike(item.id);
              }}
              style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Feather
                name="thumbs-up"
                size={18}
                color={liked ? colors.accent : colors.foreground}
              />
              <Text style={[styles.actionLabel, { color: liked ? colors.accent : colors.foreground }]}>
                {t.like}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                markProgress(item.id, completed ? 0 : 100);
              }}
              style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Feather
                name="check-circle"
                size={18}
                color={completed ? colors.success : colors.foreground}
              />
              <Text style={[styles.actionLabel, { color: completed ? colors.success : colors.foreground }]}>
                {completed ? t.completed : t.markComplete}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                hideTitle(item.id);
                router.back();
              }}
              style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Feather name="eye-off" size={18} color={colors.mutedForeground} />
              <Text style={[styles.actionLabel, { color: colors.mutedForeground }]}>{t.hide}</Text>
            </Pressable>
          </View>

          {/* Synopsis */}
          {Boolean(getMediaSynopsis(item)) && (
            <View style={styles.block}>
              <Text style={[styles.blockTitle, { color: colors.foreground, textAlign }]}>
                {t.story}
              </Text>
              <Text style={[styles.synopsis, { color: colors.mutedForeground, textAlign }]}>
                {getMediaSynopsis(item)}
              </Text>
            </View>
          )}

          {/* Cast */}
          {((item.castMembers && item.castMembers.length > 0) || item.cast.length > 0) && (
            <View style={styles.block}>
              <Text style={[styles.blockTitle, { color: colors.foreground, textAlign }]}>
                {t.cast}
              </Text>
              <FlatList
                key={`cast-${isRTL ? 'rtl' : 'ltr'}`}
                horizontal
                inverted={isRTL}
                data={
                  item.castMembers && item.castMembers.length > 0
                    ? item.castMembers
                    : item.cast.map<CastMember>((name, idx) => ({
                        id: `${idx}-${name}`,
                        name,
                      }))
                }
                keyExtractor={(member) => member.id}
                showsHorizontalScrollIndicator={false}
                ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
                renderItem={({ item: member }) => (
                  <View style={styles.castCard}>
                    <View
                      style={[
                        styles.castAvatarWrap,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      {member.photoUrl ? (
                        <Image
                          source={{ uri: member.photoUrl }}
                          style={styles.castAvatar}
                          contentFit="cover"
                          transition={200}
                        />
                      ) : (
                        <Feather name="user" size={26} color={colors.mutedForeground} />
                      )}
                    </View>
                    <Text
                      style={[styles.castName, { color: colors.foreground }]}
                      numberOfLines={2}
                    >
                      {member.name}
                    </Text>
                    {Boolean(member.character) && (
                      <Text
                        style={[styles.castRole, { color: colors.mutedForeground }]}
                        numberOfLines={1}
                      >
                        {member.character}
                      </Text>
                    )}
                  </View>
                )}
              />
            </View>
          )}

          {/* Seasons & Episodes */}
          {item.mediaType === 'tv' && item.seasons && item.seasons.length > 0 && (
            <View style={styles.block}>
              <Text style={[styles.blockTitle, { color: colors.foreground, textAlign }]}>
                {t.episodes}
              </Text>
              <FlatList
                key={`seasons-${isRTL ? 'rtl' : 'ltr'}`}
                horizontal
                inverted={isRTL}
                data={item.seasons}
                keyExtractor={(s) => String(s.seasonNumber)}
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 12 }}
                ItemSeparatorComponent={() => <View style={{ width: 8 }} />}
                renderItem={({ item: s, index: idx }) => {
                  const active = idx === selectedSeasonIdx;
                  return (
                    <Pressable
                      onPress={() => setSelectedSeasonIdx(idx)}
                      style={[
                        styles.seasonChip,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.seasonChipText,
                          { color: active ? colors.primaryForeground : colors.foreground },
                        ]}
                      >
                        {t.season} {s.seasonNumber}
                      </Text>
                    </Pressable>
                  );
                }}
              />

              {isEpisodesLoading ? (
                <View style={{ paddingVertical: 18, alignItems: 'center' }}>
                  <ActivityIndicator color={colors.primary} size="small" />
                </View>
              ) : (
                <View style={styles.episodesCol}>
                  {episodesToShow.length > 0 && (() => {
                    const seasonKeys = episodesToShow.map(
                      (ep) => `S${selectedSeasonNum}E${ep.number}`
                    );
                    const watchedInSeason = seasonKeys.filter((k) =>
                      progress?.watchedEpisodes?.includes(k)
                    ).length;
                    const seasonPct = Math.round(
                      (watchedInSeason / episodesToShow.length) * 100
                    );
                    const allSeasonWatched = watchedInSeason === episodesToShow.length;

                    return (
                      <View
                        style={[
                          styles.seasonTrackerCard,
                          { backgroundColor: colors.card, borderColor: colors.border },
                        ]}
                      >
                        <View style={[styles.seasonTrackerTop, { flexDirection: rowDir }]}>
                          <Text style={[styles.seasonTrackerLabel, { color: colors.foreground }]}>
                            {t.seasonProgress}: {watchedInSeason} / {episodesToShow.length}{' '}
                            {t.episodesWatched}
                          </Text>
                          <Text style={[styles.seasonTrackerPct, { color: colors.success }]}>
                            {seasonPct}%
                          </Text>
                        </View>
                        <View style={[styles.progressTrack, { backgroundColor: colors.secondary }]}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                width: `${seasonPct}%`,
                                backgroundColor: colors.success,
                              },
                            ]}
                          />
                        </View>
                        <Pressable
                          testID="toggle-season-watched-btn"
                          onPress={() => {
                            Haptics.notificationAsync(
                              Haptics.NotificationFeedbackType.Success
                            ).catch(() => {});
                            markSeasonEpisodes(
                              item.id,
                              seasonKeys,
                              !allSeasonWatched,
                              totalEpisodes
                            );
                          }}
                          style={[
                            styles.markSeasonBtn,
                            {
                              flexDirection: rowDir,
                              backgroundColor: allSeasonWatched
                                ? colors.secondary
                                : 'rgba(34,197,94,0.14)',
                              borderColor: allSeasonWatched ? colors.border : colors.success,
                            },
                          ]}
                        >
                          <Feather
                            name={allSeasonWatched ? 'rotate-ccw' : 'check-circle'}
                            size={14}
                            color={allSeasonWatched ? colors.mutedForeground : colors.success}
                          />
                          <Text
                            style={[
                              styles.markSeasonBtnText,
                              {
                                color: allSeasonWatched
                                  ? colors.mutedForeground
                                  : colors.success,
                              },
                            ]}
                          >
                            {allSeasonWatched ? t.clearSeasonWatched : t.markSeasonWatched}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })()}

                  {episodesToShow.map((ep) => {
                    const epKey = `S${selectedSeasonNum}E${ep.number}`;
                    const epDone = progress?.watchedEpisodes?.includes(epKey) ?? false;
                    return (
                      <Pressable
                        key={epKey}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {});
                          toggleEpisodeWatched(item.id, epKey, totalEpisodes);
                        }}
                        style={[
                          styles.episodeCard,
                          {
                            flexDirection: rowDir,
                            backgroundColor: colors.card,
                            borderColor: epDone ? 'rgba(34,197,94,0.45)' : colors.border,
                          },
                        ]}
                      >
                        <View style={[styles.epThumbWrap, { backgroundColor: colors.secondary }]}>
                          <Image
                            source={{ uri: ep.stillUrl || item.backdropUrl }}
                            placeholder={getFallbackSource(item.fallbackImage)}
                            style={styles.epThumb}
                            contentFit="cover"
                            transition={200}
                          />
                          <View style={[styles.epNumBadge, { backgroundColor: colors.overlay }]}>
                            <Text style={[styles.epNumText, { color: colors.foreground }]}>
                              {ep.number}
                            </Text>
                          </View>
                          <Pressable
                            testID={`episode-play-${epKey}`}
                            onPress={() => handleWatch(selectedSeasonNum, ep.number)}
                            style={styles.epPlayBtn}
                          >
                            <View
                              style={[
                                styles.epPlayCircle,
                                { backgroundColor: colors.overlay, borderColor: colors.whiteSoft },
                              ]}
                            >
                              <Feather name="play" size={13} color={colors.foreground} />
                            </View>
                          </Pressable>
                        </View>
                        <View style={[styles.epInfo, { alignItems: alignEdge }]}>
                          <Text
                            style={[styles.epTitle, { color: colors.foreground, textAlign }]}
                            numberOfLines={1}
                          >
                            {ep.title}
                          </Text>
                          <Text style={[styles.epMeta, { color: colors.mutedForeground }]}>
                            {ep.durationMin} {t.minutes}
                          </Text>
                          {Boolean(ep.synopsis) && (
                            <Text
                              style={[styles.epDesc, { color: colors.mutedForeground, textAlign }]}
                              numberOfLines={2}
                            >
                              {ep.synopsis}
                            </Text>
                          )}
                        </View>
                        <View
                          style={[
                            styles.epCheck,
                            {
                              backgroundColor: epDone ? colors.success : colors.secondary,
                            },
                          ]}
                        >
                          <Feather
                            name={epDone ? 'check' : 'circle'}
                            size={14}
                            color={epDone ? colors.primaryForeground : colors.mutedForeground}
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </View>

        {/* Similar Titles */}
        {similarItems.length > 0 && (
          <View style={{ marginTop: 22 }}>
            <Text style={[styles.similarTitle, { color: colors.foreground, textAlign }]}>
              {t.similarTitles}
            </Text>
            <FlatList
              key={`sim-${isRTL ? 'rtl' : 'ltr'}`}
              horizontal
              inverted={isRTL}
              data={similarItems}
              keyExtractor={(sim) => sim.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 18 }}
              ItemSeparatorComponent={() => <View style={{ width: 12 }} />}
              renderItem={({ item: sim }) => (
                <MediaCard
                  item={sim}
                  onPress={() =>
                    router.replace({ pathname: '/title/[id]', params: { id: sim.id } })
                  }
                />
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
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  notFoundText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
  backPill: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backPillText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  backdropWrap: {
    width: '100%',
    height: 300,
    position: 'relative',
    backgroundColor: '#09090B',
    overflow: 'hidden',
  },
  backdrop: {
    width: '100%',
    height: '100%',
  },
  trailerStage: {
    width: '100%',
    height: '100%',
    transform: [{ scale: 1.18 }],
  },
  trailerWebView: {
    width: '100%',
    height: '100%',
    backgroundColor: '#09090B',
  },
  playerControls: {
    position: 'absolute',
    bottom: 34,
    gap: 8,
    zIndex: 10,
  },
  playerControlBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingBack: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  body: {
    paddingHorizontal: 18,
    marginTop: -24,
  },
  metaRow: {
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
  metaText: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingNum: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  title: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    lineHeight: 34,
  },
  origTitle: {
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    marginTop: 2,
  },
  genreRow: {
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  genrePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  genreText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  playCta: {
    marginTop: 18,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  playCtaText: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
  actionGrid: {
    gap: 8,
    marginTop: 12,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  actionLabel: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
  },
  block: {
    marginTop: 22,
  },
  blockTitle: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    marginBottom: 10,
  },
  providerRow: {
    flexWrap: 'wrap',
    gap: 8,
  },
  providerChip: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  providerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  providerText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  synopsis: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    lineHeight: 22,
  },
  castCard: {
    width: 82,
    alignItems: 'center',
  },
  castAvatarWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  castAvatar: {
    width: '100%',
    height: '100%',
  },
  castName: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'center',
    lineHeight: 15,
  },
  castRole: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    marginTop: 2,
  },
  seasonChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  seasonChipText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  episodesCol: {
    gap: 10,
  },
  seasonTrackerCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 9,
  },
  seasonTrackerTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  seasonTrackerLabel: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  seasonTrackerPct: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  markSeasonBtn: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  markSeasonBtnText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  episodeCard: {
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  epThumbWrap: {
    width: 108,
    height: 64,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  epThumb: {
    width: '100%',
    height: '100%',
  },
  epNumBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
  },
  epNumText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
  },
  epPlayBtn: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  epPlayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  epCheck: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  epInfo: {
    flex: 1,
  },
  epTitle: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  epMeta: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  epDesc: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 4,
    lineHeight: 17,
  },
  similarTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
});
