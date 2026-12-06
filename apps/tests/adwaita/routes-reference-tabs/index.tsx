import {Text} from '@react-native-gtk/adwaita';
import {BreadIcon, CakeIcon, EggIcon, LeafIcon} from '@react-native-gtk/icons';
import {PlatformColor, ScrollView, StyleSheet, View} from 'react-native';

import {recipes} from '../reference';

const icons = [BreadIcon, EggIcon, CakeIcon, LeafIcon];

export default function Recipes() {
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text variant="heading">This Week</Text>
        <View style={styles.grid}>
          {recipes.map((recipe, index) => {
            const Icon = icons[index];
            return (
              <View key={recipe.title} style={styles.card}>
                <View style={[styles.art, {backgroundColor: recipe.color}]}>
                  <Icon size={40} color={recipe.ink} />
                </View>
                <View style={styles.caption}>
                  <Text variant="heading">{recipe.title}</Text>
                  <Text variant="caption" dimmed>
                    {recipe.time} · {recipe.level}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {alignItems: 'center', padding: 24},
  page: {gap: 12, width: 584},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 16},
  card: {
    width: 284,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: PlatformColor('card-bg-color'),
  },
  art: {height: 112, alignItems: 'center', justifyContent: 'center'},
  caption: {padding: 12, gap: 2},
});
