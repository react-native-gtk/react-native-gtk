import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {PlatformColor, StyleSheet, View} from 'react-native';

const week = [
  {day: 'M', km: 3.1},
  {day: 'T', km: 0},
  {day: 'W', km: 4.6},
  {day: 'T', km: 2.4},
  {day: 'F', km: 6.8},
  {day: 'S', km: 0},
  {day: 'S', km: 5.2},
];
const longest = Math.max(...week.map(({km}) => km));

const stats = [
  {label: 'Time', value: '27:04'},
  {label: 'Pace', value: '5:12'},
  {label: 'Climb', value: '48 m'},
];

// The activity the Styling guide shows: views of the app's own in the
// theme's colors, which follow the color scheme and the accent color. A
// header bar titled Activity, then, in a column 480 wide from x 160: today's
// distance on the accent color, 120 tall from y 70; three cards of figures,
// 88 tall from y 206; and the week's distances as bars, today's in the accent
// color, in a card 200 tall from y 310. Run with the Adwaita package.
export default function ReferenceStylingScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Activity" />}>
      <View style={styles.page}>
        <View style={styles.today}>
          <Text variant="heading" style={styles.onAccent}>
            Today’s Run
          </Text>
          <Text variant="title-1" numeric style={styles.onAccent}>
            5.2 km
          </Text>
        </View>
        <View style={styles.stats}>
          {stats.map(({label, value}) => (
            <View key={label} style={[styles.card, styles.stat]}>
              <Text variant="caption" dimmed>
                {label}
              </Text>
              <Text variant="title-3" numeric>
                {value}
              </Text>
            </View>
          ))}
        </View>
        <View style={[styles.card, styles.chart]}>
          <Text variant="heading">This Week</Text>
          <View style={styles.bars}>
            {week.map(({day, km}, index) => (
              <View key={index} style={styles.column}>
                <View
                  style={[
                    styles.bar,
                    {height: Math.max(4, (km / longest) * 100)},
                    index === week.length - 1 ? styles.barToday : null,
                  ]}
                />
                <Text variant="caption" dimmed>
                  {day}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  page: {alignSelf: 'center', width: 480, paddingTop: 24, gap: 16},
  today: {
    height: 120,
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 24,
    borderRadius: 12,
    backgroundColor: PlatformColor('accent-bg-color'),
  },
  onAccent: {color: PlatformColor('accent-fg-color')},
  stats: {flexDirection: 'row', gap: 16},
  card: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PlatformColor('card-shade-color'),
    backgroundColor: PlatformColor('card-bg-color'),
  },
  stat: {flex: 1, height: 88, justifyContent: 'center', gap: 4, paddingHorizontal: 16},
  chart: {height: 200, gap: 16, padding: 16},
  bars: {flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 12},
  column: {flex: 1, alignItems: 'center', gap: 6},
  bar: {
    alignSelf: 'stretch',
    borderRadius: 4,
    backgroundColor: PlatformColor('window-fg-color'),
    opacity: 0.15,
  },
  barToday: {backgroundColor: PlatformColor('accent-bg-color'), opacity: 1},
});
