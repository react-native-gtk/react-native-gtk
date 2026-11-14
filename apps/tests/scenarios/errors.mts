// Errors that scenarios of several areas cause, which their hosts log.

// What the TextInput screen's multiline input, a GtkTextView, causes: it
// asks for another size as it wraps its text at the width GTK allocates it,
// as it does in any GTK widget.
export const TEXT_VIEW_ERRORS = ['during size_allocate()'];

// What GDK says as a popup opens: its surface and its window's, which share
// a frame clock, show at different refreshes.
export const POPUP_ERRORS = ['gdk_frame_timings_presented'];
