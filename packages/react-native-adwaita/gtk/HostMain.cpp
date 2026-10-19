#include <react-native-adwaita/AdwaitaPackage.h>
#include <rngtk/Host.h>

// rngtk-adwaita-host, which runs apps with the Adwaita package: the
// playground's and the tests', until apps link their own packages.
int main(int argc, char** argv) {
  std::vector<std::unique_ptr<rngtk::Package>> packages;
  packages.push_back(rngtk::createAdwaitaPackage());
  return rngtk::runHost(argc, argv, std::move(packages));
}
