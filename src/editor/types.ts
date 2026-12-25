import type { QualityTier } from '@/engine';
import type { Lang } from './i18n';

export type Tab = 'hierarchy' | 'inspector' | 'assets' | 'scripts' | 'console';

export interface EditorSettings {
  lang: Lang;
  quality: QualityTier | null;
  leftHanded: boolean;
  showProfiler: boolean;
  onboardingDone: boolean;
}

export const DEFAULT_SETTINGS: EditorSettings = {
  lang: 'en',
  quality: null,
  leftHanded: false,
  showProfiler: false,
  onboardingDone: false,
};

export type Translator = (key: string, vars?: Record<string, string | number>) => string;

export const QUALITY_CHOICES: QualityTier[] = ['low', 'balanced', 'high', 'experimental'];
