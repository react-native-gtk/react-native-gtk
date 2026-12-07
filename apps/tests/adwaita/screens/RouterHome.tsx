import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

// The music app the website's home page shows, with its code from
// ../routes-home: a sidebar 200 wide, with its pages and a section of mixes,
// then Recently Added, four columns of albums beside it from (224, 93), Field
// Notes's cover around (571, 151), Night Bus's from (653, 93) to (770, 210),
// and, once a cover is clicked, the bar of what plays along the bottom.
// Morning Run, in the sidebar's mixes, is at (100, 334), with its Play button
// at (436, 168). In a window 390 wide, the sidebar is a page of its own, with
// Albums at (195, 108), and Field Notes's cover is then at (101, 390). Run with
// the Adwaita package.
const context: RouteContext = (require as any).context('../routes-home', true, /\.tsx$/);

export default function RouterHomeScreen() {
  return <RouterRoot context={context} />;
}
