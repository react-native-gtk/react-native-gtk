import {RouterLink, RouterPage} from '../components/RouterPage';

// A link to a message, at (224, 70), beside the 200 wide sidebar.
export default function Inbox() {
  return (
    <RouterPage>
      <RouterLink label="Message" href="/42" />
    </RouterPage>
  );
}
