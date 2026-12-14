import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import ViewShot from 'react-native-view-shot';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { getFallbackSource } from '@/components/MediaCard';
import { BUILTIN_TMDB_KEY, fetchTmdbItemDetails } from '@/lib/tmdb';
import type { MediaType } from '@/lib/types';

type CardTheme = 'dark' | 'crimson' | 'gold';

export default function StoryShareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { isRTL, t, settings, getItemById, getMediaTitle, getGenreLabel } = useApp();

  const localItem = id ? getItemById(id) : undefined;
  const parsed = id ? /^(movie|tv)-(\d+)$/.exec(id) : null;
  const activeKey = BUILTIN_TMDB_KEY || settings.tmdbApiKey.trim();

  const { data: liveDetails } = useQuery({
    queryKey: [
      'tmdb-detail',
      parsed?.[1],
      parsed ? Number(parsed[2]) : undefined,
      settings.language,
      settings.region,
    ],
    queryFn: () =>
      fetchTmdbItemDetails(
        activeKey,
        parsed![1] as MediaType,
        Number(parsed![2]),
        settings.language,
        settings.region
      ),
    enabled: Boolean(!localItem && activeKey && parsed),
    staleTime: 1000 * 60 * 15,
  });

  const item = localItem ?? liveDetails?.item;
  const [theme, setTheme] = useState<CardTheme>('dark');
  const [tagIndex, setTagIndex] = useState(0);
  const [busyAction, setBusyAction] = useState<'save' | 'share' | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof ViewShot>>(null);

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  const tags = [t.tagMustWatch, t.tagMasterpiece, t.tagTonight, t.tagMyList];
  const activeTag = tags[tagIndex % tags.length];

  const themeConfig: Record<CardTheme, { border: string; badgeBg: string; badgeText: string; gradient: [string, string, string] }> = {
    dark: {
      border: '#27272E',
      badgeBg: '#E50914',
      badgeText: '#FFFFFF',
      gradient: ['rgba(9,9,11,0.35)', 'rgba(9,9,11,0.55)', '#09090B'],
    },
    crimson: {
      border: '#E50914',
      badgeBg: '#E50914',
      badgeText: '#FFFFFF',
      gradient: ['rgba(229,9,20,0.22)', 'rgba(20,6,9,0.72)', '#120406'],
    },
    gold: {
      border: '#F5C518',
      badgeBg: '#F5C518',
      badgeText: '#09090B',
      gradient: ['rgba(245,197,24,0.18)', 'rgba(18,15,6,0.72)', '#0F0D06'],
    },
  };

  if (!item) {
    return (
      <View style={[styles.notFound, { backgroundColor: colors.background }]}>
        <Text style={[styles.notFoundText, { color: colors.foreground }]}>{t.notFound}</Text>
      </View>
    );
  }

  const activeTheme = themeConfig[theme];

  const captureCardUri = async (): Promise<string | null> => {
    if (Platform.OS === 'web') return null;
    try {
      const uri = await cardRef.current?.capture?.();
      return uri ?? null;
    } catch {
      return null;
    }
  };

  const handleSaveToPhotos = async () => {
    if (busyAction) return;
    setBusyAction('save');
    setStatusMsg(null);
    try {
      const uri = await captureCardUri();
      if (!uri) {
        setStatusMsg({ text: t.photoPermDenied, isError: true });
        return;
      }
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (!perm.granted) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        setStatusMsg({ text: t.photoPermDenied, isError: true });
        return;
      }
      await MediaLibrary.saveToLibraryAsync(uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStatusMsg({ text: t.savedToPhotos });
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setStatusMsg({ text: t.photoPermDenied, isError: true });
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareImage = async () => {
    if (busyAction) return;
    setBusyAction('share');
    setStatusMsg(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      const uri = await captureCardUri();
      if (uri && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: getMediaTitle(item),
          UTI: 'public.png',
        });
      } else {
        const titleLabel = getMediaTitle(item);
        await Share.share({
          message: `${activeTag} — ${titleLabel} (${item.year}) • ${item.rating.toFixed(1)}/10\n${t.shareMessage} https://www.themoviedb.org/${item.mediaType}/${item.tmdbId}`,
        }).catch(() => {});
      }
    } catch {
      // ignore cancel
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: topInset + 12,
          paddingBottom: Platform.OS === 'web' ? 48 : insets.bottom + 28,
          paddingHorizontal: 18,
        }}
      >
        <View style={[styles.headerRow, { flexDirection: rowDir }]}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>
            {t.storyCardTitle}
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.closeBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Feather name="x" size={20} color={colors.foreground} />
          </Pressable>
        </View>

        {/* 9:16 Story Card Preview wrapped in ViewShot */}
        <View style={styles.storyWrap}>
          <ViewShot
            ref={cardRef}
            options={{ format: 'png', quality: 1, result: 'tmpfile' }}
            style={{ borderRadius: 22, overflow: 'hidden' }}
          >
            <View style={[styles.storyCard, { borderColor: activeTheme.border }]}>
              <Image
                source={{ uri: item.posterUrl }}
                placeholder={getFallbackSource(item.fallbackImage)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              <LinearGradient
                colors={activeTheme.gradient}
                locations={[0, 0.55, 1]}
                style={StyleSheet.absoluteFill}
              />

              {/* Top Brand Row */}
              <View style={[styles.storyTop, { flexDirection: rowDir }]}>
                <View style={styles.brandRow}>
                  <Text style={[styles.brandPrimary, { color: colors.primary }]}>mulfet</Text>
                  <Text style={[styles.brandSecondary, { color: colors.foreground }]}> Tv</Text>
                </View>
                <View style={[styles.tagPill, { backgroundColor: activeTheme.badgeBg }]}>
                  <Text style={[styles.tagText, { color: activeTheme.badgeText }]}>
                    {activeTag}
                  </Text>
                </View>
              </View>

              {/* Bottom Info */}
              <View style={styles.storyBottom}>
                <View style={[styles.ratingRow, { flexDirection: rowDir }]}>
                  <View style={[styles.starChip, { backgroundColor: colors.overlay }]}>
                    <Feather name="star" size={14} color={colors.accent} />
                    <Text style={[styles.starText, { color: colors.accent }]}>
                      {item.rating.toFixed(1)}
                    </Text>
                  </View>
                  <Text style={[styles.metaSmall, { color: colors.foreground }]}>
                    {item.year} •{' '}
                    {item.genres
                      .slice(0, 2)
                      .map(getGenreLabel)
                      .join(' • ')}
                  </Text>
                </View>

                <Text style={[styles.storyTitle, { color: colors.foreground, textAlign }]} numberOfLines={2}>
                  {getMediaTitle(item)}
                </Text>
                {item.title !== item.arabicTitle && (
                  <Text style={[styles.storySubTitle, { color: colors.mutedForeground, textAlign }]} numberOfLines={1}>
                    {isRTL ? item.title : item.arabicTitle}
                  </Text>
                )}
              </View>
            </View>
          </ViewShot>
        </View>

        {statusMsg && (
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: statusMsg.isError
                  ? 'rgba(229,9,20,0.16)'
                  : 'rgba(34,197,94,0.16)',
                borderColor: statusMsg.isError ? colors.primary : colors.success,
              },
            ]}
          >
            <Feather
              name={statusMsg.isError ? 'alert-circle' : 'check-circle'}
              size={15}
              color={statusMsg.isError ? colors.primary : colors.success}
            />
            <Text
              style={[
                styles.statusPillText,
                { color: statusMsg.isError ? colors.primary : colors.success },
              ]}
            >
              {statusMsg.text}
            </Text>
          </View>
        )}

        <Text style={[styles.hintText, { color: colors.mutedForeground }]}>
          {t.storyCardHint}
        </Text>

        {/* Theme Picker */}
        <View style={[styles.optionsRow, { flexDirection: rowDir }]}>
          {(
            [
              { key: 'dark', label: t.cardThemeDark },
              { key: 'crimson', label: t.cardThemeCrimson },
              { key: 'gold', label: t.cardThemeGold },
            ] as const
          ).map((opt) => {
            const active = theme === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setTheme(opt.key);
                }}
                style={[
                  styles.optChip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.optText,
                    { color: active ? colors.primaryForeground : colors.foreground },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Tag Picker */}
        <View style={[styles.tagsGrid, { flexDirection: rowDir }]}>
          {tags.map((label, idx) => {
            const active = idx === tagIndex;
            return (
              <Pressable
                key={label}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setTagIndex(idx);
                }}
                style={[
                  styles.tagBtn,
                  {
                    backgroundColor: active ? colors.secondary : colors.card,
                    borderColor: active ? colors.foreground : colors.border,
                  },
                ]}
              >
                <Text style={[styles.tagBtnText, { color: colors.foreground }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Save & Share Image CTAs */}
        <View style={[styles.ctaRow, { flexDirection: rowDir }]}>
          <Pressable
            testID="story-save-photos-btn"
            onPress={handleSaveToPhotos}
            disabled={busyAction !== null}
            style={({ pressed }) => [
              styles.savePhotoBtn,
              {
                flexDirection: rowDir,
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed || busyAction !== null ? 0.75 : 1,
              },
            ]}
          >
            {busyAction === 'save' ? (
              <ActivityIndicator size="small" color={colors.foreground} />
            ) : (
              <Feather name="download" size={17} color={colors.foreground} />
            )}
            <Text style={[styles.savePhotoText, { color: colors.foreground }]}>
              {busyAction === 'save' ? t.savingImage : t.saveToPhotos}
            </Text>
          </Pressable>

          <Pressable
            testID="story-share-image-btn"
            onPress={handleShareImage}
            disabled={busyAction !== null}
            style={({ pressed }) => [
              styles.shareBtn,
              {
                flexDirection: rowDir,
                backgroundColor: colors.primary,
                opacity: pressed || busyAction !== null ? 0.75 : 1,
              },
            ]}
          >
            {busyAction === 'share' ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <Feather name="share" size={17} color={colors.primaryForeground} />
            )}
            <Text style={[styles.shareBtnText, { color: colors.primaryForeground }]}>
              {busyAction === 'share' ? t.savingImage : t.shareAsImage}
            </Text>
          </Pressable>
        </View>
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
  },
  notFoundText: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyWrap: {
    alignItems: 'center',
  },
  storyCard: {
    width: 268,
    height: 440,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    justifyContent: 'space-between',
    padding: 18,
  },
  storyTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandPrimary: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
  },
  brandSecondary: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  tagText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  storyBottom: {
    gap: 6,
  },
  ratingRow: {
    alignItems: 'center',
    gap: 8,
  },
  starChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  starText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  metaSmall: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  storyTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    lineHeight: 29,
  },
  storySubTitle: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  hintText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 14,
  },
  optionsRow: {
    gap: 8,
    marginBottom: 12,
  },
  optChip: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  tagsGrid: {
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  tagBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  tagBtnText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  ctaRow: {
    gap: 10,
  },
  savePhotoBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  savePhotoText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  shareBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  shareBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
});
