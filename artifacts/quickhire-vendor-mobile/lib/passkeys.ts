import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import type { PasskeyCreateRequest, PasskeyGetRequest } from 'react-native-passkey';
import type { VendorAuthResponse } from '@workspace/api-client-react';

type PasskeyApi = typeof import('react-native-passkey').Passkey;

const apiDomain = process.env.EXPO_PUBLIC_DOMAIN || 'quickhire.melios.co.zw';
const apiBase = `https://${apiDomain.replace(/^https?:\/\//, '')}/api/vendor/auth/passkey`;

function getPasskeyApi(): PasskeyApi | undefined {
  if (
    Platform.OS === 'web' ||
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ) {
    return undefined;
  }

  try {
    return require('react-native-passkey').Passkey as PasskeyApi;
  } catch {
    return undefined;
  }
}

function requirePasskeyApi(): PasskeyApi {
  const passkey = getPasskeyApi();
  if (!passkey) throw new Error('Passkey authentication is unavailable in this runtime.');
  return passkey;
}

async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  const response = await fetch(`${apiBase}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Passkey request failed.');
  return data as T;
}

export function isPasskeySupported() {
  return getPasskeyApi()?.isSupported() ?? false;
}

export async function createVendorPasskey(token: string) {
  const passkey = requirePasskeyApi();
  const { attemptId, options } = await post<{ attemptId: string; options: PasskeyCreateRequest }>(
    'register-options',
    {},
    token,
  );
  const response = await passkey.create(options);
  await post('register-verify', { attemptId, response }, token);
}

export async function loginWithVendorPasskey() {
  const passkey = requirePasskeyApi();
  const { attemptId, options } = await post<{ attemptId: string; options: PasskeyGetRequest }>(
    'login-options',
    {},
  );
  const response = await passkey.get(options);
  return post<VendorAuthResponse>('login-verify', { attemptId, response });
}

export async function vendorHasPasskey(token: string) {
  const response = await fetch(`${apiBase}/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error('Could not check passkey status.');
  const data = await response.json();
  return Boolean(data.hasPasskey);
}
