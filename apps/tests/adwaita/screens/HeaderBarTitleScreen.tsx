import {Avatar, HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {StyleSheet, View} from 'react-native';

// A header bar whose title widget is React content, as a chat shows who it is
// with: an avatar beside a name and a status, as large as they are, which the
// header bar centers in itself.
// Run with the Adwaita package.
export default function HeaderBarTitleScreen() {
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          titleWidget={
            <View style={styles.title}>
              <Avatar size={32} text="Ada Lovelace" showInitials />
              <View>
                <Text variant="heading">Ada Lovelace</Text>
                <Text variant="caption" dimmed>
                  last seen recently
                </Text>
              </View>
            </View>
          }
        />
      }>
      <View style={styles.content} />
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  title: {flexDirection: 'row', alignItems: 'center', gap: 10},
  content: {flex: 1},
});
