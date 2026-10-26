import {HeaderBar, ToolbarView} from '@react-native-gtk/adwaita';
import {useRef, useState} from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  UIManager,
} from 'react-native';

const COLORS = ['#e01b24', '#33d17a', '#3584e4'];
const ROWS = Array.from({length: 20}, (_, index) => index + 1);

// Run as an Adwaita app, by rngtk-adwaita-host, the window has no title bar
// of its own: the app shows a header bar, as GNOME's apps do.
const isAdwaitaApp = UIManager.hasViewManagerConfig('AdwToolbarView');

export default function App() {
  return isAdwaitaApp ? (
    <ToolbarView topBar={<HeaderBar />}>
      <Playground />
    </ToolbarView>
  ) : (
    <Playground />
  );
}

function Playground() {
  const [pressCount, setPressCount] = useState(0);
  const [scrollY, setScrollY] = useState(0);
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [submittedName, setSubmittedName] = useState<string | null>(null);
  const [hoveredColor, setHoveredColor] = useState<string | null>(null);
  const scrollViewRef = useRef<ScrollViewInstance>(null);

  return (
    <ScrollView
      ref={scrollViewRef}
      contentContainerStyle={styles.content}
      onScroll={event => setScrollY(event.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}>
      <View style={styles.card}>
        <View style={styles.inputRow}>
          <TextInput
            autoFocus
            value={name}
            onChangeText={setName}
            onSubmitEditing={event => setSubmittedName(event.nativeEvent.text)}
            placeholder="Type your name"
            style={[styles.input, styles.inputGrow]}
          />
          <Pressable
            onPress={() => setName('')}
            style={({pressed}) => [styles.button, pressed && styles.buttonPressed]}>
            <Text style={styles.buttonLabel}>Clear</Text>
          </Pressable>
        </View>
        <Text style={styles.body}>
          {submittedName != null
            ? `Submitted: ${submittedName}`
            : `Live: ${name} (${name.length} characters)`}
        </Text>
        <TextInput
          multiline
          placeholder="Notes, over several lines"
          style={[styles.input, styles.multilineInput]}
        />
      </View>
      <View style={styles.row}>
        {COLORS.map(color => (
          <Pressable
            key={color}
            onHoverIn={() => setHoveredColor(color)}
            onHoverOut={() =>
              setHoveredColor(current => (current === color ? null : current))
            }
            style={[
              styles.box,
              styles.hoverable,
              {backgroundColor: color},
              hoveredColor === color && styles.boxHovered,
            ]}
          />
        ))}
      </View>
      <Text style={styles.body}>
        {hoveredColor != null
          ? `Hovering ${hoveredColor}`
          : 'Hover over a color'}
      </Text>
      <View style={styles.row}>
        <View style={[styles.box, styles.bordered]} />
        <View style={[styles.box, styles.leaf]} />
        <View style={[styles.box, styles.clipped]}>
          <View style={styles.overflowingChild} />
        </View>
        <View style={[styles.box, styles.translucent]} />
      </View>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Running on {Platform.OS}</Text>
        <Pressable
          onPress={() => setPressCount(count => count + 1)}
          style={({pressed}) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonLabel}>Pressed {pressCount} times</Text>
        </Pressable>
      </View>
      <View style={styles.card}>
        <Text style={styles.body}>
          Plain, <Text style={styles.bold}>bold</Text>,{' '}
          <Text style={styles.italic}>italic</Text>,{' '}
          <Text style={styles.colored}>colored</Text>,{' '}
          <Text style={styles.underlined}>underlined</Text> and{' '}
          <Text style={styles.struck}>struck</Text> text, wrapping inside the
          card's padding and border.
        </Text>
        <Text style={styles.body} numberOfLines={1}>
          A single line that is far too long to fit, so it ends with an
          ellipsis instead of wrapping onto a second line.
        </Text>
        <Text style={styles.body}>
          An inline <View style={styles.inlineView} /> view sits on the line.
        </Text>
        <View style={styles.baselineRow}>
          <Text style={styles.big}>Big</Text>
          <Text style={styles.body}>on the same baseline</Text>
          <Text style={styles.caps}>spaced caps</Text>
        </View>
      </View>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Scrolled to {Math.round(scrollY)}</Text>
        <Pressable
          onPress={() => scrollViewRef.current?.scrollToEnd()}
          style={({pressed}) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonLabel}>Scroll to end</Text>
        </Pressable>
      </View>
      <View style={styles.list}>
        {ROWS.map(row => (
          <Pressable
            key={row}
            onPress={() => setSelectedRow(row)}
            style={({pressed}) => [
              styles.listRow,
              row === selectedRow && styles.rowSelected,
              pressed && styles.rowPressed,
            ]}>
            <Text style={styles.body}>Row {row}</Text>
            {row === selectedRow && <Text style={styles.body}>Selected</Text>}
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={() => scrollViewRef.current?.scrollTo({y: 0})}
        style={({pressed}) => [styles.button, pressed && styles.buttonPressed]}>
        <Text style={styles.buttonLabel}>
          Back to top from {Math.round(scrollY)}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 24,
  },
  row: {
    flexDirection: 'row',
    gap: 16,
  },
  list: {
    width: 420,
    borderWidth: 1,
    borderColor: '#deddda',
    borderRadius: 12,
    overflow: 'hidden',
  },
  listRow: {
    cursor: 'pointer',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: '#f0efee',
    backgroundColor: '#ffffff',
  },
  rowSelected: {
    backgroundColor: '#e8f0fb',
  },
  rowPressed: {
    backgroundColor: '#deddda',
  },
  box: {
    width: 96,
    height: 96,
    borderRadius: 12,
  },
  bordered: {
    backgroundColor: '#f6f5f4',
    borderWidth: 4,
    borderColor: '#9141ac',
    borderTopColor: '#e66100',
  },
  leaf: {
    backgroundColor: '#f5c211',
    borderRadius: 0,
    borderTopLeftRadius: 48,
    borderBottomRightRadius: 48,
  },
  clipped: {
    backgroundColor: '#deddda',
    borderRadius: 48,
    overflow: 'hidden',
  },
  overflowingChild: {
    position: 'absolute',
    left: 48,
    top: 48,
    width: 96,
    height: 96,
    backgroundColor: '#2ec27e',
  },
  translucent: {
    backgroundColor: '#3584e4',
    opacity: 0.4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  label: {
    fontSize: 18,
  },
  hoverable: {
    cursor: 'pointer',
  },
  boxHovered: {
    borderWidth: 4,
    borderColor: '#241f31',
  },
  button: {
    cursor: 'pointer',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#3584e4',
  },
  buttonPressed: {
    backgroundColor: '#1a5fb4',
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#c0bfbc',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    fontSize: 15,
    color: '#241f31',
  },
  inputGrow: {
    flex: 1,
  },
  multilineInput: {
    minHeight: 72,
  },
  card: {
    width: 420,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: '#deddda',
    borderRadius: 12,
    backgroundColor: '#fafafa',
  },
  body: {
    fontSize: 15,
    color: '#3d3846',
  },
  bold: {
    fontWeight: 'bold',
  },
  italic: {
    fontStyle: 'italic',
  },
  colored: {
    color: '#c01c28',
  },
  underlined: {
    textDecorationLine: 'underline',
  },
  struck: {
    textDecorationLine: 'line-through',
  },
  inlineView: {
    width: 24,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#3584e4',
  },
  baselineRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  big: {
    fontSize: 32,
    fontWeight: '800',
  },
  caps: {
    fontSize: 12,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: '#9a9996',
  },
});
