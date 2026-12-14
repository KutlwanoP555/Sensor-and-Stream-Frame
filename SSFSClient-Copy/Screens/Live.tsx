import React from 'react';
import {
  Button,
  Image,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  type NavigationProp,
  type ParamListBase,
} from '@react-navigation/native';
import {useConnection} from './ConnectionContext';
import {Sparkline} from '../Sparkline';

export default function Live({
  navigation,
}: {
  navigation: NavigationProp<ParamListBase>;
}) {
  const {
    telemetry,
    setStreamMode,
    isConnected,
    liveAudioHistory,
    liveLightHistory,
    liveVibrationHistory,
  } = useConnection();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Live telemetry</Text>
        <Text style={styles.status}>
          {isConnected ? 'Connected' : 'Not connected'}
        </Text>
      </View>

      <View style={styles.displayBox}>
        <View style={styles.imageContainer}>
          <Image
            source={require('../images/Light.jpg')}
            style={styles.image}
          />
        </View>
        <Text style={styles.dataText}>Light: {telemetry.light_lm} lm</Text>
        <Sparkline
          data={liveLightHistory.map(sample => sample.value)}
          width={100}
          height={80}
          strokeColor="#ffffff"
        />
      </View>

      <View style={styles.displayBox}>
        <View style={styles.imageContainer}>
          <Image
            source={require('../images/Audio.jpg')}
            style={styles.image}
          />
        </View>
        <Text style={[styles.dataText, {color: 'green'}]}>
          Audio: {telemetry.audio} dB
        </Text>
        <Sparkline
          data={liveAudioHistory.map(sample => sample.value)}
          width={100}
          height={80}
          strokeColor="#05a20d"
          fillTopColor="#a1f0a8"
        />
      </View>

      <View style={styles.displayBox}>
        <View style={styles.imageContainer}>
          <Image
            source={require('../images/Vibration.jpg')}
            style={styles.image}
          />
        </View>
        <Text style={[styles.dataText, {color: 'cyan'}]}>
          Vibration: {telemetry.vibrate} mm/s
        </Text>
        <Sparkline
          data={liveVibrationHistory.map(sample => sample.value)}
          width={100}
          height={80}
          strokeColor="#43edf6"
        />
      </View>
{/*  
      <View style={styles.pillContainer}>
        <TouchableOpacity
          style={[
            styles.pillSegment,
            streamMode === 'live' && styles.pillSegmentActive,
          ]}
          onPress={() => setStreamMode('live')}>
          <Text style={styles.pillText}>Live Stream</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.pillSegment,
            streamMode === 'memory' && styles.pillSegmentActive,
          ]}
          onPress={() => setStreamMode('memory')}>
          <Text style={styles.pillText}>Memory Stream</Text>
        </TouchableOpacity>
      </View>
*/ }

      <View style={styles.buttonLayout}>
        <Button
          title="Connection"
          onPress={() => navigation.navigate('Connection')}
        />
        <Button
          title="Go to Memory"
          onPress={() => {
            setStreamMode('memory');
            navigation.navigate('Memory');
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#192748',
    alignItems: 'center',
  },
  header: {
    paddingTop: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  title: {
    color: '#b9c3c5',
    fontSize: 22,
    fontWeight: '600',
  },
  status: {
    color: '#FFFFFF',
    marginTop: 8,
  },
  displayBox: {
    flexDirection: 'row',
    marginTop: 20,
    width: '90%',
    height: 125,
    backgroundColor: '#0a0e14',
    borderRadius: 10,
  },
  imageContainer: {
    marginVertical: 20,
    width: '30%',
    backgroundColor: '#ffffff',
    borderRadius: 20,
    marginLeft: 10,
  },
  image: {
    width: '100%',
    height: '100%',
    alignSelf: 'center',
    borderRadius: 20,
  },
  dataText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '500',
    marginTop: 30,
    alignSelf: 'center',
    marginLeft: 18,
  },
  pillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 20,
  },
  pillSegment: {
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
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
  buttonLayout: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '80%',
  },
});
