import {HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useState} from 'react';
import {StyleSheet, Switch, Text, View} from 'react-native';

// A header bar with a switch alone at its end, at (634, 6), which libadwaita
// gives margins of 4 above and below there, so GTK measures it 46 by 34,
// centered as the window's buttons are; a switch in the content, at
// (24, 70), has none, and is 46 by 26. The content shows the sizes React
// Native lays both out at.
// Run with the Adwaita package.
export default function HeaderBarSwitchScreen() {
  const [headerSize, setHeaderSize] = useState('none');
  const [contentSize, setContentSize] = useState('none');
  return (
    <ToolbarView
      topBar={
        <HeaderBar
          title="Switches"
          end={
            <Switch
              value={false}
              onLayout={event => {
                const {width, height} = event.nativeEvent.layout;
                setHeaderSize(`${width} by ${height}`);
              }}
            />
          }
        />
      }>
      <View style={styles.content}>
        <Switch
          value
          onLayout={event => {
            const {width, height} = event.nativeEvent.layout;
            setContentSize(`${width} by ${height}`);
          }}
        />
        <Text style={styles.text}>In the header bar: {headerSize}</Text>
        <Text style={styles.text}>In the content: {contentSize}</Text>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, padding: 24, gap: 16, alignItems: 'flex-start'},
  text: {fontSize: 15, color: '#3d3846'},
});
