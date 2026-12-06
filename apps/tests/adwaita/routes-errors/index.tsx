import {RouterLink, RouterPage} from '../components/RouterPage';

// A button at (104, 90) that pushes the note, which throws until repaired.
export default function Index() {
  return (
    <RouterPage>
      <RouterLink label="Open note" href="/note" push />
    </RouterPage>
  );
}
