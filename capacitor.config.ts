import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.momokorean.app',
  appName: '墨墨韩语',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [
      'player.bilibili.com',
      '*.bilibili.com',
      '*.hdslb.com',
      '*.edgeone.dev',
    ],
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#111418',
    adjustMarginsForEdgeToEdge: 'auto',
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1100,
      launchAutoHide: true,
      backgroundColor: '#16B586',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
    },
  },
};

export default config;
