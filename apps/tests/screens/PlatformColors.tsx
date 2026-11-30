import {Svg} from '@react-native-gtk/gtk/components';
import {StarIcon} from '@react-native-gtk/icons';
import {useEffect, useRef, useState} from 'react';
import {
  Appearance,
  Button,
  PlatformColor,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

const SQUARE =
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:gpa="https://www.gtk.org/grappa" gpa:version="1" width="16" height="16"><path gpa:fill="foreground" d="M2 2H14V14H2Z"/></svg>';

// Each way a theme color shows, in rows from (24, 24): a view's background, with
// text, border and shadow; a Switch, an icon and an SVG; a TextInput; a Button;
// the first name the theme has, a fallback, nothing for a name it hasn't, and a
// real color with the bits of a theme color's, which stays nearly invisible.
// A 160 by 40 button at (24, 344) changes the color scheme, which all follow.
// Below it, from (24, 400), texts each in a color nothing else uses, added a
// commit at a time, which mount while the next commits.
export default function PlatformColors() {
  const dark = useRef(Appearance.getColorScheme() === 'dark');
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown < NEW_COLORS.length) {
      setShown(shown + 1);
    }
  }, [shown]);
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <View style={styles.accent}>
          <Text style={styles.onAccent}>Accent</Text>
        </View>
        <View style={styles.bordered}>
          <Text style={styles.text}>Border</Text>
        </View>
        <View style={styles.shadow} />
      </View>
      <View style={styles.row}>
        <Switch
          value
          trackColor={{
            false: PlatformColor('window-fg-color'),
            true: PlatformColor('destructive-bg-color'),
          }}
        />
        <StarIcon size={32} color={PlatformColor('success-color')} />
        <Svg source={SQUARE} color={PlatformColor('warning-color')} style={styles.svg} />
        <Text style={styles.nested}>
          Nested <Text style={styles.onView}>colors</Text>
        </Text>
      </View>
      <View style={styles.row}>
        <TextInput
          defaultValue="Input"
          style={styles.input}
          placeholderTextColor={PlatformColor('window-fg-color')}
          cursorColor={PlatformColor('accent-color')}
        />
      </View>
      <View style={styles.row}>
        <Button title="Button" onPress={() => {}} />
      </View>
      <View style={styles.row}>
        <View style={styles.firstName} />
        <View style={styles.fallback} />
        <View style={styles.missing} />
        <View style={styles.nearlyInvisible} />
      </View>
      <Pressable
        onPress={() => {
          dark.current = !dark.current;
          Appearance.setColorScheme(dark.current ? 'dark' : 'light');
        }}
        style={styles.toggle}>
        <Text style={styles.text}>Color scheme</Text>
      </Pressable>
      <View style={styles.row}>
        {NEW_COLORS.slice(0, shown).map(name => (
          <Text
            key={name}
            style={{fontSize: 15, color: PlatformColor(name, {fallback: '#3584e4'})}}>
            {name}
          </Text>
        ))}
      </View>
    </View>
  );
}

const NEW_COLORS = [
  'red-4',
  'orange-5',
  'purple-3',
  'green-5',
  'accent-teal',
  'blue-4',
  'accent-pink',
];

const box = {width: 120, height: 48, borderRadius: 6};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 24,
    gap: 16,
    backgroundColor: PlatformColor('window-bg-color'),
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 24, minHeight: 48},
  accent: {
    ...box,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: PlatformColor('accent-bg-color'),
  },
  onAccent: {color: PlatformColor('accent-fg-color')},
  bordered: {
    ...box,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: PlatformColor('accent-color'),
  },
  shadow: {
    ...box,
    backgroundColor: PlatformColor('view-bg-color'),
    boxShadow: [
      {
        offsetX: 0,
        offsetY: 4,
        blurRadius: 8,
        color: PlatformColor('accent-color'),
      },
    ],
  },
  text: {fontSize: 15, color: PlatformColor('window-fg-color')},
  nested: {fontSize: 15, color: PlatformColor('window-fg-color')},
  onView: {color: PlatformColor('error-color')},
  svg: {width: 32, height: 32},
  input: {
    width: 200,
    height: 40,
    fontSize: 15,
    color: PlatformColor('view-fg-color'),
    backgroundColor: PlatformColor('view-bg-color'),
  },
  firstName: {
    ...box,
    backgroundColor: PlatformColor('no-such-color', 'accent-bg-color'),
  },
  fallback: {
    ...box,
    backgroundColor: PlatformColor('no-such-color', {fallback: '#e01b24'}),
  },
  missing: {
    ...box,
    borderWidth: 1,
    backgroundColor: PlatformColor('no-such-color'),
  },
  nearlyInvisible: {
    ...box,
    borderWidth: 1,
    backgroundColor: 'rgba(254, 0, 0, 0.004)',
  },
  toggle: {
    width: 160,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: PlatformColor('card-bg-color', {fallback: '#deddda80'}),
  },
});
