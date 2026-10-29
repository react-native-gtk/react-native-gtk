import {createAdwaitaSidebarNavigator} from '@react-native-gtk/adwaita-navigation';
import {NavigationContainer} from '@react-navigation/native';

import {Page, SECTIONS} from './Sections';

const Sidebar = createAdwaitaSidebarNavigator();

// The sections as a GNOME app shows them: in a sidebar, each on a page of
// its own, or, on narrow windows, the sidebar, then the section picked
// there.
export default function Navigation() {
  return (
    <NavigationContainer>
      <Sidebar.Navigator sidebarTitle="Playground">
        {SECTIONS.map(section => (
          <Sidebar.Screen
            key={section.name}
            name={section.name}
            options={{
              sidebarIconName: section.iconName,
              sidebarStartsSection: section.sectionTitle != null,
              sidebarSectionTitle: section.sectionTitle,
            }}>
            {() => (
              <Page>
                <section.component />
              </Page>
            )}
          </Sidebar.Screen>
        ))}
      </Sidebar.Navigator>
    </NavigationContainer>
  );
}
