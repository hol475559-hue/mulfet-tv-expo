import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { MediaCard } from '@/components/MediaCard';
import {
  BUILTIN_TMDB_KEY,
  fetchTmdbByStudio,
  STUDIOS_LIST,
} from '@/lib/tmdb';

export default function StudioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { isRTL, lang, t, settings, activeProfile } = useApp();

  const studio = STUDIOS_LIST.find((s) => s.id === id) ?? STUDIOS_LIST[0];
  const activeKey = BUILTIN_TMDB_KEY || settings.tmdbApiKey.trim();
  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);

  const { data, isLoading } = useQuery({
    queryKey: ['tmdb-studio', studio.id, settings.language],
    queryFn: () => fetchTmdbByStudio(activeKey, studio, settings.language),
    enabled: Boolean(activeKey),
    staleTime: 1000 * 60 * 15,
  });

  const items = (data ?? []).filter((i) => (!activeProfile.isKids ? true : i.isKidsSafe));

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: topInset + 10 }]}>
      <View style={[styles.header, { flexDirection: rowDir }]}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Feather
            name={isRTL ? 'chevron-right' : 'chevron-left'}
            size={20}
            color={colors.foreground}
          />
        </Pressable>

        <View style={[styles.studioPill, { backgroundColor: studio.bg, borderColor: studio.accent }]}>
          <Text style={[styles.studioTitle, { color: studio.accent }]}>
            {lang === 'ar' ? studio.arName : studio.name}
          </Text>
        </View>

        <View style={{ width: 38 }} />
      </View>

      {isLoading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          numColumns={2}
          scrollEnabled={items.length > 0}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={[styles.gridRow, { flexDirection: rowDir }]}
          renderItem={({ item }) => (
            <MediaCard
              item={item}
              width={162}
              height={232}
              noMargin
              onPress={() => router.push({ pathname: '/title/[id]', params: { id: item.id } })}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Feather name="film" size={38} color={colors.mutedForeground} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                {t.noResults}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studioPill: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  studioTitle: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 0.6,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    paddingHorizontal: 18,
    paddingBottom: 60,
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
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
});
