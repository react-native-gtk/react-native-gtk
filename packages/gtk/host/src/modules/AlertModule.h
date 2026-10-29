#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>

#include <string>

namespace rngtk {

// Shows Alert.alert's dialogs as GTK's alert dialogs (GtkAlertDialog), which
// take any number of buttons, a cancel button and a default one, as iOS's
// alerts do: Alert takes its iOS path on GTK, so this implements iOS's spec.
// The cancel button answers Escape and closing the dialog. Alert.prompt's
// text fields are not supported yet.
class AlertModule
    : public facebook::react::NativeAlertManagerCxxSpec<AlertModule> {
 public:
  explicit AlertModule(std::shared_ptr<facebook::react::CallInvoker> jsInvoker)
      : NativeAlertManagerCxxSpec(std::move(jsInvoker)) {}

  // `callback` gets the key of the button chosen.
  void alertWithArgs(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Object args,
      facebook::react::AsyncCallback<int, std::string> callback);
};

} // namespace rngtk
