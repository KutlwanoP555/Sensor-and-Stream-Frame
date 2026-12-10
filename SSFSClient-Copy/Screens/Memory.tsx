import {useNavigation, type NavigationProp, type ParamListBase} from '@react-navigation/native';
import { 
    View,
    Button,
    StyleSheet,
    SafeAreaView
    
 } from 'react-native';
import React from 'react'
import {useConnection} from './ConnectionContext';


export default function Memory({
  navigation,
}: {
  navigation: NavigationProp<ParamListBase>;
}) {
  const {telemetry, streamMode, setStreamMode, isConnected} = useConnection();

  return(
    <SafeAreaView style={styles.container}>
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
    buttonLayout: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '80%',
    borderRadius: '20%'
  },
})