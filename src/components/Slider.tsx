/**
 * Slider — a thin wrapper around the native OS slider (@react-native-community/slider),
 * the same control Android/iOS use for volume & brightness. Dragging is handled by the
 * platform (reliable, familiar); we keep the optional label/value header on top.
 *
 * API is unchanged from the old custom slider: value / min / max / step / disabled /
 * label / formatValue / onChange (live) / onCommit (on release).
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import NativeSlider from '@react-native-community/slider';
import { useTheme, type Palette } from '../theme';

interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  label?: string;
  formatValue?: (v: number) => string;
  onChange?: (v: number) => void;
  onCommit: (v: number) => void;
}

export default function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  label,
  formatValue,
  onChange,
  onCommit,
}: SliderProps) {
  const c = useTheme();
  const styles = useMemo(() => makeStyles(c), [c]);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? value;

  return (
    <View style={styles.wrap}>
      {(label != null || formatValue != null) && (
        <View style={styles.header}>
          {label != null && <Text style={styles.label}>{label}</Text>}
          {formatValue != null && <Text style={styles.value}>{formatValue(shown)}</Text>}
        </View>
      )}
      <NativeSlider
        style={styles.slider}
        minimumValue={min}
        maximumValue={max}
        step={step}
        value={value}
        disabled={disabled}
        tapToSeek
        minimumTrackTintColor={c.accent}
        maximumTrackTintColor={c.switchTrack}
        thumbTintColor={c.accent}
        onValueChange={(v) => { setDrag(v); onChange?.(v); }}
        onSlidingComplete={(v) => { setDrag(null); onCommit(v); }}
      />
    </View>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  wrap: { gap: 4, paddingVertical: 4 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  label: { fontSize: 15, color: c.textSoft, fontWeight: '600' },
  value: { fontSize: 15, color: c.accent, fontWeight: '800', fontVariant: ['tabular-nums'] },
  slider: { width: '100%', height: 40 },
});
