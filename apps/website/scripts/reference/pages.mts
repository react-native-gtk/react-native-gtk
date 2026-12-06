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
  // x, y, width and height, in the reference's pixels.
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
  // The package's guide, on the website.
  guide?: string;
  // What its overview shows an app importing.
  imports: string;
  pages: PageConfig[];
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

// The tab navigator's app's view switcher.
const VIEW_SWITCHER: Screenshot = {
  name: 'reference-tabs',
  alt: 'A view switcher with Recipes, Shopping, with a badge of 3, and Favorites',
  dark: true,
  crop: [200, 0, 400, 46],
};

export const PACKAGES: PackageConfig[] = [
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
    package: '@react-native-gtk/adwaita-navigation',
    slug: 'navigation',
    title: 'Navigation',
    guide: '/guides/navigation/',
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
    package: '@react-native-gtk/adwaita',
    slug: 'adwaita',
    title: 'Adwaita',
    guide: '/guides/adwaita/',
    imports: '{HeaderBar, ToolbarView}',
    pages: [
      {
        export: 'ActionRow',
        screenshot: {
          name: 'reference-preferences',
          alt: 'Two rows: Output, with Speakers below it and an arrow, and Location, ~/Music',
          dark: true,
          crop: [120, 310, 560, 175],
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
        export: 'BoxedList',
        screenshot: {
          name: 'reference-preferences',
          alt: 'Playback and Library, each a list of rows in a rounded frame',
          dark: true,
          crop: [120, 150, 560, 335],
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
      {export: 'NavigationPage', screenshot: SCREENSHOTS.Stack},
      {export: 'NavigationSplitView', screenshot: SCREENSHOTS.Sidebar},
      {export: 'NavigationView', screenshot: SCREENSHOTS.Stack},
      {
        export: 'Spinner',
        screenshot: {
          name: 'reference-loading',
          alt: 'A spinner, above Loading Albums',
          dark: true,
          crop: [250, 230, 300, 180],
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
        export: 'SwitchRow',
        screenshot: {
          name: 'reference-preferences',
          alt: 'Two rows with switches: Crossfade, on, and Gapless Playback, off',
          dark: true,
          crop: [120, 150, 560, 165],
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
        export: 'ToggleGroup',
        with: ['Toggle'],
        screenshot: {
          name: 'reference-preferences',
          alt: 'Three toggles, Follow System, on, Light and Dark, each with an icon',
          dark: true,
          crop: [120, 60, 560, 90],
        },
      },
      {
        export: 'ToolbarView',
        screenshot: {
          name: 'reference-preferences',
          alt: 'A Preferences window: a header bar above the style, playback and library settings',
          dark: true,
          crop: [0, 0, 800, 500],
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
];

// The packages whose exports, props and members all have doc comments,
// which the reference's test checks, until every package's do.
export const DOCUMENTED: string[] = [
  '@react-native-gtk/router',
  '@react-native-gtk/adwaita-navigation',
  '@react-native-gtk/adwaita',
];

// Props a component takes from another library's type, which the reference
// links to rather than lists, by library and type.
export const INHERITED: Record<string, {label: string; url: string}> = {
  'react-native:ViewProps': {label: "View's props", url: 'https://reactnative.dev/docs/view#props'},
  'react-native:TextProps': {label: "Text's props", url: 'https://reactnative.dev/docs/text#props'},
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
