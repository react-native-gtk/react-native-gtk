import { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type PointerEvent,
} from "react-native";

// An outer view, 240 by 120 at (24, 24), and an inner one in it, 96 by 72 at
// (48, 48). Each lists the pointer events it gets, bubbled from the inner
// view to the outer one, below them from y 168.
export default function PointerEvents() {
  const [events, setEvents] = useState<string[]>([]);
  // View's props also type onClick as a responder event, as accessibility
  // sends it; the host sends pointer events.
  const log =
    (view: string, type: string) =>
    (event: PointerEvent | GestureResponderEvent) => {
      if (!("pointerType" in event.nativeEvent)) {
        return;
      }
      const { pointerType, button, buttons, pressure } = event.nativeEvent;
      setEvents((current) => [
        ...current,
        `${view} ${type}: ${pointerType}, button ${button}, ` +
          `buttons ${buttons}, pressure ${pressure}`,
      ]);
    };
  const handlers = (view: string) => ({
    onPointerDown: log(view, "down"),
    onPointerUp: log(view, "up"),
    onPointerCancel: log(view, "cancel"),
    onClick: log(view, "click"),
  });
  return (
    <View style={styles.screen}>
      <View style={styles.outer} {...handlers("outer")}>
        <View style={styles.inner} {...handlers("inner")} />
      </View>
      <View style={styles.log}>
        {events.length > 0 ? (
          events.map((event, index) => (
            <Text key={index} style={styles.body}>
              {event}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>No events</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 24 },
  outer: {
    width: 240,
    height: 120,
    padding: 24,
    borderRadius: 12,
    backgroundColor: "#deddda",
  },
  inner: { width: 96, height: 72, borderRadius: 8, backgroundColor: "#3584e4" },
  log: { position: "absolute", left: 24, top: 168, gap: 4 },
  body: { fontSize: 13, color: "#3d3846" },
});
