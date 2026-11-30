import {
  BoxedList,
  EntryRow,
  HeaderBar,
  StatusPage,
  Text,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {Button} from '@react-native-gtk/gtk/components';
import {type ComponentRef, type RefObject, useEffect, useRef, useState} from 'react';
import {StyleSheet, type TextInput, View} from 'react-native';

type Measurable = ComponentRef<typeof View>;

// Views that GTK places, in a toolbar view filling the window: a header bar
// with a button at its start and one at its end, and a title widget it
// centers, and a status page that centers a button below its title, and a
// boxed list, whose rows GTK places in their views' place. Once the
// window's layout settles, the content's top left corner shows where each is
// in the window, as measureInWindow says, to compare with where GTK drew them,
// and it logs "Placed views: measured".
export default function PlacedViewsScreen() {
  const start = useRef<Measurable>(null);
  const menu = useRef<Measurable>(null);
  const title = useRef<Measurable>(null);
  const inside = useRef<Measurable>(null);
  const row = useRef<ComponentRef<typeof TextInput>>(null);
  const [lines, setLines] = useState<string[]>([]);
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);
  useEffect(() => {
    if (lines.length > 0) {
      console.log('Placed views: measured');
    }
  }, [lines]);

  const measureAll = () => {
    const views: [string, RefObject<Pick<Measurable, 'measureInWindow'> | null>][] = [
      ['Start', start],
      ['Menu', menu],
      ['Title', title],
      ['Inside', inside],
      ['Row', row],
    ];
    Promise.all(
      views.map(
        ([name, ref]) =>
          new Promise<string>(resolve => {
            ref.current?.measureInWindow((x, y, width, height) =>
              resolve(`${name}: ${x}, ${y}, ${width} × ${height}`),
            );
          }),
      ),
    ).then(setLines);
  };
  // Once GTK has placed them anew, as the window's layout changes.
  const measureSoon = () => {
    clearTimeout(timeout.current);
    timeout.current = setTimeout(measureAll, 200);
  };

  return (
    <ToolbarView
      topBar={
        <HeaderBar
          start={
            <View ref={start}>
              <Button title="Start" />
            </View>
          }
          end={
            <View ref={menu}>
              <Button title="Menu" />
            </View>
          }
          titleWidget={
            <View ref={title}>
              <Text variant="heading">Placed Views</Text>
            </View>
          }
        />
      }>
      <View style={styles.content} onLayout={measureSoon}>
        <StatusPage title="Status">
          <View ref={inside}>
            <Button title="Inside" />
          </View>
          <BoxedList style={styles.list}>
            <EntryRow title="First" />
            <EntryRow ref={row} title="Second" />
          </BoxedList>
        </StatusPage>
        <View style={styles.results}>
          {lines.map(line => (
            <Text key={line}>{line}</Text>
          ))}
        </View>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1},
  list: {width: 300},
  results: {position: 'absolute', left: 12, top: 12},
});
