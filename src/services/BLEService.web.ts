/**
 * BLEService.web — web stub. Metro picks this over BLEService.ts on the web target.
 * The web preview exists only to check layout/responsiveness; BLE (react-native-ble-plx)
 * has no web implementation, so every method here is a safe no-op. Native builds keep
 * using BLEService.ts untouched.
 */

export const NUS = {
  service: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E',
  rx: '6E400002-B5A3-F393-E0A9-E50E24DCCA9E',
  tx: '6E400003-B5A3-F393-E0A9-E50E24DCCA9E',
};

export interface WifiNetwork {
  ssid: string;
  rssi: number;
  secure: boolean;
}

// On web there is no BLE device; use a loose type so callers still compile.
type Device = any;

export class BLEService {
  // Some startup code touches init(); on web return a harmless no-op manager.
  init(): any {
    return {
      startDeviceScan: () => {},
      stopDeviceScan: () => {},
      destroy: () => {},
    };
  }

  async requestPermissions(): Promise<boolean> {
    return false;
  }

  async scan(_onFound: (device: Device) => void, onError?: (message: string) => void): Promise<void> {
    onError?.('Bluetooth is not available in the web preview. Use the phone/tablet app to set up the fireplace.');
  }

  stopScan(): void {}

  async scanWifiNetworks(_device: Device, _onReply: (line: string) => void): Promise<WifiNetwork[]> {
    return [];
  }

  async provision(
    _device: Device,
    _ssid: string,
    _password: string,
    onReply: (line: string) => void,
  ): Promise<void> {
    onReply('ERR: Bluetooth provisioning is not available in the web preview.');
  }

  async disconnect(): Promise<void> {}
}

export const bleService = new BLEService();
