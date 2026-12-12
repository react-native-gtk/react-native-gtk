import {
  ActionRow,
  ComboRow,
  HeaderBar,
  PreferencesGroup,
  PreferencesPage,
  SwitchRow,
  ToggleGroup,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {ArrowSmallRightIcon, MoonIcon, SunIcon, SunWithMoonIcon} from '@react-native-gtk/icons';

// The preferences the API reference shows on PreferencesPage's,
// PreferencesGroup's, ToggleGroup's, SwitchRow's, ComboRow's, ActionRow's and
// ToolbarView's pages: a header bar titled Preferences, then a preferences
// page, with its groups in a column from x 116 to 684: Style, whose footer is a
// toggle group (Follow System, Light, Dark), Playback's switch rows
// (Crossfade, on, Gapless Playback, off), and Library's rows (Sort By, a combo
// row on Date Added, Output, which opens its page, and the library's
// location, as a property). Run with the Adwaita package.
export default function ReferencePreferencesScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Preferences" />}>
      <PreferencesPage>
        <PreferencesGroup
          title="Style"
          footer={
            <ToggleGroup
              homogeneous
              active="system"
              toggles={[
                {name: 'system', label: 'Follow System', icon: SunWithMoonIcon},
                {name: 'light', label: 'Light', icon: SunIcon},
                {name: 'dark', label: 'Dark', icon: MoonIcon},
              ]}
            />
          }
        />
        <PreferencesGroup title="Playback">
          <SwitchRow title="Crossfade" subtitle="Blend each song into the next" value />
          <SwitchRow title="Gapless Playback" value={false} />
        </PreferencesGroup>
        <PreferencesGroup title="Library">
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
        </PreferencesGroup>
      </PreferencesPage>
    </ToolbarView>
  );
}
