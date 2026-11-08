#pragma once

#include <rngtk/Alert.h>

namespace rngtk {

// Shows `alert` with GTK's alert dialog (GtkAlertDialog): the host's
// ShowAlert, without a package's. GtkAlertDialog has no style for the
// destructive button. Main thread only.
void showGtkAlert(GtkWindow* parent, const Alert& alert, AlertChosen onChosen);

} // namespace rngtk
