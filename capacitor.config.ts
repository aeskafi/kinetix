import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kinetix.mediamanager',
  appName: 'Kinetix',
  webDir: 'dist',
  backgroundColor: '#090c12',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#090c12',
      overlaysWebView: false,
    },
    SplashScreen: {
      backgroundColor: '#090c12',
      launchAutoHide: true,
      launchShowDuration: 800,
      showSpinner: false,
    },
  },
};

export default config;
