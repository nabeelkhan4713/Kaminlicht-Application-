/**
 * HomeScreen — the "Glow Fire" dark flame screen (design v3).
 *
 * Dark premium theme matching the mockups. A Flame/Heat toggle, a glowing power
 * button and a real SVG flame. A bottom control dock swaps the panel above it:
 *   Colour · Intensity · Brightness · Music · Presets · Timer.
 *
 * Everything is wired to REAL firmware commands:
 *   Power            -> buildPowerCmd            (system/power)
 *   Flame on/off     -> buildVaporPowerCmd       (vapor/power)
 *   Flame intensity  -> buildVaporIntensityCmd   (vapor/set_intensity 1-6)
 *   Heat on/off      -> buildHeaterPowerCmd      (climate/power)
 *   Colour / presets -> buildColorCmd('flame')   (lighting/set_color)
 *   Brightness       -> buildBrightnessCmd       (lighting/set_brightness)
 *   Music            -> buildAudioPowerCmd / buildVolumeCmd / buildTrackCmd
 *   Timer            -> buildSleepTimerCmd        (timer/set_sleep)
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ColorPicker from 'react-native-wheel-color-picker';
import Svg, { Path } from 'react-native-svg';
import { useT } from '../i18n';
import { useTheme, type Palette } from '../theme';

type Styles = ReturnType<typeof makeStyles>;
import FlameGraphic from '../components/FlameGraphic';
import Slider from '../components/Slider';
import CircularDial from '../components/CircularDial';
import RotaryDial from '../components/RotaryDial';
import { useConnectionState, useManifest, usePublish, usePublishWithAck } from '../contexts/DeviceContext';
import {
  useDeviceTelemetry,
  usePower,
  useVaporOn,
  useVaporIntensity,
  useHeaterOn,
  useHeaterStage,
  useAudioOn,
  useAudioVolume,
  useAudioTrackIndex,
  useSleepRemaining,
  useTargetTemp,
  useCurrentTemp,
  useBlower1On,
  useBlower1Speed,
  useBlower2On,
  useBlower2Speed,
} from '../hooks/useDeviceTelemetry';
import {
  buildPowerCmd,
  buildVaporPowerCmd,
  buildVaporIntensityCmd,
  buildHeaterPowerCmd,
  buildHeaterStageCmd,
  buildThermostatCmd,
  buildColorCmd,
  buildBrightnessCmd,
  buildAudioPowerCmd,
  buildVolumeCmd,
  buildTrackCmd,
  buildSetTrackCmd,
  buildSleepTimerCmd,
  buildBlowerPowerCmd,
  buildBlowerSpeedCmd,
} from '../types/commands';
import { ColorPresetStorage, type ColorPreset } from '../services/ColorPresetStorage';
import { LastSceneStorage } from '../services/LastSceneStorage';

// ---- colour helpers ----
function hexToRgb(hex: string) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex(r: number, g: number, b: number) {
  const to = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

const SWATCHES = ['#ff7a18', '#e85d13', '#ffd21e', '#e01e1e', '#3b82f6', '#a855f7', '#10b981'];
const FACTORY: { name: string; hex: string }[] = [
  { name: 'Classic Ember', hex: '#ff7a18' },
  { name: 'Inferno', hex: '#e01e1e' },
  { name: 'Blue Frost', hex: '#3b82f6' },
  { name: 'Aurora', hex: '#a855f7' },
];
const audioName = (index: number) => `Kamin Fire Audio ${index + 1}`;
const MAX_TIMER_MIN = 8 * 60;

type Panel = 'color' | 'intensity' | 'music' | 'presets' | 'blowers' | 'timer' | 'heatmode' | 'thermo';
// Bottom dock entries. `tkey` is the i18n key for the (short) text label.
const FLAME_DOCK: { key: Panel; tkey: string }[] = [
  { key: 'color', tkey: 'dock.colour' },
  { key: 'intensity', tkey: 'dock.intensity' },
  { key: 'music', tkey: 'dock.sound' },
  { key: 'presets', tkey: 'dock.presets' },
  { key: 'blowers', tkey: 'dock.blowers' },
  { key: 'timer', tkey: 'dock.timer' },
];
// The thermostat dial is shown only when the fireplace actually supports it
// (capabilities.climate.thermostat). Until the hardware thermostat is enabled, the
// Heat tab shows just Heat Mode + Timer — no dead control.
const HEAT_DOCK_FULL: { key: Panel; tkey: string }[] = [
  { key: 'heatmode', tkey: 'dock.heatmode' },
  { key: 'thermo', tkey: 'dock.thermostat' },
  { key: 'timer', tkey: 'dock.timer' },
];
const HEAT_DOCK_NO_THERMO: { key: Panel; tkey: string }[] = [
  { key: 'heatmode', tkey: 'dock.heatmode' },
  { key: 'timer', tkey: 'dock.timer' },
];

export default function HomeScreen() {
  const { t } = useT();
  const c = useTheme();
  const styles = useMemo(() => makeStyles(c), [c]);
  const manifest = useManifest();
  const connected = useConnectionState() === 'connected';
  const power = usePower();
  const vaporOn = useVaporOn();
  const vaporIntensity = useVaporIntensity();
  const heaterOn = useHeaterOn();
  const heaterStage = useHeaterStage();
  const audioOn = useAudioOn();
  const audioVolume = useAudioVolume();
  const audioTrackIndex = useAudioTrackIndex();
  const sleepRemaining = useSleepRemaining();
  const targetTemp = useTargetTemp();
  const currentTemp = useCurrentTemp();
  const blower1On = useBlower1On();
  const blower1Speed = useBlower1Speed();
  const blower2On = useBlower2On();
  const blower2Speed = useBlower2Speed();
  const blowerCount = manifest?.capabilities.blowers.count ?? 0;
  const thermostatSupported = manifest?.capabilities.climate.thermostat ?? false;
  const heatDock = thermostatSupported ? HEAT_DOCK_FULL : HEAT_DOCK_NO_THERMO;
  const flame = useDeviceTelemetry((t) => t?.lighting?.flame ?? null);
  const publish = usePublish();
  const publishWithAck = usePublishWithAck();

  const serial = manifest?.serialNumber ?? 'default';
  const [mode, setMode] = useState<'flame' | 'heat'>('flame');
  const [panel, setPanel] = useState<Panel>('color');
  const [colorOverride, setColorOverride] = useState<string | null>(null);
  const [intensityOverride, setIntensityOverride] = useState<number | null>(null);
  const [brightnessOverride, setBrightnessOverride] = useState<number | null>(null);
  const [tempOverride, setTempOverride] = useState<number | null>(null);
  const [custom, setCustom] = useState<ColorPreset[]>([]);
  const [timerMin, setTimerMin] = useState(60);
  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState('');
  // Which parts of the current mood to include when saving a preset.
  const [incBrightness, setIncBrightness] = useState(true);
  const [incFlame, setIncFlame] = useState(true);
  const [incSound, setIncSound] = useState(true);

  useEffect(() => {
    void ColorPresetStorage.load(serial).then(setCustom);
  }, [serial]);

  const deviceHex = flame ? rgbToHex(flame.r, flame.g, flame.b) : '#ff7a18';
  const currentHex = colorOverride ?? deviceHex;
  const intensity = intensityOverride ?? (vaporIntensity || 3);
  const brightness = brightnessOverride ?? (flame?.brightness ?? 100);
  const thermo = tempOverride ?? targetTemp ?? 21;
  const heatMode: 'off' | 'eco' | 'full' = !heaterOn ? 'off' : heaterStage >= 2 ? 'full' : 'eco';
  const anythingOn = power && (vaporOn || heaterOn);

  // Live, throttled sends while a slider is dragged: ~8/sec so the fireplace
  // follows the finger without flooding the Wi-Fi link.
  const lastSent = useRef(0);
  const livePublish = (cmd: ReturnType<typeof buildColorCmd>, apply?: () => void) => {
    const now = Date.now();
    if (now - lastSent.current >= 100) {
      lastSent.current = now;
      publish(cmd);
      apply?.(); // throttle the state update too, so the screen doesn't re-render on every finger move
    }
  };

  const sendColor = (hex: string) => { const { r, g, b } = hexToRgb(hex); publish(buildColorCmd('flame', { r, g, b })); };
  const applyColor = (hex: string) => { setColorOverride(hex); sendColor(hex); remember({ hex }); };

  // Flame intensity = the whole "fire level": vapour (mist) strength + blower airflow +
  // LED brightness rise together, so the flame visibly grows/dims. Colour stays
  // independent (set on the colour wheel / presets).
  const intensityToBrightness = (v: number) => Math.round(25 + ((v - 1) / 5) * 75); // 1→25%, 6→100%
  const intensityToBlowerPct = (v: number) => Math.round(20 + ((v - 1) / 5) * 80);   // 1→20%, 6→100%
  const sendIntensity = (v: number, live: boolean) => {
    const bspd = intensityToBlowerPct(v);
    const br = intensityToBrightness(v);
    const pushAux = () => {
      if (blowerCount > 0) publish(buildBlowerSpeedCmd(1, bspd));
      if (blowerCount > 1) publish(buildBlowerSpeedCmd(2, bspd));
      publish(buildBrightnessCmd('flame', br));
      setBrightnessOverride(br);
    };
    if (live) {
      livePublish(buildVaporIntensityCmd(v), () => { setIntensityOverride(v); pushAux(); });
    } else {
      setIntensityOverride(v);
      publish(buildVaporIntensityCmd(v));
      pushAux();
      remember({ intensity: v, brightness: br });
    }
  };
  const toggleFlame = () =>
    vaporOn ? void publishWithAck(buildVaporPowerCmd(false), 6000) : void publishWithAck(buildVaporIntensityCmd(intensity), 6000);
  const toggleHeat = () => void publishWithAck(buildHeaterPowerCmd(!heaterOn), 6000);
  const switchMode = (m: 'flame' | 'heat') => { setMode(m); setPanel(m === 'flame' ? 'color' : 'heatmode'); };
  const setHeatMode = (m: 'off' | 'eco' | 'full') => {
    if (m === 'off') void publishWithAck(buildHeaterPowerCmd(false), 6000);
    else void publishWithAck(buildHeaterStageCmd(m === 'full' ? 2 : 1), 6000);
  };
  const setThermo = (val: number) => {
    const v = Math.max(16, Math.min(26, Math.round(val)));
    setTempOverride(v);
    void publishWithAck(buildThermostatCmd(v), 6000);
  };

  // Save the whole current mood: colour + brightness + flame intensity + the playing sound.
  const saveCurrent = async (name: string) => {
    const { r, g, b } = hexToRgb(currentHex);
    const label = name.trim() || `Custom ${custom.length + 1}`;
    const scene: ColorPreset = {
      id: `c-${Date.now()}`,
      name: label,
      color: { r, g, b },
      brightness: incBrightness ? Math.round(brightness) : undefined,
      intensity: incFlame ? intensity : undefined,
      track: incSound && audioOn ? (audioTrackIndex ?? 0) : undefined,
    };
    const next = [...custom, scene].slice(-8);
    setCustom(next);
    await ColorPresetStorage.save(serial, next);
  };

  // Apply a saved scene: colour, then brightness / flame intensity / sound if the preset has them.
  const applyScene = (p: ColorPreset) => {
    applyColor(rgbToHex(p.color.r, p.color.g, p.color.b));
    if (p.brightness != null) { setBrightnessOverride(p.brightness); publish(buildBrightnessCmd('flame', p.brightness)); }
    if (p.intensity != null) { setIntensityOverride(p.intensity); publish(buildVaporIntensityCmd(p.intensity)); }
    if (p.track != null) void publishWithAck(buildSetTrackCmd(p.track), 6000);
  };
  const deletePreset = async (id: string) => {
    const next = custom.filter((p) => p.id !== id);
    setCustom(next);
    await ColorPresetStorage.save(serial, next);
  };

  // Remember the last-used mood so the master power button can restore it.
  const remember = (patch: Parameters<typeof LastSceneStorage.patch>[1]) => void LastSceneStorage.patch(serial, patch);

  // Master power button: ON starts the whole flame scene (lights + vapour + blowers +
  // sound) from the user's last settings; OFF shuts everything down. Heat stays manual.
  const powerToggle = async () => {
    if (power) {
      // STOP — firmware's system/power=false turns every output off cleanly.
      void publishWithAck(buildPowerCmd(false), 6000);
      return;
    }
    // START — restore the saved scene (or sensible defaults on first use).
    const saved = await LastSceneStorage.load(serial);
    const hex = saved?.hex ?? currentHex ?? '#ff7a18';
    const lvl = saved?.intensity ?? intensity ?? 3;
    const br = saved?.brightness ?? intensityToBrightness(lvl);
    const vol = saved?.volume ?? audioVolume ?? 6;
    const trk = saved?.track ?? audioTrackIndex ?? 0;
    const wantSound = saved?.soundOn ?? true;
    const wantBlowers = saved?.blowersOn ?? true;
    const { r, g, b } = hexToRgb(hex);

    try {
      await publishWithAck(buildPowerCmd(true), 6000);
    } catch {
      // fall through — the per-module commands below also set systemOn in firmware
    }
    // Lights + flame
    publish(buildColorCmd('flame', { r, g, b }));
    publish(buildBrightnessCmd('flame', br));
    publish(buildVaporIntensityCmd(lvl));
    setColorOverride(hex); setBrightnessOverride(br); setIntensityOverride(lvl);
    // Blowers
    if (wantBlowers && blowerCount > 0) publish(buildBlowerPowerCmd(1, true));
    if (wantBlowers && blowerCount > 1) publish(buildBlowerPowerCmd(2, true));
    // Sound (loops on the fireplace once that firmware update is flashed)
    if (wantSound) {
      publish(buildSetTrackCmd(trk));
      publish(buildVolumeCmd(Math.round(vol), 10));
      publish(buildAudioPowerCmd(true));
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>Glow Fire</Text>
        </View>
        {!connected && <Text style={styles.offline}>{t('reconnecting')}</Text>}

        <View style={styles.hero}>
          <PowerButton on={power} disabled={!connected} c={c} styles={styles} onPress={() => void powerToggle()} />
          <View style={styles.heroFlame}>
            {heatMode !== 'off' && <HeaterBar mode={heatMode} styles={styles} />}
            <FlameGraphic on={vaporOn} tint={currentHex} />
            <View style={styles.logs} pointerEvents="none">
              <View style={[styles.log, { width: 30 }, vaporOn && styles.logOn]} />
              <View style={[styles.log, { width: 22 }, vaporOn && styles.logOn]} />
              <View style={[styles.log, { width: 26 }, vaporOn && styles.logOn]} />
            </View>
          </View>
        </View>

        <View style={styles.segment}>
          <SegmentTab label={t('flame')} active={mode === 'flame'} on={vaporOn} onSelect={() => switchMode('flame')} onToggle={toggleFlame} disabled={!connected} styles={styles} />
          <SegmentTab label={t('heat')} active={mode === 'heat'} on={heaterOn} onSelect={() => switchMode('heat')} onToggle={toggleHeat} disabled={!connected} styles={styles} />
        </View>

        {panel === 'heatmode' && (
          <View style={styles.panel}>
            <Text style={styles.sectionLabel}>{t('panel.heatmode').toUpperCase()}</Text>
            <View style={styles.hmBtns}>
              {([['off', '⭘', t('heat.off'), '0 W'], ['eco', '🌿', t('heat.eco'), '1000 W'], ['full', '🔥', t('heat.full'), '2000 W']] as const).map(([m, ico, lbl, w]) => (
                <Pressable key={m} disabled={!connected} style={[styles.hmBtn, heatMode === m && styles.hmBtnSel]} onPress={() => setHeatMode(m)}>
                  <Text style={styles.hmIco}>{ico}</Text>
                  <Text style={styles.hmW} numberOfLines={1} adjustsFontSizeToFit>{lbl}</Text>
                  <Text style={styles.hmLbl}>{w}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.hint}>{t('heat.hint')}</Text>
          </View>
        )}

        {panel === 'thermo' && (
          <View style={styles.panel}>
            <Text style={styles.sectionLabel}>{t('panel.thermostat').toUpperCase()}</Text>
            <View style={styles.centerRow}>
              <RotaryDial value={thermo} min={16} max={26} step={1} disabled={!connected} color={c.accent} track={c.switchTrack} onChange={setTempOverride} onCommit={setThermo}>
                <Text style={styles.dialValue}>{Math.round(thermo)}°</Text>
                <Text style={styles.dialLabel}>{currentTemp != null ? `${t('thermo.room').toUpperCase()} ${currentTemp}°` : t('thermo.target').toUpperCase()}</Text>
              </RotaryDial>
            </View>
            <View style={styles.timerCtrls}>
              <Pressable style={styles.stepBtn} disabled={!connected} onPress={() => setThermo(thermo - 1)}><Text style={styles.stepText}>−</Text></Pressable>
              <Pressable style={styles.stepBtn} disabled={!connected} onPress={() => setThermo(thermo + 1)}><Text style={styles.stepText}>＋</Text></Pressable>
            </View>
            <Text style={styles.hint}>{currentTemp != null ? t('thermo.autoOff') : t('thermo.needSensor')}</Text>
          </View>
        )}

        {panel === 'blowers' && (
          <View style={styles.panel}>
            <Text style={styles.sectionLabel}>{t('panel.blowers').toUpperCase()}</Text>
            {blowerCount === 0 && <Text style={styles.hint}>{t('blowers.none')}</Text>}
            {blowerCount > 0 && (
              <BlowerControl id={1} on={blower1On} speed={blower1Speed} disabled={!connected} styles={styles}
                onToggle={(v) => { remember({ blowersOn: v }); void publishWithAck(buildBlowerPowerCmd(1, v), 6000); }}
                onLiveSpeed={(p) => livePublish(buildBlowerSpeedCmd(1, p))}
                onSpeed={(p) => publish(buildBlowerSpeedCmd(1, p))} />
            )}
            {blowerCount > 1 && (
              <BlowerControl id={2} on={blower2On} speed={blower2Speed} disabled={!connected} styles={styles}
                onToggle={(v) => void publishWithAck(buildBlowerPowerCmd(2, v), 6000)}
                onLiveSpeed={(p) => livePublish(buildBlowerSpeedCmd(2, p))}
                onSpeed={(p) => publish(buildBlowerSpeedCmd(2, p))} />
            )}
            <Text style={styles.hint}>{t('blowers.hint')}</Text>
          </View>
        )}

        {panel === 'color' && (
              <View style={styles.panel}>
                <Text style={styles.sectionLabel}>{t('panel.flameColour').toUpperCase()}</Text>
                <View style={styles.wheelRow}>
                  <View style={styles.wheelWrap}>
                    <ColorPicker color={currentHex} onColorChange={(c) => { const { r, g, b } = hexToRgb(c); livePublish(buildColorCmd('flame', { r, g, b }), () => setColorOverride(c)); }} onColorChangeComplete={applyColor} thumbSize={28} sliderHidden noSnap row={false} swatches={false} />
                  </View>
                  <View style={styles.swatchCol}>
                    {SWATCHES.map((hex) => (
                      <Pressable key={hex} disabled={!connected} onPress={() => applyColor(hex)} style={[styles.swatch, { backgroundColor: hex }, currentHex.toLowerCase() === hex.toLowerCase() && styles.swatchSelected]} />
                    ))}
                  </View>
                </View>
              </View>
            )}

            {panel === 'intensity' && (
              <View style={styles.panel}>
                <Text style={styles.sectionLabel}>{t('panel.flameIntensity').toUpperCase()}</Text>
                <Text style={styles.bigValue}>{intensity}</Text>
                <View style={styles.intensityFlameCenter}><FlameGraphic on tint={currentHex} big /></View>
                <Slider value={intensity} min={1} max={6} step={1} disabled={!connected} formatValue={(v) => `${Math.round(v)}`}
                  onChange={(v) => sendIntensity(Math.round(v), true)}
                  onCommit={(v) => sendIntensity(Math.round(v), false)} />
                <Text style={styles.hint}>{t('intensity.hint')}</Text>
              </View>
            )}

            {panel === 'music' && (
              <View style={styles.panel}>
                <Text style={styles.sectionLabel}>{t('panel.sounds').toUpperCase()}</Text>
                <View style={styles.nowPlaying}>
                  <View style={styles.albumArt}><Text style={{ fontSize: 30 }}>🔥</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.npName}>{audioName(audioTrackIndex ?? 0)}</Text>
                    <Text style={styles.npState}>{audioOn ? t('sound.playing') : t('sound.paused')}</Text>
                  </View>
                </View>
                <View style={styles.musicRow}>
                  <RoundBtn glyph="⏮" disabled={!connected} styles={styles} onPress={() => void publishWithAck(buildTrackCmd('prev'), 6000)} />
                  <RoundBtn glyph={audioOn ? '⏸' : '▶'} big accent disabled={!connected} styles={styles} onPress={() => { remember({ soundOn: !audioOn }); void publishWithAck(buildAudioPowerCmd(!audioOn), 6000); }} />
                  <RoundBtn glyph="⏭" disabled={!connected} styles={styles} onPress={() => void publishWithAck(buildTrackCmd('next'), 6000)} />
                </View>
                <Slider value={audioVolume} min={0} max={10} label={t('sound.volume')} disabled={!connected} formatValue={(v) => `${Math.round(v)}`} onChange={(v) => livePublish(buildVolumeCmd(Math.round(v), 10))} onCommit={(v) => { publish(buildVolumeCmd(Math.round(v), 10)); remember({ volume: Math.round(v) }); }} />
                <Text style={styles.hint}>{t('sound.transportHint')}</Text>
              </View>
            )}

            {panel === 'presets' && (
              <View style={styles.panel}>
                <Text style={styles.sectionLabel}>{t('panel.presets').toUpperCase()}</Text>
                <Text style={styles.subLabel}>{t('presets.factory')}</Text>
                <View style={styles.presetWrap}>
                  {FACTORY.map((p) => (
                    <Pressable key={p.name} disabled={!connected} style={styles.presetPill} onPress={() => applyColor(p.hex)}>
                      <View style={[styles.presetDot, { backgroundColor: p.hex }]} />
                      <Text style={styles.presetName}>{p.name}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.subLabel}>{t('presets.custom')}</Text>
                <View style={styles.presetWrap}>
                  {custom.map((p) => (
                    <Pressable key={p.id} disabled={!connected} style={styles.presetPill}
                      onPress={() => applyScene(p)}
                      onLongPress={() => void deletePreset(p.id)}>
                      <View style={[styles.presetDot, { backgroundColor: rgbToHex(p.color.r, p.color.g, p.color.b) }]} />
                      <Text style={styles.presetName}>{p.name}</Text>
                    </Pressable>
                  ))}
                  {custom.length < 8 && (
                    <Pressable style={styles.saveSlot} onPress={() => { setPresetName(''); setIncBrightness(true); setIncFlame(true); setIncSound(true); setSaveOpen(true); }}>
                      <Text style={styles.saveText}>＋ {t('presets.save')}</Text>
                    </Pressable>
                  )}
                </View>
                <Text style={styles.hint}>{t('presets.hint')}</Text>
              </View>
            )}

            {panel === 'timer' && (
              <View style={styles.panel}>
                <Text style={styles.sectionLabel}>{t('dock.timer').toUpperCase()} · {mode === 'heat' ? t('heat').toUpperCase() : t('flame').toUpperCase()}</Text>
                {sleepRemaining && sleepRemaining > 0 ? (
                  <>
                    <CircularDial progress={sleepRemaining / (MAX_TIMER_MIN * 60)} color={c.accent} track={c.switchTrack}>
                      <Text style={styles.dialValue}>{formatHM(sleepRemaining)}</Text>
                      <Text style={styles.dialLabel}>{t('timer.remaining').toUpperCase()}</Text>
                    </CircularDial>
                    <Pressable style={styles.cancelBtn} disabled={!connected} onPress={() => void publishWithAck(buildSleepTimerCmd(0), 6000)}>
                      <Text style={styles.cancelText}>{t('timer.cancel')}</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <View style={styles.centerRow}>
                      <RotaryDial value={timerMin} min={30} max={MAX_TIMER_MIN} step={15} disabled={!connected} color={c.accent} track={c.switchTrack}
                        onChange={setTimerMin} onCommit={setTimerMin}>
                        <Text style={styles.dialValue}>{formatMinLabel(timerMin)}</Text>
                        <Text style={styles.dialLabel}>{t('timer.duration').toUpperCase()}</Text>
                      </RotaryDial>
                    </View>
                    <Text style={styles.hint}>{t('timer.dragHint')}</Text>
                    <View style={styles.timerCtrls}>
                      <Pressable style={styles.stepBtn} onPress={() => setTimerMin((m) => Math.max(30, m - 30))}>
                        <Text style={styles.stepText}>−30m</Text>
                      </Pressable>
                      <Pressable style={[styles.startBtn, !connected && styles.dim]} disabled={!connected} onPress={() => void publishWithAck(buildSleepTimerCmd(timerMin * 60), 6000)}>
                        <Text style={styles.startText}>{t('timer.start')}</Text>
                      </Pressable>
                      <Pressable style={styles.stepBtn} onPress={() => setTimerMin((m) => Math.min(MAX_TIMER_MIN, m + 30))}>
                        <Text style={styles.stepText}>+30m</Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </View>
            )}

        {!anythingOn && <Text style={styles.emptyHint}>{t('empty')}</Text>}
      </ScrollView>

      {/* Fixed control dock — outside the ScrollView so a single tap always registers.
          Flame mode and Heat mode each show their own set of controls. */}
      <View style={styles.dock}>
        {(mode === 'flame' ? FLAME_DOCK : heatDock).map((d) => (
          <Pressable key={d.key} style={[styles.dockBtn, panel === d.key && styles.dockBtnActive]} onPress={() => setPanel(d.key)}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.dockLabel, panel === d.key && styles.dockLabelActive]}
            >
              {t(d.tkey)}
            </Text>
          </Pressable>
        ))}
      </View>

      <Modal visible={saveOpen} transparent animationType="fade" onRequestClose={() => setSaveOpen(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('save.title')}</Text>

            {/* Colour — always included */}
            <View style={styles.sceneRow}>
              <View style={[styles.presetDot, { width: 26, height: 26, borderRadius: 13, backgroundColor: currentHex }]} />
              <Text style={styles.sceneLabel}>{t('save.colour')}</Text>
              <Text style={styles.sceneValue}>{t('save.always')}</Text>
            </View>
            {/* Brightness */}
            <View style={styles.sceneRow}>
              <Text style={{ fontSize: 18 }}>☀️</Text>
              <Text style={styles.sceneLabel}>{t('save.brightness')} <Text style={styles.sceneValue}>{Math.round(brightness)}%</Text></Text>
              <TogglePill on={incBrightness} disabled={false} styles={styles} onPress={() => setIncBrightness((v) => !v)} />
            </View>
            {/* Flame intensity */}
            <View style={styles.sceneRow}>
              <Text style={{ fontSize: 18 }}>🔥</Text>
              <Text style={styles.sceneLabel}>{t('save.flame')} <Text style={styles.sceneValue}>{intensity}</Text></Text>
              <TogglePill on={incFlame} disabled={false} styles={styles} onPress={() => setIncFlame((v) => !v)} />
            </View>
            {/* Sound — only if something is playing */}
            <View style={styles.sceneRow}>
              <Text style={{ fontSize: 18 }}>🎵</Text>
              <Text style={styles.sceneLabel}>{t('save.sound')} <Text style={styles.sceneValue}>{audioOn ? audioName(audioTrackIndex ?? 0) : t('save.nothingPlaying')}</Text></Text>
              <TogglePill on={incSound && audioOn} disabled={!audioOn} styles={styles} onPress={() => setIncSound((v) => !v)} />
            </View>

            <TextInput
              value={presetName}
              onChangeText={setPresetName}
              placeholder={t('save.namePlaceholder')}
              placeholderTextColor={c.textFaint}
              style={styles.modalInput}
              autoFocus
            />
            <View style={styles.modalBtns}>
              <Pressable style={styles.modalCancel} onPress={() => setSaveOpen(false)}>
                <Text style={styles.modalCancelText}>{t('save.cancel')}</Text>
              </Pressable>
              <Pressable style={styles.modalSave} onPress={() => { void saveCurrent(presetName); setSaveOpen(false); }}>
                <Text style={styles.modalSaveText}>{t('save.save')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function formatHM(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function formatMinLabel(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

// Glowing heater coil bar shown across the top of the flame when heat is on.
function HeaterBar({ mode, styles }: { mode: 'eco' | 'full'; styles: Styles }) {
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [glow]);
  const color = mode === 'full' ? '#ff5800' : '#c89600';
  const opacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] });
  return (
    <View style={[styles.heaterBar, { backgroundColor: mode === 'full' ? '#2a0800' : '#1a1400' }]} pointerEvents="none">
      {Array.from({ length: 12 }).map((_, i) => (
        <Animated.View key={i} style={[styles.coil, { backgroundColor: color, opacity, shadowColor: color }]} />
      ))}
    </View>
  );
}

// Crisp drawn power symbol (the ⏻ glyph isn't in the system font, so it rendered
// as a tofu box). Open ring + top stroke, tinted by on/off state.
function PowerIcon({ color, size = 26 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 2.6 V11" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M7.6 5.7 A 7.6 7.6 0 1 0 16.4 5.7" stroke={color} strokeWidth={2.4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

function PowerButton({ on, disabled, onPress, c, styles }: { on: boolean; disabled: boolean; onPress: () => void; c: Palette; styles: Styles }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [pressed && { opacity: 0.8 }]}>
      <View style={[styles.powerOuter, on && styles.powerOuterOn, disabled && styles.dim]}>
        <View style={[styles.powerInner, on && styles.powerInnerOn]}>
          <PowerIcon color={on ? c.accent : c.textMuted} />
        </View>
      </View>
    </Pressable>
  );
}

function RoundBtn({ glyph, big, accent, disabled, onPress, styles }: { glyph: string; big?: boolean; accent?: boolean; disabled?: boolean; onPress: () => void; styles: Styles }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[styles.roundBtn, big && styles.roundBtnBig, accent && styles.roundBtnAccent, disabled && styles.dim]}>
      <Text style={[styles.roundGlyph, big && styles.roundGlyphBig, accent && styles.roundGlyphAccent]}>{glyph}</Text>
    </Pressable>
  );
}

function TogglePill({ on, disabled, onPress, styles }: { on: boolean; disabled: boolean; onPress: () => void; styles: Styles }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[styles.pill, on && styles.pillOn, disabled && styles.dim]}>
      <Text style={[styles.pillText, on && styles.pillTextOn]}>{on ? 'ON' : 'OFF'}</Text>
    </Pressable>
  );
}

function BlowerControl({ id, on, speed, disabled, onToggle, onLiveSpeed, onSpeed, styles }: {
  id: number; on: boolean; speed: number; disabled: boolean; onToggle: (v: boolean) => void; onLiveSpeed: (p: number) => void; onSpeed: (p: number) => void; styles: Styles;
}) {
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.rowBetween}>
        <Text style={styles.rowLabel}>Blower {id}</Text>
        <TogglePill on={on} disabled={disabled} styles={styles} onPress={() => onToggle(!on)} />
      </View>
      <Slider value={speed} min={0} max={100} disabled={disabled || !on} formatValue={(v) => `${Math.round(v)}%`} onChange={onLiveSpeed} onCommit={onSpeed} />
    </View>
  );
}

function SegmentTab({ label, active, on, onSelect, onToggle, disabled, styles }: {
  label: string; active: boolean; on: boolean; onSelect: () => void; onToggle: () => void; disabled: boolean; styles: Styles;
}) {
  return (
    <Pressable style={[styles.segTab, active && styles.segTabActive]} onPress={onSelect}>
      <Pressable disabled={disabled} onPress={onToggle} style={[styles.switch, on && styles.switchOn, disabled && styles.dim]}>
        <View style={[styles.knob, on && styles.knobOn]} />
      </Pressable>
      <Text style={[styles.segLabel, active && styles.segLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  container: { padding: 20, paddingBottom: 40, gap: 18 },
  header: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingTop: 4 },
  title: { color: c.text, fontSize: 22, fontWeight: '800', letterSpacing: 0.5 },
  offline: { color: c.offline, fontSize: 13, textAlign: 'center' },

  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  heroFlame: { flex: 1, height: 96, backgroundColor: c.hero, borderRadius: 16, overflow: 'hidden', justifyContent: 'center', position: 'relative' },
  heaterBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 9, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 12, zIndex: 3 },
  coil: { flex: 1, height: 3, borderRadius: 2, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 }, elevation: 3 },
  logs: { position: 'absolute', bottom: 4, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 3, zIndex: 2 },
  log: { height: 5, borderRadius: 3, backgroundColor: c.scheme === 'light' ? 'rgba(90,50,20,0.25)' : '#160a02' },
  logOn: { backgroundColor: c.scheme === 'light' ? 'rgba(120,60,20,0.4)' : '#2e1406' },
  powerOuter: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardAlt, borderWidth: 1, borderColor: c.border },
  powerOuterOn: { borderColor: c.accent, shadowColor: c.accent, shadowOpacity: 0.9, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  powerInner: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card },
  powerInnerOn: { backgroundColor: c.accentSoft },

  segment: { flexDirection: 'row', gap: 10, backgroundColor: c.card, borderRadius: 16, padding: 8, borderWidth: c.scheme === 'light' ? 1 : 0, borderColor: c.border },
  segTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 10, borderRadius: 12 },
  segTabActive: { backgroundColor: c.cardAlt },
  segLabel: { color: c.textMuted, fontSize: 15, fontWeight: '700' },
  segLabelActive: { color: c.text },
  switch: { width: 42, height: 24, borderRadius: 12, backgroundColor: c.switchTrack, padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: c.accent },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: c.knob, alignSelf: 'flex-start' },
  knobOn: { alignSelf: 'flex-end' },

  panel: { backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 12, minHeight: 200, alignItems: 'stretch', borderWidth: c.scheme === 'light' ? 1 : 0, borderColor: c.border },
  sectionLabel: { color: c.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, textAlign: 'center' },
  subLabel: { color: c.textFaint, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 4 },
  bigValue: { color: c.text, fontSize: 38, fontWeight: '800', textAlign: 'center' },
  hint: { color: c.textMuted, fontSize: 12.5, textAlign: 'center' },

  wheelRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  wheelWrap: { flex: 1, aspectRatio: 1, maxWidth: 240 },
  swatchCol: { gap: 10, paddingVertical: 4 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: 'transparent' },
  swatchSelected: { borderColor: c.text },

  intensityFlameCenter: { alignItems: 'center', paddingVertical: 4 },
  centerRow: { alignItems: 'center' },

  musicRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, paddingVertical: 2 },
  roundBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.cardAlt, alignItems: 'center', justifyContent: 'center' },
  roundBtnBig: { width: 64, height: 64, borderRadius: 32 },
  roundBtnAccent: { backgroundColor: c.accent },
  roundGlyph: { color: c.text, fontSize: 18 },
  roundGlyphBig: { fontSize: 26 },
  roundGlyphAccent: { color: c.accentText },
  nowPlaying: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.cardAlt, borderRadius: 14, padding: 12 },
  albumArt: { width: 56, height: 56, borderRadius: 12, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  npName: { color: c.text, fontSize: 16, fontWeight: '700' },
  npState: { color: c.textMuted, fontSize: 13, marginTop: 2 },

  modalBackdrop: { flex: 1, backgroundColor: c.backdrop, alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', backgroundColor: c.card, borderRadius: 18, padding: 20, gap: 14, borderWidth: c.scheme === 'light' ? 1 : 0, borderColor: c.border },
  modalTitle: { color: c.text, fontSize: 18, fontWeight: '800' },
  sceneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  sceneLabel: { color: c.text, fontSize: 15, flex: 1 },
  sceneValue: { color: c.textMuted, fontSize: 14, fontWeight: '400' },
  modalInput: { backgroundColor: c.cardAlt, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: c.text, fontSize: 15 },
  modalBtns: { flexDirection: 'row', gap: 12 },
  modalCancel: { flex: 1, backgroundColor: c.cardAlt, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  modalCancelText: { color: c.textSoft, fontWeight: '700' },
  modalSave: { flex: 1, backgroundColor: c.accent, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  modalSaveText: { color: c.accentText, fontWeight: '800' },

  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  presetPill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.cardAlt, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 14 },
  presetDot: { width: 18, height: 18, borderRadius: 9 },
  presetName: { color: c.text, fontWeight: '700', fontSize: 13 },
  saveSlot: { borderWidth: 1, borderColor: c.border, borderStyle: 'dashed', borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, justifyContent: 'center' },
  saveText: { color: c.textMuted, fontWeight: '700', fontSize: 13 },

  divider: { height: 1, backgroundColor: c.divider, marginVertical: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
  pill: { paddingVertical: 7, paddingHorizontal: 20, borderRadius: 999, backgroundColor: c.switchTrack },
  pillOn: { backgroundColor: c.accent },
  pillText: { color: c.textSoft, fontWeight: '800' },
  pillTextOn: { color: c.accentText },

  hmBtns: { flexDirection: 'row', gap: 12, justifyContent: 'center', paddingVertical: 6 },
  hmBtn: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: c.cardAlt, borderWidth: 1.5, borderColor: c.border },
  hmBtnSel: { borderColor: c.accent, backgroundColor: c.accentSoft, shadowColor: c.accent, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8 },
  hmIco: { fontSize: 24 },
  hmW: { color: c.text, fontSize: 12, fontWeight: '800' },
  hmLbl: { color: c.textMuted, fontSize: 10 },

  dialValue: { color: c.text, fontSize: 26, fontWeight: '800' },
  dialLabel: { color: c.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
  timerCtrls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 6 },
  stepBtn: { backgroundColor: c.cardAlt, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16 },
  stepText: { color: c.textSoft, fontWeight: '700' },
  startBtn: { backgroundColor: c.accent, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 28 },
  startText: { color: c.accentText, fontWeight: '800' },
  cancelBtn: { borderWidth: 1, borderColor: c.dangerBorder, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 6 },
  cancelText: { color: c.danger, fontWeight: '700' },

  dock: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: c.card, borderRadius: 18, padding: 8, marginHorizontal: 20, marginTop: 8, marginBottom: 10, borderWidth: c.scheme === 'light' ? 1 : 0, borderColor: c.border },
  dockBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, paddingHorizontal: 3, borderRadius: 14, marginHorizontal: 1 },
  dockBtnActive: { backgroundColor: c.accent },
  dockLabel: { color: c.textMuted, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.2, textAlign: 'center' },
  dockLabelActive: { color: c.accentText },

  emptyHint: { color: c.textFaint, fontSize: 14, textAlign: 'center', marginTop: 8 },
  dim: { opacity: 0.4 },
});

