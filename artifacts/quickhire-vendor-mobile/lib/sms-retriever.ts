import { NativeEventEmitter, NativeModules, Platform, type EmitterSubscription } from 'react-native';

type SmsRetrieverNativeModule = {
  startSmsRetriever: () => Promise<boolean>;
  stopSmsRetriever: () => void;
  getAppHash: () => Promise<string>;
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
};

type SmsCodeEvent = {
  code?: string;
};

const nativeModule = NativeModules.QuickHireSmsRetriever as SmsRetrieverNativeModule | undefined;

export function startSmsCodeCapture(onCode: (code: string) => void): EmitterSubscription | null {
  if (Platform.OS !== 'android' || !nativeModule) return null;

  const emitter = new NativeEventEmitter(nativeModule);
  const subscription = emitter.addListener('smsCodeReceived', (event: SmsCodeEvent) => {
    const code = event.code?.match(/\b\d{6}\b/)?.[0];
    if (code) onCode(code);
  });

  void nativeModule.startSmsRetriever().catch(() => {
    subscription.remove();
  });

  return subscription;
}

export function stopSmsCodeCapture(): void {
  nativeModule?.stopSmsRetriever();
}