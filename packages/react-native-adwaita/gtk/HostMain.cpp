#include <react-native-adwaita/AdwaitaPackage.h>
#include <rngtk/Host.h>

// rngtk-adwaita-host, which runs this repository's apps with the Adwaita
// package: the playground and the tests' Adwaita scenarios.
int main(int argc, char** argv) {
  std::vector<std::unique_ptr<rngtk::Package>> packages;
  packages.push_back(rngtk::createAdwaitaPackage());
  return rngtk::runHost(argc, argv, std::move(packages));
}
