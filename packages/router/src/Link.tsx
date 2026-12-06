import {useFocusEffect} from '@react-navigation/native';
import {Children, cloneElement, type ReactElement, type ReactNode, useCallback} from 'react';
import {type GestureResponderEvent, Text, type TextProps} from 'react-native';

import {useRouter} from './hooks';
import type {Href} from './typedRoutes';

type LinkProps = Omit<TextProps, 'children' | 'onPress'> & {
  /**
   * The page it leads to: a path, absolute or relative to the page it's in,
   * such as `/notes/1` or `./edit`, or a route and its params, such as
   * `{pathname: '/notes/[id]', params: {id: 1}}`. An href to another app,
   * such as `https://`, opens it.
   */
  href: Href;
  /**
   * Opens the page on top of the stack, even if the stack has it, as
   * {@link router.push} does.
   */
  push?: boolean;
  /** Shows the page instead of the one shown, as {@link router.replace} does. */
  replace?: boolean;
  /**
   * Goes back to the page if the stack has it, or replaces the one shown, as
   * {@link router.dismissTo} does.
   */
  dismissTo?: boolean;
  /**
   * Gives the link's press to its one child, such as a `Pressable` or a
   * `Button`, rather than showing its children as text.
   */
  asChild?: boolean;
  /**
   * Called when it's pressed, before it navigates. `event.preventDefault()`
   * keeps it from navigating.
   */
  onPress?: (event: GestureResponderEvent) => void;
  /** Its text, or with `asChild`, the one component it gives its press to. */
  children?: ReactNode;
};

/**
 * Text that leads to a page when it's pressed or activated with the keyboard,
 * as a link, in the window it's in. It navigates as
 * {@link router.navigate} does, unless `push`, `replace` or `dismissTo` says
 * otherwise.
 *
 * @example
 * ```tsx
 * <Link href="/notes/1">Groceries</Link>
 * <Link href={{pathname: '/notes/[id]', params: {id: 1}}} push>Groceries</Link>
 * <Link href="/settings" asChild>
 *   <Button title="Settings" />
 * </Link>
 * ```
 */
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

/**
 * Goes to another page instead of the one that renders it, as soon as that
 * page is focused, replacing it in the history.
 *
 * @example
 * ```tsx
 * export default function Home() {
 *   const {signedIn} = useAccount();
 *   if (!signedIn) {
 *     return <Redirect href="/login" />;
 *   }
 *   return <Notes />;
 * }
 * ```
 */
export function Redirect({
  href,
}: {
  /** The page it goes to. */
  href: Href;
}) {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      router.replace(href);
    }, [href, router]),
  );
  return null;
}
