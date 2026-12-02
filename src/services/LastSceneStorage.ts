/**
 * Remembers the last-used "mood" per fireplace so the master power button can bring
 * it back on ON. Written whenever the user changes colour / brightness / intensity /
 * sound / volume / blowers; read when power is switched on.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface LastScene {
  hex?: string;          // flame colour
  brightness?: number;   // 0-100
  intensity?: number;    // flame level 1-6
  soundOn?: boolean;     // was sound playing
  track?: number;        // audio track index (0-based)
  volume?: number;       // 0-10
  blowersOn?: boolean;   // were blowers running
}

const KEY_PREFIX = 'glowfire.lastScene.';
const key = (serial: string) => `${KEY_PREFIX}${serial}`;

export const LastSceneStorage = {
  async load(serial: string): Promise<LastScene | null> {
    try {
      const raw = await AsyncStorage.getItem(key(serial));
      return raw ? (JSON.parse(raw) as LastScene) : null;
    } catch {
      return null;
    }
  },

  /** Merge-save: only the provided fields are updated. */
  async patch(serial: string, patch: Partial<LastScene>): Promise<void> {
    try {
      const cur = (await LastSceneStorage.load(serial)) ?? {};
      await AsyncStorage.setItem(key(serial), JSON.stringify({ ...cur, ...patch }));
    } catch {
      // best-effort; losing the remembered scene is non-fatal
    }
  },
};
