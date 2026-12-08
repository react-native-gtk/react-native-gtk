#pragma once

#include <libsoup/soup.h>

#include <string>

namespace rngtk {

// Gives `session` a disk cache of its responses in `directory`, as Android's
// OkHttp and iOS's NSURLCache keep one: what a response's headers let it
// keep, revalidated with the server as they say, for fetch and images alike.
// It starts with what it kept the last run, and writes its index once the
// session's requests have paused, so it keeps what it has even if the app
// is killed. Network thread only.
void addHttpCache(SoupSession* session, const std::string& directory);

} // namespace rngtk
