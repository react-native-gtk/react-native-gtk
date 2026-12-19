import {Card, Text} from '@react-native-gtk/widgets';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// Cards in a row from (24, 24), 100 tall, 24 apart: a card that shows text,
// from x 24 to 264; an activatable card, a button that counts its presses,
// from x 288 to 528; and a card from x 552 to 776 whose corners clip a band in
// the accent color across its top, 40 tall.
export default function CardScreen() {
  const [presses, setPresses] = useState(0);
  return (
    <View style={styles.screen}>
      <Card style={styles.card}>
        <Text variant="heading">Morning Run</Text>
        <Text dimmed>5.2 km</Text>
      </Card>
      <Card style={styles.card} onPress={() => setPresses(count => count + 1)}>
        <Text variant="heading">Holidays</Text>
        <Text dimmed>{`Presses: ${presses}`}</Text>
      </Card>
      <Card style={[styles.card, styles.clipped]}>
        <View style={styles.band} />
        <Text style={styles.below}>Clipped</Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 24,
    gap: 24,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  card: {width: 240, height: 100, padding: 16, gap: 4},
  clipped: {width: 224, padding: 0, overflow: 'hidden'},
  band: {height: 40, backgroundColor: PlatformColor('accent-bg-color')},
  below: {padding: 16},
});
