import {RouterLink, RouterPage} from '../../support/RouterPage';

// Links at (24, 24) and (208, 24): to the other page, and to what doesn't exist.
export default function PlainHome() {
  return (
    <RouterPage>
      <RouterLink label="Other" href="/other" />
      <RouterLink label="Missing" href="/missing" />
    </RouterPage>
  );
}
