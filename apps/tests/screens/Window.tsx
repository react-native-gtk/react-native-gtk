import {Dimensions, PixelRatio, StyleSheet, Text, View, useWindowDimensions} from 'react-native';

// What the window reports: its size, the screen's, the scale and font
// scale. The bar is half the window wide.
export default function Window() {
  const {width, height, scale, fontScale} = useWindowDimensions();
  const screen = Dimensions.get('screen');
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
      <View style={[styles.bar, {width: width / 2}]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 12},
  text: {fontSize: 15, color: '#3d3846'},
  bar: {height: 24, borderRadius: 6, backgroundColor: '#3584e4'},
});
