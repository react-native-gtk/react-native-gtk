#include "modules/AlertModule.h"

#include "app/AppWindow.h"
#include "modules/AlertPrompt.h"
#include "runtime/MainThread.h"

#include <glog/logging.h>
#include <gtk/gtk.h>

#include <cstdlib>
#include <optional>
#include <vector>

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

namespace {

struct AlertButton {
  // What the callback reports.
  int key;
  std::string label;
};

struct AlertRequest {
  std::vector<AlertButton> buttons;
  AsyncCallback<int, std::string> callback;
};

std::optional<std::string>
stringProperty(jsi::Runtime& rt, const jsi::Object& object, const char* name) {
  auto value = object.getProperty(rt, name);
  if (!value.isString()) {
    return std::nullopt;
  }
  return value.getString(rt).utf8(rt);
}

void onChosen(GObject* dialog, GAsyncResult* result, gpointer data) {
  std::unique_ptr<AlertRequest> request(static_cast<AlertRequest*>(data));
  // An error when the dialog is dismissed without a cancel button.
  const int index =
      gtk_alert_dialog_choose_finish(GTK_ALERT_DIALOG(dialog), result, nullptr);
  if (index >= 0 && index < static_cast<int>(request->buttons.size())) {
    request->callback.call(request->buttons[index].key, std::string{});
  }
}

} // namespace

void AlertModule::alertWithArgs(
    jsi::Runtime& rt,
    jsi::Object args,
    AsyncCallback<int, std::string> callback) {
  const auto type = stringProperty(rt, args, "type").value_or("default");
  // iOS's two fields for a login and a password are all it has of that kind.
  if (type == "login-password") {
    LOG(WARNING) << "Alert.prompt's login-password is not supported on GTK";
    return;
  }
  const auto title = stringProperty(rt, args, "title").value_or("");
  const auto message = stringProperty(rt, args, "message");
  // Each button is an object with one property: its key, and its label.
  std::vector<AlertButton> buttons;
  if (auto value = args.getProperty(rt, "buttons"); value.isObject()) {
    auto array = value.getObject(rt).getArray(rt);
    for (size_t i = 0; i < array.size(rt); ++i) {
      auto button = array.getValueAtIndex(rt, i).getObject(rt);
      auto names = button.getPropertyNames(rt);
      if (names.size(rt) == 0) {
        continue;
      }
      const auto key = names.getValueAtIndex(rt, 0).getString(rt).utf8(rt);
      buttons.push_back(
          AlertButton{
              .key = std::atoi(key.c_str()),
              .label =
                  button.getProperty(rt, key.c_str()).getString(rt).utf8(rt)});
    }
  }
  // As iOS: a prompt without buttons has Cancel and OK. OK is key 0, which
  // Alert.prompt's callback takes.
  bool defaultPromptButtons = false;
  if (type != "default" && buttons.empty()) {
    buttons = {
        AlertButton{.key = 1, .label = "Cancel"},
        AlertButton{.key = 0, .label = "OK"}};
    defaultPromptButtons = true;
  }
  const auto indexOfKey = [&buttons](const std::optional<std::string>& key) {
    for (size_t i = 0; key && i < buttons.size(); ++i) {
      if (buttons[i].key == std::atoi(key->c_str())) {
        return static_cast<int>(i);
      }
    }
    return -1;
  };
  const int cancelButton = defaultPromptButtons
      ? 0
      : indexOfKey(stringProperty(rt, args, "cancelButtonKey"));
  const int defaultButton = defaultPromptButtons
      ? 1
      : indexOfKey(stringProperty(rt, args, "preferredButtonKey"));
  // GtkAlertDialog has no style for destructiveButtonKey's button.

  if (type != "default") {
    AlertPrompt prompt{
        .title = title,
        .message = message,
        .defaultValue = stringProperty(rt, args, "defaultValue").value_or(""),
        .secure = type == "secure-text",
        .cancelButton = cancelButton,
        .defaultButton = defaultButton};
    std::vector<int> keys;
    for (const auto& button : buttons) {
      prompt.buttons.push_back(button.label);
      keys.push_back(button.key);
    }
    runOnMainThread([prompt = std::move(prompt),
                     keys = std::move(keys),
                     callback = std::move(callback)]() mutable {
      showAlertPrompt(
          prompt,
          [keys = std::move(keys), callback = std::move(callback)](
              int button, const std::string& text) mutable {
            if (button >= 0 && button < static_cast<int>(keys.size())) {
              callback.call(keys[button], text);
            }
          });
    });
    return;
  }

  runOnMainThread([title,
                   message,
                   buttons = std::move(buttons),
                   cancelButton,
                   defaultButton,
                   callback = std::move(callback)]() mutable {
    GtkAlertDialog* dialog = gtk_alert_dialog_new("%s", title.c_str());
    if (message) {
      gtk_alert_dialog_set_detail(dialog, message->c_str());
    }
    // Without buttons, GTK shows its own Close button.
    if (!buttons.empty()) {
      std::vector<const char*> labels;
      for (const auto& button : buttons) {
        labels.push_back(button.label.c_str());
      }
      labels.push_back(nullptr);
      gtk_alert_dialog_set_buttons(dialog, labels.data());
      gtk_alert_dialog_set_cancel_button(dialog, cancelButton);
      gtk_alert_dialog_set_default_button(dialog, defaultButton);
    }
    gtk_alert_dialog_choose(
        dialog,
        activeAppWindow(),
        nullptr,
        onChosen,
        new AlertRequest{
            .buttons = std::move(buttons), .callback = std::move(callback)});
    g_object_unref(dialog);
  });
}

} // namespace rngtk
