import {RouterPage} from '../components/RouterPage';

let repaired = false;

// Makes the note render, the next time it tries.
export function repair() {
  repaired = true;
}

// Throws while rendering until repaired, which shows the router's own error
// page, with its Try Again button, in the stack's page.
export default function Note() {
  if (!repaired) {
    throw new Error('The note could not be read');
  }
  return <RouterPage />;
}
