#pragma once

#include <FBReactNativeSpec/FBReactNativeSpecJSI.h>
#include <rngtk/Alert.h>

#include <string>

namespace rngtk {

// Shows Alert.alert's dialogs, which take any number of buttons, a cancel
// button, a default one and a destructive one, as iOS's alerts do: Alert
// takes its iOS path on GTK, so this implements iOS's spec. The
// application's hook shows them (ApplicationConfig::showAlert), GTK's alert
// dialog without a package's. The cancel button answers Escape and closing
// the dialog. Alert.prompt, which iOS alone has, does nothing.
class AlertModule
    : public facebook::react::NativeAlertManagerCxxSpec<AlertModule> {
 public:
  // The context container's key for the ShowAlert that shows the dialogs.
  static constexpr char kShowAlertKey[] = "RNGtkShowAlert";

  AlertModule(
      std::shared_ptr<facebook::react::CallInvoker> jsInvoker,
      ShowAlert showAlert)
      : NativeAlertManagerCxxSpec(std::move(jsInvoker)),
        showAlert_(std::move(showAlert)) {}

  // `callback` gets the key of the button chosen, and the text of a prompt's
  // field, always empty.
  void alertWithArgs(
      facebook::jsi::Runtime& rt,
      facebook::jsi::Object args,
      facebook::react::AsyncCallback<int, std::string> callback);

 private:
  ShowAlert showAlert_;
};

} // namespace rngtk
