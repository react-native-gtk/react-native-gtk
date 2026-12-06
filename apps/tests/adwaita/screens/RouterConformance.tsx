import {
  type Href,
  Redirect,
  type RouteContext,
  RouterRoot,
  Sidebar,
  Slot,
  Stack,
  Tabs,
  router,
  useGlobalSearchParams,
  usePathname,
  useRouter,
  useSegments,
} from '@react-native-gtk/router';
import {type ComponentType, useEffect, useState} from 'react';
import {DeviceEventEmitter, Linking, StyleSheet, Text, View} from 'react-native';

// How the router navigates, on the Adwaita navigators: each case mounts routes
// from memory and goes through them, most from Expo Router's navigation tests.
// When they end, the screen shows how many passed, and each failure.
// Run with the Adwaita package.

const Page = () => null;
const StackLayout = () => <Stack />;
const SlotLayout = () => <Slot />;
const TabsLayout = () => <Tabs />;
const HistoryTabsLayout = () => <Tabs backBehavior="history" />;

type RouteModule = ComponentType | {default: ComponentType; unstable_settings: {anchor: string}};

// What's in focus in the case's window, as its hooks give it to an app,
// from none as each case starts.
const NOTHING_FOCUSED = {pathname: '', segments: [] as string[], params: {} as object};
let focused = NOTHING_FOCUSED;

function Focused() {
  const pathname = usePathname();
  const segments = useSegments();
  const params = useGlobalSearchParams();
  useEffect(() => {
    focused = {pathname, segments, params};
  });
  return null;
}

// The case's routes, its root layout, or the router's Slot, with what reads
// the hooks beside it.
function memory(routes: Record<string, RouteModule>): RouteContext {
  const modules = new Map<string, {default: ComponentType; unstable_settings?: {anchor: string}}>(
    Object.entries({_layout: SlotLayout, ...routes}).map(([name, route]) => [
      `./${name}.tsx`,
      typeof route === 'function' ? {default: route} : route,
    ]),
  );
  const root = modules.get('./_layout.tsx')!;
  const Layout = root.default;
  modules.set('./_layout.tsx', {
    ...root,
    default: () => (
      <>
        <Focused />
        <Layout />
      </>
    ),
  });
  const context = ((id: string) => modules.get(id)!) as RouteContext;
  context.keys = () => [...modules.keys()];
  return context;
}

const settle = () => new Promise<void>(resolve => setTimeout(() => resolve(), 150));

function expectEqual(what: string, actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) {
    throw new Error(`${what}: ${a}, not ${e}`);
  }
}

const expectPath = (expected: string) => expectEqual('pathname', focused.pathname, expected);
const expectSegments = (expected: string[]) => expectEqual('segments', focused.segments, expected);
// The params, whatever order they are in.
const sorted = (params: object | undefined) =>
  params != null
    ? Object.fromEntries(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)))
    : params;
const expectParams = (expected: object) =>
  expectEqual('params', sorted(focused.params), sorted(expected));
const expectCanGoBack = (expected: boolean) =>
  expectEqual('canGoBack', router.canGoBack(), expected);

// Each navigation, then a wait for it to mount.
async function act(action: () => void) {
  action();
  await settle();
}

type Case = {
  name: string;
  routes: Record<string, RouteModule>;
  initialHref?: string;
  // The app's URL schemes.
  schemes?: string[];
  // Before the router has mounted.
  before?: () => void;
  run: () => Promise<void>;
};

const SHARED_TABS: Record<string, RouteModule> = {
  '(one,two)/_layout': StackLayout,
  '(one,two)/one': Page,
  '(one,two)/post': Page,
  '(two)/two': Page,
  _layout: () => (
    <Tabs>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="(one)" />
      <Tabs.Screen name="(two)" />
    </Tabs>
  ),
  index: () => <Redirect href="/one" />,
};

const GROUPS: Record<string, RouteModule> = {
  _layout: StackLayout,
  '(tabs)/_layout': () => (
    <Tabs>
      <Tabs.Screen name="(home)" />
      <Tabs.Screen name="(profile)" />
    </Tabs>
  ),
  '(tabs)/(home)/_layout': StackLayout,
  '(tabs)/(home)/index': Page,
  '(tabs)/(home)/(nested)/shared': Page,
  '(tabs)/(profile)/_layout': StackLayout,
  '(tabs)/(profile)/index': Page,
  '(tabs)/(profile)/shared': Page,
};

const NOTES: Record<string, RouteModule> = {
  _layout: StackLayout,
  index: Page,
  'notes/[id]': Page,
};

// Linking's answer to getInitialURL while a case's router mounts.
const getInitialURL = Linking.getInitialURL;

// The app opened with `url` as it runs, as the host sends it.
const openUrl = (url: string) => DeviceEventEmitter.emit('url', {url});

const CASES: Case[] = [
  {
    name: 'pushes to a shared group that an href names',
    routes: {
      index: Page,
      _layout: SlotLayout,
      'example/(a,b)/_layout': SlotLayout,
      'example/(a,b)/route': Page,
    },
    run: async () => {
      expectPath('/');
      await act(() => router.push('/example/(a)/route' as Href));
      expectPath('/example/route');
      expectSegments(['example', '(a)', 'route']);
    },
  },
  {
    name: 'stays in the group, though another is more specific',
    routes: GROUPS,
    initialHref: '/(profile)',
    run: async () => {
      expectSegments(['(tabs)', '(profile)']);
      await act(() => router.push('/shared' as Href));
      expectSegments(['(tabs)', '(profile)', 'shared']);
    },
  },
  {
    name: "shared tabs: a tab's route stays in that tab",
    routes: SHARED_TABS,
    run: async () => {
      expectPath('/one');
      await act(() => router.push('/two' as Href));
      expectSegments(['(two)', 'two']);
      await act(() => router.push('/post' as Href));
      expectPath('/post');
      expectSegments(['(two)', 'post']);
    },
  },
  {
    name: 'shared tabs: an href names the other tab',
    routes: SHARED_TABS,
    run: async () => {
      await act(() => router.push('/(two)/post' as Href));
      expectSegments(['(two)', 'post']);
    },
  },
  {
    name: 'shared tabs: a relative href stays in the tab',
    routes: SHARED_TABS,
    run: async () => {
      await act(() => router.push('/two' as Href));
      await act(() => router.push('./post'));
      expectSegments(['(two)', 'post']);
    },
  },
  {
    name: 'redirects from a group layout',
    routes: {
      '(group)/_layout': function GroupLayout() {
        return usePathname() === '/' ? <Redirect href="/page" /> : <Stack />;
      },
      '(group)/index': Page,
      '(group)/page': Page,
    },
    run: async () => {
      expectPath('/page');
    },
  },
  {
    name: 'replaces across groups, in tabs, leaving no history',
    routes: {
      _layout: () => (
        <Tabs>
          <Tabs.Screen name="one" />
          <Tabs.Screen name="two" />
        </Tabs>
      ),
      'one/_layout': StackLayout,
      'one/screen': Page,
      'two/_layout': StackLayout,
      'two/screen': Page,
    },
    run: async () => {
      await act(() => router.replace('/one/screen' as Href));
      expectPath('/one/screen');
      await act(() => router.push('/two/screen' as Href));
      expectPath('/two/screen');
      await act(() => router.replace('/one/screen' as Href));
      expectPath('/one/screen');
      expectCanGoBack(false);
    },
  },
  {
    name: 'keeps the history when replacing, as a Redirect does',
    routes: {
      index: Page,
      two: Page,
      permissions: Page,
      protected: () => <Redirect href="/permissions" />,
    },
    run: async () => {
      await act(() => router.push('/two' as Href));
      await act(() => router.push('/protected' as Href));
      expectPath('/permissions');
      await act(() => router.back());
      expectPath('/two');
      await act(() => router.replace('/permissions' as Href));
      expectPath('/permissions');
      await act(() => router.back());
      expectPath('/');
    },
  },
  {
    name: 'runs pushes in an effect in order',
    routes: {
      _layout: StackLayout,
      index: function Index() {
        const pushing = useRouter();
        useEffect(() => {
          pushing.push('/one' as Href);
          pushing.push('/two' as Href);
        }, [pushing]);
        return null;
      },
      one: Page,
      two: Page,
    },
    run: async () => {
      expectPath('/two');
      await act(() => router.back());
      expectPath('/one');
      await act(() => router.back());
      expectPath('/');
    },
  },
  {
    name: 'runs pushes in one tick into a nested stack',
    routes: {
      _layout: StackLayout,
      index: Page,
      'nested/_layout': StackLayout,
      'nested/a': Page,
      'nested/b': Page,
    },
    run: async () => {
      await act(() => {
        router.push('/nested/a' as Href);
        router.push('/nested/b' as Href);
      });
      expectPath('/nested/b');
      await act(() => router.back());
      expectPath('/nested/a');
      await act(() => router.back());
      expectPath('/');
    },
  },
  {
    name: 'navigates before the router has mounted',
    routes: {_layout: StackLayout, index: Page, early: Page},
    before: () => router.push('/early' as Href),
    run: async () => {
      expectPath('/early');
      await act(() => router.back());
      expectPath('/');
    },
  },
  {
    name: 'keeps path params through relative hrefs',
    routes: {
      _layout: SlotLayout,
      '(group)/[value]/one': Page,
      '(group)/[value]/two': Page,
      '(group)/[...value]/three': Page,
      '(group)/[...value]/four': Page,
    },
    initialHref: '/test/one',
    run: async () => {
      await act(() => router.push('./two'));
      expectPath('/test/two');
      await act(() => router.push('../apple/one?orange=1'));
      expectPath('/apple/one');
      expectParams({orange: '1', value: 'apple'});
      await act(() => router.push('./two'));
      expectPath('/apple/two');
      await act(() => router.push('./three'));
      expectPath('/apple/three');
      await act(() => router.push('./banana/four'));
      expectPath('/apple/banana/four');
      await act(() => router.push('./three'));
      expectPath('/apple/banana/three');
    },
  },
  {
    name: "a relative href from an index is its directory's",
    routes: {
      _layout: SlotLayout,
      '(app)/test/_layout': StackLayout,
      '(app)/test/index': Page,
      '(app)/test/bar': Page,
    },
    initialHref: '/test',
    run: async () => {
      await act(() => router.push('./bar'));
      expectPath('/test/bar');
    },
  },
  {
    name: 'decodes hrefs, and shows them decoded',
    routes: {'[param]': Page, index: Page},
    initialHref: '/test',
    run: async () => {
      await act(() => router.push('/start%20end' as Href));
      expectPath('/start end');
      expectParams({param: 'start end'});
      await act(() => router.push('/start%21end' as Href));
      expectPath('/start!end');
      await act(() => router.back());
      expectPath('/start end');
      await act(() => router.push('/?param=start%20end' as Href));
      expectPath('/');
      expectParams({param: 'start end'});
    },
  },
  {
    name: 'push never unwinds the stack, and navigate does',
    routes: {_layout: StackLayout, '[test]': Page},
    initialHref: '/a',
    run: async () => {
      await act(() => router.push('/b' as Href));
      await act(() => router.push('/a' as Href));
      expectCanGoBack(true);
      await act(() => router.back());
      expectPath('/b');
      await act(() => router.navigate('/a' as Href));
      expectPath('/a');
      expectCanGoBack(false);
    },
  },
  {
    name: 'pushes a route many times',
    routes: {_layout: StackLayout, index: Page, a: Page},
    run: async () => {
      await act(() => router.push('/a' as Href));
      await act(() => router.push('/a' as Href));
      await act(() => router.back());
      expectPath('/a');
      await act(() => router.back());
      expectPath('/');
    },
  },
  {
    name: "a layout's dynamic segment makes it another page",
    routes: {
      _layout: StackLayout,
      index: Page,
      '[user]/_layout': StackLayout,
      '[user]/index': Page,
    },
    run: async () => {
      await act(() => router.navigate('/a' as Href));
      await act(() => router.navigate('/b' as Href));
      expectParams({user: 'b'});
      await act(() => router.back());
      expectPath('/a');
      expectParams({user: 'a'});
    },
  },
  {
    name: "a layout's anchor is below what's pushed into it",
    routes: {
      _layout: StackLayout,
      index: Page,
      '(group)/_layout': {
        default: StackLayout,
        unstable_settings: {anchor: 'apple'},
      },
      '(group)/apple': Page,
      '(group)/orange': Page,
    },
    run: async () => {
      await act(() => router.push('/orange' as Href));
      expectPath('/orange');
      await act(() => router.back());
      expectPath('/apple');
      await act(() => router.back());
      expectPath('/');
    },
  },
  {
    name: "a layout's anchor is below the page the app starts at",
    routes: {
      _layout: {default: StackLayout, unstable_settings: {anchor: 'index'}},
      index: Page,
      other: Page,
    },
    initialHref: '/other',
    run: async () => {
      expectPath('/other');
      await act(() => router.back());
      expectPath('/');
    },
  },
  {
    name: 'replacing a tab removes it from the history',
    routes: {_layout: HistoryTabsLayout, index: Page, second: Page, third: Page},
    run: async () => {
      await act(() => router.push('/second' as Href));
      await act(() => router.push('/third' as Href));
      await act(() => router.replace('/' as Href));
      await act(() => router.back());
      expectPath('/second');
    },
  },
  {
    name: 'a redirecting tab leaves the history',
    routes: {
      _layout: HistoryTabsLayout,
      index: Page,
      second: Page,
      third: Page,
      redirected: () => <Redirect href="/" />,
    },
    run: async () => {
      await act(() => router.push('/second' as Href));
      await act(() => router.push('/third' as Href));
      await act(() => router.push('/redirected' as Href));
      expectPath('/');
      await act(() => router.back());
      expectPath('/third');
    },
  },
  {
    name: 'dismissTo goes back to a page, or replaces',
    routes: {
      index: Page,
      _layout: StackLayout,
      '1/_layout': StackLayout,
      '1/a': Page,
      '1/b': Page,
      '1/c': Page,
      '1/d': Page,
    },
    run: async () => {
      await act(() => router.push('/1/a' as Href));
      await act(() => router.push('/1/b' as Href));
      await act(() => router.push('/1/c' as Href));
      await act(() => router.dismissTo('/1/a' as Href));
      expectPath('/1/a');
      await act(() => router.push('/1/b' as Href));
      await act(() => router.dismissTo('/1/d' as Href));
      expectPath('/1/d');
      await act(() => router.back());
      expectPath('/1/a');
    },
  },
  {
    name: 'dismisses pages of the stack in focus',
    routes: {_layout: StackLayout, index: Page, a: Page, b: Page, c: Page},
    run: async () => {
      expectEqual('canDismiss', router.canDismiss(), false);
      await act(() => router.push('/a' as Href));
      await act(() => router.push('/b' as Href));
      await act(() => router.push('/c' as Href));
      expectEqual('canDismiss', router.canDismiss(), true);
      await act(() => router.dismiss(2));
      expectPath('/a');
      await act(() => router.push('/b' as Href));
      await act(() => router.dismissAll());
      expectPath('/');
    },
  },
  {
    name: 'takes params from an href, for the route and the query',
    routes: {_layout: StackLayout, index: Page, 'notes/[id]': Page, 'docs/[...path]': Page},
    run: async () => {
      await act(() => router.push({pathname: '/notes/[id]', params: {id: 2, tag: 'work'}} as Href));
      expectPath('/notes/2');
      expectParams({id: '2', tag: 'work'});
      await act(() => router.push('/docs/guides/first?tag=a&tag=b' as Href));
      expectPath('/docs/guides/first');
      expectParams({path: ['guides', 'first'], tag: ['a', 'b']});
    },
  },
  {
    name: 'setParams sets the params of the route in focus',
    routes: {_layout: StackLayout, index: Page, 'notes/[id]': Page},
    run: async () => {
      await act(() => router.push('/notes/1' as Href));
      await act(() => router.setParams({tag: 'set'}));
      expectPath('/notes/1');
      expectParams({id: '1', tag: 'set'});
      expectCanGoBack(true);
    },
  },
  {
    name: 'leaves a tab only navigating leads to for another',
    routes: {
      _layout: () => (
        <Tabs>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="settings" />
          <Tabs.Screen name="about" options={{tabBarHidden: true}} />
        </Tabs>
      ),
      index: Page,
      settings: Page,
      about: Page,
    },
    run: async () => {
      await act(() => router.navigate('/about' as Href));
      expectPath('/about');
      await act(() => router.navigate('/settings' as Href));
      expectPath('/settings');
    },
  },
  {
    name: 'a layout without an index shows its first screen',
    routes: {
      _layout: StackLayout,
      index: Page,
      'settings/_layout': () => (
        <Sidebar sidebarTitle="Settings">
          <Sidebar.Screen name="general" />
          <Sidebar.Screen name="about" />
        </Sidebar>
      ),
      'settings/about': Page,
      'settings/general': Page,
    },
    run: async () => {
      await act(() => router.push('/settings' as Href));
      expectPath('/settings/general');
    },
  },
  {
    name: 'a root without an index shows its first screen',
    routes: {
      _layout: () => (
        <Tabs>
          <Tabs.Screen name="two" />
          <Tabs.Screen name="one" />
        </Tabs>
      ),
      one: Page,
      two: Page,
    },
    run: async () => {
      expectPath('/two');
      await act(() => router.push('/one' as Href));
      expectPath('/one');
      await act(() => router.navigate('/' as Href));
      expectPath('/two');
    },
  },
  {
    name: 'what matches nothing goes to the nearest +not-found',
    routes: {
      _layout: TabsLayout,
      index: Page,
      'nested/+not-found': Page,
    },
    run: async () => {
      await act(() => router.push('/nested/x?a=b' as Href));
      expectPath('/nested/x');
      expectParams({a: 'b', 'not-found': ['x']});
      await act(() => router.push('/y/z' as Href));
      expectSegments(['+not-found']);
      expectPath('/y/z');
    },
  },
  {
    name: 'starts at the page of the URL of its scheme the app launched with',
    routes: NOTES,
    schemes: ['rngtk-test'],
    before: () => {
      Linking.getInitialURL = async () => 'rngtk-test://notes/2?from=files';
    },
    run: async () => {
      Linking.getInitialURL = getInitialURL;
      expectPath('/notes/2');
      expectParams({id: '2', from: 'files'});
      expectCanGoBack(false);
    },
  },
  {
    name: 'starts at its own page when the app launched with a file',
    routes: NOTES,
    schemes: ['rngtk-test'],
    initialHref: '/notes/1',
    before: () => {
      Linking.getInitialURL = async () => 'file:///notes.txt';
    },
    run: async () => {
      Linking.getInitialURL = getInitialURL;
      expectPath('/notes/1');
    },
  },
  {
    name: 'goes to the page of each URL of its scheme the app is opened with',
    routes: NOTES,
    schemes: ['rngtk-test'],
    run: async () => {
      await act(() => openUrl('rngtk-test://notes/1?a=b'));
      expectPath('/notes/1');
      expectParams({id: '1', a: 'b'});
      expectCanGoBack(true);
      await act(() => openUrl('file:///notes.txt'));
      await act(() => openUrl('rngtk-test:notes/1?a=b'));
      expectPath('/notes/1');
      await act(() => router.back());
      expectCanGoBack(false);
    },
  },
  {
    name: 'pushes and replaces with an href of its own scheme, in the app',
    routes: NOTES,
    schemes: ['rngtk-test'],
    run: async () => {
      await act(() => router.push('rngtk-test://notes/1'));
      expectPath('/notes/1');
      await act(() => router.push('rngtk-test:notes/2?a=b' as Href));
      expectPath('/notes/2');
      expectParams({id: '2', a: 'b'});
      await act(() => router.replace('rngtk-test://notes/3'));
      expectPath('/notes/3');
      await act(() => router.back());
      expectPath('/notes/1');
    },
  },
  {
    name: 'an href to another app leaves the router alone',
    routes: {_layout: StackLayout, index: Page},
    run: async () => {
      const opened: string[] = [];
      const open = Linking.openURL;
      Linking.openURL = async url => {
        opened.push(url);
      };
      try {
        router.push('https://example.org/x');
        router.navigate({pathname: 'mailto:a@example.org'} as Href);
      } finally {
        Linking.openURL = open;
      }
      await settle();
      expectEqual('opened', opened, ['https://example.org/x', 'mailto:a@example.org']);
      expectPath('/');
      expectCanGoBack(false);
    },
  },
];

export default function RouterConformanceScreen() {
  const [current, setCurrent] = useState<number | null>(null);
  const [failures, setFailures] = useState<string[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const failed: string[] = [];
      for (let index = 0; index < CASES.length && !cancelled; index++) {
        setCurrent(null);
        await settle();
        focused = NOTHING_FOCUSED;
        CASES[index].before?.();
        setCurrent(index);
        await settle();
        await settle();
        try {
          await CASES[index].run();
        } catch (error) {
          failed.push(`${CASES[index].name}: ${(error as Error).message}`);
        }
      }
      if (!cancelled) {
        // The screenshot tests fail on each.
        for (const failure of failed) {
          console.error(`Router conformance: ${failure}`);
        }
        setCurrent(null);
        setFailures(failed);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  // Once the summary shows, for the screenshot tests, which wait for it.
  useEffect(() => {
    if (failures != null) {
      console.log('Router conformance: done');
    }
  }, [failures]);
  const running = current != null ? CASES[current] : null;
  return (
    <View style={styles.screen}>
      {running != null && (
        <RouterRoot
          key={current}
          context={memory(running.routes)}
          initialHref={running.initialHref}
          schemes={running.schemes}
        />
      )}
      {failures != null && (
        <View style={styles.summary}>
          <Text style={styles.text}>
            {CASES.length - failures.length} of {CASES.length} cases passed
          </Text>
          {failures.map(failure => (
            <Text key={failure} style={styles.text}>
              {failure}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  summary: {padding: 24, gap: 8},
  text: {fontSize: 15, color: '#3d3846'},
});
