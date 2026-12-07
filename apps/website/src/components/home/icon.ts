// One of GNOME's symbolic icons, as the icons package has it, as SVG that
// follows the text's color, with its accent parts in the site's accent.
import list from '../../../../../packages/icons/icons.json';
import {galleryIcon} from '../../../scripts/reference/icons.mts';

const modules = import.meta.glob<string>('../../../../../packages/icons/src/icons/*.js', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export function icon(name: string): string {
  const entry = list.find(each => each.name === name);
  if (entry == null) {
    throw new Error(`The icons package has no ${name}`);
  }
  return galleryIcon(entry, modules[`../../../../../packages/icons/src/icons/${name}.js`]).svg;
}
