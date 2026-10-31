# This repository's build: the host, and the apps that run on it, each built
# from its gtk/ project as any app's is, with the native packages
# `react-native autolink-gtk` links: the playground, an Adwaita app, and the
# tests' apps, one with the tests' native package and one with the Adwaita
# package, and the benchmarks. Build it with Clang:
#
#   cmake -S . -B build/host -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++

cmake_minimum_required(VERSION 3.25)
project(react_native_gtk LANGUAGES C CXX)

# A prebuilt host, to test one, rather than compiling it.
if(RNGTK_PREBUILT_DIR)
  include(packages/gtk/host/cmake/PrebuiltHost.cmake)
else()
  add_subdirectory(packages/gtk/host host)
endif()
add_subdirectory(apps/playground/gtk playground)
add_subdirectory(apps/tests/gtk tests)
add_subdirectory(apps/tests/adwaita/gtk tests-adwaita)
add_subdirectory(apps/tests/weston-input tests-input)
add_subdirectory(apps/benchmarks/gtk benchmarks)
