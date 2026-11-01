# The app's native project for GTK, as android/ and ios/ are for Android and
# iOS: an executable that runs the app with the React Native GTK host and the
# app's native packages. Build it with Clang:
#
#   cmake -S gtk -B build/gtk -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
#   cmake --build build/gtk
#
# A development (Debug) build loads the app from Metro. Other builds bundle
# its JavaScript and assets with the executable, which `cmake --install`
# installs: bin/HelloWorld and share/HelloWorld.

cmake_minimum_required(VERSION 3.25)
project(HelloWorld LANGUAGES C CXX)

# `react-native autolink-gtk` finds the host and the app's native packages
# among its dependencies, and runs again when they change.
set(app_dir "${CMAKE_CURRENT_SOURCE_DIR}/..")
set(autolinking_dir "${CMAKE_CURRENT_BINARY_DIR}/autolinking")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS
  "${app_dir}/package.json"
  "${app_dir}/app.json")
execute_process(
  COMMAND npx --no-install react-native autolink-gtk --output "${autolinking_dir}"
  WORKING_DIRECTORY "${app_dir}"
  COMMAND_ERROR_IS_FATAL ANY)
include("${autolinking_dir}/autolinking.cmake")

add_executable(HelloWorld main.cpp ${RNGTK_LINKED_SOURCES})
target_include_directories(HelloWorld PRIVATE "${RNGTK_LINKED_INCLUDE_DIR}")
target_link_libraries(HelloWorld PRIVATE rngtk::host ${RNGTK_LINKED_LIBRARIES})
# A development build is an app of its own to the desktop, as GNOME's are, so
# it runs next to the installed one.
target_compile_definitions(HelloWorld
  PRIVATE $<$<CONFIG:Debug>:RNGTK_APPLICATION_ID_SUFFIX=".Devel">)
# Laid out as installed, so the executable finds its bundle in either place.
# Installed, it finds the host's shared libraries next to it, as the host
# installs them.
include(GNUInstallDirs)
set_target_properties(HelloWorld
  PROPERTIES
    RUNTIME_OUTPUT_DIRECTORY "${CMAKE_CURRENT_BINARY_DIR}/bin"
    INSTALL_RPATH "$ORIGIN/../${CMAKE_INSTALL_LIBDIR}")
set(data_dir "share/HelloWorld")
target_compile_definitions(HelloWorld
  PRIVATE RNGTK_APP_BUNDLE="../${data_dir}/index.gtk.bundle")
install(TARGETS HelloWorld)

# With an application ID, what the desktop knows the app by, as GNOME's apps
# install it: its launcher, which starts it through D-Bus activation, and
# its icon, gtk/icons/hicolor/scalable/apps/<application ID>.svg, which the
# launcher and the window show, and its metainfo, which software stores list
# it by. They name the executable where the build's
# prefix (CMAKE_INSTALL_PREFIX) installs it.
if(RNGTK_APPLICATION_ID)
  # The day it is built, or SOURCE_DATE_EPOCH's.
  string(TIMESTAMP RNGTK_APP_RELEASE_DATE "%Y-%m-%d" UTC)
  foreach(file desktop service metainfo.xml)
    configure_file("app.${file}.in" "${RNGTK_APPLICATION_ID}.${file}" @ONLY)
  endforeach()
  install(FILES "${CMAKE_CURRENT_BINARY_DIR}/${RNGTK_APPLICATION_ID}.desktop"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/applications")
  install(FILES "${CMAKE_CURRENT_BINARY_DIR}/${RNGTK_APPLICATION_ID}.service"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/dbus-1/services")
  install(FILES "${CMAKE_CURRENT_BINARY_DIR}/${RNGTK_APPLICATION_ID}.metainfo.xml"
    DESTINATION "${CMAKE_INSTALL_DATADIR}/metainfo")
  install(DIRECTORY icons/ DESTINATION "${CMAKE_INSTALL_DATADIR}/icons"
    OPTIONAL)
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
  add_custom_target(HelloWorld-bundle ALL
    COMMAND npx --no-install react-native bundle --platform gtk --dev false
      --entry-file index.js --bundle-output "${CMAKE_CURRENT_BINARY_DIR}/index.gtk.js"
      --assets-dest "${bundle_dir}"
    COMMAND ${CMAKE_COMMAND} -E make_directory "${bundle_dir}"
    COMMAND hermes-engine::hermesc -emit-binary -O -w
      -out "${bundle_dir}/index.gtk.bundle"
      "${CMAKE_CURRENT_BINARY_DIR}/index.gtk.js"
    WORKING_DIRECTORY "${app_dir}"
    VERBATIM)
  add_dependencies(HelloWorld-bundle hermes-engine::hermesc)
  install(DIRECTORY "${bundle_dir}/" DESTINATION "${data_dir}")
endif()
