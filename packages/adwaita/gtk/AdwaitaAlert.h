#pragma once

#include <rngtk/Alert.h>

namespace rngtk::adwaita {

// Shows `alert` with libadwaita's alert dialog (AdwAlertDialog), which shows
// in `parent`: the package's ShowAlert. Main thread only.
void showAdwaitaAlert(
    GtkWindow* parent,
    const Alert& alert,
    AlertChosen onChosen);

} // namespace rngtk::adwaita
