import {HeaderBar, ToolbarView} from '@react-native-gtk/widgets';
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

// A toolbar view with a 46-pixel header bar, at (0, 0), and a 46-pixel
// bottom bar, at (0, 554), over blue content. Its content has two 96 by 34
// buttons, 70 below its top: one that hides both bars, or shows them, at
// (24, 70) while they show, and one that extends the content to both edges,
// or stops, at (132, 70). Hidden, the bars leave the content the window,
// from (0, 0), with the buttons at (24, 24) and (132, 24), unless it extends
// to the edges, where it is always the window, and the buttons stay at
// (24, 70) and (132, 70).
export default function ToolbarRevealScreen() {
  const [revealed, setRevealed] = useState(true);
  const [extended, setExtended] = useState(false);
  return (
    <ToolbarView
      topBar={<HeaderBar title="Reveal" />}
      bottomBar={
        <View style={styles.bottomBar}>
          <Text style={styles.text}>A bottom bar</Text>
        </View>
      }
      bottomBarStyle="raised"
      revealTopBars={revealed}
      revealBottomBars={revealed}
      extendContentToTopEdge={extended}
      extendContentToBottomEdge={extended}>
      <View style={[styles.content, {paddingTop: extended ? 70 : 24}]}>
        <Pressable onPress={() => setRevealed(shown => !shown)} style={styles.button}>
          <Text style={styles.text}>{revealed ? 'Hide bars' : 'Show bars'}</Text>
        </Pressable>
        <Pressable onPress={() => setExtended(extends_ => !extends_)} style={styles.button}>
          <Text style={styles.text}>{extended ? 'Fit' : 'Extend'}</Text>
        </Pressable>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 24,
    gap: 12,
    backgroundColor: '#99c1f1',
  },
  button: {
    width: 96,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: '#deddda',
  },
  bottomBar: {height: 46, justifyContent: 'center', paddingHorizontal: 24},
  text: {fontSize: 15, color: '#3d3846'},
});
