import {createContext} from 'react';

// Whether what renders is in a Dialog, which has a title of its own, so a
// HeaderBar there doesn't stand in for the window's.
export const InDialogContext = createContext(false);
