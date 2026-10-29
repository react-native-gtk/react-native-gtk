import {
  type ComponentType,
  createContext,
  type ReactNode,
  useContext,
  useRef,
  useState,
} from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

const COLORS = ['#e01b24', '#33d17a', '#3584e4'];
const ROWS = Array.from({length: 20}, (_, index) => index + 1);

// What the playground shows, a section at a time, with what a sidebar shows
// for each.
export type Section = {
  name: string;
  iconName: string;
  // The title of the sidebar's section the section starts, if any.
  sectionTitle?: string;
  component: ComponentType;
};

export const SECTIONS: Section[] = [
  {name: 'Views', iconName: 'view-grid-symbolic', component: ViewsSection},
  {name: 'Text', iconName: 'format-text-bold-symbolic', component: TextSection},
  {
    name: 'Text input',
    iconName: 'document-edit-symbolic',
    sectionTitle: 'Input',
    component: TextInputSection,
  },
  {
    name: 'Pressing',
    iconName: 'input-mouse-symbolic',
    component: PressingSection,
  },
  {
    name: 'Scrolling',
    iconName: 'view-list-symbolic',
    sectionTitle: 'Lists',
    component: ScrollingSection,
  },
];

// The page sections show in, which scrolls them, and what they scroll it with.
const PageScroll = createContext<{
  scrollY: number;
  scrollTo: (y: number) => void;
  scrollToEnd: () => void;
}>({scrollY: 0, scrollTo: () => {}, scrollToEnd: () => {}});

export function Page({children}: {children: ReactNode}) {
  const styles = useStyles();
  const [scrollY, setScrollY] = useState(0);
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  return (
    <PageScroll.Provider
      value={{
        scrollY,
        scrollTo: y => scrollViewRef.current?.scrollTo({y}),
        scrollToEnd: () => scrollViewRef.current?.scrollToEnd(),
      }}>
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.content}
        onScroll={event => setScrollY(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}>
        {children}
      </ScrollView>
    </PageScroll.Provider>
  );
}

function ViewsSection() {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <View style={[styles.box, styles.bordered]} />
      <View style={[styles.box, styles.leaf]} />
      <View style={[styles.box, styles.clipped]}>
        <View style={styles.overflowingChild} />
      </View>
      <View style={[styles.box, styles.translucent]} />
    </View>
  );
}

function TextSection() {
  const styles = useStyles();
  return (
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
        A single line that is far too long to fit, so it ends with an ellipsis
        instead of wrapping onto a second line.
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
  );
}

function TextInputSection() {
  const styles = useStyles();
  const [name, setName] = useState('');
  const [submittedName, setSubmittedName] = useState<string | null>(null);
  return (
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
  );
}

function PressingSection() {
  const styles = useStyles();
  const [pressCount, setPressCount] = useState(0);
  const [hoveredColor, setHoveredColor] = useState<string | null>(null);
  return (
    <>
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
      <View style={styles.labelRow}>
        <Text style={styles.label}>Running on {Platform.OS}</Text>
        <Pressable
          onPress={() => setPressCount(count => count + 1)}
          style={({pressed}) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonLabel}>Pressed {pressCount} times</Text>
        </Pressable>
      </View>
    </>
  );
}

function ScrollingSection() {
  const styles = useStyles();
  const {scrollY, scrollTo, scrollToEnd} = useContext(PageScroll);
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  return (
    <>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Scrolled to {Math.round(scrollY)}</Text>
        <Pressable
          onPress={scrollToEnd}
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
        onPress={() => scrollTo(0)}
        style={({pressed}) => [styles.button, pressed && styles.buttonPressed]}>
        <Text style={styles.buttonLabel}>
          Back to top from {Math.round(scrollY)}
        </Text>
      </Pressable>
    </>
  );
}

// The colors that follow the color scheme, as GNOME's palette has them.
type Palette = {
  text: string;
  body: string;
  dim: string;
  colored: string;
  border: string;
  separator: string;
  surface: string;
  card: string;
  selected: string;
  pressed: string;
  inputBorder: string;
  neutralBox: string;
  clippedBox: string;
};

const LIGHT: Palette = {
  text: '#241f31',
  body: '#3d3846',
  dim: '#9a9996',
  colored: '#c01c28',
  border: '#deddda',
  separator: '#f0efee',
  surface: '#ffffff',
  card: '#fafafa',
  selected: '#e8f0fb',
  pressed: '#deddda',
  inputBorder: '#c0bfbc',
  neutralBox: '#f6f5f4',
  clippedBox: '#deddda',
};

const DARK: Palette = {
  text: '#ffffff',
  body: '#deddda',
  dim: '#9a9996',
  colored: '#ff7b63',
  border: '#48484c',
  separator: '#3a3a3e',
  surface: '#2e2e32',
  card: '#2a2a2e',
  selected: '#1c3a5e',
  pressed: '#48484c',
  inputBorder: '#5e5c64',
  neutralBox: '#3d3846',
  clippedBox: '#5e5c64',
};

const STYLES = {light: createStyles(LIGHT), dark: createStyles(DARK)};

// The styles for the app's color scheme, which Appearance reports.
function useStyles() {
  return STYLES[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    // Narrow windows wrap the rows, and narrow the cards and the list.
    content: {
      alignItems: 'center',
      paddingVertical: 32,
      paddingHorizontal: 16,
      gap: 24,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 16,
    },
    list: {
      width: '100%',
      maxWidth: 420,
      borderWidth: 1,
      borderColor: c.border,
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
      borderTopColor: c.separator,
      backgroundColor: c.surface,
    },
    rowSelected: {
      backgroundColor: c.selected,
    },
    rowPressed: {
      backgroundColor: c.pressed,
    },
    box: {
      width: 96,
      height: 96,
      borderRadius: 12,
    },
    bordered: {
      backgroundColor: c.neutralBox,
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
      backgroundColor: c.clippedBox,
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
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 16,
    },
    label: {
      fontSize: 18,
      color: c.text,
    },
    hoverable: {
      cursor: 'pointer',
    },
    boxHovered: {
      borderWidth: 4,
      borderColor: c.text,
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
      borderColor: c.inputBorder,
      borderRadius: 8,
      backgroundColor: c.surface,
      fontSize: 15,
      color: c.text,
    },
    inputGrow: {
      flex: 1,
    },
    multilineInput: {
      minHeight: 72,
    },
    card: {
      width: '100%',
      maxWidth: 420,
      padding: 16,
      gap: 8,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      backgroundColor: c.card,
    },
    body: {
      fontSize: 15,
      color: c.body,
    },
    bold: {
      fontWeight: 'bold',
    },
    italic: {
      fontStyle: 'italic',
    },
    colored: {
      color: c.colored,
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
      color: c.text,
    },
    caps: {
      fontSize: 12,
      letterSpacing: 2,
      textTransform: 'uppercase',
      color: c.dim,
    },
  });
}
