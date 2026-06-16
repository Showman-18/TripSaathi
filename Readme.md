<div align="center">

```
  ◉━━━━━━━━━━━━━━━━━━━━━━━━◉━━━━━━━━━━━━━━━━━━━━━━━━◉
  Andheri                Dadar               Churchgate
```

# TripSaathi

**Mumbai's transit network is brutal to navigate. We fixed that.**

Local trains. Metro. BEST buses. Real-time alerts. Haptic guidance.  
All of it, woven into one companion that actually knows how Mumbai moves.

[![React Native](https://img.shields.io/badge/React_Native-Expo-20232A?style=flat-square&logo=react)](https://expo.dev)
[![Platform](https://img.shields.io/badge/Platform-iOS_%7C_Android-lightgrey?style=flat-square)](https://expo.dev/go)
[![Maps](https://img.shields.io/badge/Maps-Google_APIs-4285F4?style=flat-square&logo=googlemaps&logoColor=white)](https://developers.google.com/maps)

</div>

---

## The Problem

Open Google Maps in Mumbai. Ask it how to get from Bandra to Nariman Point.

It'll route you by road — through traffic that could swallow your afternoon. It won't tell you to buy the ticket *before* crossing the bridge. It won't vibrate when your stop is coming up so you can keep your phone in your pocket. It won't know the difference between the Fast and Slow local lines.

TripSaathi does.

---

## What It Does

**Multi-modal routing that thinks like a Mumbaikar**  
Trains, metro, and buses combined in a single journey — optimized for real travel time, not road distance.

**Hyper-local operational intelligence**  
Step-by-step guidance that knows the ground truth: *"Board the Ladies Special at the front"*, *"Purchase ticket before the FOB"*. Stuff no algorithm generates. Stuff locals know.

**Hands-free pocket alerts**  
150m from your transfer? Your phone buzzes — two sharp pulses — so you can stay aware of your surroundings instead of staring at a screen in a crowded platform.

**Live map with zero-reload tracking**  
A WebView-based Google Maps canvas that receives your live coordinates via postMessage bridging. Smooth updates, no full reloads, no jank.

**Walking checklists between hubs**  
The part every app skips: the 400m between the train and the bus stop. TripSaathi breaks it into landmark-referenced steps you can follow without looking up.

---

## Stack

```
React Native + Expo      →  Cross-platform mobile framework
expo-location            →  High-accuracy GPS streaming
react-native-webview     →  Embedded Maps canvas with JS bridge
Google Places API        →  Autocomplete, MMR-biased
Google Geocoding API     →  Coordinate ↔ address resolution
Google Maps JS SDK       →  Polyline rendering inside WebView
React Navigation         →  Native stack navigation
```

---

## Project Layout

```
tripsaathi/
│
├── components/
│   ├── LocationInput.js      # Places autocomplete, Mumbai-region biased
│   └── NavigationMap.js      # WebView map with postMessage coordinate bridge
│
├── screens/
│   ├── JourneyScreen.js      # Live tracking + haptic vibration engine
│   └── RouteScreen.js        # Multi-modal journey timeline
│
├── utils/
│   └── polyline.js           # Google polyline decoder + Haversine calculator
│
├── App.js                    # Entry point + navigation stack
├── app.json                  # Expo config
└── .env                      # API keys (see setup below)
```

---

## Get Running

**Prerequisites:** Node.js 18+, npm, and [Expo Go](https://expo.dev/go) on your phone (or an emulator).

```bash
# 1. Clone
git clone https://github.com/your-username/tripsaathi.git
cd tripsaathi

# 2. Install
npm install

# 3. Configure environment
cp .env.example .env
```

Open `.env` and set your key:

```env
EXPO_PUBLIC_GOOGLE_API_KEY=your_key_here
```

> Your key needs **Places API**, **Geocoding API**, and **Maps JavaScript API** enabled in Google Cloud Console.

```bash
# 4. Launch
npx expo start
```

Scan the QR with your camera (iOS) or Expo Go (Android). Press `a` for Android emulator, `i` for iOS simulator.

---

## Under the Hood

### Zero-reload location tracking

Rather than re-rendering the WebView every time the user moves, we stream coordinates directly into the running HTML context via `postMessage`. The map updates smoothly without ever reloading the page.

```js
// NavigationMap.js
useEffect(() => {
  if (currentLocation && webviewRef.current) {
    webviewRef.current.postMessage(JSON.stringify({
      type: 'updateLocation',
      latitude: currentLocation.latitude,
      longitude: currentLocation.longitude,
    }));
  }
}, [currentLocation]);
```

### Dual-pulse haptic alerts

Continuous vibration causes alert fatigue. A single pulse is easy to miss. Two distinct 400ms bursts with a 200ms pause hits the middle ground — noticeable without being disruptive, triggered once per waypoint with a ref guard.

```js
// JourneyScreen.js — fires once when entering 150m radius
if (dist <= VIBRATE_THRESHOLD && !hasVibratedRef.current) {
  hasVibratedRef.current = true;
  Vibration.vibrate([0, 400, 200, 400]);
}
```

---

## Environment Variables

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_GOOGLE_API_KEY` | Unified key for Places, Geocoding, and Maps JS APIs |

---

<div align="center">

Built for Mumbai. Tested on the Virar Fast. 🚂

</div>