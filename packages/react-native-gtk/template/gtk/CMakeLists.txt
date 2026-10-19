# The app's native project for GTK, as android/ and ios/ are for Android and
# iOS: an executable that runs the app with the React Native GTK host and the
# app's native packages. Build it with Clang:
#
#   cmake -S gtk -B build/gtk -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
#   cmake --build build/gtk

cmake_minimum_required(VERSION 3.25)
project(HelloWorld LANGUAGES C CXX)

# `react-native autolink-gtk` finds the host and the app's native packages
# among its dependencies, and runs again when they change.
set(app_dir "${CMAKE_CURRENT_SOURCE_DIR}/..")
set(autolinking_dir "${CMAKE_CURRENT_BINARY_DIR}/autolinking")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${app_dir}/package.json")
execute_process(
  COMMAND npx --no-install react-native autolink-gtk --output "${autolinking_dir}"
  WORKING_DIRECTORY "${app_dir}"
  COMMAND_ERROR_IS_FATAL ANY)
include("${autolinking_dir}/autolinking.cmake")

add_executable(HelloWorld main.cpp ${RNGTK_LINKED_SOURCES})
target_include_directories(HelloWorld PRIVATE "${RNGTK_LINKED_INCLUDE_DIR}")
target_link_libraries(HelloWorld PRIVATE rngtk::host ${RNGTK_LINKED_LIBRARIES})
