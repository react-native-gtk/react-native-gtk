#pragma once

#include <rngtk/Alert.h>

namespace rngtk {

// Shows `alert`, a prompt, over `parent`, in a dialog of the host's own, as
// GtkAlertDialog has no place for a text field. Main thread only.
void showAlertPrompt(
    GtkWindow* parent,
    const Alert& alert,
    AlertChosen onChosen);

} // namespace rngtk
