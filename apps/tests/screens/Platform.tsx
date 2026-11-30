import {Platform, StyleSheet, Text, View} from 'react-native';

// What Platform reports, as what is the same on every machine the tests run
// on: no Flatpak, no desktop's name, any system. One line each from y 24.
export default function PlatformScreen() {
  const constants = Platform.constants as unknown as {
    reactNativeVersion: {major: number; minor: number};
    gtkVersion: string;
    systemName: string;
    osVersion: string | null;
    desktop: string | null;
    isFlatpak: boolean;
  };
  const {major, minor} = constants.reactNativeVersion;
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>OS: {Platform.OS}</Text>
      <Text style={styles.text}>
        Version is gtkVersion: {String(Platform.Version === constants.gtkVersion)}
      </Text>
      <Text style={styles.text}>
        gtkVersion is GTK 4's: {String(/^4\.\d+\.\d+$/.test(constants.gtkVersion))}
      </Text>
      <Text style={styles.text}>
        reactNativeVersion: {major}.{minor}
      </Text>
      <Text style={styles.text}>has a systemName: {String(constants.systemName !== '')}</Text>
      <Text style={styles.text}>
        osVersion is a string or null:{' '}
        {String(constants.osVersion === null || typeof constants.osVersion === 'string')}
      </Text>
      <Text style={styles.text}>desktop: {String(constants.desktop)}</Text>
      <Text style={styles.text}>isFlatpak: {String(constants.isFlatpak)}</Text>
      <Text style={styles.text}>isTesting: {String(Platform.isTesting)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16, backgroundColor: '#ffffff'},
  text: {fontSize: 15, color: '#3d3846'},
});
