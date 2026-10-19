#include <rngtk/Host.h>

// rngtk-host, which runs apps with no native packages: the playground's and
// the tests'.
int main(int argc, char** argv) {
  return rngtk::runHost(argc, argv, rngtk::App{});
}
