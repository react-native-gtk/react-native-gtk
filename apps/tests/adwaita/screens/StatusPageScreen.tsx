import {StatusPage, Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/button';
import {ChatBubbleIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

// A status page filling the window, 800 by 600: an icon, a title and a
// description with characters Pango markup would read, and below them a
// button, centered at (400, 424), and what it counted.
export default function StatusPageScreen() {
  const [started, setStarted] = useState(0);
  return (
    <View style={styles.screen}>
      <StatusPage
        icon={ChatBubbleIcon}
        title="No Chats"
        description="Chats & groups you join show here, <newest> first"
        style={styles.page}>
        <Button
          title="Start a Chat"
          appearance="suggested"
          shape="pill"
          onPress={() => setStarted(started + 1)}
        />
        <Text dimmed>Started: {started}</Text>
      </StatusPage>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: PlatformColor('window-bg-color')},
  page: {flex: 1},
});
