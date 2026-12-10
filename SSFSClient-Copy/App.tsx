
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {ConnectionProvider} from './Screens/ConnectionContext';
import Live from './Screens/Live';
import Memory from './Screens/Memory';
import Connection from './Screens/Connection';

export {parseTelemetryPayload} from './Screens/ConnectionContext';

const Stack = createNativeStackNavigator();



export default function App() {
  
return (
  <ConnectionProvider>
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Connection">
        <Stack.Screen name="Connection" component={Connection} />
        <Stack.Screen name="Live" component={Live} />
        <Stack.Screen name="Memory" component={Memory as any} />
      </Stack.Navigator>
    </NavigationContainer>
  </ConnectionProvider>
);
  
}
 

// Stylesheet for the app
