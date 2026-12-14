import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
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
import type { MediaItem } from '@/lib/types';

type ListSegment = 'saved' | 'watched';

export default function WatchlistScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    isRTL,
    t,
    getMediaTitle,
    getProfileDisplayName,
    catalog,
    watchlistIds,
    toggleWatchlist,
    progressMap,
    markProgress,
    activeProfile,
  } = useApp();

  const [segment, setSegment] = useState<ListSegment>('saved');
  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);
  const alignEdge = isRTL ? ('flex-end' as const) : ('flex-start' as const);

  const savedItems = useMemo(
    () =>
      watchlistIds
        .map((id) => catalog.find((c) => c.id === id))
        .filter((x): x is MediaItem => Boolean(x)),
    [watchlistIds, catalog]
  );

  const watchedItems = useMemo(
    () =>
      Object.values(progressMap)
        .filter((p) => p.percent >= 85)
        .sort((a, b) => b.lastUpdated - a.lastUpdated)
        .map((p) => catalog.find((c) => c.id === p.itemId))
        .filter((x): x is MediaItem => Boolean(x)),
    [progressMap, catalog]
  );

  const data = segment === 'saved' ? savedItems : watchedItems;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 10 }]}>
      <View style={[styles.header, { alignItems: alignEdge }]}>
        <Text style={[styles.subHeader, { color: colors.mutedForeground }]}>
          {t.profilePrefix} {getProfileDisplayName(activeProfile)}
        </Text>
        <Text style={[styles.title, { color: colors.foreground }]}>{t.myList}</Text>
      </View>

      {/* Segment Switcher */}
      <View style={styles.segmentWrap}>
        <View
          style={[
            styles.segmentBar,
            { flexDirection: rowDir, backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setSegment('saved');
            }}
            style={[
              styles.segmentBtn,
              segment === 'saved' && { backgroundColor: colors.primary },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'saved' ? colors.primaryForeground : colors.mutedForeground },
              ]}
            >
              {t.savedTab} ({savedItems.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setSegment('watched');
            }}
            style={[
              styles.segmentBtn,
              segment === 'watched' && { backgroundColor: colors.primary },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: segment === 'watched' ? colors.primaryForeground : colors.mutedForeground },
              ]}
            >
              {t.watchedTab} ({watchedItems.length})
            </Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={data}
        keyExtractor={(item) => item.id}
        scrollEnabled={data.length > 0}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/title/[id]', params: { id: item.id } })}
            style={({ pressed }) => [
              styles.rowCard,
              {
                flexDirection: rowDir,
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <Image
              source={{ uri: item.posterUrl }}
              placeholder={getFallbackSource(item.fallbackImage)}
              style={styles.thumb}
              contentFit="cover"
            />

            <View style={[styles.rowInfo, { alignItems: alignEdge }]}>
              <Text style={[styles.rowTitle, { color: colors.foreground, textAlign }]} numberOfLines={1}>
                {getMediaTitle(item)}
              </Text>
              <Text style={[styles.rowMeta, { color: colors.mutedForeground, textAlign }]}>
                {item.year} •{' '}
                {item.mediaType === 'tv' ? t.seriesBadge : `${item.runtimeMin} ${t.minutes}`}
              </Text>
              <View style={styles.rowRating}>
                <Feather name="star" size={12} color={colors.accent} />
                <Text style={[styles.rowRatingText, { color: colors.accent }]}>
                  {item.rating.toFixed(1)}
                </Text>
              </View>
            </View>

            <View style={styles.rowActions}>
              {segment === 'saved' ? (
                <>
                  <Pressable
                    onPress={() => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                      markProgress(item.id, 100);
                    }}
                    style={[styles.actionCircle, { backgroundColor: colors.secondary }]}
                    hitSlop={6}
                  >
                    <Feather name="check" size={16} color={colors.success} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      toggleWatchlist(item.id);
                    }}
                    style={[styles.actionCircle, { backgroundColor: colors.secondary }]}
                    hitSlop={6}
                  >
                    <Feather name="trash-2" size={15} color={colors.destructive} />
                  </Pressable>
                </>
              ) : (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    markProgress(item.id, 0);
                  }}
                  style={[styles.actionCircle, { backgroundColor: colors.secondary }]}
                  hitSlop={6}
                >
                  <Feather name="rotate-ccw" size={15} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Feather
              name={segment === 'saved' ? 'bookmark' : 'check-circle'}
              size={38}
              color={colors.mutedForeground}
            />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {segment === 'saved' ? t.emptySavedTitle : t.emptyWatchedTitle}
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              {segment === 'saved' ? t.emptySavedSub : t.emptyWatchedSub}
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
    marginBottom: 14,
  },
  subHeader: {
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  title: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    marginTop: 2,
  },
  segmentWrap: {
    paddingHorizontal: 18,
    marginBottom: 14,
  },
  segmentBar: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 6,
  },
  segmentBtn: {
    flex: 1,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  list: {
    paddingHorizontal: 18,
    paddingBottom: 110,
    gap: 12,
  },
  rowCard: {
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInfo: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
  rowMeta: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 3,
  },
  rowRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
  },
  rowRatingText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  thumb: {
    width: 58,
    height: 84,
    borderRadius: 9,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 84,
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
    paddingHorizontal: 28,
  },
});
