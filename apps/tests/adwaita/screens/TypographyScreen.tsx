import {HeaderBar, Text, ToolbarView} from '@react-native-gtk/adwaita';
import {Text as ReactNativeText, StyleSheet, View} from 'react-native';

// libadwaita's typography, under a header bar whose title is a GtkLabel in
// the heading style: from (24, 16) of the content, a column of each
// variant, named after it, then dimmed text, numeric digits, which line up
// where proportional ones don't, nested text, and
// React Native's own Text, black as upstream's. To the right, from (360, 16),
// two long texts wrapped at 240 pixels, in the body and caption variants'
// line heights. Run with the Adwaita package.
export default function TypographyScreen() {
  return (
    <ToolbarView topBar={<HeaderBar title="Typography" />}>
      <View style={styles.content}>
        <View style={styles.column}>
          <Text variant="title-1">title-1</Text>
          <Text variant="title-2">title-2</Text>
          <Text variant="title-3">title-3</Text>
          <Text variant="title-4">title-4</Text>
          <Text variant="heading">heading</Text>
          <Text variant="body">body</Text>
          <Text variant="caption-heading">caption-heading</Text>
          <Text variant="caption">caption</Text>
          <Text variant="document">document</Text>
          <Text variant="monospace">monospace</Text>
          <Text>No variant</Text>
          <Text dimmed>Dimmed</Text>
          <Text numeric>111 numeric</Text>
          <Text numeric>000 numeric</Text>
          <Text>111 proportional</Text>
          <Text>000 proportional</Text>
          <Text variant="body">
            Body with <Text variant="heading">a heading</Text> and <Text dimmed>dimmed words</Text>{' '}
            inside
          </Text>
          <ReactNativeText>React Native&apos;s Text</ReactNativeText>
        </View>
        <View style={styles.wrapped}>
          <Text variant="body">
            Body text wraps over several lines, each 140 percent as tall as its font is large, as
            libadwaita sets it.
          </Text>
          <Text variant="caption">
            Caption text wraps too, smaller, with the same line height for its size.
          </Text>
        </View>
      </View>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  content: {flex: 1, flexDirection: 'row', paddingHorizontal: 24, paddingTop: 16},
  column: {width: 312, gap: 4, alignItems: 'flex-start'},
  wrapped: {width: 240, marginLeft: 24, gap: 16},
});
