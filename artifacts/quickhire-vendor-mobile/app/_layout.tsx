import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { setBaseUrl } from '@workspace/api-client-react';
import { setAuthTokenGetter } from '@workspace/api-client-react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { getActiveVendorToken } from '@/lib/vendor-auth';

const DEFAULT_API_DOMAIN = 'quick-hire-2.replit.app';
const configuredApiDomain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
const apiDomain = configuredApiDomain
  ?.replace(/^https?:\/\//i, '')
  .split('/')[0]
  .trim();
const apiHost = apiDomain && !['undefined', 'null'].includes(apiDomain.toLowerCase())
  ? apiDomain
  : DEFAULT_API_DOMAIN;

setBaseUrl(`https://${apiHost}`);
setAuthTokenGetter(() => getActiveVendorToken());
SplashScreen.preventAutoHideAsync();
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});
const APP_CONTENT_TOP_OFFSET = 66;

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const bookingId = response.notification.request.content.data?.bookingId;
      if (bookingId) {
        router.push({ pathname: '/booking/[id]', params: { id: String(bookingId) } });
      }
    });
    return () => responseSubscription.remove();
  }, []);
  useEffect(() => { if (fontsLoaded || fontError) SplashScreen.hideAsync(); }, [fontsLoaded, fontError]);
  if (!fontsLoaded && !fontError) return null;
  return <SafeAreaProvider><ErrorBoundary><QueryClientProvider client={queryClient}><GestureHandlerRootView style={{ flex: 1, paddingTop: APP_CONTENT_TOP_OFFSET }}><KeyboardProvider><Stack screenOptions={{ headerShown: false }}><Stack.Screen name="index" /><Stack.Screen name="login" options={{ presentation: 'modal' }} /><Stack.Screen name="(tabs)" /><Stack.Screen name="profile" /><Stack.Screen name="help" /><Stack.Screen name="privacy" /><Stack.Screen name="add-vehicle" options={{ presentation: 'modal' }} /><Stack.Screen name="vehicle/[id]" options={{ presentation: 'modal' }} /><Stack.Screen name="booking/[id]" options={{ presentation: 'modal' }} /></Stack></KeyboardProvider></GestureHandlerRootView></QueryClientProvider></ErrorBoundary></SafeAreaProvider>;
}
