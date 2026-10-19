import {
  Pressable,
  StyleSheet,
  Text,
  TurboModuleRegistry,
  View,
  processColor,
  type ProcessedColorValue,
  type TurboModule,
} from 'react-native';

// The module behind DevLoadingView, React Native's banner while a bundle
// loads from Metro, in development builds.
interface DevLoadingView extends TurboModule {
  showMessage(
    message: string,
    textColor?: ProcessedColorValue | null,
    backgroundColor?: ProcessedColorValue | null,
  ): void;
  hide(): void;
}
const devLoadingView =
  TurboModuleRegistry.get<DevLoadingView>('DevLoadingView');

// Buttons, 200 by 48, from (24, 24), 64 apart, for what React Native shows in
// development: a warning, an error and an uncaught error, which LogBox
// shows, and DevLoadingView's banner. Run from a development bundle.
export default function DevSupport() {
  return (
    <View style={styles.screen}>
      <Button
        label="Warn"
        onPress={() => console.warn('A warning from the test')}
      />
      <Button
        label="Log an error"
        onPress={() => console.error('An error from the test')}
      />
      <Button
        label="Throw"
        onPress={() => {
          throw new Error('Thrown from the test');
        }}
      />
      <Button
        label="Show the banner"
        // As DevLoadingView shows a reload.
        onPress={() =>
          devLoadingView?.showMessage(
            'Refreshing…',
            processColor('#ffffff'),
            processColor('#2584e8'),
          )
        }
      />
    </View>
  );
}

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16},
  button: {
    width: 200,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#deddda',
  },
  label: {fontSize: 15, color: '#3d3846'},
});
