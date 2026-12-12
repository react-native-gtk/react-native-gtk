import type {ReactNode} from 'react';
import {StyleSheet} from 'react-native';

import PreferencesPageNativeComponent, {type NativeProps} from './PreferencesPageNativeComponent';

/** {@link PreferencesPage}'s props. */
export type PreferencesPageProps = NativeProps & {
  /** Its groups: {@link PreferencesGroup}s, and nothing else. */
  children?: ReactNode;
};

/**
 * A page of preferences, libadwaita's `AdwPreferencesPage`: its
 * {@link PreferencesGroup}s, one below the other, in a column as wide as
 * libadwaita keeps one, centered, which scrolls when the page is too short.
 * It fills its parent unless its style says otherwise.
 *
 * @example
 * ```tsx
 * <ToolbarView topBar={<HeaderBar title="Preferences" />}>
 *   <PreferencesPage>
 *     <PreferencesGroup title="Appearance">
 *       <SwitchRow title="Dark Style" value={dark} onValueChange={setDark} />
 *     </PreferencesGroup>
 *     <PreferencesGroup title="Behavior">
 *       <SwitchRow title="Open Links in Background" value={background} onValueChange={setBackground} />
 *     </PreferencesGroup>
 *   </PreferencesPage>
 * </ToolbarView>
 * ```
 */
export function PreferencesPage({style, ...props}: PreferencesPageProps) {
  return <PreferencesPageNativeComponent {...props} style={[styles.page, style]} />;
}

const styles = StyleSheet.create({
  page: {flex: 1},
});
