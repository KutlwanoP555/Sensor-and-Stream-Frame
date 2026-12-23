import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Zeroconf from 'react-native-zeroconf';
import { SSFSClient, type ConnectionProfiles as TransportProfiles } from '../supporting/SSFSClientPrev';
import type { TransportHandlers } from '../supporting/TransportClient';
import type { NetMode, StreamMode } from '../supporting/ssfsProtocol';


const zeroconf = new Zeroconf();
const SETTINGS_KEY = '@ssfs/connection-settings';

type NetworkMode = NetMode;
type EndpointProfile = { host: string; port: string };
type SavedProfiles = Record<NetworkMode, EndpointProfile>;

interface TelemetryData {
  ts: number;
  audio: number;
  light_lm: number;
  vibrate: number;
  room_state?: string;
  net_mode?: NetworkMode;
}
type deviceID = {
  name: string;
  IP: string;
  Port: number;
}

interface ConnectionContextValue {
  ip: string;
  setIp: (ip: string) => void;
  port: string;
  setPort: (port: string) => void;
  devicesInNetwork: deviceID[];
  deviceList: string[];
  setDeviceInNetwork: (devices: deviceID[] | ((previous: deviceID[]) => deviceID[])) => void;
  netMode: NetworkMode;
  streamMode: StreamMode;
  isConnected: boolean;
  isConnecting: boolean;
  preferencesReady: boolean;
  connectionError: string;
  telemetry: TelemetryData;
  audioHistory: SensorSample[];
  lightHistory: SensorSample[];
  vibrationHistory: SensorSample[]
  discoverDevice: () => void;
  requestDeviceList: () => void;
  selectDeviceFromList: (name: string) => void;
  toggleConnection: () => void;
  setNetworkMode: (mode: NetworkMode) => void;
  setStreamMode: (mode: StreamMode) => void;
  clearSensorHistory: () => void;
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

type SensorSample = {
  value: number;
  date: string;
  label?: string;
  labelTextStyle?: { color: string; width: number };
};

const DEFAULT_PROFILES: SavedProfiles = {
  LAN: { host: 'waiting', port: '8080' },
  WAN: { host: '', port: '8083' },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseDeviceIdPayload(payload: unknown): deviceID | null {
  if (!isRecord(payload)) {
    return null;
  }

  const fields = Object.fromEntries(
    Object.entries(payload).map(([key, value]) => [key.toLowerCase(), value]),
  );
  const name = fields.name;
  const ip = fields.lanip ?? fields.lan_ip ?? fields.ip;
  const portValue = fields.lanport ?? fields.lan_port ?? fields.port;
  const port =
    typeof portValue === 'number' || typeof portValue === 'string'
      ? Number(portValue)
      : Number.NaN;

  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof ip !== 'string' ||
    !ip.trim() ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    return null;
  }

  return { name: name.trim(), IP: ip.trim(), Port: port };
}

function parseSavedProfile(value: unknown, fallback: EndpointProfile): EndpointProfile {
  if (!isRecord(value) || typeof value.host !== 'string') {
    return { ...fallback };
  }

  const port = String(value.port ?? fallback.port);
  const parsedPort = Number(port);
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    return { ...fallback };
  }

  return { host: value.host, port };
}

function toTransportProfiles(profiles: SavedProfiles): TransportProfiles {
  return {
    LAN: { host: profiles.LAN.host, port: Number(profiles.LAN.port) },
    WAN: { host: profiles.WAN.host, port: Number(profiles.WAN.port) },
  };
}

function getValidEndpoint(profile: EndpointProfile) {
  const host = profile.host.trim();
  const port = Number(profile.port);
  if (!host || host === 'waiting' ||
      !Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }
  return { host, port };
}

export function parseTelemetryPayload(payload: string): TelemetryData {
  const parsed: unknown = JSON.parse(payload);
  if (!isRecord(parsed)) {
    throw new Error('Telemetry payload must be a JSON object');
  }

  const values = [
    parsed.ts,
    parsed.audio_db ?? parsed.audio,
    parsed.light_lm,
    parsed.vib_mm ?? parsed.vib_mms ?? parsed.vibrate,
  ].map(value => {
    if (typeof value !== 'number' && typeof value !== 'string') {
      return Number.NaN;
    }
    return Number(value);
  });

  if (values.some(value => !Number.isFinite(value))) {
    throw new Error('Telemetry payload is missing valid sensor values');
  }

  return {
    ts: values[0],
    audio: values[1],
    light_lm: values[2],
    vibrate: values[3],
    ...(typeof parsed.room_state === 'string' ? { room_state: parsed.room_state } : {}),
    ...(parsed.net_mode === 'LAN' || parsed.net_mode === 'WAN'
      ? { net_mode: parsed.net_mode }
      : {}),
  };
}

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<SavedProfiles>(DEFAULT_PROFILES);
  const [netMode, setNetModeState] = useState<NetworkMode>('LAN');
  const [streamMode, setStreamModeState] = useState<StreamMode>('live');
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [telemetry, setTelemetry] = useState<TelemetryData>({
    ts: 0,
    audio: 0,
    light_lm: 0,
    vibrate: 0,
  });
  const clientRef = useRef<SSFSClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = new SSFSClient(toTransportProfiles(DEFAULT_PROFILES));
  }
  const sampleCountRef = useRef(0);
  const streamModeRef = useRef<StreamMode>(streamMode);
  const generationRef = useRef(0);
  const [audioHistory, setAudioHistory] = useState<SensorSample[]>([]);
  const [lightHistory, setLightHistory] = useState<SensorSample[]>([]);
  const [vibrationHistory, setVibrationHistory] = useState<SensorSample[]>([]);
  const [devicesInNetwork, setDeviceInNetwork] = useState<deviceID[]>([]);

  useEffect(() => {
    let cancelled = false;

    const loadSettings = async () => {
      try {
        const saved = await AsyncStorage.getItem(SETTINGS_KEY);
        if (saved && !cancelled) {
          const value: unknown = JSON.parse(saved);
          if (isRecord(value)) {
            const storedProfiles = isRecord(value.profiles) ? value.profiles : {};
            const savedWanProfile = parseSavedProfile(
              storedProfiles.WAN,
              DEFAULT_PROFILES.WAN,
            );
            const loadedProfiles: SavedProfiles = {
              LAN: parseSavedProfile(storedProfiles.LAN, DEFAULT_PROFILES.LAN),
              WAN:
                savedWanProfile.port === '8081'
                  ? { ...savedWanProfile, port: DEFAULT_PROFILES.WAN.port }
                  : savedWanProfile,
            };
            const loadedMode: NetworkMode =
              value.netMode === 'WAN' ? 'WAN' : 'LAN';
            setProfiles(loadedProfiles);
            setNetModeState(loadedMode);
            const client = clientRef.current;
            if (client) {
              client.setEndpoint('LAN', {
                host: loadedProfiles.LAN.host,
                port: Number(loadedProfiles.LAN.port),
              });
              client.setEndpoint('WAN', {
                host: loadedProfiles.WAN.host,
                port: Number(loadedProfiles.WAN.port),
              });
              client.switchMode(loadedMode);
            }
          }
        }
      } catch (error) {
        console.error('Unable to load saved connection settings:', error);
        if (!cancelled) {
          setConnectionError('Unable to load saved connection settings.');
        }
      } finally {
        if (!cancelled) {
          setPreferencesReady(true);
        }
      }
    };

    loadSettings();
    return () => {
      cancelled = true;
      generationRef.current += 1;
      zeroconf.stop();
      zeroconf.removeAllListeners();
      clientRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!preferencesReady) {
      return;
    }

    AsyncStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ profiles, netMode }),
    ).catch(error => {
      console.error('Unable to save connection settings:', error);
      setConnectionError('Unable to save connection settings.');
    });
  }, [netMode, preferencesReady, profiles]);

  const createTransportHandlers = (generation: number): TransportHandlers => ({
    onConnect: () => {
      if (generation !== generationRef.current) {
        return;
      }
      setIsConnecting(false);
      setIsConnected(true);
      setConnectionError('');
      clientRef.current?.sendCommand({
        cmd: 'STREAM',
        mode: streamModeRef.current,
      });
      clientRef.current?.sendCommand({
        cmd: 'SET_TIME',
        ts: Math.floor(Date.now() / 1000),
      });
      if (netMode === 'WAN') {
        setDeviceInNetwork([]);
        clientRef.current?.sendCommand({ cmd: 'requestList' });
      }
    },
    onTelemetry: (_packet, rawLine) => {
      if (generation !== generationRef.current) {
        return;
      }
      const payload: unknown = JSON.parse(rawLine);
      const device = parseDeviceIdPayload(payload);
      if (device) {
        setDeviceInNetwork(previous => [
          ...previous.filter(existing => existing.name !== device.name),
          device,
        ]);
        return;
      }
      if (
        isRecord(payload) &&
        (payload.type === 'node_list_complete' ||
          payload.type === 'sensor_server_ip')
      ) {
        return;
      }

      const parsed = parseTelemetryPayload(rawLine);
      setTelemetry(parsed);
      const timestamp = new Date(parsed.ts * 1000);
      const sampleNumber = ++sampleCountRef.current;
      const labelProps: Pick<SensorSample, 'label' | 'labelTextStyle'> =
        sampleNumber % 48 === 0
          ? {
              label: timestamp.toLocaleDateString('en', {
                day: '2-digit',
                month: 'short',
              }),
              labelTextStyle: { color: 'lightgray', width: 60 },
            }
          : {};
      const date = timestamp.toISOString();
      if (streamModeRef.current === 'memory') {
        setAudioHistory(previous => [
          ...previous,
          { value: parsed.audio, date, ...labelProps },
        ]);
        setLightHistory(previous => [
          ...previous,
          { value: parsed.light_lm, date, ...labelProps },
        ]);
        setVibrationHistory(previous => [
          ...previous,
          { value: parsed.vibrate, date, ...labelProps },
        ]);
      }
    },
    onParseError: (rawLine, error) => {
      if (generation !== generationRef.current) {
        return;
      }
      if (rawLine.trim() === 'HISTORY_COMPLETE') {
        streamModeRef.current = 'live';
        setStreamModeState('live');
        return;
      }
      console.error('Error parsing server data:', error, rawLine);
    },
    onError: error => {
      if (generation !== generationRef.current) {
        return;
      }
      setIsConnecting(false);
      setIsConnected(false);
      setConnectionError(`Socket error: ${error.message}`);
    },
    onClose: () => {
      if (generation !== generationRef.current) {
        return;
      }
      setIsConnecting(false);
      setIsConnected(false);
    },
  });

  const updateCurrentProfile = (field: 'host' | 'port', value: string) => {
    setProfiles(previous => ({
      ...previous,
      [netMode]: { ...previous[netMode], [field]: value },
    }));
  };

  const requestDeviceList = () => {
    if (netMode !== 'WAN') {
      setConnectionError('Switch to WAN mode to request relay devices.');
      return;
    }
    if (!isConnected) {
      setConnectionError('Connect to the WAN relay before requesting devices.');
      return;
    }

    const client = clientRef.current;
    if (!client) {
      setConnectionError('Connection client is unavailable.');
      return;
    }

    setDeviceInNetwork([]);
    setConnectionError('');
    client.sendCommand({ cmd: 'requestList' });
  };

  const selectDeviceFromList = (name: string) => {
    const selectedDevice = devicesInNetwork.find(
      device => String(device.name) === name,
    );
    if (!selectedDevice) {
      setConnectionError(`Could not find device "${name}" in the network list.`);
      return;
    }

    const host = String(selectedDevice.IP).trim();
    const port = Number(selectedDevice.Port);
    if (
      !host ||
      host === 'undefined' ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      setConnectionError(`Device "${name}" has an invalid LAN endpoint.`);
      return;
    }

    setProfiles(previous => ({
      ...previous,
      LAN: { host, port: String(port) },
    }));
    clientRef.current?.setEndpoint('LAN', { host, port });
    setConnectionError('');
  };

  const discoverDevice = () => {
    zeroconf.stop();
    zeroconf.removeAllListeners();
    setConnectionError('');

    zeroconf.on('resolved', service => {
      const ipv4 = service.addresses?.find(
        (address: string) => address.includes('.') && !address.includes(':'),
      );

      if (ipv4) {
        setProfiles(previous => ({
          ...previous,
          LAN: { host: ipv4, port: String(service.port) },
        }));
        if (service.name.startsWith('TestRig')) {
          zeroconf.stop();
        }
      }
    });

    zeroconf.on('error', error => {
      const message = String(error);
      setConnectionError(`Device discovery failed: ${message}`);
      console.error('mDNS scan error:', error);
    });

    zeroconf.scan('ssfs', 'tcp', 'local.');
  };

  const toggleConnection = () => {
    const client = clientRef.current;
    if (!client) {
      setConnectionError('Connection client is unavailable.');
      return;
    }

    if (isConnected || isConnecting) {
      generationRef.current += 1;
      client.disconnect();
      setIsConnected(false);
      setIsConnecting(false);
      setConnectionError('');
      return;
    }

    if (!preferencesReady) {
      setConnectionError('Connection settings are still loading.');
      return;
    }

    const endpoint = getValidEndpoint(profiles[netMode]);
    if (!endpoint) {
      setConnectionError('Enter a valid host and port for this network profile.');
      return;
    }

    setConnectionError('');
    sampleCountRef.current = 0;
    client.setEndpoint(netMode, endpoint);
    const generation = ++generationRef.current;
    setIsConnecting(true);
    try {
      client.connect(createTransportHandlers(generation));
    } catch (error) {
      setIsConnecting(false);
      setConnectionError(`Unable to connect: ${String(error)}`);
      console.error('Socket connection failed:', error);
    }
  };

  const setNetworkMode = (mode: NetworkMode) => {
    if (mode === netMode) {
      return;
    }

    const wasActive = isConnected || isConnecting;
    setNetModeState(mode);
    const client = clientRef.current;
    if (!client) {
      return;
    }

    if (!wasActive) {
      client.switchMode(mode);
      return;
    }

    const endpoint = getValidEndpoint(profiles[mode]);
    if (!endpoint) {
      generationRef.current += 1;
      client.disconnect();
      client.switchMode(mode);
      setIsConnected(false);
      setIsConnecting(false);
      setConnectionError('Enter a valid host and port for this network profile.');
      return;
    }

    client.setEndpoint(mode, endpoint);
    const generation = ++generationRef.current;
    setIsConnecting(true);
    setConnectionError('');
    client.switchMode(mode, createTransportHandlers(generation), true);
  };

  const setStreamMode = (mode: StreamMode) => {
    streamModeRef.current = mode;
    setStreamModeState(mode);
    if (isConnected) {
      clientRef.current?.sendCommand({ cmd: 'STREAM', mode });
    }
  };

  const clearSensorHistory = () => {
    setAudioHistory([]);
    setLightHistory([]);
    setVibrationHistory([]);
    sampleCountRef.current = 0;
  };

  const currentProfile = profiles[netMode];
  const deviceList = devicesInNetwork.map(device => String(device.name));

  return (
    <ConnectionContext.Provider
      value={{
        ip: currentProfile.host,
        setIp: value => updateCurrentProfile('host', value),
        port: currentProfile.port,
        setPort: value => updateCurrentProfile('port', value),
        netMode,
        streamMode,
        isConnected,
        isConnecting,
        preferencesReady,
        connectionError,
        telemetry,
        discoverDevice,
        requestDeviceList,
        selectDeviceFromList,
        toggleConnection,
        setNetworkMode,
        setStreamMode,
        clearSensorHistory,
        audioHistory,
        lightHistory,
        vibrationHistory,
        devicesInNetwork,
        setDeviceInNetwork,
        deviceList,
      }}>
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  const context = useContext(ConnectionContext);
  if (!context) {
    throw new Error('useConnection must be used within ConnectionProvider');
  }
  return context;
}
