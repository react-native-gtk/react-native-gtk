// The menus MenuButton and ContextMenu show, as their props take them, and as
// the host's Menu takes them.

export type MenuItem = {
  label: string;
  // A person chose it. Not called for an item with a submenu, which opens
  // it.
  onSelect?: () => void;
  disabled?: boolean;
  // A check mark, checked or not. Without it, the item has none.
  checked?: boolean;
  // The sections of the menu it opens.
  submenu?: MenuSection[];
};

// Items the menu shows together, separated from the other sections.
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
