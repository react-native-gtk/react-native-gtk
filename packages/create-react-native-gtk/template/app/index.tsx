import {Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/button';
import {Entry} from '@react-native-gtk/gtk/entry';
import {HeartIcon} from '@react-native-gtk/icons';
import {Link} from '@react-native-gtk/router';
import {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {displayName} from '../app.json';

export default function Home() {
  const [name, setName] = useState('');
  return (
    <View style={styles.screen}>
      <View style={styles.title}>
        <HeartIcon size={24} />
        <Text variant="title-1">Welcome to {displayName}</Text>
      </View>
      <Text>Edit app/index.tsx to get started.</Text>
      <Entry
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        accessibilityLabel="Your name"
      />
      <Text>Hello, {name || 'world'}!</Text>
      <Link href="/details" asChild>
        <Button title="Open details" appearance="suggested" />
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 16, alignItems: 'flex-start'},
  title: {flexDirection: 'row', alignItems: 'center', gap: 12},
});
