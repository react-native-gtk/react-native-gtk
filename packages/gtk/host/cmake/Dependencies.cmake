# Prepares what React Native's C++ core needs before it can build: its
# third-party libraries, Hermes, and the C++ generated from its JavaScript
# specs (codegen).
#
# Upstream does this with Gradle tasks from ReactAndroid and Fantom
# (prepareBoost, prepareGlog, buildHermesLib, generateCodegenArtifacts, ...).
# This module does the same at configure time, so the host builds with CMake
# alone. Versions are the ones React Native pins in gradle/libs.versions.toml.
#
# Expects REACT_NATIVE_DIR, REACT_COMMON_DIR and REACT_ANDROID_DIR to be set.

include_guard(GLOBAL)
include(ExternalProject)

set(RNGTK_DOWNLOADS_DIR "${CMAKE_BINARY_DIR}/downloads" CACHE PATH
  "Where downloaded source archives are kept")
set(RNGTK_THIRD_PARTY_DIR "${CMAKE_BINARY_DIR}/third-party")

# Hermes must match the version React Native was released with.
set(RNGTK_HERMES_VERSION "hermes-v260318099.0.2")

# Downloads an archive and extracts its single top-level directory to
# `destination`. Skips both steps when `destination` already holds that
# archive's contents.
function(rngtk_fetch_archive name url sha256 destination)
  cmake_parse_arguments(PARSE_ARGV 4 arg "" "" "PATTERNS")
  set(stamp "${destination}/.rngtk-${sha256}")
  if(EXISTS "${stamp}")
    return()
  endif()

  set(archive "${RNGTK_DOWNLOADS_DIR}/${name}.tar.gz")
  if(EXISTS "${archive}")
    file(SHA256 "${archive}" actual_sha256)
    if(NOT actual_sha256 STREQUAL sha256)
      file(REMOVE "${archive}")
    endif()
  endif()
  if(NOT EXISTS "${archive}")
    message(STATUS "Downloading ${url}")
    file(DOWNLOAD "${url}" "${archive}.part"
      EXPECTED_HASH SHA256=${sha256}
      STATUS status)
    list(GET status 0 code)
    if(NOT code EQUAL 0)
      list(GET status 1 error)
      message(FATAL_ERROR "Could not download ${url}: ${error}")
    endif()
    file(RENAME "${archive}.part" "${archive}")
  endif()

  message(STATUS "Extracting ${name}")
  set(staging "${destination}.staging")
  file(REMOVE_RECURSE "${staging}" "${destination}")
  if(arg_PATTERNS)
    file(ARCHIVE_EXTRACT INPUT "${archive}" DESTINATION "${staging}"
      PATTERNS ${arg_PATTERNS})
  else()
    file(ARCHIVE_EXTRACT INPUT "${archive}" DESTINATION "${staging}")
  endif()
  file(GLOB top_level "${staging}/*")
  list(LENGTH top_level top_level_count)
  if(NOT top_level_count EQUAL 1)
    message(FATAL_ERROR "Expected one top-level directory in ${archive}")
  endif()
  get_filename_component(parent "${destination}" DIRECTORY)
  file(MAKE_DIRECTORY "${parent}")
  file(RENAME "${top_level}" "${destination}")
  file(REMOVE_RECURSE "${staging}")
  file(TOUCH "${stamp}")
endfunction()

# Writes `content` to `path` unless the file already has it, so rewriting
# generated files does not trigger rebuilds.
function(rngtk_write_if_different path content)
  set(temporary "${path}.tmp")
  file(WRITE "${temporary}" "${content}")
  file(COPY_FILE "${temporary}" "${path}" ONLY_IF_DIFFERENT)
  file(REMOVE "${temporary}")
endfunction()

function(rngtk_copy_if_different source destination)
  file(COPY_FILE "${source}" "${destination}" ONLY_IF_DIFFERENT)
endfunction()

# Each library builds with ReactAndroid's CMake file, or with the host's own
# (cmake/third-party) where ReactAndroid's only builds with the Android NDK, or
# where it has none. The host's describe the versions pinned here, and change
# with them.
set(react_android_third_party "${REACT_ANDROID_DIR}/src/main/jni/third-party")
set(host_third_party "${CMAKE_CURRENT_LIST_DIR}/third-party")

# --- Boost (headers only) ---------------------------------------------------

rngtk_fetch_archive(boost
  https://archives.boost.io/release/1.83.0/source/boost_1_83_0.tar.gz
  c0685b68dd44cc46574cce86c4e17c0f611b15e195be9848dfd0769a0a207628
  "${RNGTK_THIRD_PARTY_DIR}/boost/boost_1_83_0"
  PATTERNS boost_1_83_0/boost)
rngtk_copy_if_different("${host_third_party}/boost/CMakeLists.txt"
  "${RNGTK_THIRD_PARTY_DIR}/boost/CMakeLists.txt")

# --- double-conversion ------------------------------------------------------

rngtk_fetch_archive(double-conversion
  https://github.com/google/double-conversion/archive/v1.1.6.tar.gz
  6b850acd8e88515764472c52973277744a945f9a769a93968efc42efef64d67a
  "${RNGTK_THIRD_PARTY_DIR}/double-conversion")
# Sources are included as <double-conversion/...>.
if(EXISTS "${RNGTK_THIRD_PARTY_DIR}/double-conversion/src")
  file(RENAME "${RNGTK_THIRD_PARTY_DIR}/double-conversion/src"
    "${RNGTK_THIRD_PARTY_DIR}/double-conversion/double-conversion")
endif()
rngtk_copy_if_different("${react_android_third_party}/double-conversion/CMakeLists.txt"
  "${RNGTK_THIRD_PARTY_DIR}/double-conversion/CMakeLists.txt")

# --- fast_float ---------------------------------------------------------------

rngtk_fetch_archive(fast_float
  https://github.com/fastfloat/fast_float/archive/v8.0.0.tar.gz
  f312f2dc34c61e665f4b132c0307d6f70ad9420185fa831911bc24408acf625d
  "${RNGTK_THIRD_PARTY_DIR}/fast_float")
rngtk_copy_if_different("${react_android_third_party}/fast_float/CMakeLists.txt"
  "${RNGTK_THIRD_PARTY_DIR}/fast_float/CMakeLists.txt")

# --- fmt ----------------------------------------------------------------------

rngtk_fetch_archive(fmt
  https://github.com/fmtlib/fmt/archive/12.1.0.tar.gz
  ea7de4299689e12b6dddd392f9896f08fb0777ac7168897a244a6d6085043fea
  "${RNGTK_THIRD_PARTY_DIR}/fmt")
rngtk_copy_if_different("${react_android_third_party}/fmt/CMakeLists.txt"
  "${RNGTK_THIRD_PARTY_DIR}/fmt/CMakeLists.txt")

# --- folly --------------------------------------------------------------------

rngtk_fetch_archive(folly
  https://github.com/facebook/folly/archive/v2024.11.18.00.tar.gz
  b2c6879ba8ba625218d1ab9eefcc1611a9003d05bc2cb1a38f3bae21892e5167
  "${RNGTK_THIRD_PARTY_DIR}/folly")
rngtk_copy_if_different("${host_third_party}/folly/CMakeLists.txt"
  "${RNGTK_THIRD_PARTY_DIR}/folly/CMakeLists.txt")

# --- glog ---------------------------------------------------------------------

set(glog_dir "${RNGTK_THIRD_PARTY_DIR}/glog")
rngtk_fetch_archive(glog
  https://github.com/google/glog/archive/v0.3.5.tar.gz
  7580e408a2c0b5a89ca214739978ce6ff480b5e7d8d7698a2aa92fadc484d1e0
  "${glog_dir}/glog-0.3.5")
rngtk_copy_if_different("${react_android_third_party}/glog/CMakeLists.txt"
  "${glog_dir}/CMakeLists.txt")
rngtk_copy_if_different("${react_android_third_party}/glog/config.h"
  "${glog_dir}/config.h")
# Fill in glog's public headers the way PrepareGlogTask does: each generated
# header goes next to config.h, and with log_severity.h into exported/glog.
set(glog_tokens
  "ac_cv_have_unistd_h=1"
  "ac_cv_have_stdint_h=1"
  "ac_cv_have_systypes_h=1"
  "ac_cv_have_inttypes_h=1"
  "ac_cv_have_libgflags=0"
  "ac_google_start_namespace=namespace google {"
  "ac_cv_have_uint16_t=1"
  "ac_cv_have_u_int16_t=1"
  "ac_cv_have___uint16=0"
  "ac_google_end_namespace=}"
  "ac_cv_have___builtin_expect=1"
  "ac_google_namespace=google"
  "ac_cv___attribute___noinline=__attribute__ ((noinline))"
  "ac_cv___attribute___noreturn=__attribute__ ((noreturn))"
  "ac_cv___attribute___printf_4_5=__attribute__((__format__ (__printf__, 4, 5)))")
file(MAKE_DIRECTORY "${glog_dir}/exported/glog")
foreach(header logging raw_logging stl_logging vlog_is_on)
  file(READ "${glog_dir}/glog-0.3.5/src/glog/${header}.h.in" content)
  foreach(token IN LISTS glog_tokens)
    string(FIND "${token}" "=" separator)
    string(SUBSTRING "${token}" 0 ${separator} key)
    math(EXPR value_start "${separator} + 1")
    string(SUBSTRING "${token}" ${value_start} -1 value)
    string(REPLACE "@${key}@" "${value}" content "${content}")
  endforeach()
  rngtk_write_if_different("${glog_dir}/${header}.h" "${content}")
  rngtk_write_if_different("${glog_dir}/exported/glog/${header}.h" "${content}")
endforeach()
rngtk_copy_if_different("${glog_dir}/glog-0.3.5/src/glog/log_severity.h"
  "${glog_dir}/exported/glog/log_severity.h")

# --- nlohmann_json (headers only) -------------------------------------------

rngtk_fetch_archive(nlohmann_json
  https://github.com/nlohmann/json/archive/v3.11.2.tar.gz
  d69f9deb6a75e2580465c6c4c5111b89c4dc2fa94e3a85fcd2ffcd9a143d9273
  "${RNGTK_THIRD_PARTY_DIR}/nlohmann_json")
rngtk_copy_if_different("${host_third_party}/nlohmann_json/CMakeLists.txt"
  "${RNGTK_THIRD_PARTY_DIR}/nlohmann_json/CMakeLists.txt")

# The third-party CMake files above use these variables.
set(REACT_THIRD_PARTY_NDK_DIR "${RNGTK_THIRD_PARTY_DIR}")

foreach(library boost double-conversion fast_float fmt folly glog nlohmann_json)
  add_subdirectory("${RNGTK_THIRD_PARTY_DIR}/${library}"
    "${CMAKE_BINARY_DIR}/third-party-build/${library}")
endforeach()

# React Native compiles with -Werror, and newer compilers than upstream tests
# with warn about these libraries' headers. Include them as system headers,
# so their warnings do not fail React Native's code.
set_target_properties(boost double-conversion fast_float fmt folly_runtime glog
  nlohmann_json PROPERTIES SYSTEM TRUE)

# --- Hermes -------------------------------------------------------------------

file(READ "${REACT_NATIVE_DIR}/packages/react-native/sdks/.hermesv1version"
  react_native_hermes_version)
string(STRIP "${react_native_hermes_version}" react_native_hermes_version)
if(NOT react_native_hermes_version STREQUAL RNGTK_HERMES_VERSION)
  message(FATAL_ERROR
    "React Native uses Hermes ${react_native_hermes_version}, but this build "
    "downloads ${RNGTK_HERMES_VERSION}. Update RNGTK_HERMES_VERSION and its "
    "archive hash.")
endif()

set(hermes_source_dir "${RNGTK_THIRD_PARTY_DIR}/hermes")
set(hermes_binary_dir "${CMAKE_BINARY_DIR}/hermes")
set(hermes_headers_dir "${RNGTK_THIRD_PARTY_DIR}/hermes-headers")
rngtk_fetch_archive(hermes
  https://github.com/facebook/hermes/archive/refs/tags/${RNGTK_HERMES_VERSION}.tar.gz
  67eeca37ed86ed7593523977a495a41b5ec2271fdd0db006b86f79c06cc6a27b
  "${hermes_source_dir}")

# Hermes' public headers, without its copy of JSI: React Native's is used.
file(COPY "${hermes_source_dir}/API/" "${hermes_source_dir}/public/"
  DESTINATION "${hermes_headers_dir}"
  FILES_MATCHING PATTERN "*.h"
  PATTERN "jsi" EXCLUDE)

# Built with its own CMake project, like ReactAndroid's hermes-engine, with
# the debugger in development builds only, as ReactAndroid builds it, and as
# ReactCommon's CMake files build their side of it.
if(CMAKE_BUILD_TYPE STREQUAL "Debug")
  set(hermes_enable_debugger ON)
else()
  set(hermes_enable_debugger OFF)
endif()
set(hermes_library "${hermes_binary_dir}/lib/${CMAKE_SHARED_LIBRARY_PREFIX}hermesvm${CMAKE_SHARED_LIBRARY_SUFFIX}")
ExternalProject_Add(hermes_build
  SOURCE_DIR "${hermes_source_dir}"
  BINARY_DIR "${hermes_binary_dir}"
  CMAKE_ARGS
    --log-level=ERROR
    -Wno-dev
    -DCMAKE_BUILD_TYPE=Release
    -DCMAKE_C_COMPILER=${CMAKE_C_COMPILER}
    -DCMAKE_CXX_COMPILER=${CMAKE_CXX_COMPILER}
    # A compiler cache, such as ccache, set for this build.
    -DCMAKE_C_COMPILER_LAUNCHER=${CMAKE_C_COMPILER_LAUNCHER}
    -DCMAKE_CXX_COMPILER_LAUNCHER=${CMAKE_CXX_COMPILER_LAUNCHER}
    -DJSI_DIR=${REACT_COMMON_DIR}/jsi
    -DHERMES_ENABLE_DEBUGGER=${hermes_enable_debugger}
    -DHERMESVM_HEAP_HV_MODE=HEAP_HV_PREFER32
  BUILD_COMMAND ${CMAKE_COMMAND} --build <BINARY_DIR> --target hermesvm
  BUILD_BYPRODUCTS "${hermes_library}"
  INSTALL_COMMAND ""
  USES_TERMINAL_BUILD ON)

add_library(hermes-engine::hermesvm SHARED IMPORTED GLOBAL)
set_target_properties(hermes-engine::hermesvm PROPERTIES
  IMPORTED_LOCATION "${hermes_library}"
  INTERFACE_INCLUDE_DIRECTORIES "${hermes_headers_dir}")
add_dependencies(hermes-engine::hermesvm hermes_build)

# --- Codegen ------------------------------------------------------------------

# React Native's core specs, generated the way ReactAndroid does it (library
# FBReactNativeSpec, Android platform) with the codegen from node_modules.
set(codegen_dir "${CMAKE_BINARY_DIR}/codegen")
set(codegen_output_dir "${codegen_dir}/jni")
execute_process(
  COMMAND node --print "require.resolve('react-native/package.json')"
  WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}"
  OUTPUT_VARIABLE react_native_package_json
  OUTPUT_STRIP_TRAILING_WHITESPACE
  COMMAND_ERROR_IS_FATAL ANY)
get_filename_component(react_native_package_dir "${react_native_package_json}" DIRECTORY)
execute_process(
  COMMAND node --print "require.resolve('@react-native/codegen/package.json')"
  WORKING_DIRECTORY "${react_native_package_dir}"
  OUTPUT_VARIABLE codegen_package_json
  OUTPUT_STRIP_TRAILING_WHITESPACE
  COMMAND_ERROR_IS_FATAL ANY)
get_filename_component(codegen_package_dir "${codegen_package_json}" DIRECTORY)

file(READ "${react_native_package_json}" react_native_package)
string(JSON react_native_version GET "${react_native_package}" version)
set(codegen_stamp "${codegen_dir}/.rngtk-${react_native_version}")
if(NOT EXISTS "${codegen_stamp}")
  message(STATUS "Generating React Native ${react_native_version} specs")
  file(REMOVE_RECURSE "${codegen_dir}")
  file(MAKE_DIRECTORY "${codegen_dir}")
  execute_process(
    COMMAND node
      "${codegen_package_dir}/lib/cli/combine/combine-js-to-schema-cli.js"
      --platform android
      "${codegen_dir}/schema.json"
      "${react_native_package_dir}/src"
    COMMAND_ERROR_IS_FATAL ANY)
  execute_process(
    COMMAND node
      "${react_native_package_dir}/scripts/generate-specs-cli.js"
      --platform android
      --schemaPath "${codegen_dir}/schema.json"
      --outputDir "${codegen_dir}"
      --libraryName FBReactNativeSpec
      --javaPackageName com.facebook.fbreact.specs
    COMMAND_ERROR_IS_FATAL ANY)
  file(TOUCH "${codegen_stamp}")
endif()

# Same target as Fantom's tester/codegen/CMakeLists.txt.
file(GLOB react_codegen_SRCS CONFIGURE_DEPENDS
  "${codegen_output_dir}/react/renderer/components/FBReactNativeSpec/*.cpp")
add_library(react_codegen_rncore OBJECT ${react_codegen_SRCS})
target_include_directories(react_codegen_rncore
  PUBLIC
    "${codegen_output_dir}"
    "${codegen_output_dir}/react/renderer/components/FBReactNativeSpec"
    "${codegen_output_dir}/react/renderer/components")
target_link_libraries(react_codegen_rncore jsi react_nativemodule_core rrc_view)
target_compile_options(react_codegen_rncore
  PRIVATE
    -DLOG_TAG=\"ReactNative\"
    -fexceptions
    -frtti
    -Wall)
