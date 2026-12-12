import {
  ActionRow,
  BoxedList,
  ComboRow,
  HeaderBar,
  SwitchRow,
  Text,
  ToggleGroup,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {ArrowSmallRightIcon, MoonIcon, SunIcon, SunWithMoonIcon} from '@react-native-gtk/icons';
import {ScrollView, StyleSheet, View} from 'react-native';

// The preferences the API reference shows on ToggleGroup's, SwitchRow's,
// ComboRow's, ActionRow's, BoxedList's and ToolbarView's pages: a header bar
// titled Preferences, then, in a column 480 wide from x 160, a style's toggle
// group (Follow System, Light, Dark), Playback's switch rows (Crossfade, on,
// Gapless Playback, off), and Library's rows (Sort By, a combo row on Date
// Added, Output, which opens its page, and the library's location, as a
// property). Run with the Adwaita package.
export default function ReferencePreferencesScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Preferences" />}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.page}>
          <View style={styles.group}>
            <Text variant="heading">Style</Text>
            <ToggleGroup
              homogeneous
              active="system"
              toggles={[
                {name: 'system', label: 'Follow System', icon: SunWithMoonIcon},
                {name: 'light', label: 'Light', icon: SunIcon},
                {name: 'dark', label: 'Dark', icon: MoonIcon},
              ]}
            />
          </View>
          <View style={styles.group}>
            <Text variant="heading">Playback</Text>
            <BoxedList>
              <SwitchRow title="Crossfade" subtitle="Blend each song into the next" value />
              <SwitchRow title="Gapless Playback" value={false} />
            </BoxedList>
          </View>
          <View style={styles.group}>
            <Text variant="heading">Library</Text>
            <BoxedList>
              <ComboRow
                title="Sort By"
                items={[
                  {value: 'name', label: 'Name'},
                  {value: 'date', label: 'Date Added'},
                  {value: 'artist', label: 'Artist'},
                ]}
                value="date"
              />
              <ActionRow
                title="Output"
                subtitle="Speakers"
                suffix={<ArrowSmallRightIcon />}
                onActivate={() => {}}
              />
              <ActionRow title="Location" subtitle="~/Music" appearance="property" />
            </BoxedList>
          </View>
        </View>
      </ScrollView>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  page: {width: 480, gap: 24},
  group: {gap: 12},
});
