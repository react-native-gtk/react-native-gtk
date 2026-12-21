# Adds React Native's C++ core, ReactCommon, using its own CMake files. The
# module list follows Fantom's tester
# (private/react-native-fantom/tester/CMakeLists.txt), minus its test-only
# modules (fantomtestspecificmethods, and cputime for benchmarks).
#
# Defines RNGTK_REACT_NATIVE_LIBRARIES: everything an executable has to link.
# Most of these are object libraries, whose objects only reach the targets
# that link them directly, so the list cannot be wrapped in one target.
#
# Expects REACT_COMMON_DIR, RNGTK_PLATFORM_DIR and
# RNGTK_LIBRARY_VERSION_DEFINITIONS to be set, and Dependencies.cmake to be
# included first.

include_guard(GLOBAL)

# Marks everything below as React Native's own build, which allows private
# includes.
add_compile_definitions(RN_BUILDING)

# Android-only glue that some ReactCommon modules link.
add_library(glog_init INTERFACE)

set(react_common_modules
  callinvoker
  cxxreact
  devtoolsruntimesettings
  hermes/executor
  hermes/inspector-modern
  jserrorhandler
  jsi
  jsiexecutor
  jsinspector-modern
  jsinspector-modern/cdp
  jsinspector-modern/network
  jsinspector-modern/tracing
  jsitooling
  logger
  oscompat
  react/bridging
  react/cxxstableapi
  react/debug
  react/featureflags
  react/nativemodule/core
  react/nativemodule/defaults
  react/nativemodule/devtoolsruntimesettings
  react/nativemodule/dom
  react/nativemodule/featureflags
  react/nativemodule/idlecallbacks
  react/nativemodule/intersectionobserver
  react/nativemodule/microtasks
  react/nativemodule/mutationobserver
  react/nativemodule/resizeobserver
  react/nativemodule/viewtransition
  react/nativemodule/webperformance
  react/networking
  react/performance/cdpmetrics
  react/performance/timeline
  react/renderer/animated
  react/renderer/animationbackend
  react/renderer/animations
  react/renderer/attributedstring
  react/renderer/bridging
  react/renderer/componentregistry
  react/renderer/componentregistry/native
  react/renderer/components/image
  react/renderer/components/legacyviewmanagerinterop
  react/renderer/components/modal
  react/renderer/components/root
  react/renderer/components/scrollview
  react/renderer/components/text
  react/renderer/components/unimplementedview
  react/renderer/consistency
  react/renderer/core
  react/renderer/css
  react/renderer/debug
  react/renderer/dom
  react/renderer/leakchecker
  react/renderer/mapbuffer
  react/renderer/mounting
  react/renderer/observers/events
  react/renderer/observers/intersection
  react/renderer/observers/mutation
  react/renderer/observers/resize
  react/renderer/runtimescheduler
  react/renderer/scheduler
  react/renderer/telemetry
  react/renderer/uimanager
  react/renderer/viewtransition
  react/renderer/uimanager/consistency
  react/runtime
  react/runtime/hermes
  react/timing
  react/utils
  reactperflogger
  runtimeexecutor
  yoga)

foreach(module IN LISTS react_common_modules)
  add_subdirectory("${REACT_COMMON_DIR}/${module}" "ReactCommon/${module}")
endforeach()

# Libraries that depend on Yoga through its JNI name.
add_library(yoga ALIAS yogacore)

include("${REACT_COMMON_DIR}/cmake-utils/react-native-flags.cmake")

# Colors: ReactCommon's shared sources with the GTK platform's
# HostPlatformColor.h and PlatformColorParser, in place of those in
# ReactCommon's platform/cxx, which has no platform colors. Its Float.h still
# applies.
set(graphics_dir "${REACT_COMMON_DIR}/react/renderer/graphics")
file(GLOB react_renderer_graphics_SRC CONFIGURE_DEPENDS
  "${graphics_dir}/*.cpp"
  "${RNGTK_PLATFORM_DIR}/react/renderer/graphics/*.cpp")
add_library(react_renderer_graphics OBJECT ${react_renderer_graphics_SRC})
target_include_directories(react_renderer_graphics
  PUBLIC
    "${REACT_COMMON_DIR}"
    "${RNGTK_PLATFORM_DIR}"
    "${graphics_dir}/platform/cxx"
  INTERFACE
    "${graphics_dir}")
target_link_libraries(react_renderer_graphics
  PUBLIC
    folly_runtime
    react_cxxstableapi
    react_renderer_debug
    react_utils
  PRIVATE
    glog
    react_debug
    react_featureflags
    react_renderer_css)
target_compile_reactnative_options(react_renderer_graphics PRIVATE)
target_compile_options(react_renderer_graphics PRIVATE -Wpedantic)

# Text layout: ReactCommon's shared sources with the GTK platform's Pango
# implementation (RNGTK_PLATFORM_DIR), in place of the placeholder in
# ReactCommon's platform/cxx, which measures every text as empty.
pkg_check_modules(PANGO REQUIRED IMPORTED_TARGET pangocairo harfbuzz)
set(textlayoutmanager_dir "${REACT_COMMON_DIR}/react/renderer/textlayoutmanager")
file(GLOB textlayoutmanager_SRC CONFIGURE_DEPENDS
  "${textlayoutmanager_dir}/*.cpp"
  "${RNGTK_PLATFORM_DIR}/react/renderer/textlayoutmanager/*.cpp")
add_library(react_renderer_textlayoutmanager OBJECT ${textlayoutmanager_SRC})
target_include_directories(react_renderer_textlayoutmanager
  PUBLIC
    "${textlayoutmanager_dir}"
    "${REACT_COMMON_DIR}"
    "${RNGTK_PLATFORM_DIR}")
target_link_libraries(react_renderer_textlayoutmanager
  glog
  folly_runtime
  react_cxxstableapi
  react_debug
  react_renderer_attributedstring
  react_renderer_componentregistry
  react_renderer_core
  react_renderer_debug
  react_renderer_graphics
  react_renderer_mapbuffer
  react_renderer_mounting
  react_renderer_telemetry
  react_utils
  yoga
  PkgConfig::PANGO)
target_compile_reactnative_options(react_renderer_textlayoutmanager PRIVATE)
target_compile_options(react_renderer_textlayoutmanager PRIVATE -Wpedantic)
target_compile_definitions(react_renderer_textlayoutmanager
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})

# Views: ReactCommon's shared sources with the GTK platform's props, which
# add `focusable`, in place of ReactCommon's platform/cxx.
set(view_dir "${REACT_COMMON_DIR}/react/renderer/components/view")
file(GLOB rrc_view_SRC CONFIGURE_DEPENDS
  "${view_dir}/*.cpp"
  "${RNGTK_PLATFORM_DIR}/react/renderer/components/view/*.cpp")
add_library(rrc_view OBJECT ${rrc_view_SRC})
target_include_directories(rrc_view
  PUBLIC
    "${REACT_COMMON_DIR}"
    "${RNGTK_PLATFORM_DIR}"
    "${view_dir}")
target_link_libraries(rrc_view
  folly_runtime
  glog
  glog_init
  jsi
  logger
  react_cxxstableapi
  react_debug
  react_renderer_core
  react_renderer_css
  react_renderer_debug
  react_renderer_graphics
  yoga)
target_compile_reactnative_options(rrc_view PRIVATE)
target_compile_options(rrc_view PRIVATE -Wpedantic)

# Image loading: ReactCommon's shared sources with the GTK platform's image
# manager, which loads with the host's GtkImageLoader, in place of the
# placeholder in ReactCommon's platform/cxx, which loads nothing. The
# placeholder's ImageRequestParams.h still applies.
set(imagemanager_dir "${REACT_COMMON_DIR}/react/renderer/imagemanager")
file(GLOB react_renderer_imagemanager_SRC CONFIGURE_DEPENDS
  "${imagemanager_dir}/*.cpp"
  "${RNGTK_PLATFORM_DIR}/react/renderer/imagemanager/*.cpp")
add_library(react_renderer_imagemanager OBJECT ${react_renderer_imagemanager_SRC})
target_include_directories(react_renderer_imagemanager
  PUBLIC
    "${REACT_COMMON_DIR}"
    "${RNGTK_PLATFORM_DIR}"
    "${imagemanager_dir}"
    "${imagemanager_dir}/platform/cxx")
target_link_libraries(react_renderer_imagemanager
  folly_runtime
  react_cxxstableapi
  react_debug
  react_renderer_core
  react_renderer_debug
  react_renderer_graphics
  react_renderer_mounting
  react_utils
  yoga
  PkgConfig::GTK4)
target_compile_reactnative_options(react_renderer_imagemanager PRIVATE)
target_compile_options(react_renderer_imagemanager PRIVATE -Wpedantic)
target_compile_definitions(react_renderer_imagemanager
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})

# TextInput: ReactCommon's shared sources with its iOS flavor, which is plain
# C++ and the one JavaScript uses on gtk (TextInput.gtk.js), with the GTK
# platform's props in place of iOS's. ReactCommon's CMake file only builds the
# Android flavor.
set(textinput_dir "${REACT_COMMON_DIR}/react/renderer/components/textinput")
file(GLOB rrc_textinput_SRC CONFIGURE_DEPENDS
  "${textinput_dir}/*.cpp"
  "${textinput_dir}/platform/ios/react/renderer/components/iostextinput/*.cpp"
  "${RNGTK_PLATFORM_DIR}/react/renderer/components/iostextinput/*.cpp")
list(FILTER rrc_textinput_SRC EXCLUDE REGEX
  "/platform/ios/.*/TextInputProps\\.cpp$")
add_library(rrc_textinput OBJECT ${rrc_textinput_SRC})
# The platform's directory first, so that its TextInputProps.h is the one
# every target includes.
target_include_directories(rrc_textinput
  PUBLIC
    "${RNGTK_PLATFORM_DIR}"
    "${textinput_dir}"
    "${textinput_dir}/platform/ios")
target_link_libraries(rrc_textinput
  glog
  folly_runtime
  jsi
  react_cxxstableapi
  react_debug
  react_renderer_attributedstring
  react_renderer_componentregistry
  react_renderer_core
  react_renderer_debug
  react_renderer_graphics
  react_renderer_imagemanager
  react_renderer_mapbuffer
  react_renderer_mounting
  react_renderer_textlayoutmanager
  react_renderer_uimanager
  react_utils
  rrc_image
  rrc_text
  rrc_view
  yoga)
target_compile_reactnative_options(rrc_textinput PRIVATE)
target_compile_options(rrc_textinput PRIVATE -Wpedantic)

set(RNGTK_REACT_NATIVE_LIBRARIES
  # third-party
  boost
  double-conversion
  fmt
  folly_runtime
  glog

  # Hermes
  hermes-engine::hermesvm

  # codegen
  react_codegen_rncore

  # ReactCommon
  bridgeless
  bridgelesshermes
  devtoolsruntimesettings
  hermes_executor_common
  hermes_inspector_modern
  jserrorhandler
  jsi
  jsinspector
  jsinspector_cdp
  jsinspector_network
  jsinspector_tracing
  jsireact
  jsitooling
  logger
  oscompat
  react_bridging
  react_cxxreact
  react_debug
  react_featureflags
  react_nativemodule_core
  react_nativemodule_defaults
  react_nativemodule_devtoolsruntimesettings
  react_nativemodule_dom
  react_nativemodule_featureflags
  react_nativemodule_idlecallbacks
  react_nativemodule_intersectionobserver
  react_nativemodule_microtasks
  react_nativemodule_mutationobserver
  react_nativemodule_resizeobserver
  react_nativemodule_viewtransition
  react_nativemodule_webperformance
  react_networking
  react_performance_cdpmetrics
  react_performance_timeline
  react_renderer_animated
  react_renderer_animationbackend
  react_renderer_animations
  react_renderer_attributedstring
  react_renderer_componentregistry
  react_renderer_consistency
  react_renderer_core
  react_renderer_css
  react_renderer_debug
  react_renderer_dom
  react_renderer_graphics
  react_renderer_imagemanager
  react_renderer_leakchecker
  react_renderer_mapbuffer
  react_renderer_mounting
  react_renderer_observers_events
  react_renderer_observers_intersection
  react_renderer_observers_mutation
  react_renderer_observers_resize
  react_renderer_runtimescheduler
  react_renderer_scheduler
  react_renderer_telemetry
  react_renderer_textlayoutmanager
  react_renderer_uimanager
  react_renderer_uimanager_consistency
  react_utils
  reactperflogger
  rrc_image
  rrc_legacyviewmanagerinterop
  rrc_modal
  rrc_native
  rrc_root
  rrc_scrollview
  rrc_text
  rrc_textinput
  rrc_unimplementedview
  rrc_view
  runtimeexecutor
  yogacore)
