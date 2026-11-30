/**
 * ProfileScreen — dark "profile & device" page (design final, phase 2).
 *
 * Shows the paired fireplace (serial / firmware / connection), the real device
 * actions (Bluetooth setup + factory reset), and app info. No fake account data.
 */
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useConnection,
  useConnectionState,
  useManifest,
  useMarkReconnecting,
  usePublishWithAck,
} from '../contexts/DeviceContext';
import { useDeviceSession } from '../contexts/DeviceSessionContext';
import { buildFactoryResetCmd } from '../types/commands';
import ProvisioningScreen from './ProvisioningScreen';

const BG = '#0b0806';
const CARD = '#161210';
const ACCENT = '#f97316';

function Row({ icon, label, value }: { icon: string; label: string; value?: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowIcon}>{icon}</Text>
      <Text style={styles.rowLabel}>{label}</Text>
      {value != null && <Text style={styles.rowValue}>{value}</Text>}
    </View>
  );
}

export default function ProfileScreen() {
  const manifest = useManifest();
  const online = useConnection();
  const connectionState = useConnectionState();
  const publishWithAck = usePublishWithAck();
  const markReconnecting = useMarkReconnecting();
  const { device } = useDeviceSession();
  const [setupOpen, setSetupOpen] = useState(false);
  const [resetInProgress, setResetInProgress] = useState(false);

  const confirmFactoryReset = () => {
    if (!online) {
      Alert.alert(
        'Fireplace offline',
        'Factory reset can only be sent while the fireplace is connected. Turn it on, wait for the app to reconnect, then try again.',
      );
      return;
    }
    Alert.alert(
      'Reset Wi-Fi setup?',
      'The fireplace will forget its saved Wi-Fi, reboot into Bluetooth setup, and stay disconnected until you re-pair it. Only do this when moving it to a new network.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            setResetInProgress(true);
            markReconnecting();
            try {
              await publishWithAck(buildFactoryResetCmd(), 6000);
              markReconnecting();
              setTimeout(() => setSetupOpen(true), 2500);
            } catch (error) {
              setResetInProgress(false);
              Alert.alert('Reset not confirmed', error instanceof Error ? error.message : 'The fireplace did not confirm the reset.');
            }
          },
        },
      ],
    );
  };

  const connLabel = connectionState === 'connected' ? 'Connected' : connectionState === 'reconnecting' ? 'Reconnecting…' : 'Offline';

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Profile</Text>

        <View style={styles.avatarWrap}>
          <View style={styles.avatar}><Text style={{ fontSize: 28 }}>🔥</Text></View>
          <Text style={styles.name}>Glow Fire</Text>
          <Text style={styles.sub}>{device ? `${connLabel} · ${device.serialNumber}` : 'No fireplace paired'}</Text>
        </View>

        <Text style={styles.secLabel}>Device</Text>
        <View style={styles.card}>
          <Row icon="🔥" label="Fireplace" value={manifest?.serialNumber ?? device?.serialNumber ?? '—'} />
          <View style={styles.divider} />
          <Row icon="📶" label="Connection" value={connLabel} />
          <View style={styles.divider} />
          <Row icon="🔄" label="Firmware" value={manifest?.firmwareVersion ?? '—'} />
          <View style={styles.divider} />
          <Row icon="🧩" label="Model" value={manifest?.skuHint ?? '—'} />
          {device?.host != null && (<><View style={styles.divider} /><Row icon="🌐" label="Address" value={device.ip ?? device.host} /></>)}
        </View>

        <Text style={styles.secLabel}>Setup</Text>
        <View style={styles.card}>
          <Pressable style={styles.action} onPress={() => setSetupOpen(true)}>
            <Text style={styles.rowIcon}>➕</Text>
            <Text style={styles.actionLabel}>Set up a device (Bluetooth)</Text>
            <Text style={styles.chev}>›</Text>
          </Pressable>
          {resetInProgress && (
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>Reset sent</Text>
              <Text style={styles.noticeText}>The fireplace is rebooting into Bluetooth setup.</Text>
            </View>
          )}
          <View style={styles.divider} />
          <Pressable style={styles.action} onPress={confirmFactoryReset}>
            <Text style={styles.rowIcon}>♻️</Text>
            <Text style={[styles.actionLabel, { color: '#f87171' }]}>Factory reset Wi-Fi setup</Text>
            <Text style={styles.chev}>›</Text>
          </Pressable>
        </View>
        <Text style={styles.hint}>Bluetooth setup is for a brand-new fireplace or a new Wi-Fi network. Factory reset disconnects it until you re-pair.</Text>

        <Text style={styles.secLabel}>App</Text>
        <View style={styles.card}>
          <Row icon="°" label="Temperature unit" value="Celsius" />
          <View style={styles.divider} />
          <Row icon="📱" label="App version" value="1.0.0" />
        </View>
      </ScrollView>

      <Modal visible={setupOpen} animationType="slide" onRequestClose={() => { setSetupOpen(false); setResetInProgress(false); }}>
        <SafeAreaView style={{ flex: 1 }}>
          <ProvisioningScreen
            onClose={() => { setSetupOpen(false); setResetInProgress(false); }}
            initialLog={resetInProgress ? ['Factory reset sent.', 'Waiting for fireplace to reboot into Bluetooth setup.'] : []}
            autoScanDelayMs={resetInProgress ? 2500 : undefined}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  container: { padding: 20, paddingBottom: 40, gap: 10 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 4 },
  avatarWrap: { alignItems: 'center', gap: 4, marginBottom: 10 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#3a2213', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: ACCENT },
  name: { color: '#fff', fontSize: 18, fontWeight: '800' },
  sub: { color: '#8a7f78', fontSize: 13 },

  secLabel: { color: '#6b6058', fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: 10, marginLeft: 2 },
  card: { backgroundColor: CARD, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 14 },
  rowIcon: { fontSize: 15, width: 20, textAlign: 'center' },
  rowLabel: { color: '#e7d9cf', fontSize: 15, flex: 1 },
  rowValue: { color: '#8a7f78', fontSize: 14 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.05)', marginLeft: 46 },

  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15, paddingHorizontal: 14 },
  actionLabel: { color: '#fff', fontSize: 15, flex: 1, fontWeight: '600' },
  chev: { color: 'rgba(255,255,255,0.25)', fontSize: 18 },

  notice: { backgroundColor: '#2a1c0a', margin: 10, borderRadius: 10, padding: 12, gap: 2 },
  noticeTitle: { color: ACCENT, fontWeight: '700' },
  noticeText: { color: '#c9bcb3', fontSize: 13 },

  hint: { color: '#6b6058', fontSize: 12, lineHeight: 17, marginTop: 6, marginHorizontal: 2 },
});
