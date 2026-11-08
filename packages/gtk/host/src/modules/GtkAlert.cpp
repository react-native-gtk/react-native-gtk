#include "modules/GtkAlert.h"

#include "modules/AlertPrompt.h"

#include <gtk/gtk.h>

#include <memory>
#include <vector>

namespace rngtk {

namespace {

void onButtonChosen(GObject* dialog, GAsyncResult* result, gpointer data) {
  std::unique_ptr<AlertChosen> onChosen(static_cast<AlertChosen*>(data));
  // An error, -1, when the dialog is dismissed without a cancel button.
  (*onChosen)(
      gtk_alert_dialog_choose_finish(GTK_ALERT_DIALOG(dialog), result, nullptr),
      std::string{});
}

} // namespace

void showGtkAlert(GtkWindow* parent, const Alert& alert, AlertChosen onChosen) {
  if (alert.textField) {
    showAlertPrompt(parent, alert, std::move(onChosen));
    return;
  }
  GtkAlertDialog* dialog = gtk_alert_dialog_new("%s", alert.title.c_str());
  if (alert.message) {
    gtk_alert_dialog_set_detail(dialog, alert.message->c_str());
  }
  std::vector<const char*> labels;
  for (const auto& button : alert.buttons) {
    labels.push_back(button.c_str());
  }
  labels.push_back(nullptr);
  gtk_alert_dialog_set_buttons(dialog, labels.data());
  gtk_alert_dialog_set_cancel_button(dialog, alert.cancelButton);
  gtk_alert_dialog_set_default_button(dialog, alert.defaultButton);
  gtk_alert_dialog_choose(
      dialog,
      parent,
      nullptr,
      onButtonChosen,
      new AlertChosen(std::move(onChosen)));
  g_object_unref(dialog);
}

} // namespace rngtk
