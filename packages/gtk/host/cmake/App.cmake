# What makes an app of a gtk/ project, which autolinking.cmake includes for it,
# so an app gets a new version of this with the platform.

# Adds the app's executable, `target`, from these sources, which runs it with the
# host and its native packages.
#
# A development (Debug) build loads the app from Metro. Other builds bundle its
# JavaScript and assets with the executable, which `cmake --install` installs:
# bin/<target> and share/<target>.
function(rngtk_add_app target)
  set(app_dir "${CMAKE_CURRENT_SOURCE_DIR}/..")
  # autolinking.cmake runs again when these change.
  set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS
    "${app_dir}/package.json"
    "${app_dir}/app.json")

  add_executable(${target} ${ARGN} ${RNGTK_LINKED_SOURCES})
  target_include_directories(${target} PRIVATE "${RNGTK_LINKED_INCLUDE_DIR}")
  target_link_libraries(${target} PRIVATE rngtk::host ${RNGTK_LINKED_LIBRARIES})
  # After the application ID, for a build that is an app of its own to the
  # desktop, as run-gtk's is, so it runs next to the installed one.
  if(RNGTK_APPLICATION_ID_SUFFIX)
    target_compile_definitions(${target}
      PRIVATE RNGTK_APPLICATION_ID_SUFFIX="${RNGTK_APPLICATION_ID_SUFFIX}")
  endif()
  # Laid out as installed, so the executable finds its bundle in either place.
  # Installed, it finds the host's shared libraries next to it, as the host
  # installs them.
  include(GNUInstallDirs)
  set_target_properties(${target}
    PROPERTIES
      RUNTIME_OUTPUT_DIRECTORY "${CMAKE_CURRENT_BINARY_DIR}/bin"
      INSTALL_RPATH "$ORIGIN/../${CMAKE_INSTALL_LIBDIR}")
  set(data_dir "share/${target}")
  target_compile_definitions(${target}
    PRIVATE RNGTK_APP_BUNDLE="../${data_dir}/index.gtk.bundle")
  install(TARGETS ${target})

  # With an application ID, what the desktop knows the app by, as GNOME's apps
  # install it: its launcher, which starts it through D-Bus activation, and its
  # icon, gtk/icons/hicolor/scalable/apps/<application ID>.svg, which the
  # launcher and the window show, and its metainfo, if it has one, which software
  # stores list it by. They name the executable where the build's prefix
  # (CMAKE_INSTALL_PREFIX) installs it.
  if(RNGTK_APPLICATION_ID)
    set(desktop_files desktop service)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/app.metainfo.xml.in")
      list(APPEND desktop_files metainfo.xml)
    endif()
    # The day it is built, or SOURCE_DATE_EPOCH's.
    string(TIMESTAMP RNGTK_APP_RELEASE_DATE "%Y-%m-%d" UTC)
    foreach(file IN LISTS desktop_files)
      configure_file("app.${file}.in" "${RNGTK_APPLICATION_ID}.${file}" @ONLY)
    endforeach()
    install(FILES "${CMAKE_CURRENT_BINARY_DIR}/${RNGTK_APPLICATION_ID}.desktop"
      DESTINATION "${CMAKE_INSTALL_DATADIR}/applications")
    install(FILES "${CMAKE_CURRENT_BINARY_DIR}/${RNGTK_APPLICATION_ID}.service"
      DESTINATION "${CMAKE_INSTALL_DATADIR}/dbus-1/services")
    if(metainfo.xml IN_LIST desktop_files)
      install(FILES "${CMAKE_CURRENT_BINARY_DIR}/${RNGTK_APPLICATION_ID}.metainfo.xml"
        DESTINATION "${CMAKE_INSTALL_DATADIR}/metainfo")
    endif()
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
endfunction()
