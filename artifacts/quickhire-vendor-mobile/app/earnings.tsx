import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useListBookings } from '@workspace/api-client-react';
import { useColors } from '@/hooks/useColors';
import { useVendorId } from '@/hooks/useVendorId';
import { PrimaryButton, SectionLabel } from '@/components/ui';

const paidStatuses = new Set(['paid', 'deposit_paid', 'fully_paid', 'fee_paid']);

export default function EarningsScreen() {
  const c = useColors();
  const vendorId = useVendorId();
  const bookings = useListBookings({ vendorId });
  const allBookings = bookings.data ?? [];
  const earnedBookings = allBookings.filter(booking => booking.status === 'confirmed' || booking.status === 'completed');
  const commissionBookings = allBookings.filter(
    booking => booking.status !== 'cancelled' && paidStatuses.has(String(booking.paymentStatus)),
  );
  const earned = earnedBookings.reduce((total, booking) => total + booking.totalAmount, 0);
  const commissionPaid = commissionBookings.reduce((total, booking) => total + booking.bookingFee, 0);
  const formatMoney = (amount: number) => `$${amount.toFixed(2)}`;
  const displayedAmount = (amount: number) => bookings.isLoading || bookings.isError ? '—' : formatMoney(amount);

  return <ScrollView
    style={[styles.screen, { backgroundColor: c.background }]}
    contentContainerStyle={styles.content}
    refreshControl={<RefreshControl refreshing={bookings.isFetching} onRefresh={() => { void bookings.refetch(); }} tintColor={c.primary} />}
  >
    <View style={styles.header}>
      <Pressable testID="earnings-back" accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
        <Feather name="arrow-left" size={22} color={c.foreground} />
      </Pressable>
      <View style={styles.headerCopy}>
        <Text style={[styles.title, { color: c.foreground }]}>Earnings</Text>
        <Text style={[styles.subtitle, { color: c.mutedForeground }]}>Revenue and commission summary</Text>
      </View>
    </View>

    {bookings.isError ? <View style={[styles.errorCard, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.errorText, { color: c.destructive }]}>Could not load earnings. Check your connection and try again.</Text>
      <PrimaryButton title="Try again" icon="refresh-cw" onPress={() => { void bookings.refetch(); }} loading={bookings.isFetching} />
    </View> : <>
      <SectionLabel>Booking revenue</SectionLabel>
      <View style={[styles.summaryCard, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={[styles.iconBox, { backgroundColor: c.accent }]}><Feather name="dollar-sign" size={19} color={c.primary} /></View>
        <Text testID="earnings-revenue" style={[styles.amount, { color: c.foreground }]}>{displayedAmount(earned)}</Text>
        <Text style={[styles.description, { color: c.mutedForeground }]}>Revenue earned</Text>
        <Text style={[styles.note, { color: c.mutedForeground }]}>From confirmed and completed bookings</Text>
      </View>

      <SectionLabel>Commission</SectionLabel>
      <View testID="earnings-commission-card" style={[styles.summaryCard, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={[styles.iconBox, { backgroundColor: c.accent }]}><Feather name="check-circle" size={19} color={c.primary} /></View>
        <Text testID="earnings-commission" style={[styles.amount, { color: c.foreground }]}>{displayedAmount(commissionPaid)}</Text>
        <Text style={[styles.description, { color: c.mutedForeground }]}>Commission paid</Text>
        <Text style={[styles.note, { color: c.mutedForeground }]}>Booking fees with a paid payment status</Text>
      </View>
    </>}
    {bookings.isLoading && <View style={styles.loading}><ActivityIndicator color={c.primary} /><Text style={[styles.loadingText, { color: c.mutedForeground }]}>Loading earnings…</Text></View>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 110, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  backButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1 },
  title: { fontSize: 27, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 14, marginTop: 3 },
  summaryCard: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 8, marginBottom: 12 },
  iconBox: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  amount: { fontSize: 29, fontWeight: '700', letterSpacing: -0.7 },
  description: { fontSize: 14, fontWeight: '600' },
  note: { fontSize: 12, lineHeight: 17 },
  errorCard: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 14 },
  errorText: { fontSize: 14, lineHeight: 20 },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 8 },
  loadingText: { fontSize: 13 },
});
