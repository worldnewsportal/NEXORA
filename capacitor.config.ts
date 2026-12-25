import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor packaging for the NEXORA Editor shell (Android/iOS WebView wrapper).
 * The web app in `dist/` is bundled offline; no remote server is required.
 * Android APK/AAB builds happen in GitHub Actions (.github/workflows/android.yml).
 */
const config: CapacitorConfig = {
  appId: 'com.nexora.studio',
  appName: 'NEXORA Studio',
  webDir: 'dist',
  backgroundColor: '#040816',
  android: {
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
