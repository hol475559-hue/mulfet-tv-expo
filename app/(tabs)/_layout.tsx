import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';
import { Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { SymbolView } from 'expo-symbols';

function NativeTabLayout() {
  const { t, isRTL } = useApp();

  if (isRTL) {
    return (
      <NativeTabs key="native-tabs-rtl">
        <NativeTabs.Trigger name="profile">
          <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
          <NativeTabs.Trigger.Label>{t.tabProfile}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="watchlist">
          <NativeTabs.Trigger.Icon sf={{ default: 'bookmark', selected: 'bookmark.fill' }} />
          <NativeTabs.Trigger.Label>{t.tabWatchlist}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="search">
          <NativeTabs.Trigger.Icon sf={{ default: 'magnifyingglass', selected: 'magnifyingglass' }} />
          <NativeTabs.Trigger.Label>{t.tabSearch}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
          <NativeTabs.Trigger.Label>{t.tabHome}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  return (
    <NativeTabs key="native-tabs-ltr">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        <NativeTabs.Trigger.Label>{t.tabHome}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search">
        <NativeTabs.Trigger.Icon sf={{ default: 'magnifyingglass', selected: 'magnifyingglass' }} />
        <NativeTabs.Trigger.Label>{t.tabSearch}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="watchlist">
        <NativeTabs.Trigger.Icon sf={{ default: 'bookmark', selected: 'bookmark.fill' }} />
        <NativeTabs.Trigger.Label>{t.tabWatchlist}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} />
        <NativeTabs.Trigger.Label>{t.tabProfile}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function ClassicTabLayout() {
  const colors = useColors();
  const { t, isRTL } = useApp();
  const isIOS = Platform.OS === 'ios';
  const isWeb = Platform.OS === 'web';

  const screens = [
    <Tabs.Screen
      key="index"
      name="index"
      options={{
        title: t.tabHome,
        tabBarIcon: ({ focused }) => {
          const iconColor = focused ? colors.primary : colors.mutedForeground;
          return isIOS ? (
            <SymbolView name="house.fill" tintColor={iconColor} size={22} />
          ) : (
            <Feather name="home" size={21} color={iconColor} />
          );
        },
      }}
    />,
    <Tabs.Screen
      key="search"
      name="search"
      options={{
        title: t.tabSearch,
        tabBarIcon: ({ focused }) => {
          const iconColor = focused ? colors.primary : colors.mutedForeground;
          return isIOS ? (
            <SymbolView name="magnifyingglass" tintColor={iconColor} size={22} />
          ) : (
            <Feather name="search" size={21} color={iconColor} />
          );
        },
      }}
    />,
    <Tabs.Screen
      key="watchlist"
      name="watchlist"
      options={{
        title: t.tabWatchlist,
        tabBarIcon: ({ focused }) => {
          const iconColor = focused ? colors.primary : colors.mutedForeground;
          return isIOS ? (
            <SymbolView name="bookmark.fill" tintColor={iconColor} size={22} />
          ) : (
            <Feather name="bookmark" size={21} color={iconColor} />
          );
        },
      }}
    />,
    <Tabs.Screen
      key="profile"
      name="profile"
      options={{
        title: t.tabProfile,
        tabBarIcon: ({ focused }) => {
          const iconColor = focused ? colors.primary : colors.mutedForeground;
          return isIOS ? (
            <SymbolView name="person.crop.circle.fill" tintColor={iconColor} size={22} />
          ) : (
            <Feather name="user" size={21} color={iconColor} />
          );
        },
      }}
    />,
  ];

  const orderedScreens = isRTL ? [...screens].reverse() : screens;

  return (
    <Tabs
      key={isRTL ? 'tabs-rtl' : 'tabs-ltr'}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        headerShown: false,
        tabBarLabelStyle: {
          fontFamily: 'Inter_600SemiBold',
          fontSize: 11,
        },
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: isIOS ? 'transparent' : colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          elevation: 0,
          ...(isWeb ? { height: 84 } : {}),
        },
        tabBarBackground: () =>
          isIOS ? (
            <BlurView
              intensity={95}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.background },
              ]}
            />
          ),
      }}
    >
      {orderedScreens}
    </Tabs>
  );
}

export default function TabLayout() {
  if (isLiquidGlassAvailable()) {
    return <NativeTabLayout />;
  }
  return <ClassicTabLayout />;
}
