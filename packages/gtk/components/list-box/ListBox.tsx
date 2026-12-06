import {
  type ComponentRef,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type {NativeSyntheticEvent, ViewProps} from 'react-native';

import {Slot} from '../slot';
import GtkListBox, {Commands} from './ListBoxNativeComponent';
import GtkListBoxRow, {type ExtentChangeEvent} from './ListBoxRowNativeComponent';
import GtkListBoxSpacer from './ListBoxSpacerNativeComponent';

/**
 * The theme's styles for lists: a sidebar to navigate with, as in Files
 * (`'navigation-sidebar'`), rows with more space (`'rich-list'`), or
 * libadwaita's boxed list (`'boxed-list'`), as the Adwaita package's
 * `BoxedList` is.
 */
export type ListBoxAppearance = 'navigation-sidebar' | 'rich-list' | 'boxed-list';

/**
 * How many rows a person can select: none (`'none'`), at most one
 * (`'single'`), or always one, which a click or the arrow keys move
 * (`'browse'`).
 */
export type ListBoxSelectionMode = 'none' | 'single' | 'browse';

/** {@link ListBox}'s props. */
export type ListBoxProps = Omit<ViewProps, 'children'> & {
  /** The theme's style for the list. */
  appearance?: ListBoxAppearance;
  /**
   * How many rows a person can select.
   *
   * @default 'single'
   */
  selectionMode?: ListBoxSelectionMode;
  /**
   * Called when a person leaves no row selected, as Ctrl and a click on the
   * selected row do.
   */
  onUnselect?: () => void;
  /** Its rows: {@link ListBoxRow}s, or rows of packages, such as the Adwaita package's. */
  children?: ReactNode;
};

// What a row calls as a person selects it.
const SelectionContext = createContext<() => void>(() => {});

/**
 * Rows, one below the other, GTK's `GtkListBox`, which GTK draws in the
 * theme's style, and which a person selects and activates as in GNOME's
 * apps: with the pointer, or with the arrow keys, Page Up and Page Down, and
 * Enter or Space. Assistive technologies read it as a list. It's as tall as
 * its rows, for the width its style or its parent gives it: a `ScrollView`
 * scrolls it, and a {@link ListBoxFlatList} is one for many items.
 *
 * The rows' `selected` props say which are selected: after a person selects
 * another, they apply again once the app has rendered, as a `Switch`'s
 * `value` does, so a selection the app ignores doesn't stay.
 *
 * @example
 * ```tsx
 * <ListBox appearance="rich-list" selectionMode="none">
 *   <ListBoxRow onActivate={openAccount}>
 *     <Text>Account</Text>
 *   </ListBoxRow>
 *   <ListBoxRow onActivate={openStorage}>
 *     <Text>Storage</Text>
 *   </ListBoxRow>
 * </ListBox>
 * ```
 */
export function ListBox({onUnselect, children, ...props}: ListBoxProps) {
  const ref = useRef<ComponentRef<typeof GtkListBox>>(null);
  // Changes as a person selects, as Switch keeps its native value.
  const [selections, setSelections] = useState(0);
  const selected = useCallback(() => setSelections(count => count + 1), []);
  useLayoutEffect(() => {
    if (selections > 0 && ref.current != null) {
      Commands.applySelection(ref.current);
    }
  }, [selections]);
  return (
    <SelectionContext value={selected}>
      <GtkListBox
        {...props}
        ref={ref}
        onUnselect={() => {
          onUnselect?.();
          selected();
        }}>
        {children}
      </GtkListBox>
    </SelectionContext>
  );
}

/** {@link ListBoxRow}'s props. */
export type ListBoxRowProps = Omit<ViewProps, 'children'> & {
  /** Whether it's selected. */
  selected?: boolean;
  /**
   * Whether a person can select it.
   *
   * @default true
   */
  selectable?: boolean;
  /**
   * Whether a person can activate it, which highlights it under the pointer.
   *
   * @default true
   */
  activatable?: boolean;
  /**
   * Called when a person selects it. The rows' `selected` props apply again
   * once the app has rendered.
   */
  onSelect?: () => void;
  /**
   * Called when a person activates it: a click, or Enter or Space while it
   * has the keyboard focus.
   */
  onActivate?: () => void;
  /** What it shows, which its `style` lays out. */
  children?: ReactNode;
};

type RowProps = ListBoxRowProps & {
  onExtentChange?: (event: NativeSyntheticEvent<ExtentChangeEvent>) => void;
  onFocusEnter?: () => void;
};

// A ListBoxRow, with what a FlatList needs of it.
export function Row({style, children, onSelect, onActivate, onFocusEnter, ...props}: RowProps) {
  const selected = use(SelectionContext);
  return (
    <GtkListBoxRow
      {...props}
      onSelect={() => {
        onSelect?.();
        selected();
      }}
      onActivate={onActivate != null ? () => onActivate() : undefined}
      onFocusEnter={onFocusEnter != null ? () => onFocusEnter() : undefined}>
      <Slot name="child" style={style}>
        {children}
      </Slot>
    </GtkListBoxRow>
  );
}

/**
 * A row of a {@link ListBox}, GTK's `GtkListBoxRow`, which the theme styles
 * and GTK lays out: as wide as the list, and as tall as what it holds, inside
 * the theme's padding. It takes the keyboard focus, and assistive
 * technologies read it as an item of the list, by what it holds.
 *
 * @example
 * ```tsx
 * <ListBoxRow selected={chat.id === selected} onSelect={() => setSelected(chat.id)}>
 *   <Text>{chat.name}</Text>
 * </ListBoxRow>
 * ```
 */
export function ListBoxRow(props: ListBoxRowProps) {
  return <Row {...props} />;
}

// A row of a ListBox the theme leaves alone, which no one can focus, select
// or activate, as large as what it holds: for what a FlatList shows between
// its items' rows.
export function Spacer({children}: {children?: ReactNode}) {
  return (
    <GtkListBoxSpacer>
      <Slot name="child">{children}</Slot>
    </GtkListBoxSpacer>
  );
}
