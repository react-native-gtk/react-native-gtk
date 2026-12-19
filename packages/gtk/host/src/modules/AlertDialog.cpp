#include "modules/AlertDialog.h"

#include "input/KeyboardFocus.h"

#include <adwaita.h>

#include <cstdlib>
#include <memory>
#include <string>

namespace rngtk {

namespace {

// The response the dialog gives when closed without a cancel button, which
// is none of the buttons'.
constexpr char kClosedResponse[] = "closed";

// Each button's response is its index.
std::string responseOf(int index) {
  return std::to_string(index);
}

void onResponse(GObject* dialog, GAsyncResult* result, gpointer data) {
  std::unique_ptr<AlertChosen> onChosen(static_cast<AlertChosen*>(data));
  const char* response =
      adw_alert_dialog_choose_finish(ADW_ALERT_DIALOG(dialog), result);
  int button = -1;
  if (g_strcmp0(response, kClosedResponse) != 0) {
    button = std::atoi(response);
  }
  (*onChosen)(button);
}

} // namespace

void showAlertDialog(
    GtkWindow* parent,
    const Alert& alert,
    AlertChosen onChosen) {
  AdwDialog* dialog = adw_alert_dialog_new(
      alert.title.c_str(), alert.message ? alert.message->c_str() : nullptr);
  auto* alertDialog = ADW_ALERT_DIALOG(dialog);
  for (size_t index = 0; index < alert.buttons.size(); ++index) {
    const auto response = responseOf(static_cast<int>(index));
    adw_alert_dialog_add_response(
        alertDialog, response.c_str(), alert.buttons[index].c_str());
  }
  // The destructive button's appearance wins over the default one's.
  if (alert.defaultButton >= 0) {
    const auto response = responseOf(alert.defaultButton);
    adw_alert_dialog_set_response_appearance(
        alertDialog, response.c_str(), ADW_RESPONSE_SUGGESTED);
    adw_alert_dialog_set_default_response(alertDialog, response.c_str());
  }
  if (alert.destructiveButton >= 0) {
    adw_alert_dialog_set_response_appearance(
        alertDialog,
        responseOf(alert.destructiveButton).c_str(),
        ADW_RESPONSE_DESTRUCTIVE);
  }
  adw_alert_dialog_set_close_response(
      alertDialog,
      alert.cancelButton >= 0 ? responseOf(alert.cancelButton).c_str()
                              : kClosedResponse);

  if (parent != nullptr) {
    keepKeyboardFocus(parent, dialog);
  }
  adw_alert_dialog_choose(
      alertDialog,
      parent != nullptr ? GTK_WIDGET(parent) : nullptr,
      nullptr,
      onResponse,
      new AlertChosen(std::move(onChosen)));
}

} // namespace rngtk
