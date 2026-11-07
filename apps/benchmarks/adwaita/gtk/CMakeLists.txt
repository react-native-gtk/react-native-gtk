# The app's native project for GTK, as android/ and ios/ are for Android and
# iOS. `npm run gtk` builds it in Flatpak's SDK. With CMake and the system's
# libraries, build it with Clang:
#
#   cmake -S gtk -B build/gtk -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
#   cmake --build build/gtk

cmake_minimum_required(VERSION 3.25)
project(adwaita-benchmarks LANGUAGES C CXX)

# `react-native autolink-gtk` finds the host and the app's native packages among
# its dependencies, and writes what adds them, and rngtk_add_app.
execute_process(
  COMMAND npx --no-install react-native autolink-gtk --output "${CMAKE_CURRENT_BINARY_DIR}/autolinking"
  WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}/.."
  COMMAND_ERROR_IS_FATAL ANY)
include("${CMAKE_CURRENT_BINARY_DIR}/autolinking/autolinking.cmake")

# What the benchmarks' apps share is in the app around this one.
rngtk_add_app(adwaita-benchmarks main.cpp ../../gtk/Benchmark.cpp)
target_include_directories(adwaita-benchmarks PRIVATE ../../gtk)
