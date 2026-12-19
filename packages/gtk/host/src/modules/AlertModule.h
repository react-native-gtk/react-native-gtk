#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <string>

namespace rngtk {

// Shows Alert.alert's dialogs, which take any number of buttons, a cancel
// button, a default one and a destructive one, as iOS's alerts do: Alert
// takes its iOS path on GTK, so this implements iOS's spec. libadwaita's
// alert dialog shows them (AlertDialog.h). The cancel button answers Escape
// and closing the dialog. Alert.prompt, which iOS alone has, does nothing.
class AlertModule
    : public facebook::react::NativeAlertManagerCxxSpec<AlertModule> {
 public:
  explicit AlertModule(std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeAlertManagerCxxSpec(std::move(jsInvoker)) {}

  // `callback` gets the key of the button chosen, and the text of a prompt's
  // field, always empty.
  void alertWithArgs(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Object args,
      facebook::react::AsyncCallback<int, std::string> callback);
};

} // namespace rngtk
