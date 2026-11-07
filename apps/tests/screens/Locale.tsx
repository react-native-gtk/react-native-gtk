import {I18nManager, StyleSheet, Text, View} from 'react-native';

// What I18nManager reports of the person's locale, one line each from y 24.
export default function Locale() {
  const {localeIdentifier, isRTL, doLeftAndRightSwapInRTL} = I18nManager.getConstants();
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>localeIdentifier: {String(localeIdentifier)}</Text>
      <Text style={styles.text}>isRTL: {String(isRTL)}</Text>
      <Text style={styles.text}>doLeftAndRightSwapInRTL: {String(doLeftAndRightSwapInRTL)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16, backgroundColor: '#ffffff'},
  text: {fontSize: 15, color: '#3d3846'},
});
