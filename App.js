import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { useState } from 'react';
import * as Location from 'expo-location';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import RouteScreen from './screens/RouteScreen';
import JourneyScreen from './screens/JourneyScreen';
import LocationInput from './components/LocationInput';

const Stack = createNativeStackNavigator();
const GOOGLE_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_API_KEY;

function HomeScreen({ navigation }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [fromPlaceId, setFromPlaceId] = useState(null);
  const [toPlaceId, setToPlaceId] = useState(null);
  const [fromCoords, setFromCoords] = useState(null);
  const [locatingCurrent, setLocatingCurrent] = useState(false);

  function handleFromChange(text) {
    setFrom(text);
    setFromPlaceId(null);
    setFromCoords(null);
  }

  function handleToChange(text) {
    setTo(text);
    setToPlaceId(null);
  }

  async function handleUseCurrentLocation() {
    try {
      setLocatingCurrent(true);

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        alert('Location permission is required to use your current location.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = position.coords;

      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_API_KEY}`
      );
      const data = await response.json();
      const address = data.results?.[0]?.formatted_address || 'Current Location';

      setFrom(address);
      setFromCoords({ latitude, longitude });
      setFromPlaceId(null);
    } catch (err) {
      console.log('Location error:', err);
      alert('Could not fetch current location. Please try again.');
    } finally {
      setLocatingCurrent(false);
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar style="auto" />
      <Text style={styles.logo}>TripSaathi</Text>
      <Text style={styles.tagline}>Your journey companion</Text>

      <View style={styles.inputBox}>
        <LocationInput
          placeholder="From — Starting point"
          value={from}
          onChangeText={handleFromChange}
          onSelectPlace={({ placeId, text }) => {
            setFrom(text);
            setFromPlaceId(placeId);
            setFromCoords(null);
          }}
          showCurrentLocation
          onUseCurrentLocation={handleUseCurrentLocation}
          locatingCurrent={locatingCurrent}
        />
        <View style={styles.divider} />
        <LocationInput
          placeholder="To — Destination"
          value={to}
          onChangeText={handleToChange}
          onSelectPlace={({ placeId, text }) => {
            setTo(text);
            setToPlaceId(placeId);
          }}
        />
      </View>

      <TouchableOpacity
        style={[styles.button, (!from || !to) && styles.buttonDisabled]}
        disabled={!from || !to}
        onPress={() =>
          navigation.navigate('Route', {
            from,
            to,
            fromPlaceId,
            toPlaceId,
            fromCoords,
          })
        }
      >
        <Text style={styles.buttonText}>Find Route</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Route" component={RouteScreen} />
        <Stack.Screen name="Journey" component={JourneyScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF4DB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logo: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#8C756A',
    marginBottom: 6,
  },
  tagline: {
    fontSize: 14,
    color: '#8C756A',
    marginBottom: 40,
    opacity: 0.8,
  },
  inputBox: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    marginBottom: 24,
    zIndex: 10,
  },
  divider: {
    height: 1,
    backgroundColor: '#f0e8d8',
    marginHorizontal: 4,
  },
  button: {
    width: '100%',
    backgroundColor: '#8C756A',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: '#FFF4DB',
    fontSize: 16,
    fontWeight: '600',
  },
});