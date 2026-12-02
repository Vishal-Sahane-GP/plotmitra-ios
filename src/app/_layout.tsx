import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { fontAssets } from '@/lib/fonts';
import { MapProvider } from '@/map/MapContext';
import { AppSplash } from '@/features/splash/AppSplash';

SplashScreen.preventAutoHideAsync();

function RootStack() {
  const { ready } = useAuth();
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  const [splashDone, setSplashDone] = useState(false);
  // Native splash (logo card only) → animated splash (same card, same place) → app
  const hideNative = useCallback(() => { SplashScreen.hideAsync().catch(() => {}); }, []);
  const finish = useCallback(() => setSplashDone(true), []);

  // The animated splash needs the Manrope font; until then the native splash stays up.
  // If the font fails, carry on with the system font rather than stay on the splash forever.
  if (!fontsLoaded && !fontError) return null;
  return (
    <View style={{ flex: 1, backgroundColor: '#eef5fd' }}>
      {ready && (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#fff' } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
          <Stack.Screen name="map" options={{ animation: 'fade' }} />
          <Stack.Screen
            name="login"
            options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }}
          />
          {/* Account page → Delete account: same see-through card as the login */}
          <Stack.Screen
            name="delete-account"
            options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }}
          />
          {/* Terms & Conditions / Privacy Policy (from login checkboxes and the Account page) */}
          <Stack.Screen name="legal" options={{ animation: 'slide_from_right' }} />
        </Stack>
      )}
      {!splashDone && <AppSplash ready={ready} onShown={hideNative} onDone={finish} />}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <MapProvider>
          <StatusBar style="dark" />
          <RootStack />
        </MapProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
