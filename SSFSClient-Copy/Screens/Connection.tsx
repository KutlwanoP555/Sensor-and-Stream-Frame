import React from 'react';
import {
  Button,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  type NavigationProp,
  type ParamListBase,
} from '@react-navigation/native';
import {useConnection} from './ConnectionContext';

export default function Connection({
  navigation,
}: {
  navigation: NavigationProp<ParamListBase>;
}) {
  const {
    ip,
    setIp,
    port,
    setPort,
    netMode,
    isConnected,
    connectionError,
    discoverDevice,
    toggleConnection,
    setNetworkMode,
    setStreamMode,
  } = useConnection();

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>SSFS Connection</Text>

      <View style={styles.connectionBox}>
        <View style={styles.inputRow}>
          <View style={styles.hostIp}>
            <Text style={styles.label}>Host IP</Text>
            <TextInput
              style={styles.input}
              value={ip}
              onChangeText={setIp}
              autoCapitalize="none"
              keyboardType="url"
              placeholder="192.168.1.100"
              placeholderTextColor="#94A3B8"
            />
          </View>
          <View style={styles.port}>
            <Text style={styles.label}>Port</Text>
            <TextInput
              style={styles.input}
              value={port}
              onChangeText={setPort}
              keyboardType="number-pad"
            />
          </View>
        </View>

        <View style={styles.toggleRow}>
          <Text style={styles.label}>Network Mode</Text>
          <View style={styles.pillContainer}>
            {(['LAN', 'WAN'] as const).map(mode => (
              <TouchableOpacity
                key={mode}
                style={[
                  styles.pillSegment,
                  netMode === mode && styles.pillSegmentActive,
                ]}
                onPress={() => setNetworkMode(mode)}>
                <Text style={styles.pillText}>{mode}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.buttonLayout}>
          <Button
            title={isConnected ? 'Disconnect' : 'Connect'}
            onPress={toggleConnection}
          />
          <Button title="Search" onPress={discoverDevice} />
        </View>

        <Text style={styles.status}>
          {isConnected ? 'Connected to device' : 'Not connected'}
        </Text>
        {connectionError ? (
          <Text style={styles.error}>{connectionError}</Text>
        ) : null}
      </View>
    <View style={styles.screenMargin}>
      <Button
        title="Go to Live Dashboard"
        onPress={() => navigation.navigate('Live')}
      />
      </View>
      <View style={styles.screenMargin} >
      <Button
        
        title="Go to Memory Dashboard"
        onPress={() => {setStreamMode('memory');navigation.navigate('Memory')}}
        />
    </View>
    <Button
      title='Go to GraphandLive'
      onPress={() => {setStreamMode('memory');navigation.navigate('GraphandLive')}}
    />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#192748',
  },
  title: {
    color: '#b9c3c5',
    fontSize: 22,
    fontWeight: '600',
    marginTop: 32,
  },
  connectionBox: {
    marginTop: 24,
    width: '90%',
    padding: 18,
    backgroundColor: '#0a0e14',
    borderRadius: 10,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  hostIp: {
    flex: 3,
  },
  port: {
    flex: 1,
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
    height: 42,
  },
  toggleRow: {
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 4,
  },
  pillSegment: {
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 20,
  },
  pillSegmentActive: {
    backgroundColor: '#2563EB',
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
  },
  buttonLayout: {
    marginTop: 24,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  status: {
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: 16,
  },
  error: {
    color: '#FCA5A5',
    textAlign: 'center',
    marginTop: 8,
  },
  screenMargin:{
    marginTop: '20'
  }
});
