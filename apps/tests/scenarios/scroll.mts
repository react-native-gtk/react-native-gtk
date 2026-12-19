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
  // Lists with borders show their content inside them, at their start and
  // scrolled to their end; with GNOME's Overlay Scrollbars off, each
  // scrollbar is inside the border too. Right to left, the thick borders are
  // on the right, and the button, at (576, 208), scrolls the vertical list to
  // its end and leaves the horizontal one at its end, the right, where it
  // starts.
  ...screen(
    'ScrollViewBorders',
    {},
    {
      '': [],
      end: [...click(124, 228), FADED],
      'classic-scrollbars': {overlayScrolling: false, steps: [...click(124, 228)]},
      'right-to-left': {rightToLeft: true, steps: [...click(676, 228), FADED]},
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
      // The wheel up over the inverted list shows its later rows, above.
      'inverted-wheel': [...wheel(304, 475, -2), FADED],
      // Its scrollbar, dragged up from the bottom, does too.
      'inverted-scrollbar': [move(389, 530), ...drag([389, 545], [389, 480]), ...AWAY],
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
