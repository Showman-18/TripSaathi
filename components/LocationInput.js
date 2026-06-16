import {
  View,
  TextInput,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useState, useRef } from "react";

const GOOGLE_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_API_KEY;

export default function LocationInput({
  placeholder,
  value,
  onChangeText,
  onSelectPlace,
  showCurrentLocation = false,
  onUseCurrentLocation,
  locatingCurrent = false,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const debounceRef = useRef(null);

  function handleChangeText(text) {
    onChangeText(text);
    setShowSuggestions(true);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (text.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = setTimeout(() => {
      fetchSuggestions(text);
    }, 300);
  }

  async function fetchSuggestions(text) {
    try {
      setLoadingSuggestions(true);
      const response = await fetch(
        "https://places.googleapis.com/v1/places:autocomplete",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": GOOGLE_API_KEY,
          },
          body: JSON.stringify({
            input: text,
            // Biases results toward Mumbai but doesn't restrict to it,
            // so places like Kopar Khairane (Navi Mumbai) still show up
            locationBias: {
              circle: {
                center: { latitude: 19.076, longitude: 72.8777 },
                radius: 50000,
              },
            },
          }),
        },
      );

      const data = await response.json();
      setSuggestions(data.suggestions || []);
    } catch (err) {
      console.log("Autocomplete error:", err);
      setSuggestions([]);
    } finally {
      setLoadingSuggestions(false);
    }
  }

  function handleSelect(suggestion) {
    const prediction = suggestion.placePrediction;
    const text = prediction.text.text;
    onChangeText(text);
    onSelectPlace({ placeId: prediction.placeId, text });
    setSuggestions([]);
    setShowSuggestions(false);
  }

  return (
    <View>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          value={value}
          onChangeText={handleChangeText}
          onFocus={() => setShowSuggestions(true)}
          placeholderTextColor="#999"
        />
        {showCurrentLocation && (
          <TouchableOpacity
            onPress={onUseCurrentLocation}
            style={styles.locationButton}
          >
            {locatingCurrent ? (
              <ActivityIndicator size="small" color="#8C756A" />
            ) : (
              <Text style={styles.locationIcon}>📍</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {showSuggestions && (loadingSuggestions || suggestions.length > 0) && (
        <View style={styles.suggestionsBox}>
          {loadingSuggestions && (
            <View style={styles.suggestionLoading}>
              <ActivityIndicator size="small" color="#8C756A" />
            </View>
          )}
          {suggestions.map((suggestion, index) => {
            const prediction = suggestion.placePrediction;
            return (
              <TouchableOpacity
                key={prediction.placeId || index}
                style={styles.suggestionItem}
                onPress={() => handleSelect(suggestion)}
              >
                <Text style={styles.suggestionMain}>
                  {prediction.structuredFormat?.mainText?.text ||
                    prediction.text.text}
                </Text>
                {prediction.structuredFormat?.secondaryText?.text && (
                  <Text style={styles.suggestionSecondary}>
                    {prediction.structuredFormat.secondaryText.text}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    height: 56,
    fontSize: 15,
    color: "#333",
  },
  locationButton: {
    paddingHorizontal: 12,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
  },
  locationIcon: {
    fontSize: 20,
  },
  suggestionsBox: {
    backgroundColor: "#fff",
    borderRadius: 12,
    marginTop: 4,
    marginBottom: 8,
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    overflow: "hidden",
  },
  suggestionItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f0e8d8",
  },
  suggestionMain: {
    fontSize: 14,
    color: "#333",
    fontWeight: "500",
  },
  suggestionSecondary: {
    fontSize: 12,
    color: "#999",
    marginTop: 2,
  },
  suggestionLoading: {
    padding: 12,
    alignItems: "center",
  },
});