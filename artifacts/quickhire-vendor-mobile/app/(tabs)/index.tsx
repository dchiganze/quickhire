import { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useGetVendor, useListBookings, useListVehicles } from '@workspace/api-client-react';
import { useColors } from '@/hooks/useColors';
import { useVendorId } from '@/hooks/useVendorId';
import { AppHeader, NotificationButton, PrimaryButton, SectionLabel, StatusPill, styles as ui } from '@/components/ui';

function getTimeGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard() {
  const [greeting, setGreeting] = useState(() => getTimeGreeting());
  useEffect(() => {
    const updateGreeting = () => {
      const nextGreeting = getTimeGreeting();
      setGreeting(current => current === nextGreeting ? current : nextGreeting);
    };
    const interval = setInterval(updateGreeting, 60_000);
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') updateGreeting();
    });
    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
    };
  }, []);
  const c = useColors(); const vendorId = useVendorId(); const vendor = useGetVendor(vendorId); const vehicles = useListVehicles({ vendorId }); const bookings = useListBookings({ vendorId });
  const list = vehicles.data ?? []; const allBookings = bookings.data ?? []; const upcoming = allBookings.filter(b => b.status !== 'cancelled' && b.status !== 'completed').slice(0, 3);
  const stats = useMemo(() => ({ total: list.length, available: list.filter(v => v.status === 'available').length, booked: list.filter(v => v.status === 'booked').length }), [list]);
  const revenue = useMemo(() => {
    if (bookings.isLoading || bookings.isError) return null;
    const earningBookings = allBookings.filter(b => b.status === 'confirmed' || b.status === 'completed');
    const paidStatuses = new Set(['paid', 'deposit_paid', 'fully_paid', 'fee_paid']);
    const commissionBookings = allBookings.filter(
      b => b.status !== 'cancelled' && paidStatuses.has(String(b.paymentStatus)),
    );
    return {
      earned: earningBookings.reduce((total, booking) => total + booking.totalAmount, 0),
      commissionPaid: commissionBookings.reduce((total, booking) => total + booking.bookingFee, 0),
    };
  }, [allBookings, bookings.isError, bookings.isLoading]);
  const formatMoney = (amount: number) => `$${amount.toFixed(2)}`;
  const fleetTiles = [
    { filter: 'all' as const, icon: 'truck' as const, label: 'Vehicles', value: stats.total },
    { filter: 'available' as const, icon: 'check-circle' as const, label: 'Available', value: stats.available },
    { filter: 'booked' as const, icon: 'calendar' as const, label: 'Booked', value: stats.booked },
  ];
  return <ScrollView style={[styles.screen, { backgroundColor: c.background }]} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={vehicles.isFetching || bookings.isFetching} onRefresh={() => { vehicles.refetch(); bookings.refetch(); }} tintColor={c.primary} />}>
     <AppHeader title={`${greeting}, ${vendor.data?.contactName?.split(' ')[0] || 'there'}`} subtitle={vendor.data?.businessName || 'Your fleet at a glance'} action={<NotificationButton />} />
     <View style={styles.statGrid}>
        {fleetTiles.map(tile => <Pressable key={tile.filter} testID={`dashboard-tile-${tile.filter}`} accessibilityRole="button" accessibilityLabel={`View ${tile.label.toLowerCase()} vehicles`} onPress={() => router.push({ pathname: '/(tabs)/vehicles', params: { filter: tile.filter } })} style={({ pressed }) => [styles.statCard, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.72 : 1 }]}><Feather name={tile.icon} size={18} color={c.primary} /><Text style={[styles.statValue, { color: c.foreground }]}>{tile.value}</Text><Text style={[styles.statLabel, { color: c.mutedForeground }]}>{tile.label}</Text></Pressable>)}
        <Pressable testID="dashboard-tile-revenue" accessibilityRole="button" accessibilityLabel={`Revenue earned, ${revenue ? formatMoney(revenue.earned) : 'not available'}. View earnings details`} onPress={() => router.push('/earnings')} style={({ pressed }) => [styles.statCard, styles.revenueCard, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.72 : 1 }]}>
         <Feather name="dollar-sign" size={18} color={c.primary} />
         <View style={styles.revenueDetails}>
           <Text style={[styles.revenueAmount, { color: c.foreground }]}>{revenue ? formatMoney(revenue.earned) : '—'}</Text>
           <Text style={[styles.statLabel, { color: c.mutedForeground }]}>Revenue earned</Text>
         </View>
        </Pressable>
     </View>
    <View style={styles.sectionHead}><SectionLabel>Upcoming bookings</SectionLabel><Pressable onPress={() => router.push('/(tabs)/bookings')}><Text style={[styles.link, { color: c.primary }]}>See all</Text></Pressable></View>
    {upcoming.length === 0 ? <View style={[styles.emptyBooking, { backgroundColor: c.card, borderColor: c.border }]}><Feather name="calendar" size={24} color={c.mutedForeground} /><Text style={[styles.emptyTitle, { color: c.foreground }]}>No upcoming bookings</Text><Text style={[styles.emptyCopy, { color: c.mutedForeground }]}>New reservations will appear here.</Text></View> : upcoming.map(booking => <Pressable key={booking.id} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: String(booking.id) } })} style={({ pressed }) => [styles.bookingCard, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.75 : 1 }]}><View style={styles.bookingTop}><View><Text style={[styles.vehicleName, { color: c.foreground }]}>{booking.vehicleName || 'Vehicle booking'}</Text><Text style={[styles.customer, { color: c.mutedForeground }]}>{booking.userName || 'Customer'} · {booking.rentalDays} days</Text></View><StatusPill status={booking.status} /></View><View style={styles.bookingMeta}><Text style={[styles.meta, { color: c.mutedForeground }]}><Feather name="calendar" size={13} color={c.mutedForeground} /> {new Date(booking.pickupDate).toLocaleDateString()} – {new Date(booking.returnDate).toLocaleDateString()}</Text><Text style={[styles.meta, { color: c.mutedForeground }]}><Feather name="map-pin" size={13} color={c.mutedForeground} /> {booking.pickupLocation}</Text></View></Pressable>)}
    <View style={styles.actions}><PrimaryButton title="Add vehicle" icon="plus" onPress={() => router.push('/add-vehicle')} /><Pressable onPress={() => router.push('/(tabs)/vehicles')} style={[styles.secondaryAction, { backgroundColor: c.accent }]}><Feather name="sliders" size={17} color={c.accentForeground} /><Text style={[styles.secondaryText, { color: c.accentForeground }]}>Manage availability</Text></Pressable></View>
  </ScrollView>;
}
  const styles = StyleSheet.create({ screen: { flex: 1 }, content: { paddingTop: 8, paddingHorizontal: 20, paddingBottom: 110 }, statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 }, statCard: { width: '48%', minHeight: 112, borderWidth: 1, borderRadius: 18, padding: 15, justifyContent: 'space-between' }, revenueCard: { minHeight: 132 }, revenueDetails: { gap: 1 }, revenueAmount: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6 }, revenueCommission: { fontSize: 11, fontWeight: '600' }, statValue: { fontSize: 30, fontWeight: '700', letterSpacing: -1 }, statLabel: { fontSize: 13, fontWeight: '600' }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, link: { fontSize: 13, fontWeight: '700', marginBottom: 10 }, bookingCard: { borderWidth: 1, borderRadius: 18, padding: 16, marginBottom: 10 }, bookingTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, vehicleName: { fontSize: 16, fontWeight: '700' }, customer: { fontSize: 13, marginTop: 4 }, bookingMeta: { borderTopWidth: 1, borderTopColor: 'transparent', marginTop: 15, gap: 8 }, meta: { fontSize: 12 }, emptyBooking: { borderWidth: 1, borderRadius: 18, padding: 24, alignItems: 'center', gap: 8, marginBottom: 18 }, emptyTitle: { fontWeight: '700', fontSize: 16 }, emptyCopy: { fontSize: 13 }, actions: { gap: 10, marginTop: 16 }, secondaryAction: { minHeight: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, secondaryText: { fontSize: 15, fontWeight: '700' } });
