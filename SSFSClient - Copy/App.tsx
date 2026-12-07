import React, { useState, useRef, useEffect } from 'react';
import {
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Button,
  View,
  Image,
} from 'react-native';
import Tcpsocket from 'react-native-tcp-socket';
import Server from 'react-native-tcp-socket/lib/types/Server';
import Zeroconf from 'react-native-zeroconf';
const zeroconf = new Zeroconf();

export function discoverESP32s( onDeviceFound: (device: { name: string; ip: string; port: number }) => void) 
{

zeroconf.stop();
zeroconf.removeAllListeners();

zeroconf.on('resolved', (service) => {
    // Filter for IPv4 (Android often lists IPv6 first)
    const ipv4 = service.addresses?.find(
      (addr: string) => addr.includes('.') && !addr.includes(':')
    );

    if (ipv4) {
      onDeviceFound({
        name: service.name, // Your unique MDNS.begin() name (e.g., "testrig-1")
        ip: ipv4,           // e.g., "192.168.1.45"
        port: service.port, // e.g., 8080
      });
    }
  });

  zeroconf.on('error', (err) => {
    console.error('mDNS Scan Error:', err);
  });

  zeroconf.scan('ssfs', 'tcp', 'local.');

}

interface TelemetryData {
  audio: number;
  light_lm: number;
  vibrate: number;
}

export function parseTelemetryPayload(payload: string): TelemetryData {
  const parsed: unknown = JSON.parse(payload);

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('audio' in parsed) ||
    !('light_lm' in parsed) ||
    !('vibrate' in parsed)
  ) {
    throw new Error('Telemetry payload is missing required fields');
  }

  const { audio, light_lm, vibrate } = parsed as Record<string, unknown>;
  const values = [audio, light_lm, vibrate].map(Number);

  if (values.some(value => !Number.isFinite(value))) {
    throw new Error('Telemetry payload contains invalid values');
  }

  return {
    audio: values[0],
    light_lm: values[1],
    vibrate: values[2],
  };
}

export default function App() {
  console.log('App component rendered');
  const [IP, setIP] = useState('waiting');
  const [Port, setPort] = useState('<==');
  const [netMode, setNetMode] = useState<'LAN' | 'WAN'>('LAN');
  const [isConnected, setIsConnected] = useState(false);
  const [connectionTitle, setConnectionTitle] = useState('Connect');
  const [audio, setAudio] = useState(0);
  const [light, setLight] = useState(0);
  const [vibration, setVibration] = useState(0);
  const clientRef = useRef<Tcpsocket.Socket | null>(null);
  const receiveBufferRef = useRef('');
  const [streamMode, setStreamMode] = useState<'live'|'memory'>('live')
  
  // Clean up open socket when the screen unmounts or reloads
useEffect(() => {
  return () => {
    if (clientRef.current) {
      clientRef.current.destroy();
    }
  };
}, []);

const handleSearchPress = () =>{
  discoverESP32s((device) =>{
    setIP(device.ip);
    setPort(String(device.port));

    if (device.name.startsWith('TestRig')) {
  
  zeroconf.stop();
  zeroconf.removeAllListeners();
}
  }); 
}

const handleSwitchStream = () =>{
  if(streamMode === 'live'){
    sendCommand({ cmd: 'STREAM_MODE', mode: 'live' });
    console.log('live logic');
  }
  if(streamMode === 'memory'){
    sendCommand({ cmd: 'STREAM_MODE', mode: 'memory' });
    console.log('memory logic');
  }
}

const sendCommand = (payload: object) => {
  if (isConnected && clientRef.current) {
    clientRef.current.write(JSON.stringify(payload) + '\n');
    console.log('made it in SendCommand');
  } else {
    return;
  }
};

// TCPSocket connection logic 

const handleConnectPress = () => {   
  // 1 Disconnect existing socket if connected
  if (isConnected && clientRef.current) {
    clientRef.current.destroy();
    clientRef.current = null;
    receiveBufferRef.current = '';
    setIsConnected(false);
    setConnectionTitle('Connect');
    console.log('Disconnected from server');
    return;
  }
  
  // 2. Connect to the mock server

  receiveBufferRef.current = '';
const client = Tcpsocket.createConnection(
    { host: IP, port: parseInt(Port) },
    () => {
      console.log('Connected to server');
      setIsConnected(true);
      setConnectionTitle('Disconnect');
      client.write('Hello from React Native client!\n');
    } );

  client.on('data', (data) => {
    receiveBufferRef.current += data.toString();
    const lines = receiveBufferRef.current.split('\n');
    receiveBufferRef.current = lines.pop() ?? '';

    for (const line of lines) {
      const payload = line.trim();
      if (!payload) {
        continue;
      }

      try {
        const parsedData = parseTelemetryPayload(payload);
        setAudio(parsedData.audio);
        setLight(parsedData.light_lm);
        setVibration(parsedData.vibrate);
      } catch (error) {
        console.error('Error parsing server data:', error);
      }
    }
  }); 

  client.on('error', (error) => {
    console.error('Socket error:', error);
    setIsConnected(false);
  });

  client.on('close', () => {
    console.log('Connection closed');
    receiveBufferRef.current = '';
    setIsConnected(false);
  });

  clientRef.current = client;
};

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Header Container */}
      <View style={styles.header}>
        <Text style={styles.counterText}>SSFS CONNECTION dashboard</Text>
      </View> 
        <View style={styles.connectionBox}>
          <View style={styles.Inputrow}>
            <View style={styles.HostIp}>
              <Text style={styles.label}>Host IP</Text>
              <TextInput
                style={styles.input}
                value={IP}
                onChangeText={setIP}
              />
            </View>
            <View style={styles.Port}>
              <Text style={styles.label}>Port</Text>
              <TextInput
                style={styles.input}
                value={Port}
                onChangeText={setPort}
              />
            </View>
            
          </View>
            <View style={styles.toggleRow}>
              <Text style={styles.label}>     Network Mode   </Text>
              <View style={styles.pillContainer}>
                <TouchableOpacity
                  style={[
                    styles.pillSegment,
                    netMode === 'LAN' && styles.pillSegmentActive,
                  ]}
                  onPress={() => {setNetMode('LAN');sendCommand({ cmd: 'SET_MODE', mode: 'LAN' });}}>

                  <Text
                    style={[styles.pillText, netMode === 'LAN' && styles.pillTextActive,]}
                   >   LAN </Text>
                
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.pillSegment,
                    netMode === 'WAN' && styles.pillSegmentActive,
                  ]}
                  onPress={() => {setNetMode('WAN');sendCommand({ cmd: 'SET_MODE', mode: 'WAN' });}}>


                  <Text
                    style={[
                      styles.pillText,
                      netMode === 'WAN' && styles.pillTextActive,
                    ]}> WAN </Text>
                  
                </TouchableOpacity>
              </View>
            </View>


            <View style={styles.buttonLayout}>
              <Button title= {connectionTitle}
              onPress={handleConnectPress}
              />
              <Button title="Search"
              onPress={handleSearchPress}
              />
            </View>
          </View>

          <View style={styles.displayBox}>
            <View style={[styles.ImageContainer]}> 
              <Image source={require('./images/Light.jpg')}
              style={{ width: '100%', height: '100%', alignSelf: 'center', borderRadius: 20, } } />
            </View>
            <View>  
              <Text style={styles.DataText}>
                Light: {light} lm
              </Text>
            </View>
          </View>


          <View style={styles.displayBox}>
            <View style={[styles.ImageContainer]}> 
              <Image source={require('./images/Audio.jpg')}
              style={{ width: '100%', height: '100%', alignSelf: 'center', borderRadius: 20, } } />
            </View>
            <View>  
              <Text style={[styles.DataText, {color: 'green', fontSize: 24, fontWeight: '500', marginTop: 30, alignSelf: 'center', marginLeft: 20}]}>
                Audio: {audio} dB
              </Text>
            </View> 
          </View>


          <View style={styles.displayBox}>
            <View style={[styles.ImageContainer]}> 
              <Image source={require('./images/Vibration.jpg')}
              style={{ width: '100%', height: '100%', alignSelf: 'center', borderRadius: 20, } } />
            </View>
            <View>  
              <Text style={[styles.DataText, {color: 'cyan', fontSize: 24, fontWeight: '500', marginTop: 30, alignSelf: 'center', marginLeft: 20}]}>
                Vibration: {vibration} mm/s
              </Text>
            </View>
          </View>

          <View style={styles.pillContainer}>
            <TouchableOpacity style={[styles.pillSegment, streamMode === 'live' && styles.pillSegmentActive,

            ]}onPress={()=> {setStreamMode('live');handleSwitchStream;sendCommand({ cmd: 'STREAM_MODE', mode: 'live' });}}>
              <Text
                    style={[
                      styles.pillText,
                      streamMode === 'live' && styles.pillTextActive,
               ]}> Live Stream </Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.pillSegment, streamMode === 'memory' && styles.pillSegmentActive,

            ]}onPress={ ()=> {setStreamMode('memory');handleSwitchStream; sendCommand({ cmd: 'STREAM_MODE', mode: 'memory' });}}>
              <Text
                    style={[
                      styles.pillText,
                      streamMode === 'memory' && styles.pillTextActive,
               ]}> Memory Stream </Text>
            </TouchableOpacity>
          </View>

      </SafeAreaView>

  
  );

  
}
 

// Stylesheet for the app
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#192748',
    marginTop: 0,
    alignItems: 'center',
  },
  header: {
    paddingTop: 50,
    paddingBottom: 0,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  connectionBox: {
    marginTop: 20,
    width: '90%',
    height: 220,
    backgroundColor: '#0a0e14',
    borderRadius: 10,
  },
  counterText: {
    color: '#b9c3c5',
    fontSize: 18,
    fontWeight: '500',
  },
  button: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 10,
    elevation: 3,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
    marginTop: 20,
    alignSelf: 'center',
  },

  Inputrow: {
    width: '90%',
    alignSelf: 'center',
   flexDirection: 'row',
   gap: 10,
   marginBottom: 20,
   marginTop: 20,
  },

  HostIp: {
    flex: 3,
    height: 40,
  },
  Port: {
    flex: 1,
    height: 40,
  },
  label: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 5,
  },

  input: {
    backgroundColor: '#1E293B',
    color: '#FFFFFF',
    paddingHorizontal: 10,
    borderRadius: 5,
    height: 40,
  },


  //LAN/WAN Toggle---------------------------------------------------

  toggleRow: {
    width: '50%',
    marginTop: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },


  modeSection: {
    width: '50%',
    marginTop: 20,
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillSelection: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 5,
    borderRadius: 20,
  },
  pillSegment: {
    flex: 2,
    width: '50%',
    alignItems: 'center',
    paddingVertical: 5,
    borderRadius: 20,
  },
  pillSegmentActive: {
    backgroundColor: '#2563EB',
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
  }, 
  pillTextActive: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
//Connection Button---------------------------------------------------

  ConnectButton: {
    marginTop: 10,
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 10,
    alignSelf: 'center',
  },
  ConnectButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },

  buttonLayout: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '50%',
    alignSelf: 'center',
  },
//Data Display---------------------------------------------------------
  displayBox: {
    flexDirection: 'row',
    marginTop: 20,
    width: '90%',
    height: 125,
    backgroundColor: '#0a0e14',
    borderRadius: 10,

  },

  ImageContainer: {
    
    marginTop: 20,
    marginBottom: 20,
    width: '30%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    marginLeft: 10,
  },

  DataText: {
    flex: 3,
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '500',
    marginTop: 30,
    alignSelf: 'center',
    marginLeft: 20,
  },

});