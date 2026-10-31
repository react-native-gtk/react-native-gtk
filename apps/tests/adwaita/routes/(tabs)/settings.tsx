import {RouterLink, RouterPage} from '../../screens/RouterPage';

// A link to the home tab, at (24, 70).
export default function Settings() {
  return (
    <RouterPage>
      <RouterLink label="Home" href="/" />
    </RouterPage>
  );
}
