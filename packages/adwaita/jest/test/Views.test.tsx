import {
  HeaderBar,
  NavigationPage,
  NavigationSplitView,
  NavigationView,
  ViewStack,
  ViewStackPage,
  ViewSwitcherBar,
  ViewSwitcherSidebar,
} from '@react-native-gtk/adwaita';
import {render, screen, userEvent} from '@testing-library/react-native';
import {useState} from 'react';
import {Text} from 'react-native';

test("a collapsed split view shows one page, and the content's back button goes to the sidebar", async () => {
  function Split() {
    const [showContent, setShowContent] = useState(true);
    return (
      <NavigationSplitView collapsed showContent={showContent} onShowContentChange={setShowContent}>
        <NavigationPage title="Folders">
          <Text>The folders</Text>
        </NavigationPage>
        <NavigationPage title="Inbox">
          <HeaderBar />
          <Text>The inbox</Text>
        </NavigationPage>
      </NavigationSplitView>
    );
  }
  await render(<Split />);
  expect(screen.getByText('The inbox')).toBeOnTheScreen();
  expect(screen.getByText('Inbox')).toBeOnTheScreen();
  expect(screen.queryByText('The folders')).not.toBeOnTheScreen();

  await userEvent.press(screen.getByRole('button', {name: 'Back'}));
  expect(screen.getByText('The folders')).toBeOnTheScreen();
  expect(screen.queryByText('The inbox')).not.toBeOnTheScreen();
});

test("a switcher bar shows its stack's pages while it's revealed", async () => {
  function Stack({reveal}: {reveal: boolean}) {
    const [page, setPage] = useState('inbox');
    return (
      <>
        <ViewStack nativeID="mail" visiblePage={page} onVisiblePageChange={setPage}>
          <ViewStackPage name="inbox" title="Inbox">
            <Text>The inbox</Text>
          </ViewStackPage>
          <ViewStackPage name="sent" title="Sent" badgeNumber={2}>
            <Text>The sent mail</Text>
          </ViewStackPage>
        </ViewStack>
        <ViewSwitcherBar stack="mail" reveal={reveal} />
      </>
    );
  }
  await render(<Stack reveal={false} />);
  expect(screen.queryByRole('tab')).not.toBeOnTheScreen();

  await render(<Stack reveal />);
  expect(screen.getByRole('tablist')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('tab', {name: 'Sent'}));
  expect(screen.getByRole('tab', {name: 'Sent'})).toBeSelected();
  expect(screen.getByText('The sent mail')).toBeOnTheScreen();
  expect(screen.queryByText('The inbox')).not.toBeOnTheScreen();
});

test("a page the user pops from a navigation view's back button reports it", async () => {
  const onPopped = jest.fn();
  await render(
    <NavigationView>
      <NavigationPage key="notes" title="Notes">
        <Text>The notes</Text>
      </NavigationPage>
      <NavigationPage key="note" title="Note" onPopped={onPopped}>
        <HeaderBar />
        <Text>The note</Text>
      </NavigationPage>
    </NavigationView>,
  );
  await userEvent.press(screen.getByRole('button', {name: 'Back'}));
  expect(onPopped).toHaveBeenCalledWith();
});

test("a view stack page's icon of the icons package joins the icon theme", async () => {
  const icon = {iconName: 'mail-unread-symbolic', addToTheme: jest.fn()};
  await render(
    <>
      <ViewStack nativeID="mail">
        <ViewStackPage name="inbox" title="Inbox" icon={icon}>
          <Text>The inbox</Text>
        </ViewStackPage>
      </ViewStack>
      <ViewSwitcherBar stack="mail" reveal />
    </>,
  );
  expect(icon.addToTheme).toHaveBeenCalled();
  expect(screen.getByRole('tab', {name: 'Inbox'})).toBeOnTheScreen();
});

test("a view switcher sidebar's row shows its page, and reports it", async () => {
  const onActivated = jest.fn();
  function Library() {
    const [page, setPage] = useState('albums');
    return (
      <>
        <ViewSwitcherSidebar stack="library" onActivated={onActivated} />
        <ViewStack nativeID="library" visiblePage={page} onVisiblePageChange={setPage}>
          <ViewStackPage name="albums" title="Albums">
            <Text>The albums</Text>
          </ViewStackPage>
          <ViewStackPage name="artists" title="Artists">
            <Text>The artists</Text>
          </ViewStackPage>
        </ViewStack>
      </>
    );
  }
  await render(<Library />);
  await userEvent.press(screen.getByRole('listitem', {name: 'Artists'}));
  expect(onActivated).toHaveBeenCalledWith();
  expect(screen.getByText('The artists')).toBeOnTheScreen();
});
