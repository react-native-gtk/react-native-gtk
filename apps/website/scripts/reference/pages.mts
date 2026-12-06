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

export const PACKAGES: PackageConfig[] = [
  {
    package: '@react-native-gtk/router',
    slug: 'router',
    title: 'Router',
    guide: '/guides/routing/',
    imports: '{Link, Stack, useRouter}',
    pages: [
      {export: 'router', with: ['Router', 'WindowOptions']},
      {
        export: 'Stack',
        screenshot: {
          name: 'reference-stack',
          alt: "A note's page in a stack: a back button, the title Trip to Turin, and a to-do list",
          dark: true,
          crop: [0, 0, 800, 430],
        },
      },
      {
        export: 'Tabs',
        screenshot: {
          name: 'reference-tabs',
          alt: 'A recipes app with Recipes, Shopping and Favorites tabs, showing four recipe cards',
          dark: true,
          crop: [0, 0, 800, 500],
        },
      },
      {
        export: 'Sidebar',
        screenshot: {
          name: 'reference-sidebar',
          alt: 'A music app: a sidebar with Albums, Artists and Playlists, beside six album covers',
          dark: true,
        },
      },
    ],
  },
];

// The packages whose exports, props and members all have doc comments,
// which the reference's test checks, until every package's do.
export const DOCUMENTED: string[] = ['@react-native-gtk/router'];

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
