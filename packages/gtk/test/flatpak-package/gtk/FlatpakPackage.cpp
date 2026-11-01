#include <flatpak-package/FlatpakPackage.h>

#include <string>

extern "C" int answer(void);

namespace flatpak_package {

namespace {

class FlatpakPackage : public rngtk::Package {
 public:
  // From the module's library, so the app can't start without it.
  std::string name() const override {
    return "flatpak-package-" + std::to_string(answer());
  }
};

} // namespace

std::unique_ptr<rngtk::Package> createPackage() {
  return std::make_unique<FlatpakPackage>();
}

} // namespace flatpak_package
