import {UIManager} from 'react-native';

import Navigation from './Navigation';
import {Page, SECTIONS} from './Sections';

// Run as an Adwaita app, by rngtk-adwaita-host, the window has no title bar
// of its own: the app shows its sections with a sidebar, whose header bars
// are its title bar, as GNOME's apps do. Otherwise, it shows them one after
// the other.
const isAdwaitaApp = UIManager.hasViewManagerConfig('AdwToolbarView');

export default function App() {
  return isAdwaitaApp ? (
    <Navigation />
  ) : (
    <Page>
      {SECTIONS.map(section => (
        <section.component key={section.name} />
      ))}
    </Page>
  );
}
