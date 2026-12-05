import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { GhostButton, SectionLabel } from '@/components/ui';

const SUPPORT_PHONE = '+263788199908';
const SUPPORT_EMAIL = 'support@melios.co.zw';

export default function HelpScreen() {
  const c = useColors();

  return (
    <ScrollView style={[styles.screen, { backgroundColor: c.background }]} contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        <Pressable onPress={() => router.back()} accessibilityLabel="Back to account" style={styles.back}>
          <Feather name="arrow-left" size={20} color={c.foreground} />
        </Pressable>
        <View style={styles.headingCopy}>
          <Text style={[styles.title, { color: c.foreground }]}>Help & support</Text>
          <Text style={[styles.copy, { color: c.mutedForeground }]}>We’re here to help with your QuickHire vendor account.</Text>
        </View>
      </View>

      <SectionLabel>Contact us</SectionLabel>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Pressable onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)} style={({ pressed }) => [styles.contactRow, { borderBottomColor: c.border, opacity: pressed ? 0.65 : 1 }]}>
          <View style={[styles.icon, { backgroundColor: c.successSoft }]}>
            <Feather name="phone" size={17} color={c.success} />
          </View>
          <View style={styles.contactCopy}>
            <Text style={[styles.label, { color: c.mutedForeground }]}>Phone</Text>
            <Text style={[styles.value, { color: c.foreground }]}>{SUPPORT_PHONE}</Text>
          </View>
          <Feather name="external-link" size={16} color={c.mutedForeground} />
        </Pressable>
        <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} style={({ pressed }) => [styles.contactRow, styles.last, { opacity: pressed ? 0.65 : 1 }]}>
          <View style={[styles.icon, { backgroundColor: c.accent }]}>
            <Feather name="mail" size={17} color={c.accentForeground} />
          </View>
          <View style={styles.contactCopy}>
            <Text style={[styles.label, { color: c.mutedForeground }]}>Email</Text>
            <Text style={[styles.value, { color: c.foreground }]}>{SUPPORT_EMAIL}</Text>
          </View>
          <Feather name="external-link" size={16} color={c.mutedForeground} />
        </Pressable>
      </View>

      <View style={[styles.note, { backgroundColor: c.successSoft }]}>
        <Feather name="clock" size={18} color={c.success} />
        <Text style={[styles.noteText, { color: c.success }]}>Support is available to help with bookings, vehicles, account access, and profile updates.</Text>
      </View>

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
  card: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  contactRow: { minHeight: 78, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1 },
  last: { borderBottomWidth: 0 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  contactCopy: { flex: 1, gap: 4 },
  label: { fontSize: 11, fontWeight: '700' },
  value: { fontSize: 15, fontWeight: '600' },
  note: { borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: '600' },
});