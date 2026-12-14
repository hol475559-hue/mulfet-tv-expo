import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';

const PlayerWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

const FILL: ViewStyle = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 };

// VidRift (https://vidrift.net) embed player.
const VIDRIFT_EMBED = 'https://embed.vidrift.net/embed';
const VIDRIFT_HOSTS = ['vidrift.net', 'vidrift.in'];

function isVidriftUrl(url: string): boolean {
  if (url.startsWith('about:')) return true;
  const match = /^https?:\/\/([^/?#:]+)/i.exec(url);
  if (!match) return false;
  const host = match[1].toLowerCase();
  return VIDRIFT_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

// Forwards the player's postMessage events to the app and blocks pop-ups.
const BRIDGE_SCRIPT = `
(function () {
  if (window.__mulfetBridge) return;
  window.__mulfetBridge = true;
  window.open = function () { return null; };
  window.addEventListener('message', function (event) {
    try {
      var data = event.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (e) { return; }
      }
      if (data && typeof data.type === 'string' && data.type.indexOf('vidrift:') === 0 &&
          window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(data));
      }
    } catch (e) {}
  });
})();
true;
`;

const UNMUTE_SCRIPT = `
try { window.postMessage({ type: 'vidrift:set', muted: false, volume: 1 }, '*'); } catch (e) {}
true;
`;

type WatchParams = {
  id: string;
  type?: string;
  tmdb?: string;
  s?: string;
  e?: string;
  total?: string;
};

export default function WatchScreen() {
  const params = useLocalSearchParams<WatchParams>();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { isRTL, markProgress, markSeasonEpisodes } = useApp();

  const webViewRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const itemId = String(params.id ?? '');
  const isTv = params.type === 'tv';
  const tmdbId = Number(params.tmdb);
  const startSeason = Math.max(1, Number(params.s) || 1);
  const startEpisode = Math.max(1, Number(params.e) || 1);
  const totalEpisodes = Math.max(1, Number(params.total) || 1);

  const playerUrl = useMemo(() => {
    const path = isTv
      ? `tv/${tmdbId}/${startSeason}/${startEpisode}`
      : `movie/${tmdbId}`;
    const query = [
      `brandColor=${colors.primary.replace('#', '')}`,
      'hide=cast,fullscreen',
    ];
    if (isRTL) query.push('sub=ar');
    return `${VIDRIFT_EMBED}/${path}?${query.join('&')}`;
    // The URL is fixed for the life of the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTv, tmdbId, startSeason, startEpisode]);

  const currentEpisode = useRef({ season: startSeason, episode: startEpisode });
  const lastSavedAt = useRef(0);
  const unmuted = useRef(false);
  const finishedEpisodes = useRef(new Set<string>());

  const markEpisodeWatched = useCallback(() => {
    const key = `S${currentEpisode.current.season}E${currentEpisode.current.episode}`;
    if (finishedEpisodes.current.has(key)) return;
    finishedEpisodes.current.add(key);
    markSeasonEpisodes(itemId, [key], true, totalEpisodes);
  }, [itemId, markSeasonEpisodes, totalEpisodes]);

  const saveMovieProgress = useCallback(
    (currentTime: number, duration: number, force: boolean) => {
      if (!(duration >= 300) || !(currentTime >= 30)) return;
      const now = Date.now();
      if (!force && now - lastSavedAt.current < 15000) return;
      lastSavedAt.current = now;
      markProgress(itemId, Math.min(100, Math.max(1, Math.round((currentTime / duration) * 100))));
    },
    [itemId, markProgress]
  );

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(event.nativeEvent.data);
      } catch {
        return;
      }
      if (!data || typeof data.type !== 'string') return;
      const currentTime = Number(data.currentTime);
      const duration = Number(data.duration);

      switch (data.type) {
        case 'vidrift:unpaused':
          setLoading(false);
          if (!unmuted.current) {
            unmuted.current = true;
            webViewRef.current?.injectJavaScript(UNMUTE_SCRIPT);
          }
          break;
        case 'vidrift:progress':
          setLoading(false);
          if (isTv) {
            if (duration > 0 && currentTime / duration >= 0.9) markEpisodeWatched();
          } else {
            saveMovieProgress(currentTime, duration, false);
          }
          break;
        case 'vidrift:paused':
          if (!isTv) saveMovieProgress(currentTime, duration, true);
          break;
        case 'vidrift:ended':
          if (isTv) markEpisodeWatched();
          else markProgress(itemId, 100);
          break;
        case 'vidrift:episode': {
          const season = Number(data.season);
          const episode = Number(data.episode);
          if (season > 0 && episode > 0) currentEpisode.current = { season, episode };
          break;
        }
        case 'vidrift:exit':
          router.back();
          break;
        default:
          break;
      }
    },
    [isTv, itemId, markEpisodeWatched, markProgress, router, saveMovieProgress]
  );

  const handleClose = () => {
    Haptics.selectionAsync().catch(() => {});
    router.back();
  };

  const handleRetry = () => {
    setFailed(false);
    setLoading(true);
    setAttempt((n) => n + 1);
  };

  // The app is portrait-only, so the player is turned sideways to fill the
  // screen like a landscape video player.
  const turnSideways = Platform.OS !== 'web' && height > width;
  const stageStyle: ViewStyle = turnSideways
    ? {
        position: 'absolute',
        width: height,
        height: width,
        left: (width - height) / 2,
        top: (height - width) / 2,
        transform: [{ rotate: '90deg' }],
      }
    : FILL;
  const closeOffset = turnSideways
    ? { top: 14, left: insets.top + 6 }
    : { top: insets.top + 12, left: 12 };

  const validTitle = Boolean(itemId) && Number.isFinite(tmdbId) && tmdbId > 0;

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ animation: 'fade', gestureEnabled: false }} />
      <StatusBar hidden />

      <View style={stageStyle}>
        {validTitle &&
          (Platform.OS === 'web' ? (
            <iframe
              src={playerUrl}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              onLoad={() => setLoading(false)}
              style={{ width: '100%', height: '100%', border: 0, backgroundColor: '#000' }}
            />
          ) : (
            <PlayerWebView
              key={attempt}
              ref={webViewRef}
              source={{ uri: playerUrl }}
              style={styles.webView}
              containerStyle={styles.webView}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              allowsFullscreenVideo
              allowsPictureInPictureMediaPlayback
              javaScriptEnabled
              domStorageEnabled
              javaScriptCanOpenWindowsAutomatically={false}
              setSupportMultipleWindows={false}
              scrollEnabled={false}
              bounces={false}
              automaticallyAdjustContentInsets={false}
              contentInsetAdjustmentBehavior="never"
              injectedJavaScriptBeforeContentLoaded={BRIDGE_SCRIPT}
              onShouldStartLoadWithRequest={(request) =>
                request.isTopFrame === false || isVidriftUrl(request.url)
              }
              onMessage={handleMessage}
              onLoadEnd={() => setLoading(false)}
              onError={() => {
                setLoading(false);
                setFailed(true);
              }}
            />
          ))}

        {loading && !failed && validTitle && (
          <View pointerEvents="none" style={styles.centerOverlay}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        )}

        {(failed || !validTitle) && (
          <View style={[styles.centerOverlay, { gap: 14 }]}>
            <Feather name="alert-circle" size={36} color={colors.mutedForeground} />
            <Text style={[styles.errorText, { color: colors.foreground }]}>
              {isRTL ? 'تعذّر تشغيل هذا العنوان الآن' : "This title can't be played right now"}
            </Text>
            {validTitle && (
              <Pressable
                onPress={handleRetry}
                style={[styles.retryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.retryText, { color: colors.primaryForeground }]}>
                  {isRTL ? 'إعادة المحاولة' : 'Try again'}
                </Text>
              </Pressable>
            )}
          </View>
        )}

        <Pressable
          testID="watch-close-btn"
          onPress={handleClose}
          hitSlop={10}
          style={[
            styles.closeBtn,
            closeOffset,
            { backgroundColor: colors.overlay, borderColor: colors.border },
          ]}
        >
          <Feather name="x" size={20} color={colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  webView: {
    flex: 1,
    backgroundColor: '#000',
  },
  centerOverlay: {
    ...FILL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  retryBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  closeBtn: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.9,
  },
});
