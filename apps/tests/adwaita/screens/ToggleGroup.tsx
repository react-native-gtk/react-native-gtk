import {HeaderBar, ToggleGroup, ToolbarView} from '@react-native-gtk/adwaita';
import {ViewGridIcon, ViewListIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// Toggle groups: one of labels, Day, Week and Month, as the header bar's
// title widget, with Month at (450, 22), and, in the content, from the top, a
// flat one of icons, List and Grid, with tooltips, Grid at (78, 87), a round,
// homogeneous one, Medium size at (190, 144) and Large, disabled, at
// (300, 144), and a vertical one of the same icons as the flat one's. Below
// them, at (24, 275), a 160 by 40 button makes the header bar's group follow
// the user's switches or not, and the text shows the active toggles and the
// one switched to last in the header bar.
// Run with the Adwaita package.
export default function ToggleGroupScreen() {
  const [range, setRange] = useState('week');
  const [follow, setFollow] = useState(true);
  const [switched, setSwitched] = useState('none');
  const [view, setView] = useState('list');
  const [size, setSize] = useState('small');
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          titleWidget={
            <ToggleGroup
              toggles={[
                {name: 'day', label: 'Day'},
                {name: 'week', label: 'Week'},
                {name: 'month', label: 'Month'},
              ]}
              active={range}
              onActiveChange={name => {
                setSwitched(name);
                if (follow) {
                  setRange(name);
                }
              }}
            />
          }
        />
      }>
      <View style={styles.content}>
        <ToggleGroup
          appearance="flat"
          toggles={[
            {name: 'list', icon: ViewListIcon, tooltip: 'List'},
            {name: 'grid', icon: ViewGridIcon, tooltip: 'Grid'},
          ]}
          active={view}
          onActiveChange={setView}
        />
        <ToggleGroup
          shape="round"
          homogeneous
          toggles={[
            {name: 'small', label: 'Small'},
            {name: 'medium', label: 'Medium size'},
            {name: 'large', label: 'Large', disabled: true},
          ]}
          active={size}
          onActiveChange={setSize}
        />
        <ToggleGroup
          orientation="vertical"
          toggles={[
            {name: 'list', icon: ViewListIcon, tooltip: 'List'},
            {name: 'grid', icon: ViewGridIcon, tooltip: 'Grid'},
          ]}
          active={view}
          onActiveChange={setView}
        />
        <Pressable onPress={() => setFollow(current => !current)} style={styles.button}>
          <Text style={styles.text}>{follow ? 'Ignore switches' : 'Follow switches'}</Text>
        </Pressable>
        <Text style={styles.text}>
          Active: {range}, {view}, {size}
        </Text>
        <Text style={styles.text}>Switched to: {switched}</Text>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 24, alignItems: 'flex-start'},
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
