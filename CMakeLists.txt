# This repository's build: the host, and the apps that run on it, each built
# from its gtk/ project as any app's is, with the native packages
# `react-native autolink-gtk` links: the playground, an Adwaita app, and the
# tests' apps, one with the tests' native package and one with the Adwaita
# package, and the benchmarks' apps, one with the Adwaita package. Build it with
# Clang:
#
#   cmake -S . -B build/host -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++

cmake_minimum_required(VERSION 3.25)
project(react_native_gtk LANGUAGES C CXX)

add_subdirectory(packages/gtk/host host)
add_subdirectory(apps/playground/gtk playground)
add_subdirectory(apps/tests/gtk tests)
add_subdirectory(apps/tests/adwaita/gtk tests-adwaita)
add_subdirectory(packages/driver/weston-input driver-input)
add_subdirectory(packages/driver/accessibility-reader driver-accessibility)
add_subdirectory(packages/driver-next driver-next)
add_subdirectory(apps/benchmarks/gtk benchmarks)
add_subdirectory(apps/benchmarks/adwaita/gtk benchmarks-adwaita)
