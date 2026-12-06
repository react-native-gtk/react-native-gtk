import {
  type ComponentProps,
  createContext,
  isValidElement,
  type ReactNode,
  type Ref,
  use,
  useCallback,
  useMemo,
} from 'react';
import {
  FlatList,
  type FlatListProps,
  type LayoutChangeEvent,
  ScrollView,
  type ScrollViewProps,
} from 'react-native';

import {ListBox, type ListBoxAppearance, type ListBoxSelectionMode, Row, Spacer} from './ListBox';

/**
 * An item of a {@link ListBoxFlatList}, with its index, and its key, as
 * `keyExtractor` gives it.
 */
export type ListBoxItem<ItemT> = {
  /** The item, of the list's `data`. */
  item: ItemT;
  /** Its index in `data`. */
  index: number;
  /** Its key, as `keyExtractor` gives it. */
  key: string;
};

/** {@link ListBoxFlatList}'s props. */
export type ListBoxFlatListProps<ItemT> = Omit<
  FlatListProps<ItemT>,
  | 'horizontal'
  | 'inverted'
  | 'numColumns'
  | 'columnWrapperStyle'
  | 'stickyHeaderIndices'
  | 'renderScrollComponent'
  | 'CellRendererComponent'
> & {
  /** The theme's style for the list. */
  appearance?: ListBoxAppearance;
  /**
   * How many rows a person can select.
   *
   * @default 'single'
   */
  selectionMode?: ListBoxSelectionMode;
  /** The key of the selected item, if any. */
  selectedKey?: string | null;
  /**
   * Called when a person selects an item, or with `null` when they leave
   * none selected.
   */
  onSelect?: (item: ListBoxItem<ItemT> | null) => void;
  /**
   * Called when a person activates an item: a click, or Enter or Space while
   * its row has the keyboard focus.
   */
  onActivate?: (item: ListBoxItem<ItemT>) => void;
  /** A ref to its `FlatList`, for its methods. */
  ref?: Ref<FlatList<ItemT>>;
};

type Selection = {
  selectedKey?: string | null;
  onSelect?: (item: ListBoxItem<unknown> | null) => void;
  onActivate?: (item: ListBoxItem<unknown>) => void;
};

const SelectionContext = createContext<Selection>({});

type CellProps = {
  cellKey: string;
  index: number;
  item: unknown;
  onLayout?: (event: LayoutChangeEvent) => void;
  onFocusCapture?: (event: unknown) => void;
  children?: ReactNode;
};

// What FlatList shows each item in (CellRendererComponent): a row, which
// tells FlatList the space the list gives it as its layout, so its spacers
// take the place of rows exactly, and which keeps the row FlatList renders
// while it has the keyboard focus.
function Cell({cellKey, index, item, onLayout, onFocusCapture, children}: CellProps) {
  const {selectedKey, onSelect, onActivate} = use(SelectionContext);
  return (
    <Row
      selected={selectedKey === cellKey}
      onSelect={() => onSelect?.({item, index, key: cellKey})}
      onActivate={() => onActivate?.({item, index, key: cellKey})}
      onExtentChange={event => {
        const {offset, length} = event.nativeEvent;
        onLayout?.({
          nativeEvent: {layout: {x: 0, y: offset, width: 0, height: length}},
        } as LayoutChangeEvent);
      }}
      onFocusEnter={() => onFocusCapture?.({})}>
      {children}
    </Row>
  );
}

// FlatList's own views between its items' cells, its spacers, header, footer
// and what shows while it is empty, which it keys with a $, each in a spacer.
function inRows(children: ReactNode): ReactNode {
  return (Array.isArray(children) ? children : [children]).map(child =>
    isValidElement(child) && typeof child.key === 'string' && child.key.startsWith('$') ? (
      <Spacer key={child.key}>{child}</Spacer>
    ) : (
      child
    ),
  );
}

type ListBoxScrollViewProps = ScrollViewProps & {
  appearance?: ListBoxAppearance;
  selectionMode?: ListBoxSelectionMode;
  onUnselect?: () => void;
  ref?: ComponentProps<typeof ScrollView>['ref'];
};

function ListBoxScrollView({
  appearance,
  selectionMode,
  onUnselect,
  children,
  ref,
  ...props
}: ListBoxScrollViewProps) {
  return (
    <ScrollView {...props} ref={ref}>
      <ListBox appearance={appearance} selectionMode={selectionMode} onUnselect={onUnselect}>
        {inRows(children)}
      </ListBox>
    </ScrollView>
  );
}

/**
 * A [`FlatList`](https://reactnative.dev/docs/flatlist) whose items are a
 * {@link ListBox}'s rows: GTK draws them in the theme's style, and a person
 * selects and activates them as in a `ListBox`, while it renders only those
 * near what shows. It takes `FlatList`'s props and methods, except those for
 * horizontal lists, columns and sticky headers, and scrolls vertically;
 * `renderItem` gives what each row holds. Its header, its footer and what it
 * shows while empty are in rows the theme leaves alone. The row with the
 * keyboard focus stays rendered, so the keys go on from it however far a
 * person moves.
 *
 * @example
 * ```tsx
 * <ListBoxFlatList
 *   appearance="navigation-sidebar"
 *   data={chats}
 *   keyExtractor={chat => chat.id}
 *   selectedKey={selected}
 *   onSelect={item => setSelected(item?.key ?? null)}
 *   onActivate={({item}) => openChat(item)}
 *   renderItem={({item}) => <ChatRow chat={item} />}
 * />
 * ```
 */
export function ListBoxFlatList<ItemT>({
  appearance,
  selectionMode,
  selectedKey,
  onSelect,
  onActivate,
  ...props
}: ListBoxFlatListProps<ItemT>) {
  const onUnselect = useCallback(() => onSelect?.(null), [onSelect]);
  const renderScrollComponent = useCallback(
    (scrollProps: ScrollViewProps) => (
      <ListBoxScrollView
        {...scrollProps}
        appearance={appearance}
        selectionMode={selectionMode}
        onUnselect={onUnselect}
      />
    ),
    [appearance, selectionMode, onUnselect],
  );
  const selection = useMemo(
    () => ({selectedKey, onSelect, onActivate}) as Selection,
    [selectedKey, onSelect, onActivate],
  );
  return (
    <SelectionContext value={selection}>
      <FlatList
        {...props}
        renderScrollComponent={renderScrollComponent}
        CellRendererComponent={Cell as FlatListProps<ItemT>['CellRendererComponent']}
      />
    </SelectionContext>
  );
}
