import {RouterLink, RouterPage} from '../../components/RouterPage';

// A link to the slot's other page, at (24, 110).
export default function SlotHome() {
  return (
    <RouterPage>
      <RouterLink label="Other" href="./other" />
    </RouterPage>
  );
}
