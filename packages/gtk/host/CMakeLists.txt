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
# libstdc++ 16 no longer does: in 0.89, jsinspector-modern's HttpUtils.h and
# redbox's AnsiParser.h.
add_compile_options("SHELL:$<$<COMPILE_LANGUAGE:CXX>:-include cstdint>")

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
# libadwaita, whose application, windows, dialogs and stylesheet every app has.
pkg_check_modules(ADWAITA REQUIRED IMPORTED_TARGET libadwaita-1>=1.10)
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
  ADW_VERSION_MIN_REQUIRED=ADW_VERSION_1_10
  ADW_VERSION_MAX_ALLOWED=ADW_VERSION_1_10
  SOUP_VERSION_MIN_REQUIRED=SOUP_VERSION_3_0
  SOUP_VERSION_MAX_ALLOWED=SOUP_VERSION_3_0)

# The private Wayland protocol that development builds speak with the automation tool's
# compositor (devsupport/DrivenClient.cpp), on GDK's connection.
pkg_check_modules(WAYLAND_CLIENT REQUIRED IMPORTED_TARGET wayland-client)
pkg_get_variable(WAYLAND_SCANNER wayland-scanner wayland_scanner)
if(NOT WAYLAND_SCANNER)
  message(FATAL_ERROR "wayland-scanner is required: install Wayland's development files")
endif()
set(RNGTK_PROTOCOLS_BINARY_DIR "${CMAKE_CURRENT_BINARY_DIR}/protocols")
set(driven_protocol "${CMAKE_CURRENT_SOURCE_DIR}/protocols/rngtk-driven-v1.xml")
add_custom_command(
  OUTPUT
    "${RNGTK_PROTOCOLS_BINARY_DIR}/rngtk-driven-v1-client-protocol.h"
    "${RNGTK_PROTOCOLS_BINARY_DIR}/rngtk-driven-v1-protocol.c"
  COMMAND "${CMAKE_COMMAND}" -E make_directory "${RNGTK_PROTOCOLS_BINARY_DIR}"
  COMMAND "${WAYLAND_SCANNER}" client-header "${driven_protocol}"
    "${RNGTK_PROTOCOLS_BINARY_DIR}/rngtk-driven-v1-client-protocol.h"
  COMMAND "${WAYLAND_SCANNER}" private-code "${driven_protocol}"
    "${RNGTK_PROTOCOLS_BINARY_DIR}/rngtk-driven-v1-protocol.c"
  DEPENDS "${driven_protocol}"
  VERBATIM)
# The protocol's interface, which wayland-scanner writes in C, apart from the
# host and React Native's C++ flags.
add_library(rngtk_driven_protocol OBJECT
  "${RNGTK_PROTOCOLS_BINARY_DIR}/rngtk-driven-v1-protocol.c")
target_link_libraries(rngtk_driven_protocol PRIVATE PkgConfig::WAYLAND_CLIENT)

list(APPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake")
include(Dependencies)
include(ReactNative)
include(Packages)

# The specs of the gtk package's own components and modules, RNGtkSpec,
# generated as an app's packages' are (cli/codegen.js), from its components'
# directories (components/*) and its overrides of React Native's JavaScript
# (overrides/), as React Native's own are FBReactNativeSpec. Regenerated as
# they change; only the files that change are rewritten.
get_filename_component(gtk_package_dir "${CMAKE_CURRENT_SOURCE_DIR}/.." ABSOLUTE)
file(GLOB gtk_specs CONFIGURE_DEPENDS
  "${gtk_package_dir}/components/*/*NativeComponent.ts"
  "${gtk_package_dir}/components/*/Native*.ts")
file(GLOB_RECURSE gtk_variant_specs CONFIGURE_DEPENDS
  "${gtk_package_dir}/overrides/Native*.js")
list(APPEND gtk_specs ${gtk_variant_specs})
set(gtk_spec_dir "${CMAKE_CURRENT_BINARY_DIR}/codegen/RNGtkSpec")
set(gtk_spec_output_dir "${gtk_spec_dir}/jni/react/renderer/components/RNGtkSpec")
set(gtk_spec_sources
  "${gtk_spec_output_dir}/ComponentDescriptors.cpp"
  "${gtk_spec_output_dir}/EventEmitters.cpp"
  "${gtk_spec_output_dir}/Props.cpp"
  "${gtk_spec_output_dir}/ShadowNodes.cpp"
  "${gtk_spec_output_dir}/States.cpp")
add_custom_command(
  OUTPUT
    ${gtk_spec_sources}
    "${gtk_spec_output_dir}/ComponentDescriptors.h"
    "${gtk_spec_output_dir}/EventEmitters.h"
    "${gtk_spec_output_dir}/Props.h"
    "${gtk_spec_output_dir}/ShadowNodes.h"
    "${gtk_spec_output_dir}/States.h"
    "${gtk_spec_output_dir}/RNGtkSpecJSI.h"
  COMMAND node "${gtk_package_dir}/cli/codegen.js"
    RNGtkSpec "${REACT_NATIVE_DIR}" "${gtk_spec_dir}" ${gtk_specs}
  DEPENDS ${gtk_specs} "${gtk_package_dir}/cli/codegen.js"
  COMMENT "Generating the gtk package's specs"
  VERBATIM)
add_library(react_codegen_RNGtkSpec OBJECT ${gtk_spec_sources})
target_include_directories(react_codegen_RNGtkSpec
  PUBLIC
    "${gtk_spec_dir}/jni"
    "${gtk_spec_dir}/jni/react/renderer/components")
target_link_libraries(react_codegen_RNGtkSpec ${RNGTK_CODEGEN_LIBRARIES})
target_compile_options(react_codegen_RNGtkSpec
  PRIVATE
    -DLOG_TAG=\"ReactNative\"
    -fexceptions
    -frtti
    -Wall)

# The host, as a library that apps and their native packages build on. Its
# public API is in include/rngtk; the rest is private.
add_library(rngtk_host STATIC
  src/CorePackage.cpp
  src/app/AppDirectories.cpp
  src/app/AppWindow.cpp
  src/app/Application.cpp
  src/app/BackgroundTask.cpp
  src/app/DesktopSettings.cpp
  src/app/FrameCallback.cpp
  src/app/GtkSettingsWatch.cpp
  src/app/Host.cpp
  src/app/HostContext.cpp
  src/app/MemoryWarnings.cpp
  src/app/OpenedUrls.cpp
  src/app/Options.cpp
  src/app/ScreenReaderStatus.cpp
  src/app/TitleBarRequest.cpp
  src/app/Windows.cpp
  src/blob/BlobModule.cpp
  src/blob/BlobStore.cpp
  src/blob/FileReaderModule.cpp
  src/components/ActivityIndicatorComponentView.cpp
  src/components/ButtonComponentView.cpp
  src/components/ContextMenuComponentView.cpp
  src/components/DropDownComponentView.cpp
  src/components/ImageComponentView.cpp
  src/components/ModalHostViewComponentView.cpp
  src/components/ParagraphComponentView.cpp
  src/components/ParagraphView.cpp
  src/components/ScrollViewComponentView.cpp
  src/components/ScrollViewShadowNode.cpp
  src/components/Theme.cpp
  src/components/ThemeColors.cpp
  src/components/ListBoxComponentView.cpp
  src/components/ListBoxRowComponentView.cpp
  src/components/Menu.cpp
  src/components/MenuButtonComponentView.cpp
  src/components/PopoverComponentView.cpp
  src/components/PopoverSlot.cpp
  src/components/ShortcutsComponentView.cpp
  src/components/SlotComponentView.cpp
  src/components/SvgComponentView.cpp
  src/components/SwitchComponentView.cpp
  src/components/SwitchShadowNode.cpp
  src/components/TitleBarComponentView.cpp
  src/components/TextInputComponentView.cpp
  src/components/UnimplementedViewComponentView.cpp
  src/components/textinput/MultilineTextInputEditor.cpp
  src/components/textinput/SingleLineTextInputEditor.cpp
  src/components/textinput/TextInputEditor.cpp
  src/images/ImageLoader.cpp
  src/images/ImageLoaderModule.cpp
  src/input/KeyEvents.cpp
  src/input/KeyboardFocus.cpp
  src/input/SurfacePointerHandler.cpp
  src/input/SurfaceTouchHandler.cpp
  src/modules/AccessibilityManagerModule.cpp
  src/modules/AlertDialog.cpp
  src/modules/AlertModule.cpp
  src/modules/AppStateModule.cpp
  src/modules/AppearanceModule.cpp
  src/modules/GtkIconsModule.cpp
  src/modules/GtkWindowModule.cpp
  src/modules/I18nManagerModule.cpp
  src/modules/I18nUtil.cpp
  src/modules/DeviceInfoModule.cpp
  src/modules/ExceptionsManagerModule.cpp
  src/modules/LinkingModule.cpp
  src/modules/PlatformConstantsModule.cpp
  src/mounting/ComponentView.cpp
  src/mounting/ComponentViewFactory.cpp
  src/mounting/ComponentViewRegistry.cpp
  src/mounting/GtkMountingManager.cpp
  src/mounting/GtkSchedulerDelegate.cpp
  src/mounting/HeldViews.cpp
  src/mounting/SizedByGtk.cpp
  src/mounting/SurfaceSettling.cpp
  src/mounting/ViewAccessibility.cpp
  src/mounting/ViewDrawing.cpp
  src/mounting/ViewHitTesting.cpp
  src/mounting/ViewPropsConversions.cpp
  src/mounting/ViewWidget.cpp
  src/mounting/WidgetStyle.cpp
  src/network/HttpCache.cpp
  src/network/HttpRequest.cpp
  src/network/LocalResources.cpp
  src/network/NetworkThread.cpp
  src/network/NetworkingModule.cpp
  src/network/TextDecoder.cpp
  src/network/WebSocketModule.cpp
  src/runtime/GtkEventBeat.cpp
  src/runtime/MainLoopObserver.cpp
  src/runtime/MainThread.cpp
  src/runtime/MessageThread.cpp
  src/runtime/ReactHost.cpp
  src/runtime/ReactSurface.cpp
  src/runtime/TextFontsCommitHook.cpp
  src/runtime/TimerRegistry.cpp
  src/runtime/TurboModuleManager.cpp)
add_library(rngtk::host ALIAS rngtk_host)
# What helps while developing, in development (Debug) builds only (RNGTK_DEV,
# as iOS's RCT_DEV), as Android and iOS keep their development tools to debug
# builds: Metro's connection, LogBox and the dev UI (devsupport/), and the
# development aids, so a release build runs its bundle only, and has no code
# that RNGTK_* variables would drive.
target_sources(rngtk_host
  PRIVATE
    $<$<CONFIG:Debug>:src/devsupport/DebugDevSupportManager.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DevMenu.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DevServerHelper.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DevServerWebSocket.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DevUI.cpp>
    $<$<CONFIG:Debug>:src/devsupport/FrameTimingsObserver.cpp>
    $<$<CONFIG:Debug>:src/devsupport/InspectorPackagerConnectionDelegate.cpp>
    $<$<CONFIG:Debug>:src/devsupport/LogBoxSurface.cpp>
    $<$<CONFIG:Debug>:src/devsupport/PackagerConnection.cpp>
    $<$<CONFIG:Debug>:src/devsupport/ReactHostInspectorTarget.cpp>
    $<$<CONFIG:Debug>:src/devsupport/DrivenClient.cpp>
    $<$<CONFIG:Debug>:src/devsupport/Frames.cpp>
    $<$<CONFIG:Debug>:${RNGTK_PROTOCOLS_BINARY_DIR}/rngtk-driven-v1-client-protocol.h>
    $<$<CONFIG:Debug>:$<TARGET_OBJECTS:rngtk_driven_protocol>>
    # What release builds have in its place, which does nothing.
    $<$<NOT:$<CONFIG:Debug>>:src/devsupport/ReleaseDevSupportManager.cpp>)
target_compile_definitions(rngtk_host PRIVATE $<$<CONFIG:Debug>:RNGTK_DEV>)
target_include_directories(rngtk_host PRIVATE "${RNGTK_PROTOCOLS_BINARY_DIR}")
target_link_libraries(rngtk_host PRIVATE $<$<CONFIG:Debug>:PkgConfig::WAYLAND_CLIENT>)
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
    # Image sources, which packages' generated props include.
    react_renderer_imagemanager
    # TextInput's shadow node, which a package's entries build on
    # (rngtk/Entry.h).
    rrc_textinput
    rrc_view
  PRIVATE
    PkgConfig::ADWAITA
    PkgConfig::SOUP
    PkgConfig::GLYCIN
    ${RNGTK_REACT_NATIVE_LIBRARIES}
    react_codegen_RNGtkSpec
    atomic)
# React Native's C++ API, in the public one, requires C++20.
target_compile_features(rngtk_host PUBLIC cxx_std_20)
target_compile_definitions(rngtk_host PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_host PRIVATE -Wall -Werror)

option(RNGTK_BUILD_PREBUILT "Also build what apps can use without compiling the host" OFF)
if(RNGTK_BUILD_PREBUILT)
  include(PrebuiltOutput)
endif()

# Installs the shared libraries apps run with in `destination`, which the app
# chooses: a directory of its own, as Android's and iOS's are in the app.
function(rngtk_install_host_libraries destination)
  install(IMPORTED_RUNTIME_ARTIFACTS hermes-engine::hermesvm
    LIBRARY DESTINATION "${destination}")
  install(TARGETS jsi LIBRARY DESTINATION "${destination}")
endfunction()

# Built as part of an app's build (host/app), the app's native packages build
# with the host's version caps too.
if(NOT PROJECT_IS_TOP_LEVEL)
  set(RNGTK_LIBRARY_VERSION_DEFINITIONS "${RNGTK_LIBRARY_VERSION_DEFINITIONS}"
    PARENT_SCOPE)
endif()
