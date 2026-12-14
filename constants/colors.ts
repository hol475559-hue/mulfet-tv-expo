/**
 * Semantic design tokens for mulfet Tv.
 * Cinema-dark obsidian palette with signature crimson accent.
 */

const darkPalette = {
  // Legacy aliases
  text: '#F4F4F5',
  tint: '#E50914',

  // Core surfaces
  background: '#09090B',
  foreground: '#F4F4F5',

  // Cards / elevated surfaces
  card: '#141418',
  cardForeground: '#F4F4F5',
  elevated: '#1C1C22',

  // Primary action color
  primary: '#E50914',
  primaryForeground: '#FFFFFF',

  // Secondary interactive surfaces
  secondary: '#1F1F26',
  secondaryForeground: '#F4F4F5',

  // Muted elements
  muted: '#18181D',
  mutedForeground: '#A1A1AA',

  // Accent highlights
  accent: '#F5C518',
  accentForeground: '#09090B',

  // Status colors
  success: '#22C55E',
  kids: '#38BDF8',
  telegram: '#229ED9',
  telegramSoft: 'rgba(34, 158, 217, 0.16)',

  // Destructive actions
  destructive: '#EF4444',
  destructiveForeground: '#FFFFFF',

  // Borders and inputs
  border: '#27272E',
  input: '#1C1C22',

  // Overlay scrims
  overlay: 'rgba(9, 9, 11, 0.72)',
  overlayStrong: 'rgba(9, 9, 11, 0.92)',
  whiteSoft: 'rgba(255, 255, 255, 0.14)',
  primarySoft: 'rgba(229, 9, 20, 0.16)',
};

const colors = {
  light: darkPalette,
  dark: darkPalette,
  radius: 12,
};

export default colors;
