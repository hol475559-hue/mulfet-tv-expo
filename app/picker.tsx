import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { getFallbackSource } from '@/components/MediaCard';

type MoodKey = 'surprise' | 'short' | 'topRated' | 'animation' | 'unwatched';

export default function PickerModalScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    isRTL,
    t,
    getMediaTitle,
    getMediaSynopsis,
    getGenreLabel,
    catalog,
    watchlistIds,
    progressMap,
  } = useApp();

  const [mood, setMood] = useState<MoodKey>('surprise');
  const [pickIdx, setPickIdx] = useState(0);

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  const moods: Array<{ key: MoodKey; label: string; icon: keyof typeof Feather.glyphMap }> = [
    { key: 'surprise', label: t.moodSurprise, icon: 'shuffle' },
    { key: 'short', label: t.moodShort, icon: 'clock' },
    { key: 'topRated', label: t.moodTopRated, icon: 'award' },
    { key: 'animation', label: t.moodAnimation, icon: 'smile' },
    { key: 'unwatched', label: t.moodUnwatched, icon: 'bookmark' },
  ];

  const pool = useMemo(() => {
    switch (mood) {
      case 'short':
        return catalog.filter((i) => i.runtimeMin <= 110);
      case 'topRated':
        return catalog.filter((i) => i.rating >= 8.5);
      case 'animation':
        return catalog.filter((i) => i.genres.includes('رسوم متحركة') || i.isKidsSafe);
      case 'unwatched':
        return catalog.filter(
          (i) => watchlistIds.includes(i.id) && (progressMap[i.id]?.percent ?? 0) < 85
        );
      default:
        return catalog;
    }
  }, [catalog, mood, watchlistIds, progressMap]);

  const activePool = pool.length > 0 ? pool : catalog;
  const suggestion = activePool[pickIdx % Math.max(activePool.length, 1)];

  const handleShuffle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setPickIdx((prev) => prev + 1);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: topInset + 14,
          paddingBottom: Platform.OS === 'web' ? 50 : insets.bottom + 28,
          paddingHorizontal: 18,
        }}
      >
        <View style={[styles.headerRow, { flexDirection: rowDir }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>{t.whatToWatch}</Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.closeBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Feather name="x" size={20} color={colors.foreground} />
          </Pressable>
        </View>

        <View style={[styles.moodsWrap, { flexDirection: rowDir }]}>
          {moods.map((m) => {
            const active = mood === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setMood(m.key);
                  setPickIdx(0);
                }}
                style={[
                  styles.moodChip,
                  {
                    flexDirection: rowDir,
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Feather
                  name={m.icon}
                  size={14}
                  color={active ? colors.primaryForeground : colors.mutedForeground}
                />
                <Text
                  style={[
                    styles.moodText,
                    { color: active ? colors.primaryForeground : colors.foreground },
                  ]}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {suggestion && (
          <View style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Image
              source={{ uri: suggestion.backdropUrl }}
              placeholder={getFallbackSource(suggestion.fallbackImage)}
              style={styles.resultImg}
              contentFit="cover"
            />
            <View style={styles.resultBody}>
              <View style={[styles.metaRow, { flexDirection: rowDir }]}>
                <View style={styles.starRow}>
                  <Feather name="star" size={14} color={colors.accent} />
                  <Text style={[styles.rating, { color: colors.accent }]}>
                    {suggestion.rating.toFixed(1)}
                  </Text>
                </View>
                <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
                  {suggestion.year} •{' '}
                  {suggestion.genres
                    .slice(0, 2)
                    .map(getGenreLabel)
                    .join(' • ')}
                </Text>
              </View>

              <Text style={[styles.resultTitle, { color: colors.foreground, textAlign }]}>
                {getMediaTitle(suggestion)}
              </Text>
              <Text style={[styles.resultSynopsis, { color: colors.mutedForeground, textAlign }]} numberOfLines={3}>
                {getMediaSynopsis(suggestion)}
              </Text>

              <View style={[styles.actionsRow, { flexDirection: rowDir }]}>
                <Pressable
                  onPress={() =>
                    router.replace({ pathname: '/title/[id]', params: { id: suggestion.id } })
                  }
                  style={[styles.primaryBtn, { flexDirection: rowDir, backgroundColor: colors.primary }]}
                >
                  <Feather name="play" size={16} color={colors.primaryForeground} />
                  <Text style={[styles.primaryText, { color: colors.primaryForeground }]}>
                    {t.viewDetails}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleShuffle}
                  style={[styles.secondaryBtn, { flexDirection: rowDir, backgroundColor: colors.secondary }]}
                >
                  <Feather name="refresh-cw" size={16} color={colors.foreground} />
                  <Text style={[styles.secondaryText, { color: colors.foreground }]}>
                    {t.anotherPick}
                  </Text>
                </Pressable>
              </View>
            </View>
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
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
  },
  moodsWrap: {
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  moodChip: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  moodText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  resultCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
  },
  resultImg: {
    width: '100%',
    height: 210,
  },
  resultBody: {
    padding: 16,
  },
  metaRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  metaText: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rating: {
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
  },
  resultTitle: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
  },
  resultSynopsis: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 20,
    marginTop: 8,
  },
  actionsRow: {
    gap: 10,
    marginTop: 18,
  },
  primaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  secondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  secondaryText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
});
