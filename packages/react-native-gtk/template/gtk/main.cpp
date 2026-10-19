#include "LinkedPackages.h"

#include <rngtk/Host.h>

int main(int argc, char** argv) {
  return rngtk::runHost(argc, argv, rngtk::linkedPackages());
}
