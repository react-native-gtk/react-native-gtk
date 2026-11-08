import {RouterLink, RouterPage} from '../components/RouterPage';

// A link to what doesn't exist, at (24, 70).
export default function TabsHome() {
  return (
    <RouterPage>
      <RouterLink label="Missing" href="/missing" />
    </RouterPage>
  );
}
