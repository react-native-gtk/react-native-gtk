import {
  ActionRow,
  BoxedList,
  HeaderBar,
  NavigationPage,
  NavigationView,
  Text,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {PlatformColor, ScrollView, StyleSheet, Switch, Text as PlainText, View} from 'react-native';

import useBenchmark from '../useBenchmark';

// What run.mts measures in an app with the Adwaita package: a settings page of
// `count` rows, in sections of ten, mounted and resized. Each row has a title,
// a subtitle long enough to wrap in a narrow window, and a switch. The page is
// built twice: with libadwaita's widgets, whose sizes GTK decides and React
// Native's layout takes as the surface settles, and with plain views alone,
// which React Native lays out, as a baseline for what the widgets cost.
type Kind = 'settingsWidgets' | 'settingsViews';

const ROWS_PER_SECTION = 10;
const SUBTITLE =
  'Shows a notification for each new message, with its sender and the start of its text';

const sectionsOf = (count: number) =>
  Array.from({length: Math.ceil(count / ROWS_PER_SECTION)}, (_, section) =>
    Array.from(
      {length: Math.min(ROWS_PER_SECTION, count - section * ROWS_PER_SECTION)},
      (_, row) => section * ROWS_PER_SECTION + row,
    ),
  );

export default function App() {
  const scenario = useBenchmark();
  if (scenario == null) {
    return <View style={styles.screen} />;
  }
  const sections = sectionsOf(scenario.count);
  switch (scenario.kind as Kind) {
    case 'settingsWidgets':
      return <WidgetsPage sections={sections} />;
    case 'settingsViews':
      return <ViewsPage sections={sections} />;
  }
}

// libadwaita's: a navigation view's page, with a toolbar view's header bar,
// and a boxed list of action rows for each section.
function WidgetsPage({sections}: {sections: number[][]}) {
  return (
    <NavigationView>
      <NavigationPage title="Settings">
        <ToolbarView topBar={<HeaderBar />}>
          <ScrollView>
            <View style={styles.page}>
              {sections.map((rows, section) => (
                <View key={section} style={styles.section}>
                  <Text variant="heading">Section {section + 1}</Text>
                  <BoxedList>
                    {rows.map(row => (
                      <ActionRow
                        key={row}
                        title={`Setting ${row + 1}`}
                        subtitle={SUBTITLE}
                        suffix={<Switch value={row % 2 === 0} />}
                      />
                    ))}
                  </BoxedList>
                </View>
              ))}
            </View>
          </ScrollView>
        </ToolbarView>
      </NavigationPage>
    </NavigationView>
  );
}

// The same page in plain views, roughly as libadwaita lays it out.
function ViewsPage({sections}: {sections: number[][]}) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <PlainText style={styles.headerTitle}>Settings</PlainText>
      </View>
      <ScrollView>
        <View style={styles.page}>
          {sections.map((rows, section) => (
            <View key={section} style={styles.section}>
              <PlainText style={styles.heading}>Section {section + 1}</PlainText>
              <View style={styles.card}>
                {rows.map(row => (
                  <View
                    key={row}
                    style={[styles.row, row % ROWS_PER_SECTION > 0 && styles.divided]}>
                    <View style={styles.rowText}>
                      <PlainText style={styles.title}>Setting {row + 1}</PlainText>
                      <PlainText style={styles.subtitle}>{SUBTITLE}</PlainText>
                    </View>
                    <View style={[styles.switch, row % 2 === 0 && styles.switchOn]}>
                      <View style={[styles.knob, row % 2 === 0 && styles.knobOn]} />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: PlatformColor('window-bg-color')},
  page: {padding: 12, gap: 24},
  section: {gap: 12},
  header: {height: 47, alignItems: 'center', justifyContent: 'center'},
  headerTitle: {fontSize: 15, fontWeight: 'bold', color: PlatformColor('window-fg-color')},
  heading: {fontSize: 15, fontWeight: 'bold', color: PlatformColor('window-fg-color')},
  card: {borderRadius: 12, backgroundColor: PlatformColor('card-bg-color')},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 50},
  divided: {borderTopWidth: 1, borderTopColor: '#00000012'},
  rowText: {flex: 1, gap: 2},
  title: {fontSize: 15, color: PlatformColor('window-fg-color')},
  subtitle: {fontSize: 13, opacity: 0.55, color: PlatformColor('window-fg-color')},
  switch: {width: 48, height: 26, borderRadius: 13, padding: 3, backgroundColor: '#00000026'},
  switchOn: {backgroundColor: '#3584e4'},
  knob: {width: 20, height: 20, borderRadius: 10, backgroundColor: '#ffffff'},
  knobOn: {alignSelf: 'flex-end'},
});
