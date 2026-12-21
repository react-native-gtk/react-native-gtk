/**
 * What goes where in the API reference: the packages it documents, and of
 * each, the exports that get a page of their own besides its components,
 * what shares a page, and the screenshots. Everything else comes from the
 * packages' code and doc comments (extract.mts).
 *
 * Each component gets a page of its own. Hooks, functions, classes, objects
 * and types go on their package's overview, unless `pages` gives them one.
 */

export type Screenshot = {
  // A screenshot test's reference, in apps/tests/references.
  name: string;
  // What it shows, for those who can't see it.
  alt: string;
  // Whether it has a `-dark` reference, which the dark theme shows.
  dark?: boolean;
  // x, y, width and height, in the app's coordinates: half the reference's
  // pixels, as references are taken at scale 2.
  crop?: [number, number, number, number];
};

export type PageConfig = {
  export: string;
  // The page's title and path, when the export's name doesn't make good
  // ones, as `createAdwaitaStackNavigator`'s.
  title?: string;
  slug?: string;
  // Exports documented on this page rather than where they'd go.
  with?: string[];
  screenshot?: Screenshot;
};

export type PackageConfig = {
  package: string;
  slug: string;
  title: string;
  // What its overview says it is, when its package.json's description
  // doesn't, as for `@react-native-gtk/gtk`, whose description is the
  // platform's.
  summary?: string;
  // The package's guide, on the website.
  guide?: string;
  // What its overview shows an app importing.
  imports: string;
  pages: PageConfig[];
  // A module of the package's, relative to it, whose exports the reference
  // leaves out, as the icons package's generated icons, which its gallery
  // shows instead.
  omit?: string;
  // The page of the gallery of its icons, which its overview ends linking to.
  gallery?: string;
};

// The navigators' apps, which the router's and the navigation package's pages
// both show.
const SCREENSHOTS: Record<'Stack' | 'Tab' | 'Sidebar', Screenshot> = {
  Stack: {
    name: 'reference-stack',
    alt: "A note's page in a stack: a back button, the title Trip to Turin, and a to-do list",
    dark: true,
    crop: [0, 0, 800, 430],
  },
  Tab: {
    name: 'reference-tabs',
    alt: 'A recipes app with Recipes, Shopping and Favorites tabs, showing four recipe cards',
    dark: true,
    crop: [0, 0, 800, 500],
  },
  Sidebar: {
    name: 'reference-sidebar',
    alt: 'A music app: a sidebar with Albums, Artists and Playlists, beside six album covers',
    dark: true,
  },
};

// The lists, of which a list box's rows show on its page and its rows'.
const LIST_BOX: Screenshot = {
  name: 'reference-lists',
  alt: 'A list of albums in the rich list style, each a row with its cover, title and artist',
  dark: true,
  crop: [248, 8, 544, 256],
};

// The tab navigator's app's view switcher.
const VIEW_SWITCHER: Screenshot = {
  name: 'reference-tabs',
  alt: 'A view switcher with Recipes, Shopping, with a badge of 3, and Favorites',
  dark: true,
  crop: [200, 0, 400, 46],
};

export const PACKAGES: PackageConfig[] = [
  {
    package: '@react-native-gtk/gtk',
    slug: 'gtk',
    title: 'GTK',
    summary:
      "What a desktop app has beyond React Native's API: its windows and their keyboard shortcuts, for any React Native GTK app",
    imports: '{AppWindow, Shortcuts}',
    pages: [
      {
        export: 'AppWindow',
        with: [
          'AppWindowHandle',
          'AppWindowOptions',
          'useAppWindow',
          'useWindowState',
          'WindowState',
        ],
      },
      {
        export: 'Shortcuts',
        screenshot: {
          name: 'reference-menu',
          alt: 'A menu with Ctrl+, beside Preferences, and Ctrl+? beside Keyboard Shortcuts',
          dark: true,
          crop: [540, 44, 260, 170],
        },
      },
    ],
  },
  {
    package: '@react-native-gtk/widgets',
    slug: 'widgets',
    title: 'Widgets',
    guide: '/guides/widgets/',
    imports: '{Button, HeaderBar, ToolbarView}',
    pages: [
      {
        export: 'ActionRow',
        screenshot: {
          name: 'reference-preferences',
          alt: 'Library: Sort By on Date Added, Output, with Speakers below it and an arrow, and Location, ~/Music',
          dark: true,
          crop: [100, 340, 600, 215],
        },
      },
      {
        export: 'Avatar',
        screenshot: {
          name: 'reference-profile',
          alt: 'A round avatar with the initials MS, above the name Mira Sol',
          dark: true,
          crop: [250, 50, 300, 180],
        },
      },
      {
        export: 'Banner',
        screenshot: {
          name: 'reference-banner',
          alt: 'A header bar titled Albums, above a banner, Offline, showing downloaded albums, with Reconnect',
          dark: true,
          crop: [0, 0, 800, 100],
        },
      },
      {
        export: 'BoxedList',
        screenshot: {
          name: 'reference-profile',
          alt: 'A list of entry rows in a rounded frame: Name, Email, and Password',
          dark: true,
          crop: [180, 225, 440, 200],
        },
      },
      {
        export: 'Button',
        screenshot: {
          name: 'reference-buttons',
          alt: 'An album with a blue Play pill, a gray Shuffle pill, and flat heart and share buttons',
          dark: true,
          crop: [150, 230, 500, 150],
        },
      },
      {
        export: 'Card',
        screenshot: {
          name: 'reference-styling',
          alt: 'Three cards of figures, Time, Pace and Climb, above a card of the week’s distances as bars',
          dark: true,
          crop: [140, 190, 520, 340],
        },
      },
      {
        export: 'ComboRow',
        with: ['ComboRowItem'],
        screenshot: {
          name: 'reference-preferences',
          alt: 'Library: Sort By, a combo row on Date Added, above Output and Location',
          dark: true,
          crop: [100, 340, 600, 215],
        },
      },
      {
        export: 'ContextMenu',
        screenshot: {
          name: 'reference-context-menu',
          alt: "A track's context menu open at the pointer: Play Next, Add to Queue, and Remove From Playlist",
          dark: true,
          crop: [140, 60, 520, 230],
        },
      },
      {
        export: 'Dialog',
        screenshot: {
          name: 'reference-rename',
          alt: 'A Rename Note dialog, with Cancel, Rename and a Title entry, over a list of notes',
          dark: true,
        },
      },
      {
        export: 'DropDown',
        with: ['DropDownItem'],
        screenshot: {
          name: 'reference-drop-down',
          alt: 'A drop-down at the start of a header bar, open below it: Title, chosen, and Artist',
          dark: true,
          crop: [0, 0, 480, 220],
        },
      },
      {
        export: 'Entry',
        with: ['SearchEntry', 'PasswordEntry'],
        screenshot: {
          name: 'reference-entries',
          alt: 'A search entry with Odile in it, an email entry with its placeholder, and a password entry',
          dark: true,
          crop: [220, 60, 360, 240],
        },
      },
      {
        export: 'EntryRow',
        with: ['PasswordEntryRow'],
        screenshot: {
          name: 'reference-profile',
          alt: 'A list of entry rows: Name, Email, and Password, its text hidden',
          dark: true,
          crop: [180, 225, 440, 200],
        },
      },
      {
        export: 'HeaderBar',
        screenshot: {
          name: 'reference-profile',
          alt: 'A header bar titled Profile, with Cancel at its start and Save at its end',
          dark: true,
          crop: [0, 0, 800, 60],
        },
      },
      {
        export: 'ListBox',
        with: ['ListBoxAppearance', 'ListBoxSelectionMode'],
        screenshot: LIST_BOX,
      },
      {
        export: 'ListBoxFlatList',
        with: ['ListBoxItem'],
        screenshot: {
          name: 'reference-lists',
          alt: 'A sidebar of playlists, Road Trip selected',
          dark: true,
          crop: [0, 0, 240, 160],
        },
      },
      {export: 'ListBoxRow', screenshot: LIST_BOX},
      {
        export: 'MenuButton',
        with: ['MenuItem', 'MenuSection'],
        screenshot: {
          name: 'reference-menu',
          alt: 'A main menu open below its button: Preferences, Keyboard Shortcuts, About Music, and a checked Show Lyrics',
          dark: true,
          crop: [440, 0, 360, 220],
        },
      },
      {export: 'NavigationPage', screenshot: SCREENSHOTS.Stack},
      {export: 'NavigationSplitView', screenshot: SCREENSHOTS.Sidebar},
      {export: 'NavigationView', screenshot: SCREENSHOTS.Stack},
      {
        export: 'Popover',
        with: ['PopoverHandle', 'usePopover'],
        screenshot: {
          name: 'reference-popover-album',
          alt: "An album cover's popover below it: Blue Hours by Mira Sol, with Play and Add to Queue",
          dark: true,
          crop: [0, 50, 480, 370],
        },
      },
      {
        export: 'PreferencesGroup',
        screenshot: {
          name: 'reference-preferences',
          alt: 'Two groups: Playback, with two switch rows, and Library, with three rows',
          dark: true,
          crop: [100, 160, 600, 395],
        },
      },
      {
        export: 'PreferencesPage',
        screenshot: {
          name: 'reference-preferences',
          alt: 'A page of preferences: Style, with three toggles, Playback and Library, each a group of rows',
          dark: true,
          crop: [0, 50, 800, 520],
        },
      },
      {
        export: 'ProgressBar',
        screenshot: {
          name: 'reference-progress',
          alt: 'Downloads: albums, each with a progress bar of its songs, from 12 of 12 to 0 of 11',
          dark: true,
          crop: [0, 0, 800, 310],
        },
      },
      {
        export: 'SearchBar',
        screenshot: {
          name: 'reference-search-bar',
          alt: 'Albums, searching for Mira in the search bar under the header bar, with its search toggle on, and the two albums by Mira Sol',
          dark: true,
          crop: [0, 0, 800, 240],
        },
      },
      {
        export: 'StatusPage',
        screenshot: {
          name: 'reference-empty',
          alt: 'A playlist icon, No Playlists, a description, and a New Playlist button',
          dark: true,
        },
      },
      {
        export: 'Svg',
        screenshot: {
          name: 'reference-svg',
          alt: 'A forecast: a yellow sun, a gray cloud, and a blue raindrop, each drawn from an SVG',
          dark: true,
          crop: [130, 55, 540, 200],
        },
      },
      {
        export: 'SwitchRow',
        screenshot: {
          name: 'reference-preferences',
          alt: 'Two rows with switches: Crossfade, on, and Gapless Playback, off',
          dark: true,
          crop: [100, 160, 600, 165],
        },
      },
      {
        export: 'Text',
        with: ['TextVariant'],
        screenshot: {
          name: 'reference-album',
          alt: 'An album: Field Notes in a large title, Odile, a caption, and four tracks',
          dark: true,
          crop: [140, 50, 520, 320],
        },
      },
      {
        export: 'ToastOverlay',
        with: ['Toast', 'ToastOptions', 'ToastOverlayHandle', 'useToastOverlay'],
        screenshot: {
          name: 'reference-toast',
          alt: 'A list of notes, with a toast at the bottom of the window: “Trip to Turin” deleted, with an Undo button',
          dark: true,
        },
      },
      {
        export: 'ToggleButton',
        screenshot: {
          name: 'reference-toggle-buttons',
          alt: 'A note with a sidebar and a search toggle in its header bar, and Bold, on, Italic and Underline toggles above its text, in bold',
          dark: true,
          crop: [0, 0, 800, 160],
        },
      },
      {
        export: 'ToggleGroup',
        with: ['Toggle'],
        screenshot: {
          name: 'reference-preferences',
          alt: 'Three toggles, Follow System, on, Light and Dark, each with an icon',
          dark: true,
          crop: [100, 70, 600, 85],
        },
      },
      {
        export: 'ToolbarView',
        screenshot: {
          name: 'reference-preferences',
          alt: 'A Preferences window: a header bar above the style, playback and library settings',
          dark: true,
          crop: [0, 0, 800, 560],
        },
      },
      {export: 'ViewStack', screenshot: SCREENSHOTS.Tab},
      {export: 'ViewStackPage', screenshot: VIEW_SWITCHER},
      {export: 'ViewSwitcher', screenshot: VIEW_SWITCHER},
      {
        export: 'ViewSwitcherBar',
        screenshot: {
          name: 'reference-switcher-bar',
          alt: 'A bar of three buttons: Recipes, Shopping, with a badge of 3, and Favorites',
          dark: true,
          crop: [200, 544, 400, 56],
        },
      },
      {
        export: 'ViewSwitcherSidebar',
        screenshot: {
          name: 'reference-sidebar',
          alt: 'A sidebar titled Music, with Albums, Artists, and Playlists, with a badge of 2',
          dark: true,
          crop: [0, 0, 200, 190],
        },
      },
    ],
  },
  {
    package: '@react-native-gtk/router',
    slug: 'router',
    title: 'Router',
    guide: '/guides/routing/',
    imports: '{Link, Stack, useRouter}',
    pages: [
      {export: 'router', with: ['Router', 'WindowOptions']},
      {export: 'Stack', screenshot: SCREENSHOTS.Stack},
      {export: 'Tabs', screenshot: SCREENSHOTS.Tab},
      {export: 'Sidebar', screenshot: SCREENSHOTS.Sidebar},
    ],
  },
  {
    package: '@react-native-gtk/navigation',
    slug: 'navigation',
    title: 'Navigation',
    guide: '/guides/routing/#without-the-router',
    imports: '{createAdwaitaStackNavigator}',
    pages: [
      ...(['Stack', 'Tab', 'Sidebar'] as const).map(kind => ({
        export: `createAdwaita${kind}Navigator`,
        title: `${kind} navigator`,
        slug: kind.toLowerCase(),
        screenshot: SCREENSHOTS[kind],
        with: [
          `Adwaita${kind}NavigationOptions`,
          `Adwaita${kind}NavigatorProps`,
          `Adwaita${kind}NavigationEventMap`,
          ...(kind === 'Stack' ? ['AdwaitaStackHeaderItemProps'] : []),
          ...(kind === 'Sidebar'
            ? ['AdwaitaSidebarContentProps', 'AdwaitaSidebarNavigationState']
            : []),
          `Adwaita${kind}ScreenProps`,
          `Adwaita${kind}NavigationProp`,
        ],
      })),
    ],
  },
  {
    package: '@react-native-gtk/clipboard',
    slug: 'clipboard',
    title: 'Clipboard',
    guide: '/guides/clipboard/',
    imports: '{Clipboard}',
    pages: [{export: 'Clipboard', with: ['ClipboardChange']}],
  },
  {
    package: '@react-native-gtk/file-system',
    slug: 'file-system',
    title: 'File system',
    guide: '/guides/file-system/',
    imports: '{Directory, File, Paths}',
    pages: [
      {
        export: 'File',
        with: ['FileInfo', 'FileWriteOptions', 'FileCopyOptions', 'PickOptions', 'PickSaveOptions'],
      },
      {export: 'Directory', with: ['DirectoryCreateOptions']},
      {export: 'Paths'},
    ],
  },
  {
    package: '@react-native-gtk/notifications',
    slug: 'notifications',
    title: 'Notifications',
    guide: '/guides/notifications/',
    imports: '{Notification}',
    pages: [
      {
        export: 'Notification',
        with: ['NotificationContent', 'NotificationButton', 'NotificationResponse'],
      },
    ],
  },
  {
    package: '@react-native-gtk/sqlite',
    slug: 'sqlite',
    title: 'SQLite',
    summary: "SQLite databases, in the app's data directory",
    guide: '/guides/storage/',
    imports: '{openDatabaseSync}',
    pages: [
      {
        export: 'Database',
        with: [
          'Transaction',
          'SQLiteValue',
          'SQLiteBindValue',
          'SQLiteParams',
          'SQLiteRow',
          'SQLiteRunResult',
        ],
      },
    ],
  },
  {
    package: '@react-native-gtk/sqlite/kv-store',
    slug: 'kv-store',
    title: 'Key-value store',
    summary:
      'A store of strings by key, which the app keeps between runs, for small values such as its settings',
    guide: '/guides/storage/',
    imports: '{Storage}',
    pages: [],
  },
  {
    package: '@react-native-gtk/video',
    slug: 'video',
    title: 'Video',
    guide: '/guides/video/',
    imports: '{useVideoPlayer, VideoView}',
    pages: [{export: 'VideoView'}],
  },
  {
    package: '@react-native-gtk/icons',
    slug: 'icons',
    title: 'Icons',
    guide: '/guides/icons/',
    imports: '{EditCopyIcon, StarIcon}',
    pages: [],
    omit: 'src/icons.d.ts',
    gallery: '/icons/',
  },
];

// The packages whose exports, props and members all have doc comments,
// which the reference's test checks, until every package's do.
export const DOCUMENTED: string[] = [
  '@react-native-gtk/gtk',
  '@react-native-gtk/widgets',
  '@react-native-gtk/router',
  '@react-native-gtk/navigation',
  '@react-native-gtk/clipboard',
  '@react-native-gtk/file-system',
  '@react-native-gtk/notifications',
  '@react-native-gtk/sqlite',
  '@react-native-gtk/sqlite/kv-store',
  '@react-native-gtk/video',
  '@react-native-gtk/icons',
];

// Props a component takes from another library's type, which the reference
// links to rather than lists, by library and type.
export const INHERITED: Record<string, {label: string; url: string}> = {
  'react-native:ViewProps': {label: "View's props", url: 'https://reactnative.dev/docs/view#props'},
  'react-native:TextProps': {label: "Text's props", url: 'https://reactnative.dev/docs/text#props'},
  'react-native:FlatListProps': {
    label: "FlatList's props",
    url: 'https://reactnative.dev/docs/flatlist#props',
  },
  'react-native:TextInputProps': {
    label: "TextInput's props",
    url: 'https://reactnative.dev/docs/textinput#props',
  },
  '@react-navigation/native:DefaultNavigatorOptions': {
    label: "React Navigation's navigator props",
    url: 'https://reactnavigation.org/docs/navigator',
  },
  '@react-navigation/native:SwitchRouterOptions': {
    label: "React Navigation's tab router options",
    url: 'https://reactnavigation.org/docs/bottom-tab-navigator#backbehavior',
  },
  '@react-navigation/native:NavigationProp': {
    label: "React Navigation's navigation object",
    url: 'https://reactnavigation.org/docs/navigation-object',
  },
  '@react-navigation/native:StackActionHelpers': {
    label: "React Navigation's stack actions",
    url: 'https://reactnavigation.org/docs/stack-actions',
  },
  '@react-navigation/native:TabActionHelpers': {
    label: "React Navigation's tab actions",
    url: 'https://reactnavigation.org/docs/tab-actions',
  },
  '@react-navigation/native:TabNavigationState': {
    label: "React Navigation's navigation state",
    url: 'https://reactnavigation.org/docs/navigation-state',
  },
  '@react-navigation/native:RouteConfigProps': {
    label: "React Navigation's screen props",
    url: 'https://reactnavigation.org/docs/screen',
  },
};

// Where another library documents what a package exports of it.
export const EXTERNAL: Record<string, {label: string; url: (name: string) => string}> = {
  '@react-navigation/native': {
    label: 'React Navigation',
    url: name =>
      `https://reactnavigation.org/docs/${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`,
  },
};
