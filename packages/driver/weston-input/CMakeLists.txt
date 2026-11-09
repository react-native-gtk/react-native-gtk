# The driver's Weston module, which gives the apps it runs a mouse, a keyboard
# and a touchscreen, saves screenshots of their windows, and names their
# cursors. Real input needs it:
# dnf install libweston-devel libpng-devel wayland-protocols-devel.
find_package(PkgConfig REQUIRED)
pkg_check_modules(LIBWESTON QUIET IMPORTED_TARGET libweston-15 weston pixman-1
                  libpng)
pkg_check_modules(WAYLAND_PROTOCOLS QUIET wayland-protocols wayland-scanner)
if(NOT LIBWESTON_FOUND OR NOT WAYLAND_PROTOCOLS_FOUND)
  message(
    STATUS
      "No libweston-devel, libpng-devel or wayland-protocols-devel: the driver will have no real input"
  )
  return()
endif()
pkg_get_variable(PROTOCOLS_DIR wayland-protocols pkgdatadir)
pkg_get_variable(WAYLAND_SCANNER wayland-scanner wayland_scanner)

# The protocols' code: cursor-shape-v1, the module offers, and tablet-v2, which
# it refers to.
set(GENERATED "${CMAKE_CURRENT_BINARY_DIR}/generated")
set(CURSOR_SHAPE "${PROTOCOLS_DIR}/staging/cursor-shape/cursor-shape-v1.xml")
set(TABLET "${PROTOCOLS_DIR}/stable/tablet/tablet-v2.xml")
add_custom_command(
  OUTPUT "${GENERATED}/cursor-shape-v1-server-protocol.h"
         "${GENERATED}/cursor-shape-v1-protocol.c"
         "${GENERATED}/tablet-v2-protocol.c"
  COMMAND ${CMAKE_COMMAND} -E make_directory "${GENERATED}"
  COMMAND ${WAYLAND_SCANNER} server-header "${CURSOR_SHAPE}"
          "${GENERATED}/cursor-shape-v1-server-protocol.h"
  COMMAND ${WAYLAND_SCANNER} private-code "${CURSOR_SHAPE}"
          "${GENERATED}/cursor-shape-v1-protocol.c"
  COMMAND ${WAYLAND_SCANNER} private-code "${TABLET}"
          "${GENERATED}/tablet-v2-protocol.c"
  DEPENDS "${CURSOR_SHAPE}" "${TABLET}"
  VERBATIM)

add_library(
  rngtk-weston-input MODULE
  input.c capture.c cursor.c "${GENERATED}/cursor-shape-v1-server-protocol.h"
  "${GENERATED}/cursor-shape-v1-protocol.c" "${GENERATED}/tablet-v2-protocol.c")
set_target_properties(rngtk-weston-input PROPERTIES PREFIX "")
target_include_directories(rngtk-weston-input PRIVATE "${GENERATED}")
target_compile_options(rngtk-weston-input PRIVATE -Wall -Werror)
target_link_libraries(rngtk-weston-input PRIVATE PkgConfig::LIBWESTON)
