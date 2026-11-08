// Errors that scenarios of several areas cause, which their hosts log.

// What the TextInput screen's multiline input, a GtkTextView, causes: it
// asks for another size as it wraps its text at the width GTK allocates it,
// as it does in any GTK widget.
export const TEXT_VIEW_ERRORS = ['during size_allocate()'];

// What GDK says of a popup's first frames in the headless Weston.
export const POPUP_ERRORS = ['gdk_frame_timings_presented'];
