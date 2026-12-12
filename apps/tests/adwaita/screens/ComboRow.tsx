import {BoxedList, ComboRow, Text} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {PadlockClosedIcon, SunWithMoonIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, StyleSheet, View} from 'react-native';

const THEMES = [
  {value: 'system', label: 'Follow System'},
  {value: 'light', label: 'Light'},
  {value: 'dark', label: 'Dark'},
];

// The themes once changed: one renamed, one removed, one added.
const CHANGED_THEMES = [
  {value: 'system', label: 'Automatic'},
  {value: 'dark', label: 'Dark'},
  {value: 'contrast', label: 'High Contrast'},
];

const LANGUAGES = [
  {value: 'ca', label: 'Català'},
  {value: 'de', label: 'Deutsch'},
  {value: 'en', label: 'English'},
  {value: 'es', label: 'Español'},
  {value: 'fr', label: 'Français'},
  {value: 'it', label: 'Italiano'},
  {value: 'nl', label: 'Nederlands'},
  {value: 'pl', label: 'Polski'},
  {value: 'pt', label: 'Português'},
  {value: 'fi', label: 'Suomi'},
  {value: 'sv', label: 'Svenska'},
  {value: 'tr', label: 'Türkçe'},
];

const SORTS = [
  {value: 'name', label: 'Name'},
  {value: 'date', label: 'Date Added'},
];

// A boxed list of combo rows, 360 wide from (24, 54), below a heading:
// "Theme", to (384, 108), with an icon before its title, follows what a
// person chooses; "Language", to (384, 163), which searches and shows its
// choice as its subtitle, follows too; "Sort By", to (384, 218), with a
// padlock at its end, stays on Name, as its value does; "Quality", to
// (384, 272), is disabled. Below them, what the app heard, at y 300, and a
// button from (24, 327) to (384, 361) that changes Theme's items: Follow
// System renamed Automatic, Light removed, and High Contrast added.
export default function ComboRowScreen() {
  const [theme, setTheme] = useState('system');
  const [language, setLanguage] = useState('en');
  const [changed, setChanged] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [ignored, setIgnored] = useState(0);
  return (
    <View style={styles.screen}>
      <View style={styles.section}>
        <Text variant="heading">Appearance</Text>
        <BoxedList>
          <ComboRow
            title="Theme"
            prefix={<SunWithMoonIcon />}
            items={changed ? CHANGED_THEMES : THEMES}
            value={theme}
            onValueChange={value => {
              setTheme(value);
              setChosen(chosen + 1);
            }}
          />
          <ComboRow
            title="Language"
            items={LANGUAGES}
            value={language}
            onValueChange={value => {
              setLanguage(value);
              setChosen(chosen + 1);
            }}
            useSubtitle
            enableSearch
          />
          <ComboRow
            title="Sort By"
            suffix={<PadlockClosedIcon />}
            items={SORTS}
            value="name"
            onValueChange={() => setIgnored(ignored + 1)}
          />
          <ComboRow
            title="Quality"
            items={[{value: 'high', label: 'High'}]}
            value="high"
            disabled
          />
        </BoxedList>
      </View>
      <Text>
        Theme: {theme}, language: {language}, chosen: {chosen}, ignored: {ignored}
      </Text>
      <Button title="Change Themes" onPress={() => setChanged(true)} />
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
  section: {gap: 12},
});
