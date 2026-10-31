# The host, already built (PrebuiltOutput.cmake), so that an app compiles only
# its own code: rngtk::host, and what apps' builds and their native packages use
# of the host's build. Expects RNGTK_PREBUILT_DIR to be set.

include_guard(GLOBAL)

set(RNGTK_HOST_DIR "${CMAKE_CURRENT_LIST_DIR}/..")
cmake_path(NORMAL_PATH RNGTK_HOST_DIR)
if(NOT CMAKE_CXX_COMPILER_ID MATCHES "Clang")
  message(FATAL_ERROR
    "The host's headers need Clang, found ${CMAKE_CXX_COMPILER_ID}. "
    "Configure a new build directory with CC=clang CXX=clang++.")
endif()

# As it was built, as a build's C++ differs between development and release.
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Debug CACHE STRING "Build type" FORCE)
endif()
if(CMAKE_BUILD_TYPE STREQUAL "Debug")
  set(variant_dir "${RNGTK_PREBUILT_DIR}/debug")
else()
  set(variant_dir "${RNGTK_PREBUILT_DIR}/release")
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

execute_process(
  COMMAND node --print "require.resolve('react-native/package.json')"
  WORKING_DIRECTORY "${RNGTK_HOST_DIR}"
  OUTPUT_VARIABLE react_native_package_json
  OUTPUT_STRIP_TRAILING_WHITESPACE
  COMMAND_ERROR_IS_FATAL ANY)
cmake_path(GET react_native_package_json PARENT_PATH REACT_NATIVE_DIR)
file(READ "${react_native_package_json}" react_native_package)
string(JSON react_native_version GET "${react_native_package}" version)
file(STRINGS "${RNGTK_PREBUILT_DIR}/react-native-version.txt" prebuilt_version)
if(NOT react_native_version STREQUAL prebuilt_version)
  message(FATAL_ERROR
    "The prebuilt host is for React Native ${prebuilt_version}, but the app "
    "has ${react_native_version}. Install the same version, or configure with "
    "-DRNGTK_BUILD_HOST=ON to compile the host.")
endif()

find_package(PkgConfig REQUIRED)
pkg_check_modules(GTK4 REQUIRED IMPORTED_TARGET GLOBAL gtk4>=4.24)
# As the host's own code: see its CMakeLists.txt.
set(RNGTK_LIBRARY_VERSION_DEFINITIONS
  GLIB_VERSION_MIN_REQUIRED=GLIB_VERSION_2_90
  GLIB_VERSION_MAX_ALLOWED=GLIB_VERSION_2_90
  GDK_VERSION_MIN_REQUIRED=GDK_VERSION_4_24
  GDK_VERSION_MAX_ALLOWED=GDK_VERSION_4_24
  SOUP_VERSION_MIN_REQUIRED=SOUP_VERSION_3_0
  SOUP_VERSION_MAX_ALLOWED=SOUP_VERSION_3_0)

foreach(library rngtk jsi hermesvm)
  add_library(rngtk_prebuilt_${library} SHARED IMPORTED GLOBAL)
  set_target_properties(rngtk_prebuilt_${library} PROPERTIES
    IMPORTED_LOCATION "${variant_dir}/lib/lib${library}.so")
endforeach()

add_library(rngtk_host INTERFACE)
add_library(rngtk::host ALIAS rngtk_host)
file(STRINGS "${variant_dir}/usage.txt" usage_lines)
foreach(line IN LISTS usage_lines)
  string(FIND "${line}" " " space)
  string(SUBSTRING "${line}" 0 ${space} key)
  math(EXPR value_start "${space} + 1")
  string(SUBSTRING "${line}" ${value_start} -1 value)
  if(key STREQUAL "include")
    string(CONFIGURE "${value}" value)
    target_include_directories(rngtk_host SYSTEM INTERFACE "${value}")
  elseif(key STREQUAL "definition")
    target_compile_definitions(rngtk_host INTERFACE "${value}")
  elseif(key STREQUAL "option")
    target_compile_options(rngtk_host INTERFACE "${value}")
  endif()
endforeach()
target_compile_features(rngtk_host INTERFACE cxx_std_20)
# As the host's build does, for React Native's headers: see its CMakeLists.txt.
target_compile_options(rngtk_host INTERFACE "SHELL:-include cstdint")
target_link_libraries(rngtk_host
  INTERFACE
    PkgConfig::GTK4
    rngtk_prebuilt_rngtk
    rngtk_prebuilt_jsi
    rngtk_prebuilt_hermesvm)

# What the host's build has, which apps' builds and rngtk_add_codegen_library
# link by name.
foreach(name jsi react_nativemodule_core rrc_view)
  add_library(${name} INTERFACE)
  target_link_libraries(${name} INTERFACE rngtk_host)
endforeach()
add_executable(hermes-engine::hermesc IMPORTED GLOBAL)
set_target_properties(hermes-engine::hermesc PROPERTIES
  IMPORTED_LOCATION "${variant_dir}/bin/hermesc")

include("${CMAKE_CURRENT_LIST_DIR}/Packages.cmake")

# The shared libraries apps run with, which they install with their
# executables.
include(GNUInstallDirs)
install(
  FILES
    "${variant_dir}/lib/librngtk.so"
    "${variant_dir}/lib/libjsi.so"
    "${variant_dir}/lib/libhermesvm.so"
  DESTINATION "${CMAKE_INSTALL_LIBDIR}")
