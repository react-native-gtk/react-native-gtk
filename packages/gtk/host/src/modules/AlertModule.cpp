#include "modules/AlertModule.h"

#include "app/AppWindow.h"
#include "runtime/MainThread.h"

#include <glog/logging.h>

#include <cstdlib>
#include <optional>
#include <vector>

namespace rngtk {

using namespace facebook::react;

namespace jsi = facebook::jsi;

namespace {

std::optional<std::string>
stringProperty(jsi::Runtime& rt, const jsi::Object& object, const char* name) {
  auto value = object.getProperty(rt, name);
  if (!value.isString()) {
    return std::nullopt;
  }
  return value.getString(rt).utf8(rt);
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
  Alert alert{
      .title = stringProperty(rt, args, "title").value_or(""),
      .message = stringProperty(rt, args, "message")};
  if (type != "default") {
    alert.textField = Alert::TextField{
        .defaultValue = stringProperty(rt, args, "defaultValue").value_or(""),
        .secure = type == "secure-text"};
  }
  // What the callback reports for each button. Each button is an object with
  // one property: its key, and its label.
  std::vector<int> keys;
  if (auto value = args.getProperty(rt, "buttons"); value.isObject()) {
    auto array = value.getObject(rt).getArray(rt);
    for (size_t i = 0; i < array.size(rt); ++i) {
      auto button = array.getValueAtIndex(rt, i).getObject(rt);
      auto names = button.getPropertyNames(rt);
      if (names.size(rt) == 0) {
        continue;
      }
      const auto key = names.getValueAtIndex(rt, 0).getString(rt).utf8(rt);
      keys.push_back(std::atoi(key.c_str()));
      alert.buttons.push_back(
          button.getProperty(rt, key.c_str()).getString(rt).utf8(rt));
    }
  }
  const auto indexOfKey = [&keys](const std::optional<std::string>& key) {
    for (size_t i = 0; key && i < keys.size(); ++i) {
      if (keys[i] == std::atoi(key->c_str())) {
        return static_cast<int>(i);
      }
    }
    return -1;
  };
  if (alert.buttons.empty()) {
    // As iOS: an alert without buttons has OK, which cancels it, and a prompt
    // Cancel and OK, which is key 0, the one Alert.prompt's callback takes.
    if (alert.textField) {
      alert.buttons = {"Cancel", "OK"};
      keys = {1, 0};
      alert.cancelButton = 0;
      alert.defaultButton = 1;
    } else {
      alert.buttons = {"OK"};
      keys = {0};
      alert.cancelButton = 0;
      alert.defaultButton = 0;
    }
  } else {
    alert.cancelButton =
        indexOfKey(stringProperty(rt, args, "cancelButtonKey"));
    alert.defaultButton =
        indexOfKey(stringProperty(rt, args, "preferredButtonKey"));
    alert.destructiveButton =
        indexOfKey(stringProperty(rt, args, "destructiveButtonKey"));
  }

  runOnMainThread([showAlert = showAlert_,
                   alert = std::move(alert),
                   keys = std::move(keys),
                   callback = std::move(callback)]() mutable {
    showAlert(
        activeAppWindow(),
        alert,
        [keys = std::move(keys), callback = std::move(callback)](
            int button, const std::string& text) mutable {
          if (button >= 0 && button < static_cast<int>(keys.size())) {
            callback.call(keys[button], text);
          }
        });
  });
}

} // namespace rngtk
