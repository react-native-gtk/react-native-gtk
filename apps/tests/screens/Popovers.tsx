import {Button, MenuButton, Popover, usePopover} from '@react-native-gtk/gtk/components';
import {MinusIcon, PlusIcon} from '@react-native-gtk/icons';
import {useState} from 'react';
import {PlatformColor, Pressable, StyleSheet, Text, View} from 'react-native';

// Popovers, in a row from (24, 24), 40 high: a MenuButton titled Zoom, at
// its start, whose popover holds Zoom Out, the zoom, Zoom In, and Reset,
// which closes it, and lists the keys pressed in it; a color swatch, a
// focusable Pressable 40 by 40 centered at x 400, in a Popover, whose
// popover lists three colors, each closing it; and a Details button, its
// right edge at x 776, in a Popover that stays open when asked to close,
// until its Done. Below, from y 88, the zoom, then what a person did.
export default function Popovers() {
  const [zoom, setZoom] = useState(100);
  const [color, setColor] = useState('Blue');
  const [choosing, setChoosing] = useState(false);
  const [details, setDetails] = useState(false);
  const [events, setEvents] = useState<string[]>([]);
  const log = (event: string) => setEvents(current => [...current, event]);
  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <MenuButton
          title="Zoom"
          popover={<ZoomControls zoom={zoom} onZoomChange={setZoom} onKey={log} />}
        />
        <Popover
          visible={choosing}
          onRequestClose={() => {
            log('Color closed');
            setChoosing(false);
          }}
          content={
            <Colors
              onChoose={choice => {
                setColor(choice);
                log(`Chose ${choice}`);
              }}
            />
          }>
          <Pressable
            accessibilityLabel="Color"
            accessibilityRole="button"
            style={[styles.swatch, {backgroundColor: COLORS[color]}]}
            onPress={() => setChoosing(true)}
          />
        </Popover>
        <Popover
          visible={details}
          onRequestClose={() => log('Details asked to close')}
          content={
            <View style={styles.details}>
              <Text style={styles.popoverText}>Escape keeps this open.</Text>
              <Button
                title="Done"
                onPress={() => {
                  log('Done');
                  setDetails(false);
                }}
              />
            </View>
          }>
          <Button title="Details" onPress={() => setDetails(true)} />
        </Popover>
      </View>
      <Text style={styles.text}>Zoom: {zoom}%</Text>
      <Text style={styles.text}>Events: {events.length > 0 ? events.join(', ') : 'none'}</Text>
    </View>
  );
}

const COLORS: Record<string, string> = {Blue: '#3584e4', Green: '#33d17a', Orange: '#ff7800'};

function ZoomControls({
  zoom,
  onZoomChange,
  onKey,
}: {
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onKey: (event: string) => void;
}) {
  const popover = usePopover();
  return (
    <View style={styles.zoom} onKeyDown={event => onKey(`Key ${event.nativeEvent.code}`)}>
      <Button
        icon={MinusIcon}
        accessibilityLabel="Zoom Out"
        onPress={() => onZoomChange(zoom - 10)}
      />
      <Text style={[styles.popoverText, styles.zoomLabel]}>{zoom}%</Text>
      <Button
        icon={PlusIcon}
        accessibilityLabel="Zoom In"
        onPress={() => onZoomChange(zoom + 10)}
      />
      <Button
        title="Reset"
        onPress={() => {
          onZoomChange(100);
          popover.close();
        }}
      />
    </View>
  );
}

function Colors({onChoose}: {onChoose: (color: string) => void}) {
  const popover = usePopover();
  return (
    <View style={styles.colors}>
      {Object.entries(COLORS).map(([name, value]) => (
        <Pressable
          key={name}
          accessibilityRole="button"
          style={styles.color}
          onPress={() => {
            onChoose(name);
            popover.close();
          }}>
          <View style={[styles.dot, {backgroundColor: value}]} />
          <Text style={styles.popoverText}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, padding: 24, gap: 24, backgroundColor: PlatformColor('window-bg-color')},
  row: {height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  swatch: {width: 40, height: 40, borderRadius: 20},
  text: {fontSize: 15, color: PlatformColor('window-fg-color')},
  zoom: {flexDirection: 'row', alignItems: 'center', gap: 6},
  // In the popover's colors, or the window's in a theme without them.
  popoverText: {fontSize: 15, color: PlatformColor('popover-fg-color', 'window-fg-color')},
  zoomLabel: {width: 48, textAlign: 'center'},
  colors: {width: 160},
  color: {flexDirection: 'row', alignItems: 'center', gap: 12, height: 36, paddingHorizontal: 8},
  dot: {width: 16, height: 16, borderRadius: 8},
  details: {width: 200, gap: 12},
});
