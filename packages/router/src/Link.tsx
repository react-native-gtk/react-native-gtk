import {useFocusEffect} from '@react-navigation/native';
import {Children, cloneElement, type ReactElement, type ReactNode, useCallback} from 'react';
import {type GestureResponderEvent, Text, type TextProps} from 'react-native';

import {useRouter} from './hooks';
import type {Href} from './typedRoutes';

type LinkProps = Omit<TextProps, 'children' | 'onPress'> & {
  href: Href;
  // Pushes a new page, or replaces the one shown, rather than navigating.
  push?: boolean;
  replace?: boolean;
  // Goes back to the page if the stack has it, or replaces the one shown.
  dismissTo?: boolean;
  // Gives what the link does to its one child, such as a Pressable or a
  // Button, rather than showing it as text.
  asChild?: boolean;
  onPress?: (event: GestureResponderEvent) => void;
  children?: ReactNode;
};

export function Link({
  href,
  push,
  replace,
  dismissTo,
  asChild,
  onPress,
  children,
  ...props
}: LinkProps) {
  const router = useRouter();
  const press = (event: GestureResponderEvent) => {
    onPress?.(event);
    if (event?.defaultPrevented) {
      return;
    }
    if (replace) {
      router.replace(href);
    } else if (dismissTo) {
      router.dismissTo(href);
    } else if (push) {
      router.push(href);
    } else {
      router.navigate(href);
    }
  };
  if (asChild) {
    return cloneElement(Children.only(children) as ReactElement<any>, {
      ...props,
      onPress: press,
    });
  }
  return (
    <Text role="link" {...props} onPress={press}>
      {children}
    </Text>
  );
}

// Goes to another page instead of the one that renders this, when it's focused.
export function Redirect({href}: {href: Href}) {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      router.replace(href);
    }, [href, router]),
  );
  return null;
}
