import {useLayoutEffect, useRef, useState} from 'react';
import {type StyleProp, TextInput, type ViewStyle} from 'react-native';

import {entryComponent} from '@react-native-gtk/gtk/entry';

import type {EntryProps} from './Entry';
import SearchBarNativeComponent, {Commands} from './SearchBarNativeComponent';

/** {@link SearchBar}'s props: its entry's, with whether it shows. */
export type SearchBarProps = Omit<EntryProps, 'style'> & {
  /** Whether it shows. Changed, it slides in or out. */
  searchMode?: boolean;
  /**
   * Called when a person opens or closes it: typing in its window opens it,
   * and Escape in its entry closes it. It turns back to `searchMode` unless
   * `searchMode` changes to it, as a `Switch` does with its value.
   */
  onSearchModeChange?: (searchMode: boolean) => void;
  /**
   * Whether typing in its window opens it, with what was typed in its entry,
   * as GNOME's apps start a search: while it's on the screen, and not while
   * a text field has the keyboard focus, or for shortcuts. Turn it off when
   * typing should start no search, or for all but one of the search bars on
   * the screen at once. Default `true`.
   */
  typeToSearch?: boolean;
  /** Lays the bar out. GTK places its entry. */
  style?: StyleProp<ViewStyle>;
};

/**
 * A search bar, GTK's `GtkSearchBar`, which slides in under a header bar
 * with a search entry, as in Files, Settings or Contacts: put it in a
 * {@link ToolbarView}'s `topBar`, after the {@link HeaderBar}. It takes its
 * entry's props, a `TextInput`'s, as {@link SearchEntry} does, and
 * `searchMode` and `onSearchModeChange` say whether it shows, as a `Switch`'s
 * `value` and `onValueChange` do. It holds its entry alone.
 *
 * As it opens, its entry takes the keyboard focus. Typing in its window opens
 * it, with what was typed. Escape in its entry closes it. As it closes, it
 * clears its entry, which sends `onChangeText`, and gives the keyboard focus
 * back to where it was. A {@link ToggleButton} in the header bar shows it, and
 * Ctrl+F is the app's to bind, with `Shortcuts`.
 *
 * @example
 * ```tsx
 * <Shortcuts shortcuts={{'<Control>f': () => setSearching(true)}}>
 *   <ToolbarView
 *     topBar={
 *       <>
 *         <HeaderBar
 *           title="Contacts"
 *           end={
 *             <ToggleButton
 *               icon={LoupeIcon}
 *               tooltip="Search"
 *               active={searching}
 *               onActiveChange={setSearching}
 *             />
 *           }
 *         />
 *         <SearchBar
 *           searchMode={searching}
 *           onSearchModeChange={setSearching}
 *           value={query}
 *           onChangeText={setQuery}
 *           placeholder="Search Contacts"
 *         />
 *       </>
 *     }>
 *     <ContactList query={query} />
 *   </ToolbarView>
 * </Shortcuts>
 * ```
 */
export function SearchBar({
  searchMode,
  onSearchModeChange,
  typeToSearch = true,
  style,
  ...entryProps
}: SearchBarProps) {
  const ref = useRef<React.ComponentRef<typeof SearchBarNativeComponent>>(null);
  // What the person opened or closed it to last, as Switch keeps its native
  // value.
  const [native, setNative] = useState<{searchMode: boolean | null}>({searchMode: null});
  useLayoutEffect(() => {
    const jsSearchMode = searchMode === true;
    if (native.searchMode != null && native.searchMode !== jsSearchMode && ref.current != null) {
      Commands.setSearchMode(ref.current, jsSearchMode);
    }
  }, [searchMode, native]);
  return (
    <SearchBarNativeComponent
      ref={ref}
      style={style}
      searchMode={searchMode === true}
      typeToSearch={typeToSearch}
      onSearchModeChange={event => {
        onSearchModeChange?.(event.nativeEvent.searchMode);
        setNative({searchMode: event.nativeEvent.searchMode});
      }}>
      <TextInput {...entryProps} {...entryComponent('GtkSearchBarEntry')} />
    </SearchBarNativeComponent>
  );
}
