import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Switch,
  Linking,
  Vibration,
} from "react-native";
import { useState, useEffect, useRef } from "react";
import * as Location from "expo-location";
import { getDistanceMeters } from "../utils/polyline";

const WALK_ARRIVAL_THRESHOLD = 40;
const TRANSIT_ARRIVAL_THRESHOLD = 120;
const VIBRATE_THRESHOLD = 150; 

export default function JourneyScreen({ navigation, route }) {
  const { steps, from, to } = route.params;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [arrived, setArrived] = useState(false);
  const [distanceToTarget, setDistanceToTarget] = useState(null);
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [gpsStatus, setGpsStatus] = useState("requesting");
  const [currentSubStep, setCurrentSubStep] = useState(0);
  const [hasVibrated, setHasVibrated] = useState(false);
  const subscriptionRef = useRef(null);
  const currentIndexRef = useRef(0);
  const hasVibratedRef = useRef(false);

  currentIndexRef.current = currentIndex;

  useEffect(() => {
    startTracking();
    return () => {
      if (subscriptionRef.current) subscriptionRef.current.remove();
    };
  }, []);

  useEffect(() => {
    setCurrentSubStep(0);
    setHasVibrated(false);
    hasVibratedRef.current = false;
  }, [currentIndex]);

  async function startTracking() {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setGpsStatus("denied");
        return;
      }

      subscriptionRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          distanceInterval: 5,
          timeInterval: 3000,
        },
        (position) => handlePositionUpdate(position),
      );

      setGpsStatus("active");
      setGpsEnabled(true);
    } catch (err) {
      console.log("Location tracking error:", err);
      setGpsStatus("unavailable");
    }
  }

  function handlePositionUpdate(position) {
    const idx = currentIndexRef.current;
    if (idx >= steps.length) return;

    const target = steps[idx].targetCoord;
    if (!target) {
      setDistanceToTarget(null);
      return;
    }

    const dist = getDistanceMeters(
      position.coords.latitude,
      position.coords.longitude,
      target.latitude,
      target.longitude,
    );
    setDistanceToTarget(dist);

    if (dist <= VIBRATE_THRESHOLD && !hasVibratedRef.current) {
      hasVibratedRef.current = true;
      setHasVibrated(true);
      Vibration.vibrate([0, 400, 200, 400]);
    }

    const threshold =
      steps[idx].type === "WALK"
        ? WALK_ARRIVAL_THRESHOLD
        : TRANSIT_ARRIVAL_THRESHOLD;

    if (dist <= threshold) {
      advanceStep();
    }
  }

  function advanceStep() {
    setCurrentIndex((prev) => {
      const next = prev + 1;
      if (next >= steps.length) {
        setArrived(true);
        Vibration.vibrate([0, 300, 150, 300, 150, 600]);
        return prev;
      }
      setDistanceToTarget(null);
      return next;
    });
  }

  function goToPrevious() {
    setCurrentIndex((prev) => Math.max(0, prev - 1));
    setDistanceToTarget(null);
  }

  function goToNext() {
    if (currentIndex >= steps.length - 1) {
      setArrived(true);
      return;
    }
    advanceStep();
  }

  function openInGoogleMaps(step) {
    if (!step.polylineCoords || step.polylineCoords.length === 0) return;
    const origin = step.polylineCoords[0];
    const dest = step.polylineCoords[step.polylineCoords.length - 1];
    // FIXED: Formatted deep link with universal cross-platform parameters
    const url = `https://www.google.com/maps/dir/?api=1&origin=${origin.latitude},${origin.longitude}&destination=${dest.latitude},${dest.longitude}&travelmode=walking`;
    Linking.openURL(url).catch((err) => console.log(err));
  }

  function confirmExit() {
    Alert.alert("End journey?", "Your progress won't be saved.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "End Journey",
        style: "destructive",
        onPress: () => navigation.popToTop(),
      },
    ]);
  }

  if (arrived) {
    return (
      <View style={styles.centered}>
        <Text style={styles.arrivedIcon}>🎉</Text>
        <Text style={styles.arrivedTitle}>You've arrived!</Text>
        <Text style={styles.arrivedSubtitle}>{to}</Text>
        <TouchableOpacity
          style={styles.doneButton}
          onPress={() => navigation.popToTop()}
        >
          <Text style={styles.doneButtonText}>Done</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const step = steps[currentIndex];
  const isWalk = step.type === "WALK";
  const subInstructions = step.subInstructions || [];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={confirmExit}>
          <Text style={styles.exitText}>✕ End</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          Step {currentIndex + 1} of {steps.length}
        </Text>
        <View style={{ width: 50 }} />
      </View>

      <View style={styles.progressRow}>
        {steps.map((s, i) => (
          <View
            key={s.id}
            style={[
              styles.progressDot,
              i === currentIndex && styles.progressDotActive,
              i < currentIndex && styles.progressDotDone,
            ]}
          />
        ))}
      </View>

      {gpsStatus === "denied" && (
        <View style={styles.gpsBanner}>
          <Text style={styles.gpsBannerText}>
            Location permission denied — use the buttons below to move through
            steps manually.
          </Text>
        </View>
      )}
      {gpsStatus === "unavailable" && (
        <View style={styles.gpsBanner}>
          <Text style={styles.gpsBannerText}>
            Couldn't start live tracking — use the buttons below to move through
            steps manually.
          </Text>
        </View>
      )}

      <ScrollView
        style={styles.stepScroll}
        contentContainerStyle={styles.stepScrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mainCard}>
          <Text style={styles.mainIcon}>{step.icon}</Text>
          <Text style={styles.mainInstruction}>{step.instruction}</Text>
          <Text style={styles.mainDuration}>~{step.duration}</Text>

          {step.stopDetails && (
            <Text style={styles.stopDetails}>{step.stopDetails}</Text>
          )}

          {step.alert && (
            <View style={styles.alertBox}>
              <Text style={styles.alertText}>⚠️ {step.alert}</Text>
            </View>
          )}

          {gpsEnabled && distanceToTarget !== null && (
            <View
              style={[
                styles.distanceBadge,
                distanceToTarget <= VIBRATE_THRESHOLD &&
                  styles.distanceBadgeNear,
              ]}
            >
              <Text
                style={[
                  styles.distanceBadgeText,
                  distanceToTarget <= VIBRATE_THRESHOLD &&
                    styles.distanceBadgeTextNear,
                ]}
              >
                {distanceToTarget <= VIBRATE_THRESHOLD
                  ? `📍 Almost there! ${Math.round(distanceToTarget)}m to go`
                  : distanceToTarget < 1000
                    ? `${Math.round(distanceToTarget)} m to go`
                    : `${(distanceToTarget / 1000).toFixed(1)} km to go`}
              </Text>
            </View>
          )}
        </View>

        {isWalk && subInstructions.length > 0 && (
          <View style={styles.walkCard}>
            <Text style={styles.walkCardTitle}>🗺 Walking Directions</Text>
            {subInstructions.map((instr, i) => (
              <TouchableOpacity
                key={i}
                style={[
                  styles.subStepRow,
                  i === currentSubStep && styles.subStepRowActive,
                  i < currentSubStep && styles.subStepRowDone,
                ]}
                onPress={() => setCurrentSubStep(i)}
              >
                <View
                  style={[
                    styles.subStepDot,
                    i === currentSubStep && styles.subStepDotActive,
                    i < currentSubStep && styles.subStepDotDone,
                  ]}
                >
                  {i < currentSubStep ? (
                    <Text style={styles.subStepDotText}>✓</Text>
                  ) : (
                    <Text style={styles.subStepDotText}>{i + 1}</Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.subStepText,
                    i === currentSubStep && styles.subStepTextActive,
                    i < currentSubStep && styles.subStepTextDone,
                  ]}
                >
                  {instr}
                </Text>
              </TouchableOpacity>
            ))}

            <View style={styles.subStepNav}>
              <TouchableOpacity
                style={[
                  styles.subStepNavBtn,
                  currentSubStep === 0 && styles.subStepNavBtnDisabled,
                ]}
                disabled={currentSubStep === 0}
                onPress={() => setCurrentSubStep((p) => Math.max(0, p - 1))}
              >
                <Text style={styles.subStepNavText}>... Prev</Text>
              </TouchableOpacity>
              <Text style={styles.subStepNavCount}>
                {currentSubStep + 1} / {subInstructions.length}
              </Text>
              <TouchableOpacity
                style={[
                  styles.subStepNavBtn,
                  currentSubStep === subInstructions.length - 1 &&
                    styles.subStepNavBtnDisabled,
                ]}
                disabled={currentSubStep === subInstructions.length - 1}
                onPress={() =>
                  setCurrentSubStep((p) =>
                    Math.min(subInstructions.length - 1, p + 1),
                  )
                }
              >
                <Text style={styles.subStepNavText}>Next ...</Text>
              </TouchableOpacity>
            </View>

            {step.polylineCoords && (
              <TouchableOpacity
                style={styles.gmapsButton}
                onPress={() => openInGoogleMaps(step)}
              >
                <Text style={styles.gmapsButtonText}>
                  🗺 Open walking route in Google Maps
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {!isWalk && step.targetCoord && (
          <TouchableOpacity
            style={styles.gmapsButtonOutline}
            onPress={() => {
              const { latitude, longitude } = step.targetCoord;
              // FIXED: Formatted with standard web intent templates ($ modifier added back)
              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
              ).catch((err) => console.log(err));
            }}
          >
            <Text style={styles.gmapsButtonOutlineText}>
              📍 View destination stop on map
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={styles.navRow}>
        <TouchableOpacity
          style={[
            styles.navButton,
            currentIndex === 0 && styles.navButtonDisabled,
          ]}
          disabled={currentIndex === 0}
          onPress={goToPrevious}
        >
          <Text style={styles.navButtonText}>... Previous</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navButton} onPress={goToNext}>
          <Text style={styles.navButtonText}>
            {currentIndex === steps.length - 1 ? "Arrived ✓" : "Next ..."}
          </Text>
        </TouchableOpacity>
      </View>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#8C756A",
    paddingTop: 56,
    paddingBottom: 16,
    paddingHorizontal: 20,
  },
  exitText: { color: "#FFF4DB", fontSize: 14, fontWeight: "600" },
  headerTitle: { color: "#fff", fontSize: 14, fontWeight: "600" },
  progressRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
  },
  progressDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#f0e8d8",
  },
  progressDotActive: { backgroundColor: "#8C756A", width: 22 },
  progressDotDone: { backgroundColor: "#c9b8a8" },
  gpsBanner: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  gpsBannerText: { fontSize: 12, color: "#8C756A", textAlign: "center" },
  stepScroll: { flex: 1 },
  stepScrollContent: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 },
  mainCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  mainIcon: { fontSize: 56, marginBottom: 12 },
  mainInstruction: {
    fontSize: 20,
    fontWeight: "700",
    color: "#333",
    textAlign: "center",
    marginBottom: 6,
  },
  mainDuration: {
    fontSize: 14,
    color: "#8C756A",
    fontWeight: "600",
    marginBottom: 8,
  },
  stopDetails: {
    fontSize: 13,
    color: "#999",
    textAlign: "center",
    marginBottom: 8,
  },
  alertBox: {
    backgroundColor: "#FFF4DB",
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
    width: "100%",
  },
  alertText: {
    fontSize: 13,
    color: "#8C756A",
    fontWeight: "500",
    textAlign: "center",
  },
  distanceBadge: {
    backgroundColor: "#FFF4DB",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginTop: 12,
  },
  distanceBadgeNear: { backgroundColor: "#8C756A" },
  distanceBadgeText: { fontSize: 13, color: "#8C756A", fontWeight: "700" },
  distanceBadgeTextNear: { color: "#FFF4DB" },
  walkCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 20,
    elevation: 4,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  walkCardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#8C756A",
    marginBottom: 16,
  },
  subStepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f0e8d8",
  },
  subStepRowActive: {
    backgroundColor: "#FFF9EF",
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  subStepRowDone: { opacity: 0.45 },
  subStepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#f0e8d8",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  subStepDotActive: { backgroundColor: "#8C756A" },
  subStepDotDone: { backgroundColor: "#c9b8a8" },
  subStepDotText: { fontSize: 11, fontWeight: "700", color: "#fff" },
  subStepText: { flex: 1, fontSize: 13, color: "#666", lineHeight: 19 },
  subStepTextActive: { color: "#333", fontWeight: "600" },
  subStepTextDone: { color: "#aaa" },
  subStepNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#f0e8d8",
  },
  subStepNavBtn: {
    backgroundColor: "#FFF4DB",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  subStepNavBtnDisabled: { opacity: 0.3 },
  subStepNavText: { fontSize: 13, color: "#8C756A", fontWeight: "600" },
  subStepNavCount: { fontSize: 13, color: "#8C756A", fontWeight: "600" },
  gmapsButton: {
    marginTop: 14,
    backgroundColor: "#4285F4",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  gmapsButtonText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  gmapsButtonOutline: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  gmapsButtonOutlineText: { fontSize: 13, color: "#4284F4", fontWeight: "600" },
  navRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  navButton: {
    flex: 1,
    backgroundColor: "#8C756A",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  navButtonDisabled: { opacity: 0.4 },
  navButtonText: { color: "#FFF4DB", fontSize: 15, fontWeight: "600" },
  arrivedIcon: { fontSize: 64, marginBottom: 16 },
  arrivedTitle: {
    fontSize: 28,
    fontWeight: "700",
    color: "#333",
    marginBottom: 8,
  },
  arrivedSubtitle: {
    fontSize: 16,
    color: "#8C756A",
    marginBottom: 32,
    textAlign: "center",
  },
  doneButton: {
    backgroundColor: "#8C756A",
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 14,
  },
  doneButtonText: { color: "#FFF4DB", fontSize: 16, fontWeight: "600" },
});