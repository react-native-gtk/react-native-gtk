#include "AdwaitaAlert.h"

#include <adwaita.h>

#include <cstdlib>
#include <memory>
#include <string>

namespace rngtk::adwaita {

namespace {

// The response the dialog gives when closed without a cancel button, which
// is none of the buttons'.
constexpr char kClosedResponse[] = "closed";

struct AlertRequest {
  AlertChosen onChosen;
  // The prompt's entry, held until the dialog answers, or null.
  GtkWidget* entry;
};

// Each button's response is its index.
std::string responseOf(int index) {
  return std::to_string(index);
}

void onResponse(GObject* dialog, GAsyncResult* result, gpointer data) {
  std::unique_ptr<AlertRequest> request(static_cast<AlertRequest*>(data));
  const char* response =
      adw_alert_dialog_choose_finish(ADW_ALERT_DIALOG(dialog), result);
  int button = -1;
  if (g_strcmp0(response, kClosedResponse) != 0) {
    button = std::atoi(response);
  }
  std::string text;
  if (request->entry != nullptr) {
    text = gtk_editable_get_text(GTK_EDITABLE(request->entry));
    g_object_unref(request->entry);
  }
  request->onChosen(button, text);
}

} // namespace

void showAdwaitaAlert(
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

  GtkWidget* entry = nullptr;
  if (alert.textField) {
    // Return in the entry chooses the default button.
    if (alert.textField->secure) {
      entry = gtk_password_entry_new();
      gtk_password_entry_set_show_peek_icon(GTK_PASSWORD_ENTRY(entry), TRUE);
      g_object_set(entry, "activates-default", TRUE, nullptr);
    } else {
      entry = gtk_entry_new();
      gtk_entry_set_activates_default(GTK_ENTRY(entry), TRUE);
    }
    gtk_editable_set_text(
        GTK_EDITABLE(entry), alert.textField->defaultValue.c_str());
    adw_alert_dialog_set_extra_child(alertDialog, entry);
    adw_dialog_set_focus(dialog, entry);
  }

  adw_alert_dialog_choose(
      alertDialog,
      parent != nullptr ? GTK_WIDGET(parent) : nullptr,
      nullptr,
      onResponse,
      new AlertRequest{
          .onChosen = std::move(onChosen),
          .entry = entry != nullptr ? GTK_WIDGET(g_object_ref(entry))
                                    : nullptr});
}

} // namespace rngtk::adwaita
