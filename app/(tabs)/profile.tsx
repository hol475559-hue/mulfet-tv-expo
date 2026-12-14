import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useApp } from '@/contexts/AppContext';

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    isRTL,
    t,
    getProfileDisplayName,
    profiles,
    activeProfile,
    setActiveProfileId,
    addProfile,
    deleteProfile,
    hiddenCount,
    restoreHiddenTitles,
    watchlistIds,
    likedIds,
    progressMap,
    settings,
    updateSettings,
    kidsPin,
    setKidsPin,
  } = useApp();

  const [showAddProfile, setShowAddProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileKids, setNewProfileKids] = useState(false);

  // Kids PIN modal state
  const [pinModalMode, setPinModalMode] = useState<
    'set' | 'unlock-profile' | 'unlock-add' | 'unlock-disable' | null
  >(null);
  const [pendingProfileId, setPendingProfileId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [isRecoveringPin, setIsRecoveringPin] = useState(false);
  const [mathChallenge, setMathChallenge] = useState<{ a: number; b: number }>({ a: 7, b: 8 });
  const [mathAnswer, setMathAnswer] = useState('');
  const [mathError, setMathError] = useState(false);

  const topInset = Platform.OS === 'web' ? 67 : insets.top;
  const rowDir = isRTL ? ('row-reverse' as const) : ('row' as const);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  const watchedCount = useMemo(
    () => Object.values(progressMap).filter((p) => p.percent >= 85).length,
    [progressMap]
  );

  const openPinModal = (
    mode: 'set' | 'unlock-profile' | 'unlock-add' | 'unlock-disable',
    targetProfileId?: string
  ) => {
    setPinInput('');
    setPinError(false);
    setIsRecoveringPin(false);
    setMathAnswer('');
    setMathError(false);
    setPendingProfileId(targetProfileId ?? null);
    setPinModalMode(mode);
  };

  const startPinRecovery = () => {
    const a = Math.floor(Math.random() * 4) + 6; // 6..9
    const b = Math.floor(Math.random() * 6) + 4; // 4..9
    setMathChallenge({ a, b });
    setMathAnswer('');
    setMathError(false);
    setIsRecoveringPin(true);
  };

  const completeUnlockAction = () => {
    if (pinModalMode === 'unlock-profile' && pendingProfileId) {
      setActiveProfileId(pendingProfileId);
    } else if (pinModalMode === 'unlock-add') {
      setShowAddProfile((v) => !v);
    } else if (pinModalMode === 'unlock-disable') {
      setKidsPin(null);
    }
    setPinModalMode(null);
    setPendingProfileId(null);
    setIsRecoveringPin(false);
  };

  const handleSubmitRecovery = () => {
    const expected = mathChallenge.a * mathChallenge.b;
    if (Number(mathAnswer.trim()) !== expected) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setMathError(true);
      setMathAnswer('');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setKidsPin(null);
    completeUnlockAction();
  };

  const handleSelectProfile = (profId: string, profIsKids: boolean) => {
    if (profId === activeProfile.id) return;
    if (activeProfile.isKids && !profIsKids && kidsPin) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      openPinModal('unlock-profile', profId);
      return;
    }
    Haptics.selectionAsync().catch(() => {});
    setActiveProfileId(profId);
  };

  const handleSubmitPin = () => {
    const clean = pinInput.replace(/\D/g, '').slice(0, 4);
    if (clean.length < 4) return;

    if (pinModalMode === 'set') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setKidsPin(clean);
      setPinModalMode(null);
      return;
    }

    if (clean !== kidsPin) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setPinError(true);
      setPinInput('');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    completeUnlockAction();
  };

  const handleCreateProfile = () => {
    if (!newProfileName.trim()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    addProfile(newProfileName, newProfileKids);
    setNewProfileName('');
    setNewProfileKids(false);
    setShowAddProfile(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: topInset + 10, paddingBottom: 110, paddingHorizontal: 18 }}
      >
        <Text style={[styles.pageTitle, { color: colors.foreground, textAlign }]}>
          {t.profilesAndSettings}
        </Text>

        {/* Quick Stats Card */}
        <View
          style={[
            styles.statsRow,
            { flexDirection: rowDir, backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.statCol}>
            <Text style={[styles.statNum, { color: colors.foreground }]}>
              {watchlistIds.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
              {t.statsSaved}
            </Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCol}>
            <Text style={[styles.statNum, { color: colors.success }]}>
              {watchedCount}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
              {t.statsWatched}
            </Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCol}>
            <Text style={[styles.statNum, { color: colors.accent }]}>
              {likedIds.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
              {t.statsLiked}
            </Text>
          </View>
        </View>

        {/* Profiles Grid */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground, textAlign, marginTop: 22 }]}>
          {t.whosWatching}
        </Text>
        <View style={[styles.profilesRow, { flexDirection: rowDir }]}>
          {profiles.map((prof) => {
            const selected = prof.id === activeProfile.id;
            const canDelete = prof.id.startsWith('prof-');
            return (
              <Pressable
                key={prof.id}
                testID={`profile-${prof.id}`}
                onPress={() => handleSelectProfile(prof.id, prof.isKids)}
                style={[
                  styles.profileCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                {canDelete && (
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      deleteProfile(prof.id);
                    }}
                    hitSlop={8}
                    style={[styles.deleteBadge, { backgroundColor: colors.secondary }]}
                  >
                    <Feather name="x" size={11} color={colors.mutedForeground} />
                  </Pressable>
                )}
                <View style={[styles.profileAvatar, { backgroundColor: prof.avatarColor }]}>
                  <Feather name={prof.avatarIcon} size={22} color={colors.primaryForeground} />
                </View>
                <Text style={[styles.profileName, { color: colors.foreground }]} numberOfLines={1}>
                  {getProfileDisplayName(prof)}
                </Text>
                {prof.isKids && (
                  <Text style={[styles.kidsSub, { color: colors.kids }]}>{t.kidsMode}</Text>
                )}
              </Pressable>
            );
          })}

          <Pressable
            testID="add-profile-btn"
            onPress={() => {
              if (activeProfile.isKids && kidsPin) {
                openPinModal('unlock-add');
              } else {
                setShowAddProfile((v) => !v);
              }
            }}
            style={[
              styles.profileCard,
              {
                backgroundColor: colors.muted,
                borderColor: colors.border,
                borderStyle: 'dashed',
              },
            ]}
          >
            <View style={[styles.profileAvatar, { backgroundColor: colors.secondary }]}>
              <Feather name="plus" size={22} color={colors.foreground} />
            </View>
            <Text style={[styles.profileName, { color: colors.mutedForeground }]}>{t.add}</Text>
          </Pressable>
        </View>

        {showAddProfile && (
          <View style={[styles.cardBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.foreground, textAlign }]}>
              {t.newProfile}
            </Text>
            <TextInput
              value={newProfileName}
              onChangeText={setNewProfileName}
              placeholder={t.profileNamePlaceholder}
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.input,
                {
                  textAlign,
                  backgroundColor: colors.input,
                  borderColor: colors.border,
                  color: colors.foreground,
                },
              ]}
            />
            <View style={[styles.switchRow, { flexDirection: rowDir }]}>
              <Text style={[styles.switchLabel, { color: colors.foreground, textAlign }]}>
                {t.kidsProfileToggle}
              </Text>
              <Switch
                value={newProfileKids}
                onValueChange={setNewProfileKids}
                trackColor={{ false: colors.border, true: colors.kids }}
              />
            </View>
            <Pressable
              onPress={handleCreateProfile}
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>
                {t.saveProfile}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Language */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground, textAlign, marginTop: 22 }]}>
          {t.regionAndLanguage}
        </Text>
        <View style={[styles.cardBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.foreground, textAlign }]}>
            {t.appLanguage}
          </Text>
          <View style={[styles.chipGrid, { flexDirection: rowDir }]}>
            {(
              [
                { code: 'ar-SA', label: 'العربية' },
                { code: 'en-US', label: 'English' },
              ] as const
            ).map((langOpt) => {
              const active = settings.language === langOpt.code;
              return (
                <Pressable
                  key={langOpt.code}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    updateSettings({ language: langOpt.code });
                  }}
                  style={[
                    styles.langChip,
                    {
                      backgroundColor: active ? colors.primary : colors.secondary,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.langText,
                      { color: active ? colors.primaryForeground : colors.foreground },
                    ]}
                  >
                    {langOpt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Kids PIN Lock Card */}
        <View style={[styles.cardBox, { backgroundColor: colors.card, borderColor: colors.border, marginTop: 14 }]}>
          <View style={[styles.statusRow, { flexDirection: rowDir, marginBottom: 6 }]}>
            <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 7 }}>
              <Feather name="lock" size={15} color={kidsPin ? colors.kids : colors.mutedForeground} />
              <Text style={[styles.cardTitle, { color: colors.foreground, marginBottom: 0 }]}>
                {t.kidsPinTitle}
              </Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: kidsPin ? 'rgba(56,189,248,0.16)' : colors.secondary },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  { color: kidsPin ? colors.kids : colors.mutedForeground },
                ]}
              >
                {kidsPin ? t.kidsPinActive : t.kidsPinOff}
              </Text>
            </View>
          </View>
          <Text style={[styles.pinDesc, { color: colors.mutedForeground, textAlign }]}>
            {t.kidsPinDesc}
          </Text>
          <View style={[styles.chipGrid, { flexDirection: rowDir, marginTop: 10 }]}>
            {kidsPin ? (
              <Pressable
                testID="remove-kids-pin-btn"
                onPress={() => {
                  if (activeProfile.isKids) {
                    openPinModal('unlock-disable');
                  } else {
                    Haptics.selectionAsync().catch(() => {});
                    setKidsPin(null);
                  }
                }}
                style={[styles.langChip, { backgroundColor: colors.secondary, borderColor: colors.border }]}
              >
                <Text style={[styles.langText, { color: colors.foreground }]}>
                  {t.removeKidsPin}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                testID="set-kids-pin-btn"
                onPress={() => openPinModal('set')}
                style={[styles.langChip, { backgroundColor: colors.primary, borderColor: colors.primary }]}
              >
                <Text style={[styles.langText, { color: colors.primaryForeground }]}>
                  {t.setKidsPin}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Restore Hidden Titles (only shown if any hidden) */}
        {hiddenCount > 0 && (
          <Pressable
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              restoreHiddenTitles();
            }}
            style={[
              styles.restoreBtn,
              { flexDirection: rowDir, backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Feather name="eye" size={16} color={colors.foreground} />
            <Text style={[styles.restoreText, { color: colors.foreground }]}>
              {t.restoreHidden} ({hiddenCount})
            </Text>
          </Pressable>
        )}

        {/* About */}
        <View style={[styles.aboutBox, { borderColor: colors.border }]}>
          <Text style={[styles.aboutBrand, { color: colors.primary }]}>mulfet Tv</Text>
          <Text style={[styles.aboutText, { color: colors.mutedForeground }]}>
            {t.aboutText}
          </Text>
        </View>
      </ScrollView>

      {/* Kids 4-Digit PIN Modal */}
      <Modal
        visible={pinModalMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPinModalMode(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.pinIconCircle, { backgroundColor: 'rgba(56,189,248,0.16)' }]}>
              <Feather name={isRecoveringPin ? 'unlock' : 'lock'} size={22} color={colors.kids} />
            </View>

            {isRecoveringPin ? (
              <>
                <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                  {t.recoverPinTitle}
                </Text>
                <Text style={[styles.pinDesc, { color: colors.mutedForeground, textAlign: 'center' }]}>
                  {t.recoverPinDesc}
                </Text>
                <Text style={[styles.mathPrompt, { color: colors.accent }]}>
                  {mathChallenge.a} × {mathChallenge.b} = ?
                </Text>
                <TextInput
                  testID="kids-pin-recovery-input"
                  value={mathAnswer}
                  onChangeText={(txt) => {
                    setMathError(false);
                    setMathAnswer(txt.replace(/\D/g, '').slice(0, 3));
                  }}
                  keyboardType="number-pad"
                  maxLength={3}
                  autoFocus
                  placeholder="?"
                  placeholderTextColor={colors.mutedForeground}
                  style={[
                    styles.pinInput,
                    {
                      backgroundColor: colors.input,
                      borderColor: mathError ? colors.primary : colors.border,
                      color: colors.foreground,
                      letterSpacing: 4,
                    },
                  ]}
                />
                {mathError && (
                  <Text style={[styles.pinErrorText, { color: colors.primary }]}>
                    {t.wrongAnswer}
                  </Text>
                )}
                <View style={[styles.modalActions, { flexDirection: rowDir }]}>
                  <Pressable
                    onPress={() => setIsRecoveringPin(false)}
                    style={[styles.modalBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
                  >
                    <Text style={[styles.modalBtnText, { color: colors.foreground }]}>{t.cancel}</Text>
                  </Pressable>
                  <Pressable
                    testID="kids-pin-recovery-confirm"
                    onPress={handleSubmitRecovery}
                    style={[
                      styles.modalBtn,
                      {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                        opacity: mathAnswer.length > 0 ? 1 : 0.45,
                      },
                    ]}
                  >
                    <Text style={[styles.modalBtnText, { color: colors.primaryForeground }]}>
                      {t.unlockProfile}
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                  {pinModalMode === 'set' ? t.enterNewPin : t.enterKidsPin}
                </Text>

                <TextInput
                  testID="kids-pin-input"
                  value={pinInput}
                  onChangeText={(txt) => {
                    setPinError(false);
                    setPinInput(txt.replace(/\D/g, '').slice(0, 4));
                  }}
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={4}
                  autoFocus
                  placeholder="••••"
                  placeholderTextColor={colors.mutedForeground}
                  style={[
                    styles.pinInput,
                    {
                      backgroundColor: colors.input,
                      borderColor: pinError ? colors.primary : colors.border,
                      color: colors.foreground,
                    },
                  ]}
                />

                {pinError && (
                  <Text style={[styles.pinErrorText, { color: colors.primary }]}>{t.wrongPin}</Text>
                )}

                {pinModalMode !== 'set' && (
                  <Pressable testID="forgot-kids-pin-btn" onPress={startPinRecovery} hitSlop={8}>
                    <Text style={[styles.forgotPinLink, { color: colors.kids }]}>
                      {t.forgotPin}
                    </Text>
                  </Pressable>
                )}

                <View style={[styles.modalActions, { flexDirection: rowDir }]}>
                  <Pressable
                    onPress={() => setPinModalMode(null)}
                    style={[styles.modalBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
                  >
                    <Text style={[styles.modalBtnText, { color: colors.foreground }]}>{t.cancel}</Text>
                  </Pressable>
                  <Pressable
                    testID="kids-pin-confirm-btn"
                    onPress={handleSubmitPin}
                    style={[
                      styles.modalBtn,
                      {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                        opacity: pinInput.length === 4 ? 1 : 0.45,
                      },
                    ]}
                  >
                    <Text style={[styles.modalBtnText, { color: colors.primaryForeground }]}>
                      {t.unlockProfile}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  pageTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    marginBottom: 16,
  },
  statsRow: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  statNum: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
  },
  statLabel: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  statDivider: {
    width: 1,
    height: 28,
  },
  sectionLabel: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 10,
  },
  profilesRow: {
    flexWrap: 'wrap',
    gap: 10,
  },
  profileCard: {
    position: 'relative',
    width: '22.5%',
    minWidth: 78,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  deleteBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  profileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  profileName: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  kidsSub: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 2,
  },
  cardBox: {
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 10,
  },
  statusRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
  },
  cardTitle: {
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
    marginBottom: 10,
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    marginBottom: 12,
  },
  switchRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  switchLabel: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'Inter_500Medium',
  },
  saveBtn: {
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
  chipGrid: {
    gap: 10,
  },
  langChip: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
  },
  restoreBtn: {
    marginTop: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  restoreText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
  },
  aboutBox: {
    marginTop: 28,
    paddingTop: 18,
    borderTopWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  aboutBrand: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
  },
  aboutText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 18,
  },
  pinDesc: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 18,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  pinIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    textAlign: 'center',
  },
  pinInput: {
    width: '100%',
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    textAlign: 'center',
    fontSize: 26,
    letterSpacing: 14,
    fontFamily: 'Inter_700Bold',
  },
  pinErrorText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  forgotPinLink: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 2,
  },
  mathPrompt: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    letterSpacing: 1,
  },
  modalActions: {
    width: '100%',
    gap: 10,
    marginTop: 4,
  },
  modalBtn: {
    flex: 1,
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
  },
});
