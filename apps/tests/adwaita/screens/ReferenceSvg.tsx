import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {Svg} from '@react-native-gtk/gtk/components';
import {StyleSheet, View} from 'react-native';

// A sun, a cloud and a raindrop, drawn in the foreground color, which `color`
// gives, as GTK's SVG has it.
const svg = (shapes: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:gpa="https://www.gtk.org/grappa" gpa:version="1" width="16" height="16">${shapes}</svg>`;
const sun = svg(
  '<circle cx="8" cy="8" r="3" gpa:fill="foreground"/>' +
    '<path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3" fill="none" stroke-width="1.5" stroke-linecap="round" gpa:stroke="foreground"/>',
);
const cloud = svg(
  '<path d="M4.5 13a3.5 3.5 0 0 1-.4-7A4.5 4.5 0 0 1 12.7 7 3 3 0 0 1 12 13z" gpa:fill="foreground"/>',
);
const drop = svg(
  '<path d="M8 1.5C8 1.5 3 7.2 3 10a5 5 0 0 0 10 0c0-2.8-5-8.5-5-8.5z" gpa:fill="foreground"/>',
);

const days = [
  {day: 'Friday', svg: sun, color: '#e5a50a', label: 'Sunny'},
  {day: 'Saturday', svg: cloud, color: '#77767b', label: 'Cloudy'},
  {day: 'Sunday', svg: drop, color: '#3584e4', label: 'Rain'},
];

// The forecast the API reference shows on Svg's page: a header bar titled
// Weekend, and three cards, 160 by 168, centered in a row from y 70, each
// with a day, an SVG 64 across in its color, and what it is. Run with the
// Adwaita package.
export default function ReferenceSvgScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Weekend" />}>
      <View style={styles.page}>
        {days.map(({day, svg, color, label}) => (
          <View key={day} style={styles.card}>
            <Text variant="heading">{day}</Text>
            <Svg source={svg} color={color} style={styles.svg} accessibilityLabel={label} />
            <Text dimmed>{label}</Text>
          </View>
        ))}
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  page: {flexDirection: 'row', justifyContent: 'center', paddingTop: 24, gap: 16},
  card: {
    width: 160,
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(127, 127, 127, 0.1)',
  },
  svg: {width: 64, height: 64},
});
