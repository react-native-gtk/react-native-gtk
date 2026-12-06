import {HeaderBar, Spinner, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {StyleSheet, View} from 'react-native';

// The library loading, which the API reference shows on Spinner's page: a
// header bar titled Albums, and below it, centered, a spinner 48 across at
// (376, 282), which turns, and Loading Albums below it. Run with the Adwaita
// package.
export default function ReferenceLoadingScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Albums" />}>
      <View style={styles.loading}>
        <Spinner style={styles.spinner} />
        <Text dimmed>Loading Albums</Text>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  loading: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16},
  spinner: {width: 48, height: 48},
});
