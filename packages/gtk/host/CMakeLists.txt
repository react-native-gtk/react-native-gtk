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
# <cstdint>, relying on other standard headers to provide them, which
# libstdc++ 16 no longer does: in 0.88, ReactInstanceConfig.h (which the host
# includes too), jsinspector-modern's HttpUtils.h and redbox's AnsiParser.h.
add_compile_options("SHELL:-include cstdint")

# React Native's package, the one the app's JavaScript runs on, with the
# sources of its C++.
execute_process(
  COMMAND node --print "require.resolve('react-native/package.json')"
  WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}"
  OUTPUT_VARIABLE react_native_package_json
  OUTPUT_STRIP_TRAILING_WHITESPACE
  COMMAND_ERROR_IS_FATAL ANY)
cmake_path(GET react_native_package_json PARENT_PATH REACT_NATIVE_DIR)
set(REACT_COMMON_DIR "${REACT_NATIVE_DIR}/ReactCommon")
# Some ReactCommon CMake files include helpers from ReactAndroid.
set(REACT_ANDROID_DIR "${REACT_NATIVE_DIR}/ReactAndroid")
# The GTK platform's implementations of ReactCommon's platform-specific parts,
# laid out like ReactCommon's platform directories.
set(RNGTK_PLATFORM_DIR "${CMAKE_CURRENT_SOURCE_DIR}/platform")

find_package(PkgConfig REQUIRED)
pkg_check_modules(GTK4 REQUIRED IMPORTED_TARGET gtk4>=4.24)
pkg_check_modules(SOUP REQUIRED IMPORTED_TARGET libsoup-3.0)
# Sandboxed image decoding, as GNOME applications do it.
pkg_check_modules(GLYCIN REQUIRED IMPORTED_TARGET glycin-2 glycin-gtk4-2)
# The host's own code may only use these libraries' APIs up to the versions it
# requires, and none they deprecate. GTK 4.24 applies gtk-interface-color-scheme,
# for Appearance, from the start, and requires GLib 2.90.
set(RNGTK_LIBRARY_VERSION_DEFINITIONS
  GLIB_VERSION_MIN_REQUIRED=GLIB_VERSION_2_90
  GLIB_VERSION_MAX_ALLOWED=GLIB_VERSION_2_90
  GDK_VERSION_MIN_REQUIRED=GDK_VERSION_4_24
  GDK_VERSION_MAX_ALLOWED=GDK_VERSION_4_24
  SOUP_VERSION_MIN_REQUIRED=SOUP_VERSION_3_0
  SOUP_VERSION_MAX_ALLOWED=SOUP_VERSION_3_0)

list(APPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake")
include(Dependencies)
include(ReactNative)
include(Packages)

# The host, as a library that apps and their native packages build on. Its
# public API is in include/rngtk; the rest is private.
add_library(rngtk_host STATIC
  src/AppWindow.cpp
  src/Host.cpp
  src/GtkEventBeat.cpp
  src/MainLoopObserver.cpp
  src/MainThread.cpp
  src/MessageThread.cpp
  src/Options.cpp
  src/Packages.cpp
  src/ReactHost.cpp
  src/ReactSurface.cpp
  src/ScreenReaderStatus.cpp
  src/TimerRegistry.cpp
  src/WindowState.cpp
  src/components/ActivityIndicatorComponentView.cpp
  src/components/BuiltInComponents.cpp
  src/components/ImageComponentView.cpp
  src/components/ModalHostViewComponentView.cpp
  src/components/ParagraphComponentView.cpp
  src/components/ScrollViewComponentView.cpp
  src/components/SwitchComponentView.cpp
  src/components/SwitchShadowNode.cpp
  src/components/TextInputComponentView.cpp
  src/components/textinput/MultilineTextInputEditor.cpp
  src/components/textinput/SingleLineTextInputEditor.cpp
  src/components/textinput/TextInputEditor.cpp
  src/images/ImageLoader.cpp
  src/input/SurfacePointerHandler.cpp
  src/input/SurfaceTouchHandler.cpp
  src/modules/AccessibilityManagerModule.cpp
  src/modules/AlertModule.cpp
  src/modules/AnimatedModuleProvider.cpp
  src/modules/AppStateModule.cpp
  src/modules/AppearanceModule.cpp
  src/modules/BlobModule.cpp
  src/modules/DeviceInfoModule.cpp
  src/modules/ExceptionsManagerModule.cpp
  src/modules/FileReaderModule.cpp
  src/modules/ImageLoaderModule.cpp
  src/modules/LinkingModule.cpp
  src/modules/ModuleProviders.cpp
  src/modules/NetworkingModule.cpp
  src/modules/PlatformConstantsModule.cpp
  src/modules/WebSocketModule.cpp
  src/mounting/ComponentRegistry.cpp
  src/mounting/ComponentView.cpp
  src/mounting/GtkMountingManager.cpp
  src/mounting/GtkSchedulerDelegate.cpp
  src/mounting/SizedByGtk.cpp
  src/mounting/ViewAccessibility.cpp
  src/mounting/ViewDrawing.cpp
  src/mounting/ViewPropsConversions.cpp
  src/mounting/ViewWidget.cpp
  src/mounting/WidgetStyle.cpp
  src/network/BlobStore.cpp
  src/network/HttpRequest.cpp
  src/network/LocalResources.cpp
  src/network/NetworkThread.cpp
  src/network/TextDecoder.cpp)
add_library(rngtk::host ALIAS rngtk_host)
# What helps while developing, in development (Debug) builds only (RNGTK_DEV,
# as iOS's RCT_DEV), as Android and iOS keep their development tools to debug
# builds: Metro's connection, LogBox and the dev UI (devsupport/), and the
# development aids, so a release build runs its bundle only, and has no code
# that RNGTK_* variables would drive.
target_sources(rngtk_host
  PRIVATE
    $<$<CONFIG:Debug>:src/AccessibilityTree.cpp>
    $<$<CONFIG:Debug>:src/DevelopmentAids.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DevServerHelper.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DevServerWebSocket.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DevUI.cpp>
    $<$<CONFIG:Debug>:src/devsupport/InspectorPackagerConnectionDelegate.cpp>
    $<$<CONFIG:Debug>:src/devsupport/LogBoxSurface.cpp>
    $<$<CONFIG:Debug>:src/devsupport/PackagerConnection.cpp>
    $<$<CONFIG:Debug>:src/devsupport/ReactHostInspectorTarget.cpp>)
target_compile_definitions(rngtk_host PRIVATE $<$<CONFIG:Debug>:RNGTK_DEV>)
target_include_directories(rngtk_host
  PUBLIC include
  # Sources include each other by their path from src.
  PRIVATE src)
target_link_libraries(rngtk_host
  PUBLIC
    PkgConfig::GTK4
    # TurboModule, which packages' native modules implement.
    react_nativemodule_core
    # What component views and component descriptors build on. As object
    # libraries, they give packages their usage requirements only: their
    # objects are linked here, once.
    folly_runtime
    react_renderer_componentregistry
    react_renderer_core
    react_renderer_graphics
    react_renderer_mounting
    rrc_view
  PRIVATE
    PkgConfig::SOUP
    PkgConfig::GLYCIN
    ${RNGTK_REACT_NATIVE_LIBRARIES}
    atomic)
# React Native's C++ API, in the public one, requires C++20.
target_compile_features(rngtk_host PUBLIC cxx_std_20)
target_compile_definitions(rngtk_host PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_host PRIVATE -Wall -Werror)

# The shared libraries apps run with, which they install with their
# executables.
include(GNUInstallDirs)
install(IMPORTED_RUNTIME_ARTIFACTS hermes-engine::hermesvm
  LIBRARY DESTINATION "${CMAKE_INSTALL_LIBDIR}")
install(TARGETS jsi LIBRARY DESTINATION "${CMAKE_INSTALL_LIBDIR}")

# This repository's own executables, which the playground and the tests run,
# unless the host is built for an app, as part of its gtk/ project. Its
# native packages then build with the host's version caps too.
if(NOT PROJECT_IS_TOP_LEVEL)
  set(RNGTK_LIBRARY_VERSION_DEFINITIONS "${RNGTK_LIBRARY_VERSION_DEFINITIONS}"
    PARENT_SCOPE)
  return()
endif()

# Runs apps with no native packages: the playground and most tests.
add_executable(rngtk-host src/main.cpp)
target_link_libraries(rngtk-host PRIVATE rngtk::host)
target_compile_definitions(rngtk-host PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk-host PRIVATE -Wall -Werror)

set(repository_dir "${CMAKE_CURRENT_SOURCE_DIR}/../../..")
# Runs apps with the Adwaita package, with its codegen library, generated as
# autolink-gtk generates an app's.
set(adwaita_dir "${repository_dir}/packages/adwaita")
set(adwaita_codegen_dir "${CMAKE_CURRENT_BINARY_DIR}/adwaita-codegen")
file(GLOB adwaita_specs CONFIGURE_DEPENDS "${adwaita_dir}/src/*NativeComponent.ts")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS
  "${adwaita_dir}/package.json" ${adwaita_specs})
execute_process(
  COMMAND node "${CMAKE_CURRENT_SOURCE_DIR}/../cli/codegen.js"
    "${adwaita_dir}" "${adwaita_codegen_dir}"
  COMMAND_ERROR_IS_FATAL ANY)
rngtk_add_codegen_library(RNGtkAdwaitaSpec "${adwaita_codegen_dir}/jni")
add_subdirectory("${adwaita_dir}/gtk" adwaita)
add_executable(rngtk-adwaita-host
  "${repository_dir}/packages/adwaita/gtk/HostMain.cpp")
target_link_libraries(rngtk-adwaita-host PRIVATE rngtk::adwaita)
target_compile_options(rngtk-adwaita-host PRIVATE -Wall -Werror)
# The apps' native projects: the playground's, and the tests app's, which
# links the tests' native package.
add_subdirectory("${repository_dir}/apps/playground/gtk" playground)
add_subdirectory("${repository_dir}/apps/tests/gtk" tests-app)
