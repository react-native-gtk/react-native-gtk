#include "Benchmark.h"
#include "LinkedApp.h"

#include <rngtk/Host.h>

int main(int argc, char** argv) {
  handleBenchmarkSignals();
  rngtk::App app = rngtk::linkedApp();
  // What a release build bundles, relative to the executable.
  app.bundle = RNGTK_APP_BUNDLE;
  return rngtk::runHost(argc, argv, std::move(app));
}
