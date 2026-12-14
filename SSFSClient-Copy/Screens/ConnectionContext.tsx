import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Tcpsocket from 'react-native-tcp-socket';
import Zeroconf from 'react-native-zeroconf';


const zeroconf = new Zeroconf();

type NetworkMode = 'LAN' | 'WAN';
type StreamMode = 'live' | 'memory';

interface TelemetryData {
  ts: number;
  audio: number;
  light_lm: number;
  vibrate: number;
}

interface ParsedTelemetryData extends TelemetryData {
  source: StreamMode;
}

interface ConnectionContextValue {
  ip: string;
  setIp: (ip: string) => void;
  port: string;
  setPort: (port: string) => void;
  netMode: NetworkMode;
  streamMode: StreamMode;
  isConnected: boolean;
  connectionError: string;
  telemetry: TelemetryData;
  liveAudioHistory: SensorSample[];
  liveLightHistory: SensorSample[];
  liveVibrationHistory: SensorSample[];
  memoryAudioHistory: SensorSample[];
  memoryLightHistory: SensorSample[];
  memoryVibrationHistory: SensorSample[];
  discoverDevice: () => void;
  toggleConnection: () => void;
  setNetworkMode: (mode: NetworkMode) => void;
  setStreamMode: (mode: StreamMode) => void;
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

type SensorSample = {
  value: number;
  date: string;
  label?: string;
  labelTextStyle?: { color: string; width: number };
};



export function parseTelemetryPayload(payload: string): ParsedTelemetryData {
  const parsed: unknown = JSON.parse(payload);

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Telemetry payload must be a JSON object');
  }

  const data = parsed as Record<string, unknown>;
  const source = data.source ?? 'live';
  if (source !== 'live' && source !== 'memory') {
    throw new Error('Telemetry payload has an invalid source');
  }
  const values = [
    data.ts,
    data.audio,
    data.light_lm,
    data.vibrate,
  ].map(Number);

  if (values.some(value => !Number.isFinite(value))) {
    throw new Error('Telemetry payload is missing valid sensor values');
  }

  return {
      ts: values[0],
      audio: values[1],
      light_lm: values[2],
      vibrate: values[3],
      source,
    };
}

export function ConnectionProvider({children}: {children: ReactNode}) {
  const [ip, setIp] = useState('waiting');
  const [port, setPort] = useState('8080');
  const [netMode, setNetModeState] = useState<NetworkMode>('LAN');
  const [streamMode, setStreamModeState] = useState<StreamMode>('live');
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [telemetry, setTelemetry] = useState<TelemetryData>({
    ts: 0,
    audio: 0,
    light_lm: 0,
    vibrate: 0,
  });
  const socketRef = useRef<Tcpsocket.Socket | null>(null);
  const receiveBufferRef = useRef('');
  const sampleCountRef = useRef(0);

  const [liveAudioHistory, setLiveAudioHistory] = useState<SensorSample[]>([]);
  const [liveLightHistory, setLiveLightHistory] = useState<SensorSample[]>([]);
  const [liveVibrationHistory, setLiveVibrationHistory] = useState<SensorSample[]>([]);
  const [memoryAudioHistory, setMemoryAudioHistory] = useState<SensorSample[]>([]);
  const [memoryLightHistory, setMemoryLightHistory] = useState<SensorSample[]>([]);
  const [memoryVibrationHistory, setMemoryVibrationHistory] = useState<SensorSample[]>([]);

  useEffect(() => {
    return () => {
      zeroconf.stop();
      zeroconf.removeAllListeners();
      socketRef.current?.destroy();
    };
  }, []);

  const sendCommand = (payload: object) => {
    if (isConnected && socketRef.current) {
      socketRef.current.write(`${JSON.stringify(payload)}\n`);
    }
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
        setIp(ipv4);
        setPort(String(service.port));
        if (service.name.startsWith('TestRig')) {
          zeroconf.stop(); // stops once it finds the test rig, should remove when dealing with multiple devices
        }
      }
    });

    zeroconf.on('error', error => {
      const message = String(error);
      setConnectionError(`Device discovery failed: ${message}`);
      console.error('mDNS scan error:', error);
    });

    zeroconf.scan('ssfs', 'tcp', 'local.'); // looking for advertising devices
  };

  const toggleConnection = () => { // when connect button is pressed
    if (isConnected && socketRef.current) {
      socketRef.current.destroy();
      socketRef.current = null;
      receiveBufferRef.current = '';
      setIsConnected(false);
      setConnectionError('');
      return;
    }

    const parsedPort = Number(port);
    if (!ip.trim() || ip === 'waiting' || !Number.isInteger(parsedPort) ||
      parsedPort < 1 || parsedPort > 65535) {
      setConnectionError('Enter a valid host IP and port.');
      return;
    }

    setConnectionError('');
    receiveBufferRef.current = '';
    const client = Tcpsocket.createConnection(
      {host: ip.trim(), port: parsedPort},
      () => {
        setIsConnected(true);
        client.write(JSON.stringify({cmd: 'SET_MODE', mode: netMode})+'\n');
        client.write(JSON.stringify({cmd: 'STREAM_MODE', mode: streamMode})+'\n');
        const nowEphochSec = Math.floor(Date.now()/1000);
        client.write(JSON.stringify({cmd:'SET_TIME',ts:nowEphochSec}) + '\n')
      },
    );

    client.on('data', data => {
      receiveBufferRef.current += data.toString();
      const lines = receiveBufferRef.current.split('\n');
      receiveBufferRef.current = lines.pop() ?? '';
      const liveAudioBatch: SensorSample[] = [];
      const liveLightBatch: SensorSample[] = [];
      const liveVibrationBatch: SensorSample[] = [];
      const memoryAudioBatch: SensorSample[] = [];
      const memoryLightBatch: SensorSample[] = [];
      const memoryVibrationBatch: SensorSample[] = [];

      for (const line of lines) {
        const payload = line.trim();
        if (!payload) {
          continue;
        }

        try {
          const parsed = parseTelemetryPayload(payload);
          if (parsed.source === 'live') {
            setTelemetry(parsed);
          }
          const timestamp = new Date(parsed.ts * 1000);
          const sampleNumber =
            parsed.source === 'live' ? ++sampleCountRef.current : 0;
          const labelProps: Pick<SensorSample, 'label' | 'labelTextStyle'> =
            sampleNumber > 0 && sampleNumber % 48 === 0
              ? {
                  label: timestamp.toLocaleDateString('en', {
                    day: '2-digit',
                    month: 'short',
                  }),
                  labelTextStyle: { color: 'lightgray', width: 60 },
                }
              : {};
          const date = timestamp.toISOString();

          const audioSample = {value: parsed.audio, date, ...labelProps};
          const lightSample = {value: parsed.light_lm, date, ...labelProps};
          const vibrationSample = {value: parsed.vibrate, date, ...labelProps};
          if (parsed.source === 'live') {
            liveAudioBatch.push(audioSample);
            liveLightBatch.push(lightSample);
            liveVibrationBatch.push(vibrationSample);
          } else {
            memoryAudioBatch.push(audioSample);
            memoryLightBatch.push(lightSample);
            memoryVibrationBatch.push(vibrationSample);
          }
        } catch (error) {
          console.error('Error parsing server data:', error);
        }
      }

      if (liveAudioBatch.length) {
        setLiveAudioHistory(previous => [...previous, ...liveAudioBatch].slice(-500));
      }
      if (liveLightBatch.length) {
        setLiveLightHistory(previous => [...previous, ...liveLightBatch].slice(-500));
      }
      if (liveVibrationBatch.length) {
        setLiveVibrationHistory(previous => [...previous, ...liveVibrationBatch].slice(-500));
      }
      if (memoryAudioBatch.length) {
        setMemoryAudioHistory(previous => [...previous, ...memoryAudioBatch]);
      }
      if (memoryLightBatch.length) {
        setMemoryLightHistory(previous => [...previous, ...memoryLightBatch]);
      }
      if (memoryVibrationBatch.length) {
        setMemoryVibrationHistory(previous => [...previous, ...memoryVibrationBatch]);
      }
    });

    client.on('error', error => {
      setConnectionError(`Socket error: ${error.message}`);
      setIsConnected(false);
      if (socketRef.current === client) {
        socketRef.current = null;
      }
    });

    client.on('close', () => {
      receiveBufferRef.current = '';
      setIsConnected(false);
      if (socketRef.current === client) {
        socketRef.current = null;
      }
    });

    socketRef.current = client;
  };

  const setNetworkMode = (mode: NetworkMode) => {
    setNetModeState(mode);
    sendCommand({cmd: 'SET_MODE', mode});
  };

  const setStreamMode = (mode: StreamMode) => {
    setStreamModeState(mode);
    if (mode === 'memory') {
      setMemoryAudioHistory([]);
      setMemoryLightHistory([]);
      setMemoryVibrationHistory([]);
    }
    sendCommand({cmd: 'STREAM_MODE', mode});
  };

  return (
    <ConnectionContext.Provider
      value={{
        ip,
        setIp,
        port,
        setPort,
        netMode,
        streamMode,
        isConnected,
        connectionError,
        telemetry,
        discoverDevice,
        toggleConnection,
        setNetworkMode,
        setStreamMode,
        liveAudioHistory,
        liveLightHistory,
        liveVibrationHistory,
        memoryAudioHistory,
        memoryLightHistory,
        memoryVibrationHistory,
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
