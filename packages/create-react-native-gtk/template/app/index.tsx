import {Link} from '@react-native-gtk/router';
import {Button, StyleSheet, Text, useColorScheme, View} from 'react-native';

export default function Home() {
  const color = useColorScheme() === 'dark' ? '#ffffff' : '#000000';
  return (
    <View style={styles.screen}>
      <Text style={[styles.title, {color}]}>Welcome to HelloWorld</Text>
      <Text style={[styles.body, {color}]}>
        Edit app/index.tsx to get started.
      </Text>
      <Link href="/details" asChild>
        <Button title="Open details" />
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16},
  title: {fontSize: 24, fontWeight: 'bold'},
  body: {fontSize: 15},
});
