/**
 * What types the app's routes: the file the router generates from the routes'
 * directory, `.react-native-gtk/routes.d.ts`, adds them to it. Without that
 * file, any href type-checks. Apps don't use it themselves.
 */
// The generated file augments it through the package, which exports it.
export interface Register {}

type GeneratedRoute = {params: object; href: string};

type RouteTable = Register extends {
  routes: infer Routes extends Record<string, GeneratedRoute>;
}
  ? Routes
  : {};

// What a route's href can give for each of its params.
type HrefValue = string | number;
type HrefParams<Params> = {
  [Name in keyof Params]: Params[Name] extends string[] ? HrefValue[] : HrefValue;
};
export type HrefQuery = Record<string, HrefValue | HrefValue[] | null | undefined>;

type Path = {
  [Route in keyof RouteTable]: RouteTable[Route] extends GeneratedRoute
    ? RouteTable[Route]['href']
    : never;
}[keyof RouteTable];
type Relative = `./${string}` | `../${string}`;

// What leaves the app, for the desktop to open.
type External = `${string}://${string}` | `mailto:${string}` | `tel:${string}`;

type TypedStringHref = Path | `${Path}?${string}` | `${Path}#${string}` | Relative | External;

type TypedObjectHref =
  | {
      [Route in keyof RouteTable]: {} extends RouteTable[Route]['params']
        ? {pathname: Route; params?: HrefQuery}
        : {
            pathname: Route;
            params: HrefParams<RouteTable[Route]['params']> & HrefQuery;
          };
    }[keyof RouteTable]
  | {pathname: Relative; params?: HrefQuery};

export type UntypedHref = string | {pathname: string; params?: HrefQuery};

/**
 * A page to go to: a path, absolute or relative to the page it's used from,
 * such as `/notes/1?tag=work` or `../edit`, or a route and its params, such
 * as `{pathname: '/notes/[id]', params: {id: 1}}`. What the path doesn't use
 * of the params becomes its query. A URL of another app, such as `https://`
 * or `mailto:`, opens that app.
 *
 * With [typed routes](/guides/routing/#typed-routes), only the app's routes,
 * with the params they need, type-check.
 */
export type Href = [keyof RouteTable] extends [never]
  ? UntypedHref
  : TypedStringHref | TypedObjectHref;

export type SearchParams = Record<string, string | string[]>;

// A route, such as `/notes/[id]`, or the params themselves, for hooks.
export type ParamsOf<T> = T extends keyof RouteTable ? RouteTable[T]['params'] & SearchParams : T;

export type RouteName = keyof RouteTable;
