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
  audioHistory: SensorSample[];
  lightHistory: SensorSample[];
  vibrationHistory: SensorSample[];
  discoverDevice: () => void;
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



export function parseTelemetryPayload(payload: string): TelemetryData {
  const parsed: unknown = JSON.parse(payload);

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Telemetry payload must be a JSON object');
  }

  const data = parsed as Record<string, unknown>;
  const values = [
    data.ts,
    data.audio ?? data.audio_db,
    data.light_lm,
    data.vibrate ?? data.vib_mms,
  ].map(Number);

  

  if (values.some(value => !Number.isFinite(value))) {
    throw new Error('Telemetry payload is missing valid sensor values');
  }

      return {
      ts: values[0],
      audio: values[1],
      light_lm: values[2],
      vibrate: values[3],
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
  const streamModeRef = useRef<StreamMode>(streamMode);

  const [audioHistory, setAudioHistory] = useState<SensorSample[]>([]);
const [lightHistory, setLightHistory] = useState<SensorSample[]>([]);
const [vibrationHistory, setVibrationHistory] = useState<SensorSample[]>([]);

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
        const nowEphochSec = Math.floor(Date.now());
        client.write(JSON.stringify({cmd:'SET_TIME',ts:nowEphochSec}) + '\n')
      },
    );

    client.on('data', data => {
      receiveBufferRef.current += data.toString();
      const lines = receiveBufferRef.current.split('\n');
      receiveBufferRef.current = lines.pop() ?? '';
      const audioBatch: SensorSample[] = [];
      const lightBatch: SensorSample[] = [];
      const vibrationBatch: SensorSample[] = [];

      for (const line of lines) {
        const payload = line.trim();
        if (!payload) {
          continue;
        }

        if (payload === 'HISTORY_COMPLETE') {
          streamModeRef.current = 'live';
          setStreamModeState('live');
          continue;
        }

        try {
          const parsed = parseTelemetryPayload(payload);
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
            audioBatch.push({ value: parsed.audio, date, ...labelProps });
            lightBatch.push({ value: parsed.light_lm, date, ...labelProps });
            vibrationBatch.push({ value: parsed.vibrate, date, ...labelProps });
          }
        } catch (error) {
          console.error('Error parsing server data:', error);
        }
      }

      if (audioBatch.length) {
        setAudioHistory(previous => [...previous,...audioBatch]);
      }
      if (lightBatch.length) {
        setLightHistory(previous => [...previous, ...lightBatch]);
      }
      if (vibrationBatch.length) {
        setVibrationHistory(previous => [...previous, ...vibrationBatch]);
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
    streamModeRef.current = mode;
    setStreamModeState(mode);
    sendCommand({cmd: 'STREAM_MODE', mode});
  };

  const clearSensorHistory = () => {
    setAudioHistory([]);
    setLightHistory([]);
    setVibrationHistory([]);
    sampleCountRef.current = 0;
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
        clearSensorHistory,
        audioHistory,
        lightHistory,
        vibrationHistory,
        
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
