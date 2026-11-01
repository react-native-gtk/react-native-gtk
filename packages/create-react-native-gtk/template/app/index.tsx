import {HeartIcon} from '@react-native-gtk/icons';
import {Link} from '@react-native-gtk/router';
import {Button, PlatformColor, StyleSheet, Text, View} from 'react-native';

export default function Home() {
  return (
    <View style={styles.screen}>
      <View style={styles.title}>
        <HeartIcon size={24} />
        <Text style={styles.titleText}>Welcome to HelloWorld</Text>
      </View>
      <Text style={styles.body}>Edit app/index.tsx to get started.</Text>
      <Link href="/details" asChild>
        <Button title="Open details" />
      </Link>
    </View>
  );
}

const color = PlatformColor('window-fg-color');

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16},
  title: {flexDirection: 'row', alignItems: 'center', gap: 12},
  titleText: {color, fontSize: 24, fontWeight: 'bold'},
  body: {color, fontSize: 15},
});
