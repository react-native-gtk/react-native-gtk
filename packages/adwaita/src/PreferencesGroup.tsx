import {Slot} from '@react-native-gtk/gtk/slot';
import type {ReactNode} from 'react';

import PreferencesGroupNativeComponent, {type NativeProps} from './PreferencesGroupNativeComponent';

/** {@link PreferencesGroup}'s props. */
export type PreferencesGroupProps = NativeProps & {
  /** What it shows at the end of its header, beside its title, such as a button. */
  headerSuffix?: ReactNode;
  /**
   * What it shows below its rows, for what isn't a row, such as a
   * {@link ToggleGroup}. libadwaita puts it right below the rows, so space
   * it from them with its own style.
   */
  footer?: ReactNode;
  /**
   * Its rows, which it shows as a {@link BoxedList} does, such as
   * {@link ActionRow}, {@link SwitchRow}, {@link ComboRow}, {@link EntryRow}
   * and `ListBoxRow`.
   */
  children?: ReactNode;
};

/**
 * Rows under a heading, libadwaita's `AdwPreferencesGroup`: its title and
 * description, then its rows, in a boxed list, then its footer. Assistive
 * technologies read it as a group, named by its title. In a
 * {@link PreferencesPage}, GTK lays it out, so it takes no style there.
 * Anywhere else, it's as tall as GTK makes it, for the width its style or
 * its parent gives it.
 *
 * @example
 * ```tsx
 * <PreferencesGroup title="Notifications" description="How new messages show">
 *   <SwitchRow title="Show Banners" value={banners} onValueChange={setBanners} />
 *   <SwitchRow title="Play a Sound" value={sound} onValueChange={setSound} />
 * </PreferencesGroup>
 * ```
 */
export function PreferencesGroup({
  headerSuffix,
  footer,
  children,
  ...props
}: PreferencesGroupProps) {
  return (
    <PreferencesGroupNativeComponent {...props}>
      {headerSuffix != null && (
        <Slot key="header-suffix" name="header-suffix">
          {headerSuffix}
        </Slot>
      )}
      {children}
      {footer != null && (
        <Slot key="footer" name="footer">
          {footer}
        </Slot>
      )}
    </PreferencesGroupNativeComponent>
  );
}
