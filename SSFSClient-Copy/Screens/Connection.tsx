import React from 'react';
import { useState } from 'react';
import {
  Button,
  ScrollView,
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
import {SafeAreaView} from 'react-native-safe-area-context';
import { SelectList } from 'react-native-dropdown-select-list';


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
    isConnecting,
    preferencesReady,
    connectionError,
    discoverDevice,
    toggleConnection,
    setNetworkMode,
    setStreamMode,
    requestDeviceList,
    selectDeviceFromList,
    clearSensorHistory,
    deviceList,
  } = useConnection();

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>SSFS Connection</Text>

        <View style={styles.connectionBox}>
          <View style={styles.inputRow}>
            <View style={styles.hostIp}>
              <Text style={styles.label}>
                {netMode === 'LAN' ? 'LAN host IP' : 'WAN relay host'}
              </Text>
              <TextInput
                style={styles.input}
                value={ip}
                onChangeText={setIp}
                editable={preferencesReady}
                autoCapitalize="none"
                keyboardType="url"
                placeholder={netMode === 'LAN' ? '192.168.1.100' : 'relay host IP'}
                placeholderTextColor="#94A3B8"
              />
            </View>
            <View style={styles.port}>
              <Text style={styles.label}>Port</Text>
              <TextInput
                style={styles.input}
                value={port}
                onChangeText={setPort}
                editable={preferencesReady}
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
                  onPress={() => setNetworkMode(mode)}
                  disabled={!preferencesReady}>
                  <Text style={styles.pillText}>{mode}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.buttonLayout}>
            <Button
              title={isConnecting ? 'Cancel' : isConnected ? 'Disconnect' : 'Connect'}
              onPress={toggleConnection}
              disabled={!preferencesReady}
            />
            <Button
              title="Search LAN"
              onPress={discoverDevice}
              disabled={!preferencesReady}
            />
          </View>

          <Text style={styles.status}>
            {isConnected ? 'Connected to device' : 'Not connected'}
          </Text>
          {connectionError ? (
            <Text style={styles.error}>{connectionError}</Text>
          ) : null}
        </View>

        <View style={styles.connectionBox}>
          <View style={styles.deviceListHeader}>
            <Text style={styles.label}>Available devices</Text>
            <Button
              title="Refresh"
              onPress={requestDeviceList}
              disabled={netMode !== 'WAN' || !isConnected}
            />
          </View>
          {deviceList.length === 0 ? (
            <Text style={styles.deviceListHint}>
              {netMode !== 'WAN'
                ? 'Select WAN mode to discover relay devices.'
                : !isConnected
                  ? 'Connect to the relay to load registered devices.'
                  : 'No registered devices received. Ensure an ESP32 is connected, then refresh.'}
            </Text>
          ) : null}
          <SelectList
            setSelected={(name: string) => selectDeviceFromList(name)}
            data={deviceList}
            placeholder="Select a device"
            searchPlaceholder="Search devices"
            notFoundText="No matching devices"
            maxHeight={240}
            boxStyles={styles.deviceSelect}
            inputStyles={styles.deviceSelectText}
            dropdownStyles={styles.deviceDropdown}
            dropdownItemStyles={styles.deviceDropdownItem}
            dropdownTextStyles={styles.deviceDropdownText}
          />
        </View>


        <View style={[styles.buttonLayout, {justifyContent: 'space-between'}]}>

          <Button
            title="Go to Live Dash"
            onPress={() => navigation.navigate('Live')}
          />
          <Button
            title="Go to Graph Dash"
            onPress={() => {
              clearSensorHistory();
              setStreamMode('memory');
              navigation.navigate('GraphandLive');
            }}
          />

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#192748',
  },
  content: {
    alignItems: 'center',
    paddingBottom: 24,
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
  deviceSelect: {
    backgroundColor: '#1E293B',
    borderColor: '#475569',
    borderRadius: 8,
    minHeight: 46,
    alignItems: 'center',
  },
  deviceListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  deviceListHint: {
    color: '#94A3B8',
    fontSize: 13,
    marginBottom: 10,
  },
  deviceSelectText: {
    color: '#F8FAFC',
    fontSize: 15,
  },
  deviceDropdown: {
    backgroundColor: '#0F172A',
    borderColor: '#334155',
    borderRadius: 8,
    marginTop: 6,
  },
  deviceDropdownItem: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#334155',
    paddingVertical: 10,
  },
  deviceDropdownText: {
    color: '#E2E8F0',
    fontSize: 15,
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
