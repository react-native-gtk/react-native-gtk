// Scrolling and lists: the wheel, scrollbars and keys on ScrollViews,
// FlatLists and libadwaita's list boxes, and what JavaScript scrolls.
// Coordinates are documented in each screen.

import {click, drag, keyDown, keys, keyUp, move, wait, wheel} from '../harness/input.mts';
import {screen} from '../harness/scenario.mts';

// How long GTK's overlay scrollbars take to fade once scrolling stops, which
// nothing logs.
const FADED = wait(4000);

// The list box screen's pointer, away from the rows, which it would
// highlight, once the scrollbar has faded.
const AWAY = [move(700, 500), FADED];

export const SCROLL_SCENARIOS = [
  ...screen(
    'ScrollView',
    {},
    {
      '': [],
      // The wheel scrolls the list, and onScroll says so.
      wheel: wheel(200, 300, 3),
      'scroll-to': click(124, 44),
    },
  ),
  // The wheel scrolls the first list from its offset, but not the second,
  // with scrollEnabled false; scrollTo and contentOffset still place that.
  ...screen(
    'ScrollViewOptions',
    {},
    {'': [], 'wheel-disabled': [...wheel(114, 140, 2), ...wheel(318, 140, 2)]},
  ),
  // A chat's inverted list, which shows the newest at once, and is told when
  // it nears its older end. Its scrollbar shows as it renders, so it opens
  // once that has faded.
  ...screen(
    'ChatLists',
    {},
    {
      '': [FADED],
      // With GNOME's Overlay Scrollbars off, the scrollbar stays beside the
      // messages, which are laid out at the width it leaves them.
      'classic-scrollbars': {overlayScrolling: false, steps: []},
      // The wheel up shows older messages.
      'wheel-up': [...wheel(200, 300, -4), FADED],
      // The list's scrollbar, on its right, goes the way it looks:
      // dragged up, it shows older messages, which the log says, however far
      // it got over heights the list estimates. The button then takes it back
      // to the newest, as the wheel does, which says nothing below the
      // scrollbar was pressed.
      'scrollbar-drag': {
        expectedLog: ['Back to the newest from older messages'],
        steps: [
          move(381, 500),
          ...drag([381, 545], [381, 300]),
          ...click(210, 38),
          FADED,
          'screenshot chat-lists-to-newest',
        ],
      },
      // Page Up with the focus in the list shows older messages too.
      keys: [...keys('Tab', 'Tab', 'Tab'), ...keys('Page_Up'), FADED],
      // A press on a message, after scrolling the list.
      press: [...wheel(200, 300, -2), ...click(200, 420), FADED],
      // scrollToOffset(0) goes back to the newest, not the oldest.
      'to-newest': [...wheel(200, 300, -6), ...click(210, 38), FADED],
      // A new message at the bottom of the list.
      'new-message': [...click(80, 38), FADED],
      // Three new messages, reading older ones: what shows stays where it
      // is.
      'new-message-reading-older': [
        ...wheel(200, 300, -6),
        ...click(80, 38),
        ...click(80, 38),
        ...click(80, 38),
        FADED,
      ],
      // Older messages load as the wheel goes far up the list.
      'load-older': [...wheel(200, 300, -100), FADED],
    },
  ),
  // Its lists that open scrolled show their scrollbars at first, so each
  // case waits for them to fade.
  ...screen(
    'ScrollViewLists',
    {},
    {
      '': [FADED],
      // With GNOME's Overlay Scrollbars off, each scrollbar stays beside its
      // list's rows, which are laid out at the width it leaves them.
      'classic-scrollbars': {overlayScrolling: false, steps: []},
      // The wheel over a list that can't scroll that way, doesn't scroll, or
      // has nothing to scroll scrolls the list around it; and a sticky row
      // stays.
      'wheel-nested': [
        ...wheel(112, 60, 2),
        ...wheel(304, 60, 2),
        ...wheel(496, 60, 2),
        ...wheel(112, 400, 2),
        FADED,
      ],
      // With the desktop's animations off, an animated scroll is there at
      // once.
      'without-animations': [
        ...click(304, 360),
        ...wheel(112, 200, 4),
        'until Animated scroll reached its end',
        FADED,
      ],
      // As when the desktop asks for reduced motion instead.
      'reduced-motion': {
        animations: true,
        reducedMotion: true,
        steps: [
          ...click(304, 360),
          ...wheel(112, 200, 4),
          'until Animated scroll reached its end',
          FADED,
        ],
      },
      // The wheel stops an animated scroll, short of its end.
      'wheel-stops-animation': {
        animations: true,
        steps: [
          ...click(304, 360),
          ...wheel(112, 200, 4),
          'until Animated scroll stopped short',
          FADED,
        ],
      },
      // Rows added above the fourth list leave it showing the same row.
      'add-above': [...click(304, 300), FADED],
      // Rows added to the sixth, then scrolling to its end at once, show the
      // last.
      'to-end': [...click(496, 300), FADED],
    },
  ),
  // A FlatList of chats as a navigation sidebar's rows, beside a rich list.
  // Each case waits for FlatList to render every chat before its input, so
  // the content's height and the rows are the same each run.
  ...screen(
    'ListBox',
    {app: 'adwaita', before: ['until List box: rendered']},
    {
      '': [...AWAY, 'screenshot', 'tree'],
      // With GNOME's Overlay Scrollbars off, the scrollbar stays beside the
      // rows; selecting Dave 3 with the keys, as in keys, leaves the list
      // where it is sideways.
      'classic-scrollbars': {
        overlayScrolling: false,
        steps: [...click(150, 50), move(700, 500), ...keys('Down', 'Down', 'Down')],
      },
      // A click selects and activates Bob 1; clicks on the rich list's three
      // rows activate the first and the third.
      click: [
        ...click(150, 98),
        ...click(550, 199),
        ...click(550, 247),
        ...click(550, 295),
        ...AWAY,
      ],
      // While the app ignores selections, a click leaves none selected.
      ignored: [...click(402, 87), ...click(150, 98), ...AWAY],
      // Ctrl and a click on the selected row leave none selected.
      unselect: [
        ...click(150, 98),
        keyDown('Control_L'),
        ...click(150, 98),
        keyUp('Control_L'),
        ...AWAY,
      ],
      // From Alice 0, the arrow keys select Dave 3, which Enter activates.
      keys: [
        ...click(150, 50),
        move(700, 500),
        ...keys('Down', 'Down', 'Down', 'Return'),
        FADED,
        'screenshot',
        'tree',
      ],
      // Forty presses of Down select Alice 40, which the list scrolls to and
      // FlatList renders.
      'keys-far': [
        ...click(150, 50),
        move(700, 500),
        ...Array.from({length: 40}, () => keys('Down')).flat(),
        FADED,
      ],
      // Page Down twice, then Page Up, a page of rows at a time.
      page: [
        ...click(150, 50),
        move(700, 500),
        ...keys('Page_Down'),
        ...keys('Page_Down'),
        ...keys('Page_Up'),
        FADED,
      ],
      // scrollToIndex puts the 30th chat at the top.
      'scroll-to': [...click(382, 41), ...AWAY],
      // The wheel scrolls partway down the list.
      wheel: [...wheel(150, 300, 20), ...AWAY],
    },
  ),
];
