#include <rngtk/Host.h>

#include "CorePackage.h"
#include "app/Application.h"
#include "app/Packages.h"
#include "components/GtkTheme.h"
#include "runtime/ReactHost.h"

#include <glog/logging.h>
#include <gtk/gtk.h>

#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <utility>

namespace rngtk {

namespace {

// Runs the app: its exit status.
int runApplication(int argc, char** argv, App app) {
  if (!app.applicationId.empty() &&
      !g_application_id_is_valid(app.applicationId.c_str())) {
    std::cerr << app.applicationId << " is no valid application ID.\n";
    return 1;
  }
  // React Native's core components first, then the app's packages, which
  // may use them.
  app.packages.insert(app.packages.begin(), createCorePackage());
  auto config = configureApplication(app.packages);
  if (!config) {
    return 1;
  }
  setAppTheme(config->theme);
  overrideFeatureFlags();

  google::InitGoogleLogging(argv[0]);
  FLAGS_logtostderr = true;

  Application application(std::move(app), std::move(*config));
  return application.run(argc, argv);
}

} // namespace

void runHost(int argc, char** argv, App app) {
  const int status = runApplication(argc, argv, std::move(app));
  // What is left of the React instance goes with the process, its JavaScript
  // threads stopping as they may: the process ends without destroying the
  // static objects they may still use, as exit would. Only what is written
  // waits.
  std::fflush(nullptr);
  std::quick_exit(status);
}

} // namespace rngtk
