import { useEffect, useRef, useState } from 'react';
import { Image, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import CountryPicker, { type CountryCode } from 'react-native-country-picker-modal';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { Field, PrimaryButton } from '@/components/ui';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { useColors } from '@/hooks/useColors';
import { setActiveVendorToken } from '@/lib/vendor-auth';
import { startSmsCodeCapture, stopSmsCodeCapture } from '@/lib/sms-retriever';
import { createVendorPasskey, isPasskeySupported, loginWithVendorPasskey, vendorHasPasskey } from '@/lib/passkeys';
import {
  vendorRequestEmailLoginCode,
  vendorRequestLoginCode,
  vendorVerifyEmailLoginCode,
  vendorVerifyLoginCode,
} from '@workspace/api-client-react';

type LoginMode = 'welcome' | 'phone' | 'code' | 'email' | 'email-code' | 'setup-passkey';
const TOKEN_KEY = 'qh_vendor_token';

type CodeRequestFailure = {
  category: 'rate_limited' | 'http' | 'no_response' | 'invalid_response';
  status?: number;
  retryAfterSeconds: number;
  message: string;
};

function describeCodeRequestFailure(error: unknown): CodeRequestFailure {
  const errorRecord = error && typeof error === 'object'
    ? error as { data?: unknown; name?: unknown; response?: unknown; status?: unknown }
    : {};
  const responseRecord = errorRecord.response && typeof errorRecord.response === 'object'
    ? errorRecord.response as { status?: unknown }
    : undefined;
  const rawStatus = typeof errorRecord.status === 'number'
    ? errorRecord.status
    : responseRecord?.status;
  const status = typeof rawStatus === 'number' ? rawStatus : undefined;
  const errorData = errorRecord.data && typeof errorRecord.data === 'object'
    ? errorRecord.data as { retryAfterSeconds?: unknown }
    : undefined;
  const rawRetryAfter = errorData?.retryAfterSeconds;
  const retryAfterSeconds = typeof rawRetryAfter === 'number' && rawRetryAfter > 0
    ? Math.ceil(rawRetryAfter)
    : status === 429
      ? 60
      : 0;

  if (retryAfterSeconds > 0) {
    const waitLabel = retryAfterSeconds >= 60
      ? `${Math.ceil(retryAfterSeconds / 60)} minute${retryAfterSeconds >= 120 ? 's' : ''}`
      : `${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'}`;
    return {
      category: 'rate_limited',
      status,
      retryAfterSeconds,
      message: `Too many code requests. Please wait ${waitLabel} before trying again.`,
    };
  }

  if (errorRecord.name === 'ResponseParseError') {
    return {
      category: 'invalid_response',
      status,
      retryAfterSeconds: 0,
      message: status
        ? `The sign-in service sent an unreadable response (HTTP ${status}). Please try again.`
        : 'The sign-in service sent an unreadable response. Please try again.',
    };
  }

  if (status !== undefined) {
    return {
      category: 'http',
      status,
      retryAfterSeconds: 0,
      message: `The sign-in service returned HTTP ${status}. Please try again.`,
    };
  }

  return {
    category: 'no_response',
    retryAfterSeconds: 0,
    message: 'The sign-in service did not return a response. Please try again later.',
  };
}

function logCodeRequestFailure(channel: 'phone' | 'email', failure: CodeRequestFailure) {
  console.warn('[QuickHire Vendor] Sign-in code request failed', {
    channel,
    category: failure.category,
    status: failure.status ?? null,
    retryAfterSeconds: failure.retryAfterSeconds,
  });
}

export default function LoginScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<LoginMode>('welcome');
  const [identity, setIdentity] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState<CountryCode>('ZW');
  const [callingCode, setCallingCode] = useState('263');
  const [verificationCode, setVerificationCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [passkeysAvailable, setPasskeysAvailable] = useState(false);
  const [pendingToken, setPendingToken] = useState('');
  const smsSubscription = useRef<{ remove: () => void } | null>(null);

  useEffect(() => {
    try {
      setPasskeysAvailable(isPasskeySupported());
    } catch {
      setPasskeysAvailable(false);
    }
    return () => {
      stopSmsCodeCapture();
      smsSubscription.current?.remove();
    };
  }, []);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setTimeout(() => {
      setCooldownSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldownSeconds]);

  function changeMode(nextMode: LoginMode) {
    if (mode === 'welcome' && nextMode === 'phone') setIdentity('');
    if (mode === 'welcome' && nextMode === 'email') setEmail('');
    stopSmsCodeCapture();
    smsSubscription.current?.remove();
    smsSubscription.current = null;
    setMode(nextMode);
    setError('');
    setNotice('');
  }

  function phoneForApi(): string | null {
    const input = identity.trim();
    if (!input || !callingCode) return null;
    const parsed = parsePhoneNumberFromString(input, { defaultCallingCode: callingCode });
    return parsed?.isPossible() ? parsed.number : null;
  }

  async function finishLogin(
    response: Awaited<ReturnType<typeof vendorVerifyLoginCode>>,
    offerPasskeySetup = false,
  ) {
    setActiveVendorToken(response.token);
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(TOKEN_KEY, response.token);
    } else {
      await SecureStore.setItemAsync(TOKEN_KEY, response.token);
      await AsyncStorage.removeItem(TOKEN_KEY);
    }
    await AsyncStorage.multiSet([
      ['qh_vendor_session', 'active'],
      ['qh_vendor_id', String(response.vendor.id)],
    ]);
    if (offerPasskeySetup && passkeysAvailable) {
      try {
        if (!(await vendorHasPasskey(response.token))) {
          setPendingToken(response.token);
          setMode('setup-passkey');
          return;
        }
      } catch {
        // Keep OTP sign-in available if the optional passkey status check fails.
      }
    }
    router.replace('/(tabs)');
  }

  async function signInWithPasskey() {
    setLoading(true);
    setError('');
    try {
      if (!isPasskeySupported()) {
        setError('Passkeys are available on supported devices. Use your phone number instead.');
        return;
      }
      const response = await loginWithVendorPasskey();
      await finishLogin(response);
    } catch {
      setError('Passkey sign-in is unavailable here. Use your phone number instead.');
    } finally {
      setLoading(false);
    }
  }

  async function savePasskey() {
    setLoading(true);
    setError('');
    try {
      await createVendorPasskey(pendingToken);
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passkey setup failed. You can set it up later.');
    } finally {
      setLoading(false);
    }
  }

  async function requestLoginCode() {
    Keyboard.dismiss();
    if (cooldownSeconds > 0) return;
    const phone = phoneForApi();
    if (!phone) {
      setError('Enter a valid mobile number for the selected country.');
      return;
    }
    setLoading(true);
    setError('');
    smsSubscription.current?.remove();
    smsSubscription.current = startSmsCodeCapture(setVerificationCode);
    try {
      await vendorRequestLoginCode({ phone });
      setVerificationCode('');
      setCooldownSeconds(60);
      setMode('code');
      setNotice(`If ${phone} is registered, a sign-in code has been sent.`);
    } catch (requestError) {
      stopSmsCodeCapture();
      smsSubscription.current?.remove();
      smsSubscription.current = null;
      const failure = describeCodeRequestFailure(requestError);
      logCodeRequestFailure('phone', failure);
      setCooldownSeconds(failure.retryAfterSeconds);
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  async function requestEmailLoginCode() {
    Keyboard.dismiss();
    if (cooldownSeconds > 0) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await vendorRequestEmailLoginCode({ email: normalizedEmail });
      setVerificationCode('');
      setCooldownSeconds(60);
      setMode('email-code');
      setNotice(`If ${normalizedEmail} is registered, a sign-in code has been sent.`);
    } catch (requestError) {
      const failure = describeCodeRequestFailure(requestError);
      logCodeRequestFailure('email', failure);
      setCooldownSeconds(failure.retryAfterSeconds);
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  async function loginWithCode() {
    Keyboard.dismiss();
    const phone = phoneForApi();
    if (!phone || verificationCode.trim().length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setLoading(true);
    setError('');
    stopSmsCodeCapture();
    try {
      const response = await vendorVerifyLoginCode({
        phone,
        code: verificationCode.trim(),
      });
      await finishLogin(response, true);
    } catch {
      setError('That code is invalid or expired.');
    } finally {
      setLoading(false);
    }
  }

  async function loginWithEmailCode() {
    Keyboard.dismiss();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || verificationCode.trim().length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await vendorVerifyEmailLoginCode({
        email: normalizedEmail,
        code: verificationCode.trim(),
      });
      await finishLogin(response);
    } catch {
      setError('That code is invalid or expired.');
    } finally {
      setLoading(false);
    }
  }

  const isEmailMode = mode === 'email' || mode === 'email-code';
  const isCodeMode = mode === 'code' || mode === 'email-code';

  return (
    <KeyboardAwareScrollViewCompat
      style={[styles.screen, { backgroundColor: c.background, marginTop: -66 }]}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.brand}>
        <Text style={[styles.brandTitle, { color: c.foreground }]}>QuickHire Vendor</Text>
      </View>

      {mode === 'welcome' ? (
        <>
          <View style={styles.hero}>
            <Image
              source={require('../assets/images/quickhire-rental-logo.png')}
              accessibilityLabel="QuickHire rental car logo"
              resizeMode="contain"
              style={styles.heroLogo}
            />
            <Text style={[styles.title, { color: c.foreground }]}>Your business, on the move</Text>
            <Text style={[styles.subtitle, { color: c.mutedForeground }]}>
              Manage bookings and keep your fleet ready for its next customer.
            </Text>
          </View>
          <View style={styles.actions}>
            <PrimaryButton
              title="Continue with passkey"
              icon="key"
              onPress={signInWithPasskey}
              loading={loading}
              style={{ ...styles.passkeyButton, backgroundColor: c.foreground }}
            />
            <Pressable
              testID="continue-with-phone"
              accessibilityRole="button"
              onPress={() => changeMode('phone')}
              style={({ pressed }) => [
                styles.phoneButton,
                { backgroundColor: c.muted, opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <Feather name="smartphone" size={18} color={c.foreground} />
              <Text style={[styles.phoneButtonText, { color: c.foreground }]}>Continue with phone</Text>
            </Pressable>
            <Pressable
              testID="continue-with-email"
              accessibilityRole="button"
              accessibilityLabel="Continue with email"
              onPress={() => changeMode('email')}
              style={({ pressed }) => [
                styles.emailButton,
                { backgroundColor: c.muted, opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <Feather name="mail" size={18} color={c.foreground} />
              <Text style={[styles.emailButtonText, { color: c.foreground }]}>Continue with email</Text>
            </Pressable>
            {error ? <Text style={[styles.error, { color: c.destructive }]}>{error}</Text> : null}
          </View>
        </>
      ) : mode === 'setup-passkey' ? (
        <View style={[styles.form, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={[styles.passkeyIcon, { backgroundColor: c.accent }]}>
            <Feather name="key" size={25} color={c.primary} />
          </View>
          <Text style={[styles.formTitle, { color: c.foreground }]}>Set up a passkey</Text>
          <Text style={[styles.formSubtitle, { color: c.mutedForeground }]}>
            Use Face ID, fingerprint, or your device screen lock to sign in next time.
          </Text>
          {error ? <Text style={[styles.error, { color: c.destructive, marginBottom: 14 }]}>{error}</Text> : null}
          <PrimaryButton title="Create a passkey" icon="key" onPress={savePasskey} loading={loading} />
          <Pressable onPress={() => router.replace('/(tabs)')}>
            <Text style={[styles.resend, { color: c.mutedForeground }]}>Not now</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.form, { backgroundColor: c.card, borderColor: c.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => changeMode(isCodeMode ? (isEmailMode ? 'email' : 'phone') : 'welcome')}
            style={styles.back}
          >
            <Feather name="arrow-left" size={18} color={c.foreground} />
            <Text style={[styles.backText, { color: c.foreground }]}>Back</Text>
          </Pressable>
          <Text style={[styles.formTitle, { color: c.foreground }]}>
            {mode === 'phone' ? 'Continue with phone' : mode === 'email' ? 'Continue with email' : 'Enter your code'}
          </Text>
          <Text style={[styles.formSubtitle, { color: c.mutedForeground }]}>
            {mode === 'phone'
              ? 'We’ll send a one-time sign-in code to your mobile number.'
              : mode === 'email'
                ? 'We’ll send a one-time sign-in code to your email address.'
                : isEmailMode
                  ? `Enter the 6-digit code sent to ${email.trim()}.`
                  : `Enter the 6-digit code sent to ${phoneForApi() ?? identity}.`}
          </Text>
          {mode === 'phone' ? (
            <>
              <View style={styles.phoneField}>
                <Text style={[styles.phoneLabel, { color: c.foreground }]}>Mobile number</Text>
                <View style={[styles.phoneInputShell, { backgroundColor: c.card, borderColor: c.border }]}>
                  <CountryPicker
                    countryCode={countryCode}
                    withCallingCode
                    withFilter
                    withAlphaFilter
                    withFlag={false}
                    withFlagButton={false}
                    filterProps={{ placeholder: 'Search country or calling code' }}
                    theme={{
                      primaryColor: c.primary,
                      primaryColorVariant: c.accent,
                      backgroundColor: c.card,
                      onBackgroundTextColor: c.foreground,
                      filterPlaceholderTextColor: c.mutedForeground,
                    }}
                    onOpen={Keyboard.dismiss}
                    onSelect={(country) => {
                      setCountryCode(country.cca2);
                      setCallingCode(country.callingCode[0] ?? '');
                    }}
                    renderFlagButton={({ onOpen }) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Choose country or region, ${countryCode}, calling code ${callingCode ? `+${callingCode}` : 'unavailable'}`}
                        onPress={onOpen}
                        style={styles.countryButton}
                      >
                        <Text style={[styles.countryCodeLabel, { color: c.foreground }]}>{countryCode}</Text>
                        <Text style={[styles.callingCodeLabel, { color: c.foreground }]}>
                          {callingCode ? `+${callingCode}` : '—'}
                        </Text>
                        <Feather name="chevron-down" size={14} color={c.mutedForeground} />
                      </Pressable>
                    )}
                  />
                  <View style={[styles.phoneDivider, { backgroundColor: c.border }]} />
                  <TextInput
                    value={identity}
                    onChangeText={setIdentity}
                    autoCapitalize="none"
                    autoComplete="off"
                    keyboardType="phone-pad"
                    placeholder="Local mobile number"
                    placeholderTextColor={c.mutedForeground}
                    style={[styles.phoneInput, { color: c.foreground }]}
                    accessibilityLabel="Mobile number"
                  />
                </View>
              </View>
              {error ? <Text style={[styles.error, { color: c.destructive, marginTop: -10, marginBottom: 12 }]}>{error}</Text> : null}
              <PrimaryButton
                title={cooldownSeconds > 0 ? `Wait ${cooldownSeconds}s` : 'Send code'}
                icon="message-circle"
                onPress={requestLoginCode}
                loading={loading}
                disabled={cooldownSeconds > 0}
              />
            </>
          ) : mode === 'email' ? (
            <>
              <Field
                label="Email address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                maxLength={254}
                placeholder="name@example.com"
                accessibilityLabel="Email address"
                testID="vendor-email-login-email"
                returnKeyType="done"
                onSubmitEditing={() => { void requestEmailLoginCode(); }}
              />
              {error ? <Text style={[styles.error, { color: c.destructive, marginTop: -10, marginBottom: 12 }]}>{error}</Text> : null}
              <PrimaryButton
                title={cooldownSeconds > 0 ? `Wait ${cooldownSeconds}s` : 'Send code'}
                icon="mail"
                onPress={requestEmailLoginCode}
                loading={loading}
                disabled={cooldownSeconds > 0}
              />
            </>
          ) : (
            <>
              {notice ? <Text style={[styles.notice, { color: c.mutedForeground }]}>{notice}</Text> : null}
              <Field
                label="6-digit code"
                value={verificationCode}
                onChangeText={setVerificationCode}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                maxLength={6}
                placeholder="000000"
                error={error}
                accessibilityLabel="6-digit sign-in code"
                testID={isEmailMode ? 'vendor-email-login-code' : 'vendor-phone-login-code'}
              />
              <PrimaryButton
                title="Verify & sign in"
                icon="check"
                onPress={isEmailMode ? loginWithEmailCode : loginWithCode}
                loading={loading}
              />
              <Pressable
                testID={isEmailMode ? 'resend-email-login-code' : 'resend-login-code'}
                accessibilityRole="button"
                accessibilityState={{ disabled: cooldownSeconds > 0 || loading }}
                disabled={cooldownSeconds > 0 || loading}
                onPress={() => { void (isEmailMode ? requestEmailLoginCode() : requestLoginCode()); }}
              >
                <Text style={[styles.resend, { color: c.primary, opacity: cooldownSeconds > 0 || loading ? 0.55 : 1 }]}>
                  {cooldownSeconds > 0 ? `Send a new code in ${cooldownSeconds}s` : 'Send a new code'}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      )}
      <Text style={[styles.support, { color: c.mutedForeground }]}>Need an account? Contact QuickHire support.</Text>
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20, justifyContent: 'space-between' },
  brand: { alignItems: 'center' },
  brandTitle: { width: '100%', fontSize: 50, fontWeight: '700', letterSpacing: -0.4, textAlign: 'center' },
  hero: { alignItems: 'center', paddingHorizontal: 8, paddingTop: 28 },
  heroLogo: { width: 190, height: 190, marginBottom: 32 },
  title: { fontSize: 27, lineHeight: 33, fontWeight: '700', letterSpacing: -0.8, textAlign: 'center' },
  subtitle: { fontSize: 15, lineHeight: 23, textAlign: 'center', marginTop: 10, maxWidth: 310 },
  actions: { gap: 12, paddingBottom: 12 },
  passkeyButton: { minHeight: 58, borderRadius: 15 },
  phoneButton: { minHeight: 58, borderRadius: 15, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 },
  phoneButtonText: { fontSize: 16, fontWeight: '600' },
  emailButton: { minHeight: 58, borderRadius: 15, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 },
  emailButtonText: { fontSize: 16, fontWeight: '600' },
  form: { borderWidth: 1, borderRadius: 22, padding: 20, marginTop: 34 },
  passkeyIcon: { width: 54, height: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingVertical: 5, marginBottom: 22 },
  backText: { fontSize: 14, fontWeight: '600' },
  formTitle: { fontSize: 25, fontWeight: '700', letterSpacing: -0.5 },
  formSubtitle: { fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 22 },
  phoneField: { gap: 7, marginBottom: 16 },
  phoneLabel: { fontSize: 13, fontWeight: '600' },
  phoneInputShell: { minHeight: 50, borderWidth: 1, borderRadius: 13, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 },
  countryButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  countryCodeLabel: { fontSize: 12, fontWeight: '700' },
  callingCodeLabel: { fontSize: 14, fontWeight: '600' },
  phoneDivider: { width: 1, height: 24, marginHorizontal: 10 },
  phoneInput: { flex: 1, minHeight: 48, paddingHorizontal: 2, fontSize: 16 },
  notice: { fontSize: 13, lineHeight: 19, marginTop: -8, marginBottom: 14 },
  error: { textAlign: 'center', fontSize: 13, lineHeight: 19, paddingHorizontal: 12, marginTop: 2 },
  resend: { textAlign: 'center', marginTop: 18, fontSize: 14, fontWeight: '600' },
  support: { textAlign: 'center', fontSize: 12, marginTop: 18 },
});
