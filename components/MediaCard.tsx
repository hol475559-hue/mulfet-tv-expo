import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import type { MediaItem } from '@/lib/types';

const FALLBACK_SCIFI = require('../assets/images/hero-scifi.jpg');
const FALLBACK_NOIR = require('../assets/images/hero-noir.jpg');

export function getFallbackSource(kind?: 'scifi' | 'noir') {
  return kind === 'noir' ? FALLBACK_NOIR : FALLBACK_SCIFI;
}

interface MediaCardProps {
  item: MediaItem;
  onPress: () => void;
  width?: number;
  height?: number;
  rank?: number;
  progressPercent?: number;
  noMargin?: boolean;
  testID?: string;
}

export function MediaCard({
  item,
  onPress,
  width = 122,
  height = 182,
  rank,
  progressPercent,
  noMargin,
  testID,
}: MediaCardProps) {
  const colors = useColors();
  const { isRTL, t, getMediaTitle, getGenreLabel } = useApp();
  const [imgError, setImgError] = useState(false);

  const handlePress = () => {
    Haptics.selectionAsync().catch(() => {});
    onPress();
  };

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      style={({ pressed }) => [
        {
          width: rank ? width + 24 : width,
          marginRight: 0,
          marginLeft: 0,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <View
        style={[
          styles.rowContainer,
          { flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        {rank !== undefined && (
          <View
            style={[
              styles.rankContainer,
              isRTL ? { right: -4 } : { left: -4 },
            ]}
            pointerEvents="none"
          >
            <Text style={[styles.rankText, { color: colors.foreground }]}>
              {rank}
            </Text>
          </View>
        )}

        <View
          style={[
            styles.posterBox,
            {
              width,
              height,
              backgroundColor: colors.card,
              borderColor: colors.border,
              marginLeft: !isRTL && rank ? 22 : 0,
              marginRight: isRTL && rank ? 22 : 0,
            },
          ]}
        >
          <Image
            source={imgError ? getFallbackSource(item.fallbackImage) : { uri: item.posterUrl }}
            style={styles.poster}
            contentFit="cover"
            transition={200}
            onError={() => setImgError(true)}
          />

          <View
            style={[
              styles.ratingPill,
              isRTL ? { left: 7 } : { right: 7 },
              { backgroundColor: colors.overlay },
            ]}
          >
            <Feather name="star" size={10} color={colors.accent} />
            <Text style={[styles.ratingText, { color: colors.foreground }]}>
              {item.rating.toFixed(1)}
            </Text>
          </View>

          {item.mediaType === 'tv' && (
            <View
              style={[
                styles.typeBadge,
                isRTL ? { right: 7 } : { left: 7 },
                { backgroundColor: colors.primary },
              ]}
            >
              <Text style={[styles.typeText, { color: colors.primaryForeground }]}>
                {t.seriesBadge}
              </Text>
            </View>
          )}

          {typeof progressPercent === 'number' && progressPercent > 0 && progressPercent < 85 && (
            <View
              style={[
                styles.progressTrack,
                {
                  backgroundColor: colors.whiteSoft,
                  alignItems: isRTL ? 'flex-end' : 'flex-start',
                },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  { width: `${progressPercent}%`, backgroundColor: colors.primary },
                ]}
              />
            </View>
          )}
        </View>
      </View>

      <Text
        numberOfLines={1}
        style={[
          styles.cardTitle,
          {
            color: colors.foreground,
            textAlign: isRTL ? 'right' : 'left',
            marginLeft: !isRTL && rank ? 22 : 0,
            marginRight: isRTL && rank ? 22 : 0,
          },
        ]}
      >
        {getMediaTitle(item)}
      </Text>
      <Text
        numberOfLines={1}
        style={[
          styles.cardMeta,
          {
            color: colors.mutedForeground,
            textAlign: isRTL ? 'right' : 'left',
            marginLeft: !isRTL && rank ? 22 : 0,
            marginRight: isRTL && rank ? 22 : 0,
          },
        ]}
      >
        {item.year} • {getGenreLabel(item.genres[0] ?? '')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rowContainer: {
    position: 'relative',
    alignItems: 'flex-end',
  },
  rankContainer: {
    position: 'absolute',
    bottom: -6,
    zIndex: 2,
  },
  rankText: {
    fontSize: 56,
    fontFamily: 'Inter_700Bold',
    lineHeight: 58,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 6,
  },
  posterBox: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  ratingPill: {
    position: 'absolute',
    top: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ratingText: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
  },
  typeBadge: {
    position: 'absolute',
    top: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  typeText: {
    fontSize: 9,
    fontFamily: 'Inter_700Bold',
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
  },
  progressFill: {
    height: '100%',
  },
  cardTitle: {
    marginTop: 7,
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  cardMeta: {
    marginTop: 2,
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
  },
});
