import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { GhostButton, SectionLabel } from '@/components/ui';

const PRIVACY_SETTINGS_KEY = 'qh_vendor_privacy_settings';

type PrivacySettings = {
  publicProfile: boolean;
  bookingUpdates: boolean;
  productUpdates: boolean;
};

const DEFAULT_SETTINGS: PrivacySettings = {
  publicProfile: true,
  bookingUpdates: true,
  productUpdates: false,
};

export default function PrivacyScreen() {
  const c = useColors();
  const [settings, setSettings] = useState<PrivacySettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    AsyncStorage.getItem(PRIVACY_SETTINGS_KEY).then((stored) => {
      if (!stored) return;
      try {
        setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(stored) });
      } catch {
        // Ignore malformed local settings and keep safe defaults.
      }
    });
  }, []);

  function updateSetting(key: keyof PrivacySettings, value: boolean) {
    const next = { ...settings, [key]: value };
    setSettings(next);
    AsyncStorage.setItem(PRIVACY_SETTINGS_KEY, JSON.stringify(next));
  }

  const rows = [
    { key: 'publicProfile' as const, icon: 'eye' as const, title: 'Public business profile', description: 'Show your business and fleet details to customers.' },
    { key: 'bookingUpdates' as const, icon: 'bell' as const, title: 'Booking updates', description: 'Receive important updates about your bookings.' },
    { key: 'productUpdates' as const, icon: 'message-circle' as const, title: 'Product updates', description: 'Hear about new QuickHire features and improvements.' },
  ];

  return (
    <ScrollView style={[styles.screen, { backgroundColor: c.background }]} contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        <Pressable onPress={() => router.back()} accessibilityLabel="Back to account" style={styles.back}>
          <Feather name="arrow-left" size={20} color={c.foreground} />
        </Pressable>
        <View style={styles.headingCopy}>
          <Text style={[styles.title, { color: c.foreground }]}>Privacy</Text>
          <Text style={[styles.copy, { color: c.mutedForeground }]}>Choose how your account information is used.</Text>
        </View>
      </View>

      <View style={[styles.info, { backgroundColor: c.accent }]}>
        <Feather name="shield" size={20} color={c.accentForeground} />
        <Text style={[styles.infoText, { color: c.accentForeground }]}>Your information is used to operate your vendor account and provide the QuickHire service.</Text>
      </View>

      <SectionLabel>Privacy settings</SectionLabel>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        {rows.map((row, index) => (
          <View key={row.key} style={[styles.row, { borderBottomColor: c.border }, index === rows.length - 1 && styles.last]}>
            <View style={[styles.icon, { backgroundColor: c.accent }]}>
              <Feather name={row.icon} size={17} color={c.accentForeground} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: c.foreground }]}>{row.title}</Text>
              <Text style={[styles.rowDescription, { color: c.mutedForeground }]}>{row.description}</Text>
            </View>
            <Switch
              value={settings[row.key]}
              onValueChange={(value) => updateSetting(row.key, value)}
              trackColor={{ false: c.muted, true: c.primary }}
              thumbColor={c.card}
              accessibilityLabel={row.title}
            />
          </View>
        ))}
      </View>

      <Text style={[styles.footer, { color: c.mutedForeground }]}>You can change these settings at any time. Turning off updates does not affect essential account or booking messages.</Text>
      <GhostButton title="Back to account" icon="arrow-left" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, paddingTop: 30, paddingBottom: 120, gap: 18 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  headingCopy: { flex: 1 },
  title: { fontSize: 27, fontWeight: '700', letterSpacing: -0.6 },
  copy: { fontSize: 14, lineHeight: 20, marginTop: 5 },
  info: { borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  infoText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  card: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  row: { minHeight: 88, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1 },
  last: { borderBottomWidth: 0 },
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowDescription: { fontSize: 12, lineHeight: 17 },
  footer: { fontSize: 12, lineHeight: 18, paddingHorizontal: 2 },
});