import {AppWindow} from '@react-native-gtk/gtk';
import {type ErrorBoundaryProps, Stack} from '@react-native-gtk/router';
import {
  renderRouter,
  screen,
  testRouter,
  userEvent,
} from '@react-native-gtk/router/testing-library';
import {Text} from 'react-native';

// Relative to the directory Jest runs in, packages/jest-preset (pnpm test:jest).
const FIXTURE = '../router/testing-library/test/fixture';

test('renders routes inline, at the initial URL', async () => {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <Text>Home</Text>,
      'notes/[id]': () => <Text>A note</Text>,
    },
    {initialUrl: '/notes/2?sort=date'},
  );
  expect(screen.getByText('A note')).toBeOnTheScreen();
  expect(screen).toHavePathname('/notes/2');
  expect(screen).toHavePathnameWithParams('/notes/2?sort=date');
  expect(screen).toHaveSegments(['notes', '[id]']);
  expect(screen).toHaveSearchParams({id: '2', sort: 'date'});
});

test('renders routes by their paths alone, and navigates with testRouter', async () => {
  await renderRouter(['index', 'settings', '(tabs)/inbox']);
  expect(screen).toHavePathname('/');

  await testRouter.push('/settings');
  expect(screen).toHavePathname('/settings');
  expect(testRouter.canGoBack()).toBe(true);

  await testRouter.navigate('/inbox');
  expect(screen).toHaveSegments(['(tabs)', 'inbox']);
  await testRouter.back();
  expect(screen).toHavePathname('/settings');
  expect(screen).not.toHavePathname('/inbox');
});

test("renders a directory's route files, as the app does", async () => {
  await renderRouter(FIXTURE);
  await userEvent.press(screen.getByText('Open the first note'));
  expect(screen.getByText('Note 1')).toBeOnTheScreen();
  expect(screen).toHavePathnameWithParams('/notes/1?sort=date');
  await userEvent.press(screen.getByRole('button', {name: 'Back'}));
  expect(screen).toHavePathname('/');
});

test('gives a page the options it sets from its route', async () => {
  await renderRouter(
    {
      _layout: () => <Stack />,
      'notes/[id]': () => <Stack.Screen options={({route}) => ({title: `At ${route.name}`})} />,
    },
    {initialUrl: '/notes/4'},
  );
  expect(screen.getByText('At notes/[id]')).toBeOnTheScreen();
});

test('shows the error a page throws, and renders it again', async () => {
  const report = jest.spyOn(console, 'error').mockImplementation(() => {});
  let broken = true;
  const Page = () => {
    if (broken) {
      throw new Error('No notes');
    }
    return <Text>Notes</Text>;
  };
  await renderRouter({_layout: () => <Stack />, index: Page});
  expect(screen.getByText('No notes')).toBeOnTheScreen();

  broken = false;
  await userEvent.press(screen.getByRole('button', {name: 'Try Again'}));
  expect(screen.getByText('Notes')).toBeOnTheScreen();
  // React still reports what the page threw.
  expect(report).toHaveBeenCalled();
  report.mockRestore();
});

test("shows a page's own ErrorBoundary, or its layout's", async () => {
  const report = jest.spyOn(console, 'error').mockImplementation(() => {});
  const fail = () => {
    throw new Error('Broken');
  };
  await renderRouter({
    _layout: {
      default: () => <Stack />,
      ErrorBoundary: ({error}: ErrorBoundaryProps) => <Text>Layout: {error.message}</Text>,
    },
    index: fail,
    own: {
      default: fail,
      ErrorBoundary: ({error}: ErrorBoundaryProps) => <Text>Own: {error.message}</Text>,
    },
  });
  expect(screen.getByText('Layout: Broken')).toBeOnTheScreen();

  await testRouter.push('/own');
  expect(screen.getByText('Own: Broken')).toBeOnTheScreen();
  report.mockRestore();
});

test("overrides some of a directory's files", async () => {
  await renderRouter(
    {appDir: FIXTURE, overrides: {'notes/[id]': () => <Text>Overridden</Text>}},
    {initialUrl: '/notes/3'},
  );
  expect(screen.getByText('Overridden')).toBeOnTheScreen();
});

test('opens a window at a page, relative to the page shown', async () => {
  const open = jest.spyOn(AppWindow, 'open');
  await renderRouter(['index', 'notes/[id]'], {initialUrl: '/notes/2'});

  await testRouter.openWindow('./3?sort=date', {title: 'Note 3'});
  expect(open).toHaveBeenCalledWith('RouterTestApp', {
    title: 'Note 3',
    initialProps: {initialHref: '/notes/3?sort=date'},
  });
  // This window stays where it was.
  expect(screen).toHavePathname('/notes/2');
});

test('reports an error once for a screen its layout configures with no file', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  await renderRouter({
    _layout: () => (
      <Stack>
        <Stack.Screen name="notes" options={{title: 'Notes'}} />
      </Stack>
    ),
    index: () => <Text>Home</Text>,
    settings: () => <Text>Settings</Text>,
  });
  await testRouter.push('/settings');
  expect(error).toHaveBeenCalledTimes(1);
  expect(error).toHaveBeenCalledWith(
    'The layout configures "notes", which has no file. Its screens: index, settings, +not-found',
  );
  error.mockRestore();
});
