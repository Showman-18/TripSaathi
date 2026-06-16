import { useRef, useEffect, useMemo } from "react";
import { View, StyleSheet } from "react-native";
import { WebView } from "react-native-webview";

const GOOGLE_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_API_KEY;

// Renders a live navigation map: draws the step's path (if any), a
// destination marker, and a "you are here" marker that's updated via
// postMessage as GPS position changes — without reloading the WebView.
export default function NavigationMap({
  coordinates,
  currentLocation,
  destination,
}) {
  const webviewRef = useRef(null);
  const initialCenterRef = useRef(null);

  if (!initialCenterRef.current) {
    initialCenterRef.current = currentLocation ||
      (coordinates && coordinates[0]) ||
      destination || { latitude: 19.076, longitude: 72.8777 };
  }

  const html = useMemo(() => {
    const center = initialCenterRef.current;
    const pathJson = JSON.stringify(
      (coordinates || []).map((c) => ({ lat: c.latitude, lng: c.longitude })),
    );
    const destJson = destination
      ? JSON.stringify({
          lat: destination.latitude,
          lng: destination.longitude,
        })
      : "null";

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta name="viewport" content="initial-scale=1.0, width=device-width">
          <style> html, body, #map { height: 100%; margin: 0; padding: 0; } </style>
        </head>
        <body>
          <div id="map"></div>
          <script>
            let map, userMarker;

            function initMap() {
              map = new google.maps.Map(document.getElementById('map'), {
                center: { lat: ${center.latitude}, lng: ${center.longitude} },
                zoom: 17,
                disableDefaultUI: true,
                gestureHandling: 'greedy',
              });

              const path = ${pathJson};
              if (path.length > 0) {
                new google.maps.Polyline({
                  path,
                  geodesic: true,
                  strokeColor: '#8C756A',
                  strokeWeight: 4,
                  map,
                });
              }

              const dest = ${destJson};
              let destMarker = null;
              if (dest) {
                destMarker = new google.maps.Marker({
                  position: dest,
                  map,
                  icon: {
                    path: google.maps.SymbolPath.CIRCLE,
                    fillColor: '#E74C3C',
                    fillOpacity: 1,
                    strokeWeight: 2,
                    strokeColor: '#fff',
                    scale: 8,
                  },
                  title: 'Destination',
                });
              }

              userMarker = new google.maps.Marker({
                position: { lat: ${center.latitude}, lng: ${center.longitude} },
                map,
                icon: {
                  path: google.maps.SymbolPath.CIRCLE,
                  fillColor: '#4285F4',
                  fillOpacity: 1,
                  strokeWeight: 3,
                  strokeColor: '#fff',
                  scale: 8,
                },
                title: 'You',
              });

              if (path.length > 0) {
                const bounds = new google.maps.LatLngBounds();
                path.forEach(p => bounds.extend(p));
                bounds.extend(userMarker.getPosition());
                if (dest) bounds.extend(dest);
                map.fitBounds(bounds, 40);
              }
            }

            function handleMessage(event) {
              try {
                const data = JSON.parse(event.data);
                if (data.type === 'updateLocation' && userMarker) {
                  const pos = { lat: data.latitude, lng: data.longitude };
                  userMarker.setPosition(pos);
                  map.panTo(pos);
                }
              } catch (e) {}
            }

            document.addEventListener('message', handleMessage);
            window.addEventListener('message', handleMessage);
          </script>
          <script async defer src="https://maps.googleapis.com/maps/api/js?key=${GOOGLE_API_KEY}&callback=initMap"></script>
        </body>
      </html>
    `;
  }, [coordinates, destination]);

  useEffect(() => {
    if (currentLocation && webviewRef.current) {
      webviewRef.current.postMessage(
        JSON.stringify({
          type: "updateLocation",
          latitude: currentLocation.latitude,
          longitude: currentLocation.longitude,
        }),
      );
    }
  }, [currentLocation]);

  return (
    <View style={styles.container}>
      <WebView
        ref={webviewRef}
        source={{ html, baseUrl: "https://localhost" }}
        style={styles.map}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={["*"]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    overflow: "hidden",
    height: 260,
    marginBottom: 12,
  },
  map: {
    flex: 1,
    backgroundColor: "transparent",
  },
});
