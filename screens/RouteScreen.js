import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
} from "react-native";
import { useState, useEffect } from "react";
import { decodePolyline } from "../utils/polyline";

function getStepIcon(mode) {
  switch (mode) {
    case "WALK":
    case "WALKING":
      return "🚶";
    case "BUS":
      return "🚌";
    case "SUBWAY":
      return "🚇";
    case "HEAVY_RAIL":
    case "COMMUTER_TRAIN":
    case "RAIL":
    case "TRAIN":
      return "🚆";
    default:
      return "🚌";
  }
}

function getTicketAlert(mode, arrivalStopName) {
  const stop = arrivalStopName || "your stop";
  switch (mode) {
    case "SUBWAY":
      return `Buy token before boarding at the token counter — get off at ${stop}`;
    case "HEAVY_RAIL":
    case "COMMUTER_TRAIN":
    case "RAIL":
    case "TRAIN":
      return `Buy ticket before boarding at the booking window — get off at ${stop}`;
    case "BUS":
      return `Pay fare to conductor onboard — get off at ${stop}`;
    default:
      return null;
  }
}

function cleanInstruction(raw) {
  if (!raw) return null;
  return raw
    .replace(/<div class="place">/g, "")
    .replace(/<\/div>/g, "")
    .replace(/<wbr\/>/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRouteSteps(legs) {
  const allSteps = [];
  for (const leg of legs) {
    for (const step of leg.steps) {
      allSteps.push(step);
    }
  }

  const result = [];
  let id = 1;
  let i = 0;

  while (i < allSteps.length) {
    const step = allSteps[i];
    const mode = step.transitDetails?.transitLine?.vehicle?.type || "WALK";

    if (mode === "WALK") {
      let totalSeconds = 0;
      const subInstructions = [];
      let polylineCoords = [];
      let lastEndLocation = null;

      while (i < allSteps.length && !allSteps[i].transitDetails) {
        const s = allSteps[i];
        totalSeconds += parseInt(s.staticDuration || "0");
        const instr = cleanInstruction(s.navigationInstruction?.instructions);
        if (instr) subInstructions.push(instr);
        if (s.polyline?.encodedPolyline) {
          polylineCoords = polylineCoords.concat(
            decodePolyline(s.polyline.encodedPolyline)
          );
        }
        if (s.endLocation?.latLng) lastEndLocation = s.endLocation.latLng;
        i++;
      }

      const nextStep = allSteps[i];
      const destinationLabel =
        nextStep?.transitDetails?.stopDetails?.departureStop?.name ||
        "your destination";

      const targetCoord =
        lastEndLocation ||
        (polylineCoords.length > 0
          ? polylineCoords[polylineCoords.length - 1]
          : null);

      result.push({
        id: id++,
        type: "WALK",
        instruction: `Walk to ${destinationLabel}`,
        duration: `${Math.max(1, Math.round(totalSeconds / 60))} min`,
        icon: getStepIcon("WALK"),
        alert: null,
        stopDetails: null,
        subInstructions,
        polylineCoords: polylineCoords.length > 0 ? polylineCoords : null,
        targetCoord,
      });
    } else {
      const transitLine = step.transitDetails.transitLine;
      const departureStop = step.transitDetails.stopDetails?.departureStop;
      const arrivalStop = step.transitDetails.stopDetails?.arrivalStop;
      const lineCode = transitLine?.nameShort || transitLine?.name || "—";
      const agencyName = transitLine?.agencies?.[0]?.name;
      const lineLabel = agencyName ? `${agencyName} ${lineCode}` : lineCode;
      const headsign = step.transitDetails?.headsign || arrivalStop?.name || "destination";
      const instruction = `Take ${lineLabel} towards ${headsign}`;
      const arrivalLoc =
        arrivalStop?.location?.latLng || step.endLocation?.latLng || null;

      result.push({
        id: id++,
        type: mode,
        instruction,
        duration: step.staticDuration
          ? `${Math.round(parseInt(step.staticDuration) / 60)} min`
          : "—",
        icon: getStepIcon(mode),
        alert: getTicketAlert(mode, arrivalStop?.name),
        stopDetails: departureStop && arrivalStop
          ? `From ${departureStop.name} → ${arrivalStop.name}`
          : null,
        subInstructions: null,
        polylineCoords: null,
        targetCoord: arrivalLoc,
      });
      i++;
    }
  }

  return result;
}

export default function RouteScreen({ navigation, route }) {
  const { from, to, fromPlaceId, toPlaceId, fromCoords } = route.params;
  const GOOGLE_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_API_KEY;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [routeData, setRouteData] = useState(null);
  const [expandedSteps, setExpandedSteps] = useState({});

  useEffect(() => {
    fetchRoute();
  }, []);

  function buildWaypoint(text, placeId, coords) {
    if (coords)
      return {
        location: {
          latLng: {
            latitude: coords.latitude,
            longitude: coords.longitude,
          },
        },
      };
    if (placeId) return { placeId };
    return { address: text };
  }

  function toggleExpanded(stepId) {
    setExpandedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  }

  function openWalkingRoute(step) {
    if (!step.polylineCoords || step.polylineCoords.length === 0) return;
    const origin = step.polylineCoords[0];
    const dest = step.polylineCoords[step.polylineCoords.length - 1];
    const url = `https://www.google.com/maps/dir/?api=1&origin=${origin.latitude},${origin.longitude}&destination=${dest.latitude},${dest.longitude}&travelmode=walking`;
    Linking.openURL(url).catch((err) => console.log("Maps link error:", err));
  }

  async function fetchRoute() {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": GOOGLE_API_KEY,
            "X-Goog-FieldMask": [
              "routes.duration",
              "routes.distanceMeters",
              "routes.travelAdvisory.transitFare",
              "routes.legs.steps.transitDetails",
              "routes.legs.steps.staticDuration",
              "routes.legs.steps.polyline",
              "routes.legs.steps.startLocation",
              "routes.legs.steps.endLocation",
              "routes.legs.steps.navigationInstruction",
            ].join(","),
          },
          body: JSON.stringify({
            origin: buildWaypoint(from, fromPlaceId, fromCoords),
            destination: buildWaypoint(to, toPlaceId, null),
            travelMode: "TRANSIT",
            languageCode: "en-IN",
            computeAlternativeRoutes: true,
            departureTime: new Date().toISOString(),
            
            // 🚀 MULTI-MODAL TIME OPTIMIZATION: Opens all networks together
            // Google naturally calculates the fastest time-saving combination 
            transitPreferences: {
              allowedTravelModes: ["TRAIN", "SUBWAY", "BUS"]
            }
          }),
        }
      );

      const data = await response.json();
      console.log("Routes response:", JSON.stringify(data, null, 2));

      if (!data.routes || data.routes.length === 0) {
        if (data.error) console.log("Routes API error:", data.error);
        setError(
          "No available transit route found between these locations.\n\nTip: TripSaathi operates inside Mumbai's integrated bus, metro, and local rail networks."
        );
        return;
      }

      // 🔥 CRITICAL HACKATHON FILTER: Explicitly loops through all returned alternatives
      // and isolates the absolute fastest route layout option to present to the user.
      let bestRoute = data.routes[0];
      let minDuration = parseInt(bestRoute.duration || "9999999");

      for (let r of data.routes) {
        let dur = parseInt(r.duration || "9999999");
        if (dur < minDuration) {
          minDuration = dur;
          bestRoute = r;
        }
      }

      const legs = bestRoute.legs || [];
      const steps = parseRouteSteps(legs);
      const totalSeconds = parseInt(bestRoute.duration || "0");
      const totalMin = Math.round(totalSeconds / 60);
      const totalKm = ((bestRoute.distanceMeters || 0) / 1000).toFixed(1);
      const transfers = steps.filter((s) => s.type !== "WALK").length - 1;
      const fare = bestRoute.travelAdvisory?.transitFare?.text || "Varies";

      setRouteData({
        steps,
        totalTime: `${totalMin} min`,
        totalCost: fare,
        transfers: Math.max(0, transfers),
        totalKm,
      });
    } catch (err) {
      console.log("FETCH ERROR:", err.message, err);
      setError("Failed to fetch route. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#8C756A" />
        <Text style={styles.loadingText}>Calculating fastest multi-modal route...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchRoute}>
          <Text style={styles.retryText}>Try Again</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backLink}>← Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={styles.headerFrom} numberOfLines={1}>
            {from}
          </Text>
          <Text style={styles.headerArrow}>↓</Text>
          <Text style={styles.headerTo} numberOfLines={1}>
            {to}
          </Text>
        </View>
      </View>

      <View style={styles.summaryBar}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{routeData.totalTime}</Text>
          <Text style={styles.summaryLabel}>Fastest Time</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{routeData.totalCost}</Text>
          <Text style={styles.summaryLabel}>Est. Cost</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{routeData.transfers}</Text>
          <Text style={styles.summaryLabel}>Transfers</Text>
        </View>
      </View>

      <ScrollView
        style={styles.stepsContainer}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.stepsTitle}>Optimal Journey Breakdown</Text>
        {routeData.steps.map((step, index) => (
          <View key={step.id} style={styles.stepWrapper}>
            <View style={styles.stepLeft}>
              <View style={styles.iconCircle}>
                <Text style={styles.icon}>{step.icon}</Text>
              </View>
              {index < routeData.steps.length - 1 && (
                <View style={styles.connector} />
              )}
            </View>
            <View style={styles.stepCard}>
              <View style={styles.stepTop}>
                <Text style={styles.stepInstruction}>{step.instruction}</Text>
                <Text style={styles.stepDuration}>{step.duration}</Text>
              </View>
              {step.stopDetails && (
                <Text style={styles.stopDetails}>{step.stopDetails}</Text>
              )}
              {step.alert && (
                <View style={styles.alertBox}>
                  <Text style={styles.alertText}>⚠️ {step.alert}</Text>
                </View>
              )}
              {step.type === "WALK" && step.subInstructions?.length > 0 && (
                <TouchableOpacity
                  onPress={() => toggleExpanded(step.id)}
                  style={styles.expandToggle}
                >
                  <Text style={styles.expandToggleText}>
                    {expandedSteps[step.id]
                      ? "Hide directions ▲"
                      : "Show directions ▼"}
                  </Text>
                </TouchableOpacity>
              )}
              {step.type === "WALK" && expandedSteps[step.id] && (
                <View style={styles.subInstructionsBox}>
                  {step.subInstructions.map((instr, i) => (
                    <View key={i} style={styles.subInstrRow}>
                      <View style={styles.subInstrDot}>
                        <Text style={styles.subInstrDotText}>{i + 1}</Text>
                      </View>
                      <Text style={styles.subInstrText}>{instr}</Text>
                    </View>
                  ))}
                  {step.polylineCoords && (
                    <TouchableOpacity
                      style={styles.gmapsButton}
                      onPress={() => openWalkingRoute(step)}
                    >
                      <Text style={styles.gmapsButtonText}>
                        🗺 Open in Google Maps
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          </View>
        ))}
        <View style={{ height: 20 }} />
      </ScrollView>

      <TouchableOpacity
        style={styles.startButton}
        onPress={() =>
          navigation.navigate("Journey", {
            steps: routeData.steps,
            from,
            to,
          })
        }
      >
        <Text style={styles.startButtonText}>Start Journey</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF4DB" },
  centered: {
    flex: 1,
    backgroundColor: "#FFF4DB",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: { marginTop: 16, color: "#8C756A", fontSize: 15, fontWeight: "500" },
  errorText: {
    color: "#8C756A",
    fontSize: 15,
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 22,
  },
  retryButton: {
    backgroundColor: "#8C756A",
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 12,
    marginBottom: 12,
  },
  retryText: { color: "#FFF4DB", fontWeight: "600" },
  backLink: { color: "#8C756A", opacity: 0.7, marginTop: 8 },
  header: {
    backgroundColor: "#8C756A",
    paddingTop: 56,
    paddingBottom: 20,
    paddingHorizontal: 20,
  },
  back: { color: "#FFF4DB", fontSize: 15, marginBottom: 12, opacity: 0.9 },
  headerText: { gap: 2 },
  headerFrom: { color: "#fff", fontSize: 16, fontWeight: "600" },
  headerArrow: {
    color: "#FFF4DB",
    opacity: 0.7,
    fontSize: 14,
    marginVertical: 2,
  },
  headerTo: { color: "#fff", fontSize: 16, fontWeight: "600" },
  summaryBar: {
    flexDirection: "row",
    backgroundColor: "#fff",
    marginHorizontal: 20,
    borderRadius: 14,
    padding: 16,
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    marginTop: 16,
  },
  summaryItem: { flex: 1, alignItems: "center" },
  summaryValue: { fontSize: 18, fontWeight: "700", color: "#8C756A" },
  summaryLabel: { fontSize: 11, color: "#999", marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: "#f0e8d8" },
  stepsContainer: { flex: 1, paddingHorizontal: 20, marginTop: 20 },
  stepsTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#8C756A",
    marginBottom: 16,
  },
  stepWrapper: { flexDirection: "row", marginBottom: 8 },
  stepLeft: { alignItems: "center", marginRight: 14, width: 40 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  icon: { fontSize: 18 },
  connector: {
    flex: 1,
    width: 2,
    backgroundColor: "#8C756A",
    opacity: 0.2,
    marginVertical: 4,
    minHeight: 20,
  },
  stepCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  stepTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  stepInstruction: { flex: 1, fontSize: 14, color: "#333", fontWeight: "500" },
  stepDuration: { fontSize: 12, color: "#8C756A", fontWeight: "600" },
  stopDetails: { fontSize: 12, color: "#999", marginTop: 4 },
  alertBox: {
    marginTop: 8,
    backgroundColor: "#FFF4DB",
    borderRadius: 8,
    padding: 8,
  },
  alertText: { fontSize: 12, color: "#8C756A", fontWeight: "500" },
  expandToggle: { marginTop: 8 },
  expandToggleText: { fontSize: 12, color: "#8C756A", fontWeight: "600" },
  subInstructionsBox: { marginTop: 10, gap: 8 },
  subInstrRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  subInstrDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#8C756A",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  subInstrDotText: { fontSize: 10, color: "#fff", fontWeight: "700" },
  subInstrText: { flex: 1, fontSize: 12, color: "#555", lineHeight: 18 },
  gmapsButton: {
    marginTop: 10,
    backgroundColor: "#4285F4",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  gmapsButtonText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  startButton: {
    margin: 20,
    backgroundColor: "#8C756A",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  startButtonText: { color: "#FFF4DB", fontSize: 16, fontWeight: "600" },
});