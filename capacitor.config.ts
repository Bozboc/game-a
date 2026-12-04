import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bozboc.mallmogul',
  appName: 'Mall Mogul',
  webDir: 'dist',
  backgroundColor: '#F7F9FD',
  android: {
    // the game is a single canvas: no zoom, no text-selection menus
    allowMixedContent: false,
  },
};

export default config;
