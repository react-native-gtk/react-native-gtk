cmake_minimum_required(VERSION 3.25)

project(react_native_gtk_host LANGUAGES C CXX)

# React Native builds its C++ with -Werror and is only tested with Clang;
# GCC rejects parts of it (for example `#pragma mark`).
if(NOT CMAKE_CXX_COMPILER_ID MATCHES "Clang")
  message(FATAL_ERROR
    "The host must be built with Clang, found ${CMAKE_CXX_COMPILER_ID}. "
    "Configure a new build directory with CC=clang CXX=clang++.")
endif()

if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Debug CACHE STRING "Build type" FORCE)
endif()

# React Native's C++ core requires C++20.
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

# Some React Native headers use fixed-width integer types without including
# <cstdint>, relying on other standard headers to provide them. libstdc++ 16
# no longer does.
add_compile_options("SHELL:-include cstdint")

set(REACT_NATIVE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../../vendor/react-native"
  CACHE PATH "Upstream React Native checkout")
cmake_path(ABSOLUTE_PATH REACT_NATIVE_DIR NORMALIZE)
set(REACT_COMMON_DIR "${REACT_NATIVE_DIR}/packages/react-native/ReactCommon")
set(REACT_CXX_PLATFORM_DIR "${REACT_NATIVE_DIR}/packages/react-native/ReactCxxPlatform")
# Some ReactCommon CMake files include helpers from ReactAndroid.
set(REACT_ANDROID_DIR "${REACT_NATIVE_DIR}/packages/react-native/ReactAndroid")
# The GTK platform's implementations of ReactCommon's platform-specific parts,
# laid out like ReactCommon's platform directories.
set(RNGTK_PLATFORM_DIR "${CMAKE_CURRENT_SOURCE_DIR}/platform")
if(NOT EXISTS "${REACT_COMMON_DIR}")
  message(FATAL_ERROR
    "React Native was not found in ${REACT_NATIVE_DIR}. "
    "Run `git submodule update --init --depth 1`.")
endif()

find_package(PkgConfig REQUIRED)
pkg_check_modules(GTK4 REQUIRED IMPORTED_TARGET gtk4>=4.14)
pkg_check_modules(SOUP REQUIRED IMPORTED_TARGET libsoup-3.0)
find_package(OpenSSL REQUIRED)

list(APPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake")
include(Dependencies)
include(ReactNative)

add_executable(rngtk-host
  src/ComponentRegistry.cpp
  src/GtkMountingManager.cpp
  src/HttpClient.cpp
  src/MainThread.cpp
  src/NetworkThread.cpp
  src/PlatformConstantsModule.cpp
  src/SurfacePointerHandler.cpp
  src/SurfaceTouchHandler.cpp
  src/TextInputController.cpp
  src/ViewWidget.cpp
  src/WebSocketClient.cpp
  src/main.cpp)
target_link_libraries(rngtk-host
  PRIVATE
    PkgConfig::GTK4
    PkgConfig::SOUP
    ${RNGTK_REACT_NATIVE_LIBRARIES}
    atomic)
target_compile_options(rngtk-host PRIVATE -Wall -Werror)
