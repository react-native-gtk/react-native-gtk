#pragma once

#include <rngtk/Host.h>

namespace rngtk {

// The app, as its app.json describes it, with its native packages, in the
// order they are linked: `react-native generate-gtk` writes it, in
// LinkedApp.cpp.
App linkedApp();

} // namespace rngtk
