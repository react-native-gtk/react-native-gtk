import type {ReactNode} from 'react';
import {StyleSheet, View} from 'react-native';

import {Slot} from '@react-native-gtk/gtk/slot';

import {type PopoverHandle, PopoverContext} from './usePopover';

// What a Popover and a MenuButton show in their popovers: their slot, which
// gives what it holds the popover's handle (usePopover). It's out of the
// layout of what the popover points at, and as large as what it holds, as a
// Dialog's content: Yoga fits an absolutely positioned view to the width of
// its parent, unless that is 0, and the slot's parent here is.
export function PopoverContent({handle, children}: {handle: PopoverHandle; children: ReactNode}) {
  return (
    <View style={styles.holder}>
      <Slot name="popover" style={styles.slot}>
        <PopoverContext.Provider value={handle}>{children}</PopoverContext.Provider>
      </Slot>
    </View>
  );
}

const styles = StyleSheet.create({
  holder: {position: 'absolute', width: 0, height: 0},
  slot: {position: 'absolute'},
});
