# An app's CMake project: the platform's, not the app's, which builds the app
# in RNGTK_APP_DIR from its app.json and its dependencies, so an app gets a new
# version of it with the platform. `npm run gtk` builds it in Flatpak's SDK, or,
# for an app without Flatpak, with the system's libraries, as here, with Clang:
#
#   cmake -S node_modules/@react-native-gtk/gtk/host/app -B build/gtk -G Ninja \
#     -DRNGTK_APP_DIR=$PWD -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
#   cmake --build build/gtk
#
# A development (Debug) build loads the app from Metro. Other builds bundle its
# JavaScript and assets with the executable, which `cmake --install` installs:
# bin/<name>, share/<name> and the host's shared libraries in lib/<name>, and,
# with an application ID, what the desktop knows the app by, as GNOME's apps
# install it.

cmake_minimum_required(VERSION 3.25)
project(react_native_gtk_app LANGUAGES C CXX)

if(NOT IS_ABSOLUTE "${RNGTK_APP_DIR}")
  message(FATAL_ERROR "Set RNGTK_APP_DIR to the app's directory, as an absolute path.")
endif()
set(app_dir "${RNGTK_APP_DIR}")

# The host is compiled, or prebuilt: from the directory RNGTK_PREBUILT_DIR
# names, or, with RNGTK_FIND_PREBUILT, the app's own, if it has one, as run-gtk
# asks in the SDK, which the prebuilt host is built for.
set(RNGTK_PREBUILT_DIR "" CACHE PATH "The prebuilt host to build against")
option(RNGTK_FIND_PREBUILT "Build against the app's prebuilt host, if it has one" OFF)

# `react-native generate-gtk` writes what differs between apps, from the app's
# app.json and its dependencies: app.cmake, which adds its native packages and
# names what is built and installed, LinkedApp.cpp, and the files the desktop
# knows the app by, which name the executable where the build installs it.
include(GNUInstallDirs)
set(generated_dir "${CMAKE_CURRENT_BINARY_DIR}/generated")
set(generate_options)
if(RNGTK_PREBUILT_DIR)
  list(APPEND generate_options --prebuilt-dir "${RNGTK_PREBUILT_DIR}")
elseif(RNGTK_FIND_PREBUILT)
  list(APPEND generate_options --find-prebuilt)
endif()
execute_process(
  COMMAND npx --no-install react-native generate-gtk
    --output "${generated_dir}" --bindir "${CMAKE_INSTALL_FULL_BINDIR}"
    ${generate_options}
  WORKING_DIRECTORY "${app_dir}"
  COMMAND_ERROR_IS_FATAL ANY)
include("${generated_dir}/app.cmake")

set(target ${RNGTK_APP_NAME})
add_executable(${target} main.cpp "${generated_dir}/LinkedApp.cpp")
target_include_directories(${target} PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}")
target_link_libraries(${target} PRIVATE rngtk::host ${RNGTK_LINKED_LIBRARIES})
# After the application ID, for a build that is an app of its own to the
# desktop, as run-gtk's is, so it runs next to the installed one.
if(RNGTK_APPLICATION_ID_SUFFIX)
  target_compile_definitions(${target}
    PRIVATE RNGTK_APPLICATION_ID_SUFFIX="${RNGTK_APPLICATION_ID_SUFFIX}")
endif()
# Laid out as installed, so the executable finds its bundle in either place.
# Installed, it finds the host's shared libraries in a directory of the app's
# own, so that apps installed in /usr each have theirs.
set(library_dir "${CMAKE_INSTALL_LIBDIR}/${target}")
set_target_properties(${target}
  PROPERTIES
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_CURRENT_BINARY_DIR}/bin"
    INSTALL_RPATH "$ORIGIN/../${library_dir}")
set(data_dir "share/${target}")
target_compile_definitions(${target}
  PRIVATE RNGTK_APP_BUNDLE="../${data_dir}/index.gtk.bundle")
install(TARGETS ${target})
rngtk_install_host_libraries("${library_dir}")

# With an application ID: its launcher, which starts it through D-Bus
# activation, its icon, which the launcher and the window show, and its
# metainfo, which software stores list it by.
if(RNGTK_APPLICATION_ID)
  install(FILES "${generated_dir}/${RNGTK_APPLICATION_ID}.desktop"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/applications")
  install(FILES "${generated_dir}/${RNGTK_APPLICATION_ID}.service"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/dbus-1/services")
  if(RNGTK_APP_METAINFO)
    install(FILES "${RNGTK_APP_METAINFO}"
      DESTINATION "${CMAKE_INSTALL_DATADIR}/metainfo"
      RENAME "${RNGTK_APPLICATION_ID}.metainfo.xml")
  endif()
  if(RNGTK_APP_ICON)
    install(FILES "${RNGTK_APP_ICON}"
      DESTINATION "${CMAKE_INSTALL_DATADIR}/icons/hicolor/scalable/apps"
      RENAME "${RNGTK_APPLICATION_ID}.svg")
  endif()
endif()

if(CMAKE_BUILD_TYPE STREQUAL "Debug")
  set(bundle_default OFF)
else()
  set(bundle_default ON)
endif()
option(RNGTK_BUNDLE "Bundle the app's JavaScript, rather than load it from Metro"
  ${bundle_default})
if(RNGTK_BUNDLE)
  set(bundle_dir "${CMAKE_CURRENT_BINARY_DIR}/${data_dir}")
  # Every build, as Metro knows what the bundle depends on. As Android and
  # iOS, the app runs it as bytecode, which starts without parsing it.
  if(RNGTK_METRO_CONFIG)
    set(metro_config_args --config "${RNGTK_METRO_CONFIG}")
  endif()
  add_custom_target(${target}-bundle ALL
    COMMAND npx --no-install react-native bundle --platform gtk --dev false
      ${metro_config_args}
      --entry-file "${RNGTK_APP_ENTRY}" --bundle-output "${CMAKE_CURRENT_BINARY_DIR}/index.gtk.js"
      --assets-dest "${bundle_dir}"
    COMMAND ${CMAKE_COMMAND} -E make_directory "${bundle_dir}"
    COMMAND hermes-engine::hermesc -emit-binary -O -w
      -out "${bundle_dir}/index.gtk.bundle"
      "${CMAKE_CURRENT_BINARY_DIR}/index.gtk.js"
    WORKING_DIRECTORY "${app_dir}"
    VERBATIM)
  add_dependencies(${target}-bundle hermes-engine::hermesc)
  install(DIRECTORY "${bundle_dir}/" DESTINATION "${data_dir}")
endif()
