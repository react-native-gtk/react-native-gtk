import {Link} from '@react-native-gtk/router';
import {Button} from '@react-native-gtk/widgets';
import {StyleSheet, Text, View} from 'react-native';

export default function Home() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Welcome</Text>
      <Text style={styles.text}>Edit app/index.tsx, and the app changes as you save.</Text>
      <Link href="/details" asChild>
        <Button title="Open Details" appearance="suggested" shape="pill" style={styles.button} />
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12},
  title: {fontSize: 28, fontWeight: '800'},
  text: {fontSize: 15, textAlign: 'center'},
  button: {marginTop: 12},
});
