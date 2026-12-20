import {Slot} from '@react-native-gtk/gtk/slot';
import {Children, createElement, isValidElement} from 'react';
import {type NativeSyntheticEvent, Text} from 'react-native';

import type {NativeProps as AvatarProps} from '../src/AvatarNativeComponent';
import type {NativeProps as BannerProps} from '../src/BannerNativeComponent';
import type {NativeProps as CardProps} from '../src/CardNativeComponent';
import type {NativeProps as StatusPageProps} from '../src/StatusPageNativeComponent';
import type {NativeProps as ToggleGroupProps} from '../src/ToggleGroupNativeComponent';
import type {NativeProps as ToolbarViewProps} from '../src/ToolbarViewNativeComponent';

// An AdwAvatar: an image, named after who or what it shows, as libadwaita
// names it.
export function AdwAvatar({text, ...props}: AvatarProps) {
  return createElement('AdwAvatar', {
    ...props,
    text,
    accessible: true,
    role: 'img',
    accessibilityLabel: props.accessibilityLabel ?? (text ? `Avatar of ${text}` : undefined),
  });
}

// An AdwBanner: its title, and its button, named by its label, which a press
// presses. Hidden, it shows nothing, as libadwaita hides what it holds.
export function AdwBanner({
  title,
  buttonLabel,
  revealed = true,
  onButtonPress,
  ...props
}: BannerProps) {
  return createElement(
    'AdwBanner',
    props,
    revealed && title ? <Text>{title}</Text> : null,
    revealed && buttonLabel
      ? createElement(
          'AdwBannerButton',
          {
            accessible: true,
            role: 'button',
            onPress: () => onButtonPress?.({nativeEvent: null} as NativeSyntheticEvent<null>),
          },
          <Text>{buttonLabel}</Text>,
        )
      : null,
  );
}

// A card: what it holds, and, with onPress, a button that a press presses,
// as Card's props make it.
export function AdwCard(props: CardProps) {
  return createElement('AdwCard', props);
}

// An AdwStatusPage: its title and description, then what it holds.
export function AdwStatusPage({title, description, children, ...props}: StatusPageProps) {
  return createElement(
    'AdwStatusPage',
    props,
    title ? <Text>{title}</Text> : null,
    description ? <Text>{description}</Text> : null,
    children,
  );
}

// An AdwToggleGroup: a radio group, each toggle a radio named by its label, or
// its tooltip without one, and checked while it's active. A press makes it
// active, unless it's disabled.
export function AdwToggleGroup({toggles = [], active, onActiveChange, ...props}: ToggleGroupProps) {
  return createElement(
    'AdwToggleGroup',
    {...props, accessible: true, role: 'radiogroup'},
    toggles.map(toggle =>
      createElement(
        'AdwToggle',
        {
          key: toggle.name,
          accessible: true,
          role: 'radio',
          accessibilityLabel: toggle.label || toggle.tooltip || undefined,
          accessibilityHint: toggle.label && toggle.tooltip ? toggle.tooltip : undefined,
          accessibilityState: {checked: toggle.name === active, disabled: toggle.disabled},
          onPress:
            toggle.disabled || toggle.name === active
              ? undefined
              : () =>
                  onActiveChange?.({nativeEvent: {name: toggle.name}} as NativeSyntheticEvent<{
                    name: string;
                  }>),
        },
        toggle.label ? <Text>{toggle.label}</Text> : null,
      ),
    ),
  );
}

// An AdwToolbarView: its top bars, its content and its bottom bars, as
// ToolbarView passes them, the bars before the content slot and those after
// it. Hidden bars show nothing, as libadwaita hides them.
export function AdwToolbarView({
  revealTopBars = true,
  revealBottomBars = true,
  children,
  ...props
}: ToolbarViewProps) {
  const parts = Children.toArray(children);
  const content = parts.findIndex(part => isValidElement(part) && part.type === Slot);
  return createElement(
    'AdwToolbarView',
    props,
    revealTopBars ? parts.slice(0, content) : null,
    parts[content],
    revealBottomBars ? parts.slice(content + 1) : null,
  );
}
