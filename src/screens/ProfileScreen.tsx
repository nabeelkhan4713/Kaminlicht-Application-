/**
 * ProfileScreen — "profile & device" page. Fully themed (dark / warm-light).
 *
 * Shows the paired fireplace (serial / firmware / connection), the real device
 * actions (Bluetooth setup + factory reset), and app settings: theme, language,
 * units. No fake account data.
 */
import { useMemo, useState } from 'react';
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
import { useT, setLanguage, LANGUAGES } from '../i18n';
import { useTheme, useThemeMode, setThemeMode, type Palette, type ThemeMode } from '../theme';

export default function ProfileScreen() {
  const { t, lang } = useT();
  const c = useTheme();
  const themeMode = useThemeMode();
  const styles = useMemo(() => makeStyles(c), [c]);
  const manifest = useManifest();
  const online = useConnection();
  const connectionState = useConnectionState();
  const publishWithAck = usePublishWithAck();
  const markReconnecting = useMarkReconnecting();
  const { device } = useDeviceSession();
  const [setupOpen, setSetupOpen] = useState(false);
  const [resetInProgress, setResetInProgress] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  const Row = ({ icon, label, value }: { icon: string; label: string; value?: string }) => (
    <View style={styles.row}>
      <Text style={styles.rowIcon}>{icon}</Text>
      <Text style={styles.rowLabel}>{label}</Text>
      {value != null && <Text style={styles.rowValue}>{value}</Text>}
    </View>
  );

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

  const connLabel =
    connectionState === 'connected' ? t('conn.connected')
    : connectionState === 'reconnecting' ? t('conn.reconnecting')
    : t('conn.offline');
  const langLabel = LANGUAGES.find((l) => l.code === lang)?.label ?? 'English';
  const THEME_OPTS: { mode: ThemeMode; label: string }[] = [
    { mode: 'system', label: t('theme.system') },
    { mode: 'light', label: t('theme.light') },
    { mode: 'dark', label: t('theme.dark') },
  ];
  const themeLabel = THEME_OPTS.find((o) => o.mode === themeMode)?.label ?? t('theme.system');

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{t('profile.title')}</Text>

        <View style={styles.avatarWrap}>
          <View style={styles.avatar}><Text style={{ fontSize: 28 }}>🔥</Text></View>
          <Text style={styles.name}>Glow Fire</Text>
          <Text style={styles.sub}>{device ? `${connLabel} · ${device.serialNumber}` : t('profile.noPaired')}</Text>
        </View>

        <Text style={styles.secLabel}>{t('profile.device')}</Text>
        <View style={styles.card}>
          <Row icon="🔥" label={t('profile.fireplace')} value={manifest?.serialNumber ?? device?.serialNumber ?? '—'} />
          <View style={styles.divider} />
          <Row icon="📶" label={t('profile.connection')} value={connLabel} />
          <View style={styles.divider} />
          <Row icon="🔄" label={t('profile.firmware')} value={manifest?.firmwareVersion ?? '—'} />
          <View style={styles.divider} />
          <Row icon="🧩" label={t('profile.model')} value={manifest?.skuHint ?? '—'} />
          {device?.host != null && (<><View style={styles.divider} /><Row icon="🌐" label={t('profile.address')} value={device.ip ?? device.host} /></>)}
        </View>

        <Text style={styles.secLabel}>{t('profile.setup')}</Text>
        <View style={styles.card}>
          <Pressable style={styles.action} onPress={() => setSetupOpen(true)}>
            <Text style={styles.rowIcon}>➕</Text>
            <Text style={styles.actionLabel}>{t('profile.setupBt')}</Text>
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
            <Text style={[styles.actionLabel, { color: c.danger }]}>{t('profile.factoryReset')}</Text>
            <Text style={styles.chev}>›</Text>
          </Pressable>
        </View>
        <Text style={styles.hint}>{t('profile.setupHint')}</Text>

        <Text style={styles.secLabel}>{t('profile.app')}</Text>
        <View style={styles.card}>
          <Pressable style={styles.action} onPress={() => setThemeOpen(true)}>
            <Text style={styles.rowIcon}>🎨</Text>
            <Text style={styles.actionLabel}>{t('profile.theme')}</Text>
            <Text style={styles.rowValue}>{themeLabel}</Text>
            <Text style={styles.chev}>›</Text>
          </Pressable>
          <View style={styles.divider} />
          <Pressable style={styles.action} onPress={() => setLangOpen(true)}>
            <Text style={styles.rowIcon}>🌐</Text>
            <Text style={styles.actionLabel}>{t('profile.language')}</Text>
            <Text style={styles.rowValue}>{langLabel}</Text>
            <Text style={styles.chev}>›</Text>
          </Pressable>
          <View style={styles.divider} />
          <Row icon="°" label={t('profile.tempUnit')} value={t('profile.celsius')} />
          <View style={styles.divider} />
          <Row icon="📱" label={t('profile.appVersion')} value="1.0.0" />
        </View>
      </ScrollView>

      {/* Theme picker */}
      <Modal visible={themeOpen} animationType="fade" transparent onRequestClose={() => setThemeOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setThemeOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('profile.theme')}</Text>
            {THEME_OPTS.map((o) => (
              <Pressable key={o.mode} style={styles.sheetRow} onPress={() => { void setThemeMode(o.mode); setThemeOpen(false); }}>
                <Text style={[styles.sheetLabel, o.mode === themeMode && styles.sheetLabelActive]}>{o.label}</Text>
                {o.mode === themeMode && <Text style={styles.check}>✓</Text>}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Language picker */}
      <Modal visible={langOpen} animationType="fade" transparent onRequestClose={() => setLangOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setLangOpen(false)}>
          <Pressable style={[styles.sheet, { maxHeight: '75%' }]} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{t('profile.language')}</Text>
            <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
              {LANGUAGES.map((l) => (
                <Pressable key={l.code} style={styles.sheetRow} onPress={() => {
                  setLangOpen(false);
                  void setLanguage(l.code).then((directionChanged) => {
                    if (directionChanged) {
                      Alert.alert(
                        'Restart needed',
                        'Please fully close and reopen the app to apply the new text direction.',
                      );
                    }
                  });
                }}>
                  <Text style={[styles.sheetLabel, l.code === lang && styles.sheetLabelActive]}>{l.label}</Text>
                  {l.code === lang && <Text style={styles.check}>✓</Text>}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={setupOpen} animationType="slide" onRequestClose={() => { setSetupOpen(false); setResetInProgress(false); }}>
        <ProvisioningScreen
          onClose={() => { setSetupOpen(false); setResetInProgress(false); }}
          initialLog={resetInProgress ? ['Factory reset sent.', 'Waiting for fireplace to reboot into Bluetooth setup.'] : []}
          autoScanDelayMs={resetInProgress ? 2500 : undefined}
        />
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  container: { padding: 20, paddingBottom: 40, gap: 10 },
  title: { color: c.text, fontSize: 22, fontWeight: '800', marginBottom: 4 },
  avatarWrap: { alignItems: 'center', gap: 4, marginBottom: 10 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.accent },
  name: { color: c.text, fontSize: 18, fontWeight: '800' },
  sub: { color: c.textMuted, fontSize: 13 },

  secLabel: { color: c.textFaint, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginTop: 10, marginLeft: 2 },
  card: { backgroundColor: c.card, borderRadius: 16, overflow: 'hidden', borderWidth: c.scheme === 'light' ? 1 : 0, borderColor: c.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 14 },
  rowIcon: { fontSize: 15, width: 20, textAlign: 'center', color: c.textSoft },
  rowLabel: { color: c.textSoft, fontSize: 15, flex: 1 },
  rowValue: { color: c.textMuted, fontSize: 14 },
  divider: { height: 1, backgroundColor: c.divider, marginLeft: 46 },

  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15, paddingHorizontal: 14 },
  actionLabel: { color: c.text, fontSize: 15, flex: 1, fontWeight: '600' },
  chev: { color: c.chev, fontSize: 18 },

  notice: { backgroundColor: c.accentSoft, margin: 10, borderRadius: 10, padding: 12, gap: 2 },
  noticeTitle: { color: c.accent, fontWeight: '700' },
  noticeText: { color: c.textSoft, fontSize: 13 },

  hint: { color: c.textFaint, fontSize: 12, lineHeight: 17, marginTop: 6, marginHorizontal: 2 },

  sheetBackdrop: { flex: 1, backgroundColor: c.backdrop, justifyContent: 'center', padding: 28 },
  sheet: { backgroundColor: c.card, borderRadius: 18, padding: 8, borderWidth: 1, borderColor: c.border },
  sheetTitle: { color: c.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 12 },
  sheetLabel: { color: c.textSoft, fontSize: 16 },
  sheetLabelActive: { color: c.accent, fontWeight: '800' },
  check: { color: c.accent, fontSize: 16 },
});
