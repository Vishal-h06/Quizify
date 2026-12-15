import type { AppearanceMode, ColorThemeId } from '../types/game';

export interface ThemePaletteOption {
  id: ColorThemeId;
  name: string;
  swatchPrimary: string;
  swatchBg: string;
  description: string;
}

export const COLOR_THEMES: ThemePaletteOption[] = [
  { id: 'forest', name: 'Forest', swatchPrimary: '#34D399', swatchBg: '#0A1611', description: 'Deep pine & emerald glow' },
  { id: 'ocean', name: 'Ocean', swatchPrimary: '#38BDF8', swatchBg: '#091420', description: 'Midnight sea & sky blue' },
  { id: 'sunset', name: 'Sunset', swatchPrimary: '#FB923C', swatchBg: '#1C1012', description: 'Dusk plum & tangerine' },
  { id: 'grape', name: 'Grape', swatchPrimary: '#C084FC', swatchBg: '#140F21', description: 'Velvet violet & lilac' },
  { id: 'amber', name: 'Amber', swatchPrimary: '#FBBF24', swatchBg: '#191309', description: 'Roasted espresso & gold' },
  { id: 'bubblegum', name: 'Bubblegum', swatchPrimary: '#F472B6', swatchBg: '#1D0E19', description: 'Berry dark & bright pink' },
  { id: 'lime', name: 'Lime', swatchPrimary: '#A3E635', swatchBg: '#10170A', description: 'Moss shadow & zesty lime' },
  { id: 'lagoon', name: 'Lagoon', swatchPrimary: '#2DD4BF', swatchBg: '#081819', description: 'Deep reef & bright teal' },
  { id: 'lemon', name: 'Lemon', swatchPrimary: '#FACC15', swatchBg: '#17170A', description: 'Olive dark & sunny yellow' },
  { id: 'cherry', name: 'Cherry', swatchPrimary: '#FB7185', swatchBg: '#1B0C10', description: 'Burgundy & crisp rose' },
];

export function applyThemeToDocument(appearance: AppearanceMode, colorTheme: ColorThemeId): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', colorTheme);

  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const shouldBeDark = appearance === 'dark' || (appearance === 'system' && prefersDark);
  root.classList.toggle('dark', shouldBeDark);
}
