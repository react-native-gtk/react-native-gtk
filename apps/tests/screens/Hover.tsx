import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

const COLORS = ['#e01b24', '#33d17a', '#3584e4'];

// Three boxes, 96 by 96, at (24, 24), (136, 24) and (248, 24). Each counts
// the times the pointer entered and left it, and logs each, as
// "Hover: #e01b24 in".
export default function Hover() {
  const [hovered, setHovered] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const count = (color: string, event: 'in' | 'out') => {
    console.log(`Hover: ${color} ${event}`);
    setCounts(current => ({
      ...current,
      [`${color} ${event}`]: (current[`${color} ${event}`] ?? 0) + 1,
    }));
  };
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        {COLORS.map(color => (
          <Pressable
            key={color}
            onHoverIn={() => {
              setHovered(color);
              count(color, 'in');
            }}
            onHoverOut={() => {
              setHovered(current => (current === color ? null : current));
              count(color, 'out');
            }}
            style={[styles.box, {backgroundColor: color}, hovered === color && styles.hovered]}
          />
        ))}
      </View>
      <Text style={styles.body}>{hovered != null ? `Hovering ${hovered}` : 'Not hovering'}</Text>
      {COLORS.map(color => (
        <Text key={color} style={styles.body}>
          {color}: in {counts[`${color} in`] ?? 0}, out {counts[`${color} out`] ?? 0}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {padding: 24, gap: 16},
  row: {flexDirection: 'row', gap: 16},
  box: {width: 96, height: 96, borderRadius: 12, cursor: 'pointer'},
  hovered: {borderWidth: 4, borderColor: '#241f31'},
  body: {fontSize: 15, color: '#3d3846'},
});
