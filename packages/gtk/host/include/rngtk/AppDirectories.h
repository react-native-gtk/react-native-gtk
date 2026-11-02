#pragma once

// The app's own directories. Part of the host's public API, versioned with
// the platform.

#include <string>

namespace rngtk {

// The directories the app keeps its files in, in the user's XDG base
// directories, as GNOME's apps keep theirs: each is <base>/<application ID>,
// or the app's name without one, and is made if it is missing. In Flatpak the
// base directories are the app's own, under ~/.var/app; outside, they are the
// user's, which every app shares. Any thread, once the application has
// started.

// Files the app keeps (g_get_user_data_dir).
std::string appDataDirectory();
// Files the app can make again, which the user may delete
// (g_get_user_cache_dir).
std::string appCacheDirectory();

} // namespace rngtk
