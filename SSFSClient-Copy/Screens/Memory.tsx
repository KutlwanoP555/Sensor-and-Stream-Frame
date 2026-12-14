import {useNavigation, type NavigationProp, type ParamListBase} from '@react-navigation/native';
import { 
    View,
    Button,
    StyleSheet,
    SafeAreaView,
    Text,
    Image,
    Pressable,
    
 } from 'react-native';
import React from 'react'
import {useConnection} from './ConnectionContext';
import { Sparkline, SensorGiftedChart } from '../Sparkline';


export default function Memory({
  navigation,
}: {
  navigation: NavigationProp<ParamListBase>;
}) {
  const {telemetry, streamMode, setStreamMode, isConnected} = useConnection();

  return(
    <SafeAreaView style={styles.container}>
            <View style={styles.header}>
              <Text style={styles.title}>Stored telemetry</Text>
              <Text style={styles.status}>
                {isConnected ? 'Connected' : 'Not connected'}
              </Text>
            </View>

    <View style={styles.displayBox}>
        <View style={styles.imageContainer}>
          <Pressable onPress={() => {/* handleLightMemoryPress */console.log("Presssed Button"), navigation.navigate('Lightplot')}}>
            <Image
              source={require('../images/Light.jpg')}
              style={styles.image}
            />

          </Pressable>
        </View>
        <Pressable onPress={() => {/* handleLightMemoryPress */console.log("Presssed Button"), navigation.navigate('Lightplot')}}>
          <Sparkline data={[20,   59, 45, 25, 24, 26, 28, 27, 29, 33, 38, 41, 45, 43, 46, 44, 51, 51]} fillBottomColor='black' strokeColor = '#ffffff' fillTopColor='#909090' />
        </Pressable>
       </View>

      <View style={styles.displayBox}>
        <View style={styles.imageContainer}>
          <Pressable onPress={() => {console.log('Pressed Audio'), navigation.navigate('AudioPlot')}}>
            <Image
              source={require('../images/Audio.jpg')}
              style={styles.image}
            />
          </Pressable>
        </View>
       <View>
        <Pressable onPress={() => {console.log('Pressed Audio'), navigation.navigate('AudioPlot') }}>
          <Sparkline data={[20, 50, 59, 45, 25, 24, 26, 28, 27, 29, 33, 38, 41, 45, 43, 46, 44, 51, 51]} fillBottomColor='black' strokeColor = '#05a20d' fillTopColor='#a1f0a8'/>
        </Pressable>
        </View>
      </View>


      
      <View style={styles.displayBox}>
        <View style={styles.imageContainer}>
          <Pressable onPress={() => {console.log("onpress"), navigation.navigate('VibrationPlot')}}>
          <Image
            source={require('../images/Vibration.jpg')}
            style={styles.image}
          />
          </Pressable>
        </View>
       <View>
        <Pressable onPress={() => {console.log("onpress"), navigation.navigate('VibrationPlot')}}>
          <Sparkline data={[20, 50, 59, 45, 25, 24, 26, 28, 27, 29, 33, 38, 41, 45, 43, 46, 44, 51, 51]} fillBottomColor='black'  />
        </Pressable>
        </View>
        
      </View>
    <View style={styles.buttonLayout}>
        <Button
          title="Connection"
          onPress={() => navigation.navigate('Connection')}
        />
        <Button
          title="Go to Live Stream"
          onPress={() => {
            setStreamMode('live');
            navigation.navigate('Live');
          }}
        />
    </View>
    </SafeAreaView>
);}

const styles=StyleSheet.create({
    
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
  
    buttonLayout: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '80%',
    borderRadius: '20%'
  },
    optionView:{
      marginTop: 20,
      backgroundColor: '#020d29',
      borderRadius: '1%',
      justifyContent: 'space-between',
      width: '90%',
      height: "80%"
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
  }

})