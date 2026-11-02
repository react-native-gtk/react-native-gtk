#pragma once

#include <rngtk/AppDirectories.h>

#include <string>

namespace rngtk {

// Names the app's directories (rngtk/AppDirectories.h): its application ID,
// or its name without one. The host sets it as the application starts, before
// anything asks for them.
void setAppDirectoryName(std::string name);

} // namespace rngtk
