import type {ViewProps} from 'react-native';

import {flattenMenu, type MenuSection} from '../menu/Menu';
import GtkContextMenu from './ContextMenuNativeComponent';

/** {@link ContextMenu}'s props. */
export type ContextMenuProps = ViewProps & {
  /** The menu's sections, in order. Without items, it opens no menu. */
  menu: MenuSection[];
};

/**
 * A view, laid out as any, whose `menu` opens as GTK's context menus do: at
 * the pointer, on a right click or a long press of a finger, and below the
 * view, on the Menu key or Shift+F10 while the keyboard focus is in it. A
 * press stays its children's, and a widget with a menu of its own, such as a
 * `TextInput`, keeps it. The long press opens the menu instead of a
 * `Pressable`'s `onLongPress`.
 *
 * @example
 * ```tsx
 * <ContextMenu
 *   menu={[
 *     [
 *       {label: 'Play Next', onSelect: playNext},
 *       {label: 'Add to Queue', onSelect: queue},
 *     ],
 *     [{label: 'Remove From Playlist', onSelect: remove}],
 *   ]}>
 *   <TrackRow track={track} />
 * </ContextMenu>
 * ```
 */
export function ContextMenu({menu, ...props}: ContextMenuProps) {
  const {items, handlers} = flattenMenu(menu);
  return (
    <GtkContextMenu
      {...props}
      items={items}
      onSelect={event => handlers[event.nativeEvent.index]?.()}
    />
  );
}
