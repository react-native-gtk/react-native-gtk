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

// An item of a ListBoxFlatList, with its index and its key (keyExtractor's).
export type ListBoxItem<ItemT> = {item: ItemT; index: number; key: string};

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
  appearance?: ListBoxAppearance;
  // 'single' by default, as GTK's.
  selectionMode?: ListBoxSelectionMode;
  // The key of the selected item, if any.
  selectedKey?: string | null;
  // When a person selected an item, or left none selected.
  onSelect?: (item: ListBoxItem<ItemT> | null) => void;
  // When a person activated an item: a click, or Enter or Space while its row
  // has the keyboard focus.
  onActivate?: (item: ListBoxItem<ItemT>) => void;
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

// A FlatList whose items are a ListBox's rows: GTK draws them in the theme's
// style, and a person selects and activates them with the pointer and the
// keyboard, as GTK has it, while FlatList renders only those near what shows.
// It scrolls vertically; renderItem gives what each row holds.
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
