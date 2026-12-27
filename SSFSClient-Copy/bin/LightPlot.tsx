import {useNavigation, type NavigationProp, type ParamListBase} from '@react-navigation/native';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { SensorGiftedChart } from '../Sparkline';
import { useState } from 'react';
import { useConnection } from './ConnectionContext';



export default function LightPlot(){
 
    const {lightHistory} = useConnection();

    return(
    <SafeAreaView style={styles.container}>
        <View style={styles.card}>
            <Text style={styles.title}> Light Trend</Text>
            <SensorGiftedChart values={lightHistory} color='#ffff'/>
        </View>
    </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
    flex: 1,
    backgroundColor: '#0f172a',
    padding: 16,
  },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
  },
  title: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
})