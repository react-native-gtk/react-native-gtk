// What types the app's routes: the file the router generates from app/ adds
// its routes here. Without that file, any href type-checks.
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
  [Name in keyof Params]: Params[Name] extends string[]
    ? HrefValue[]
    : HrefValue;
};
export type HrefQuery = Record<string, HrefValue | HrefValue[]>;

type Path = {
  [Route in keyof RouteTable]: RouteTable[Route] extends GeneratedRoute
    ? RouteTable[Route]['href']
    : never;
}[keyof RouteTable];
type Relative = `./${string}` | `../${string}`;

type TypedStringHref =
  | Path
  | `${Path}?${string}`
  | `${Path}#${string}`
  | Relative;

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

export type UntypedHref =
  | string
  | {pathname: string; params?: HrefQuery};

export type Href = [keyof RouteTable] extends [never]
  ? UntypedHref
  : TypedStringHref | TypedObjectHref;

export type SearchParams = Record<string, string | string[]>;

// A route, such as `/notes/[id]`, or the params themselves, for hooks.
export type ParamsOf<T> = T extends keyof RouteTable
  ? RouteTable[T]['params'] & SearchParams
  : T;

export type RouteName = keyof RouteTable;
