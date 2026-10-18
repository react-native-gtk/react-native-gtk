import {useEffect, useState} from 'react';
import {
  AppState,
  Dimensions,
  PixelRatio,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

// What the window reports: its size, the screen's, the scale and font
// scale, and the app state, with the changes the app has seen. The bar is
// half the window wide.
export default function Window() {
  const {width, height, scale, fontScale} = useWindowDimensions();
  const screen = Dimensions.get('screen');
  const [appState, setAppState] = useState(AppState.currentState);
  const [changes, setChanges] = useState<string[]>([]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setAppState(state);
      setChanges(current => [...current, state]);
    });
    return () => subscription.remove();
  }, []);
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>
        Window: {width} x {height}
      </Text>
      <Text style={styles.text}>
        Screen: {screen.width} x {screen.height}
      </Text>
      <Text style={styles.text}>
        Scale: {scale}, font scale: {fontScale}
      </Text>
      <Text style={styles.text}>
        PixelRatio: {PixelRatio.get()}, font scale {PixelRatio.getFontScale()}
      </Text>
      <Text style={styles.text}>
        AppState: {appState}
        {changes.length > 0 ? `, then ${changes.join(', ')}` : ''}
      </Text>
      <View style={[styles.bar, {width: width / 2}]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
  bar: {height: 24, borderRadius: 6, backgroundColor: '#3584e4'},
});
