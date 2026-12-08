import {
  HeaderBar,
  NavigationPage,
  NavigationSplitView,
  Text,
  ToolbarView,
} from '@react-native-gtk/adwaita';
import {StyleSheet, View} from 'react-native';

// A split view whose sidebar takes 0.4 of its width, between 300 and 360:
// 320 wide on the 800 wide screen, beside the content, and 300 on a window
// 600 wide. The sidebar's rows have long names, which fit at 300.
export default function SidebarWidthScreen() {
  return (
    <NavigationSplitView minSidebarWidth={300} maxSidebarWidth={360} sidebarWidthFraction={0.4}>
      <NavigationPage title="Projects">
        <ToolbarView topBar={<HeaderBar />}>
          <View style={styles.rows}>
            <Text variant="heading">Quarterly Planning - Design</Text>
            <Text variant="heading">Website Redesign Launch</Text>
          </View>
        </ToolbarView>
      </NavigationPage>
      <NavigationPage title="Quarterly Planning - Design">
        <ToolbarView topBar={<HeaderBar />}>
          <Text style={styles.content}>Tasks</Text>
        </ToolbarView>
      </NavigationPage>
    </NavigationSplitView>
  );
}

const styles = StyleSheet.create({
  rows: {padding: 12, gap: 12},
  content: {padding: 24},
});
