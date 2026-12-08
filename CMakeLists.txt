# This repository's build: the host, and the apps that run on it, each built by
# the platform's project for apps (packages/gtk/host/app) as any app is, with
# the native packages `react-native generate-gtk` links: the playground, an
# Adwaita app, and the tests' apps, one with the tests' native package and one
# with the Adwaita package, and the benchmarks' apps, with the benchmarks'
# native package, one with the Adwaita package too. Build it with Clang:
#
#   cmake -S . -B build/host -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++

cmake_minimum_required(VERSION 3.25)
project(react_native_gtk LANGUAGES C CXX)

add_subdirectory(packages/gtk/host host)
add_subdirectory(packages/automation automation)

# Builds the app in `app_dir` into `binary_dir`, under build/host.
function(rngtk_add_repository_app app_dir binary_dir)
  set(RNGTK_APP_DIR "${CMAKE_CURRENT_SOURCE_DIR}/${app_dir}")
  add_subdirectory(packages/gtk/host/app ${binary_dir})
endfunction()

rngtk_add_repository_app(apps/playground playground)
rngtk_add_repository_app(apps/tests tests)
rngtk_add_repository_app(apps/tests/adwaita tests-adwaita)
rngtk_add_repository_app(apps/benchmarks benchmarks)
rngtk_add_repository_app(apps/benchmarks/adwaita benchmarks-adwaita)
