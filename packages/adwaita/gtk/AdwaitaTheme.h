#pragma once

#include <rngtk/Theme.h>

#include <memory>

namespace rngtk::adwaita {

// libadwaita's stylesheet's values, generated from it
// (AdwaitaTheme.generated.h), with the accent the user picked from its style
// manager, once libadwaita is initialized.
std::shared_ptr<const Theme> createAdwaitaTheme();

} // namespace rngtk::adwaita
