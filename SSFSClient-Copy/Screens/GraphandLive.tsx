import {  
        ScrollView, 
        View, 
        StyleSheet, 
        Text,
        Image, 
        Button} 
from "react-native";
import { useConnection } from "./ConnectionContext";
import { SensorGiftedChart } from "../Sparkline";
import { NavigationProp, ParamListBase } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";

export function GraphandLive({
  navigation,
}: {
  navigation: NavigationProp<ParamListBase>;
}){

const {isConnected,telemetry,vibrationHistory,lightHistory,audioHistory} = useConnection();

    return(
        <SafeAreaView   style={styles.ScrollBox}>
            <ScrollView >
                <View>
                    <Text style={styles.title}>Full telemetry</Text>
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
                </View>

                <View style={styles.card}>
                    <Text style={styles.Graphtitle}> Light Trend</Text>
                    <SensorGiftedChart values={lightHistory} color='#ffff' startFillColor="white"/>
                </View>

                <View style={styles.displayBox}>
                    <View style={styles.imageContainer}>
                        <Image
                            source={require('../images/Audio.jpg')}
                            style={styles.image}
                        />
                    </View>
                        <Text style={styles.dataText}>Audio: {telemetry.audio} dB</Text>
                </View>


                <View style={styles.card}>
                    <Text style={styles.Graphtitle}> Audio Trend</Text>
                    <SensorGiftedChart values={audioHistory} color='green' startFillColor="green"/>
                </View>

                <View style={styles.displayBox}>
                    <View style={styles.imageContainer}>
                        <Image
                            source={require('../images/Vibration.jpg')}
                            style={styles.image}
                        />
                    </View>
                        <Text style={styles.dataText}>Vibration: {telemetry.vibrate} mm/s</Text>
                </View>


                <View style={styles.card}>
                    <Text style={styles.Graphtitle}> Audio Trend</Text>
                    <SensorGiftedChart values={vibrationHistory} color='blue' startFillColor="blue"/>
                </View>

                <View style={styles.bottonView}>
                    <Button
                    title="Connection"
                    onPress={() => navigation.navigate('Connection')}
                    
                    />
                    <Button 
                    title='Go to all live'
                    onPress={() => navigation.navigate('Live')}
                    />
                    <Button
                    title="daily display"
                    onPress={() => navigation.navigate("Daily")}
                    />
                    
                </View>



            </ScrollView>
        </SafeAreaView>
    )

}

const styles = StyleSheet.create({
    container: {
    backgroundColor: '#192748',
    alignSelf: 'center'
  },
    ScrollBox: {
    marginTop: 0,
    width: '100%',
    padding: 18,
    backgroundColor: '#0a0e14',
    alignSelf: 'center',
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

  //--------------------------------

  card: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
  },
  Graphtitle: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },

  bottonView:{
    paddingTop: 20,
    paddingEnd: 10,
    flexDirection: 'row',
    justifyContent: 'space-around'
  }
  //--------------------------------
})