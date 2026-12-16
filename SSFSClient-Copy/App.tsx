
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {ConnectionProvider} from './Screens/ConnectionContext';
import Live from './Screens/Live';
/* import Memory from './Screens/Memory'; */
import Connection from './Screens/Connection';
/* import AudioPlot from './Screens/AudioPlot';
import VibrationPlot from './Screens/VibrationPlot';
import LightPlot from './Screens/LightPlot'; */
import { GraphandLive } from './Screens/GraphandLive';


export {parseTelemetryPayload} from './Screens/ConnectionContext';

const Stack = createNativeStackNavigator();



export default function App() {
  
return (
  <ConnectionProvider>
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Connection">
        <Stack.Screen name="Connection" component={Connection} />
        <Stack.Screen name="Live" component={Live} />
{/*         <Stack.Screen name="Memory" component={Memory} />
        <Stack.Screen name="Lightplot" component={LightPlot}/>
        <Stack.Screen name="AudioPlot" component={AudioPlot}/>
        <Stack.Screen name="VibrationPlot" component={VibrationPlot}/> */}
        <Stack.Screen name="GraphandLive" component={GraphandLive}/>
      </Stack.Navigator>
    </NavigationContainer>
  </ConnectionProvider>
);
  
}
 

// Stylesheet for the app
