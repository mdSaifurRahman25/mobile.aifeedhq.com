import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import React, { useEffect } from 'react';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { AuthProvider } from './src/auth/AuthContext';
import { AppNavigator } from './src/navigation/AppNavigator';
import { ThemeProvider, useTheme } from './src/theme/tokens';

function AppWithStatus() {
  const { palette } = useTheme();

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!cancelled && check.isAvailable) {
          const fetched = await Updates.fetchUpdateAsync();
          if (!cancelled && fetched.isNew) {
            await Updates.reloadAsync();
          }
        }
      } catch {
        // Silent background OTA check; manual update button remains available in Account
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
      <AppNavigator />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider>
        <AuthProvider>
          <AppWithStatus />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
