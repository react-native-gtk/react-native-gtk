import {type RouteContext, RouterRoot} from '@react-native-gtk/router';

import {RoundCovers} from '../home/Cover';

// The music app of RouterHome, as the website's home page shows it once Fast
// Refresh has applied an edit that makes its album covers round: laid out as
// RouterHome, with Night Bus's cover from (653, 93) to (770, 210). Run with
// the Adwaita package.
const context: RouteContext = (require as any).context('../routes-home', true, /\.tsx$/);

export default function HomeRefresh() {
  return (
    <RoundCovers.Provider value={true}>
      <RouterRoot context={context} />
    </RoundCovers.Provider>
  );
}
