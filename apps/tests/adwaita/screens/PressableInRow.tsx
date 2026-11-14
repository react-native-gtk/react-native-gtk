import {ActionRow, BoxedList, Text} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {PlatformColor, Pressable, StyleSheet, View} from 'react-native';

// An activatable action row, from (24, 24) to (384, 78), with two 72 by 34
// Pressables after its title: "Edit" at (220, 34), which counts its presses,
// and "Locked", disabled, at (298, 34). Below it, what they and the row did.
// Run with the Adwaita package.
export default function PressableInRowScreen() {
  const [edited, setEdited] = useState(0);
  const [activated, setActivated] = useState(0);
  return (
    <View style={styles.screen}>
      <BoxedList>
        <ActionRow
          title="Profile"
          suffix={
            <>
              <Pressable onPress={() => setEdited(edited + 1)} style={styles.button}>
                <Text>Edit</Text>
              </Pressable>
              <Pressable disabled onPress={() => setEdited(edited + 100)} style={styles.button}>
                <Text dimmed>Locked</Text>
              </Pressable>
            </>
          }
          onActivate={() => setActivated(activated + 1)}
        />
      </BoxedList>
      <Text>
        Edited: {edited}, activated: {activated}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 18,
    width: 408,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  button: {
    width: 72,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: PlatformColor('card-shade-color'),
  },
});
