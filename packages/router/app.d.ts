// The module withRouter writes for the app, which its entry imports: the
// app's routes, the name it registers them under, and its URL schemes,
// app.json's gtk.schemes.
import type {RouteContext} from './src';

export declare const routes: RouteContext;
export declare const name: string;
export declare const schemes: readonly string[];
