import {CutleryIcon, HeartIcon, ShoppingCartIcon} from '@react-native-gtk/icons';
import {Tabs} from '@react-native-gtk/router';

export default function RecipesLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{title: 'Recipes', tabBarIcon: CutleryIcon}} />
      <Tabs.Screen
        name="shopping"
        options={{title: 'Shopping', tabBarIcon: ShoppingCartIcon, tabBarBadge: 3}}
      />
      <Tabs.Screen name="favorites" options={{title: 'Favorites', tabBarIcon: HeartIcon}} />
    </Tabs>
  );
}
