import {
  HeaderBar,
  Text,
  ToolbarView,
  ViewStack,
  ViewStackPage,
  ViewSwitcherBar,
} from '@react-native-gtk/adwaita';
import {CutleryIcon, HeartIcon, ShoppingCartIcon} from '@react-native-gtk/icons';
import {StyleSheet, View} from 'react-native';

import {recipes} from '../reference';

// The recipes the API reference shows on ViewSwitcherBar's page, as a narrow
// window has them: a header bar titled Recipes, the recipes' titles, and at
// the bottom, from y 544, a view switcher bar with Recipes, Shopping, with a
// badge of 3, and Favorites. Run with the Adwaita package.
export default function ReferenceSwitcherBarScreen() {
  return (
    <ToolbarView
      topBar={<HeaderBar title="Recipes" />}
      bottomBar={<ViewSwitcherBar stack="recipes" reveal />}>
      <ViewStack nativeID="recipes">
        <ViewStackPage name="recipes" title="Recipes" icon={CutleryIcon}>
          <View style={styles.page}>
            {recipes.map(recipe => (
              <Text key={recipe.title} variant="heading">
                {recipe.title}
              </Text>
            ))}
          </View>
        </ViewStackPage>
        <ViewStackPage name="shopping" title="Shopping" icon={ShoppingCartIcon} badgeNumber={3} />
        <ViewStackPage name="favorites" title="Favorites" icon={HeartIcon} />
      </ViewStack>
    </ToolbarView>
  );
}

const styles = StyleSheet.create({
  page: {padding: 24, gap: 16},
});
