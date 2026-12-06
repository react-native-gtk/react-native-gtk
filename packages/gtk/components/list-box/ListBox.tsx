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
  /** Its rows: `ListBoxRow`s, or rows of packages, such as the Adwaita package's. */
  children?: ReactNode;
};

// What a row calls as a person selects it.
const SelectionContext = createContext<() => void>(() => {});

// A GtkListBox: rows, one below the other, which a person selects and
// activates with the pointer and the keyboard, as GTK has it, and which
// assistive technologies read as a list. It is as tall as its rows, for the
// width its style or its parent gives it; a ScrollView or a FlatList
// (ListBoxFlatList) scrolls it. The rows' selected props say which are
// selected: after a person selects another, they apply again once the app has
// rendered, as a Switch's value does, so a selection the app ignores does not
// stay.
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

export type ListBoxRowProps = Omit<ViewProps, 'children'> & {
  selected?: boolean;
  // Whether a person can select it; true by default, as GTK's.
  selectable?: boolean;
  // Whether a person can activate it, which highlights it under the pointer;
  // true by default, as GTK's.
  activatable?: boolean;
  // When a person selected it.
  onSelect?: () => void;
  // When a person activated it: a click, or Enter or Space while it has the
  // keyboard focus.
  onActivate?: () => void;
  // What it shows, which `style` lays out.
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

// A GtkListBoxRow of a ListBox, which the theme styles, and GTK lays out: as
// wide as the list, and as tall as what it holds, which it centers in itself,
// with the theme's padding around it. It takes the keyboard focus, and
// assistive technologies read it as an item of the list, by what it holds.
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
