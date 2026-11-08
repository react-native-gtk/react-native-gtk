import {createContext} from 'react';

// The collapsedWidth of the sidebar in ../routes-sidebar-content: the
// collapsed screen's is wider than the window, so that the sidebar collapses
// at the tests' full-screen size.
export const CollapsedWidthContext = createContext<number | undefined>(undefined);
