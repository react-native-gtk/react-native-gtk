import {StyleSheet, Text, View} from 'react-native';

import UnregisteredNativeComponent from '../support/UnregisteredNativeComponent';

// A native component no package registers, 240 by 120 at (24, 24), which a
// development build shows as unimplemented, with its child, a 120 by 32 blue
// view at its top left, still mounted in it. The line at y 168 shows the
// screen rendered on.
export default function UnimplementedComponent() {
  return (
    <View style={styles.screen}>
      <UnregisteredNativeComponent style={styles.component}>
        <View style={styles.child} />
      </UnregisteredNativeComponent>
      <Text style={styles.text}>Rendered past it</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#ffffff'},
  component: {position: 'absolute', left: 24, top: 24, width: 240, height: 120},
  child: {width: 120, height: 32, backgroundColor: '#3584e4'},
  text: {position: 'absolute', left: 24, top: 168, fontSize: 16, color: '#000000'},
});
