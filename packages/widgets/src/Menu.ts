// The menus MenuButton and ContextMenu show, as their props take them, and as
// the host's Menu (<rngtk/Menu.h>) takes them.

/** An item of a {@link MenuButton}'s or a {@link ContextMenu}'s menu. */
export type MenuItem = {
  /** Its label. */
  label: string;
  /**
   * Called when a person chooses it. An item with a submenu opens it
   * instead.
   */
  onSelect?: () => void;
  /** Whether a person can't choose it, which dims it. */
  disabled?: boolean;
  /**
   * Whether its check mark is checked. Without it, the item has none.
   * Choosing the item doesn't change it: its `onSelect` does.
   */
  checked?: boolean;
  /**
   * Its keyboard shortcut, in GTK's syntax, such as `'<Control>n'`, which
   * the menu shows beside it, and which chooses it while the menu's
   * component is mounted: anywhere in the window for a `MenuButton`, while
   * the keyboard focus is in its view for a `ContextMenu`.
   */
  shortcut?: string;
  /** The sections of the submenu it opens. */
  submenu?: MenuSection[];
};

/** Items a menu shows together, separated from the other sections by a line. */
export type MenuSection = MenuItem[];

// An item of the menu, or of one of its submenus, in the order they show, as
// the native components' `items` prop takes them.
export type FlatMenuItem = {
  label: string;
  // Its menu's section, from 0: items of the same menu in different
  // sections are separated.
  section: number;
  // The index of the item whose submenu holds it, or -1 for the menu's own.
  parent: number;
  disabled: boolean;
  // Whether it shows a check mark, and whether the mark is checked.
  checkable: boolean;
  checked: boolean;
  // Its shortcut, or empty.
  shortcut: string;
};

// The items of `menu`, flattened, and each one's onSelect, at the same index,
// which the native components' `onSelect` gives.
export function flattenMenu(menu: MenuSection[]): {
  items: FlatMenuItem[];
  handlers: (MenuItem['onSelect'] | undefined)[];
} {
  const items: FlatMenuItem[] = [];
  const handlers: (MenuItem['onSelect'] | undefined)[] = [];
  const add = (sections: MenuSection[], parent: number) => {
    sections.forEach((section, sectionIndex) => {
      for (const item of section) {
        const index = items.length;
        items.push({
          label: item.label,
          section: sectionIndex,
          parent,
          disabled: item.disabled ?? false,
          checkable: item.checked != null,
          checked: item.checked ?? false,
          shortcut: item.shortcut ?? '',
        });
        handlers.push(item.submenu == null ? item.onSelect : undefined);
        if (item.submenu != null) {
          add(item.submenu, index);
        }
      }
    });
  };
  add(menu, -1);
  return {items, handlers};
}
