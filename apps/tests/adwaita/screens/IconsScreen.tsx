import {createAdwaitaTabNavigator} from '@react-native-gtk/adwaita-navigation';
import {
  AlarmClockIcon,
  CloudIcon,
  EditCopyIcon,
  HeartIcon,
  LoupeIcon,
  StarIcon,
  ThreeDBoxIcon,
  TriangleButtonIcon,
} from '@react-native-gtk/icons';
import {NavigationContainer} from '@react-navigation/native';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Icons: tabs that show them, in a header bar 46 high. Below it, rows from
// (24, 70), 80 apart: an icon at 16, 24, 32 and 64; icons in colors; icons named
// after what can't name a component; then a 160 by 40 button at (24, 326), which
// fills the star beside it, and one at (264, 326), which adds a tab with an icon
// the theme doesn't have yet. The alarm clock has a label, so assistive
// technologies read it as an image.
// Run with the Adwaita package.
const Tab = createAdwaitaTabNavigator();

function Button({label, onPress}: {label: string; onPress: () => void}) {
  return (
    <Pressable onPress={onPress} style={styles.button}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

export default function IconsScreen() {
  const [lateTab, setLateTab] = useState(false);
  const [filled, setFilled] = useState(false);
  const Icons = (
    <View style={styles.screen}>
      <View style={styles.row}>
        <LoupeIcon />
        <LoupeIcon size={24} />
        <LoupeIcon size={32} />
        <LoupeIcon size={64} />
      </View>
      <View style={styles.row}>
        <HeartIcon size={32} color="#e01b24" />
        <EditCopyIcon size={32} color="#1c71d8" />
        <StarIcon size={32} color="#e5a50a80" />
      </View>
      <View style={styles.row}>
        <ThreeDBoxIcon size={32} />
        <TriangleButtonIcon size={32} />
        <AlarmClockIcon size={32} accessibilityLabel="Alarm" />
      </View>
      <View style={styles.row}>
        <Button
          label={filled ? 'Filled' : 'Outline'}
          onPress={() => setFilled(current => !current)}
        />
        <StarIcon size={32} state={filled ? 'filled' : 'outline'} />
        <Button label="Add a tab" onPress={() => setLateTab(true)} />
      </View>
    </View>
  );
  return (
    <NavigationContainer>
      <Tab.Navigator>
        <Tab.Screen name="Copy" options={{tabBarIcon: EditCopyIcon}}>
          {() => Icons}
        </Tab.Screen>
        <Tab.Screen
          name="Search"
          options={{tabBarIcon: LoupeIcon, tabBarBadge: 3}}>
          {() => null}
        </Tab.Screen>
        {lateTab && (
          <Tab.Screen name="Cloud" options={{tabBarIcon: CloudIcon}}>
            {() => null}
          </Tab.Screen>
        )}
      </Tab.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 24},
  row: {flexDirection: 'row', alignItems: 'center', gap: 24, minHeight: 56},
  button: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  text: {fontSize: 15, color: '#3d3846'},
});
