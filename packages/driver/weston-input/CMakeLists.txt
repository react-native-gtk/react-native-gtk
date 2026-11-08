# The driver's Weston module, which gives the apps it runs a mouse, a keyboard
# and a touchscreen, and saves screenshots of their windows.
# Real input needs it: dnf install libweston-devel libpng-devel.
find_package(PkgConfig REQUIRED)
pkg_check_modules(LIBWESTON QUIET IMPORTED_TARGET libweston-15 weston pixman-1
                  libpng)
if(NOT LIBWESTON_FOUND)
  message(
    STATUS "No libweston-devel or libpng-devel: the driver will have no real input")
  return()
endif()

add_library(rngtk-weston-input MODULE input.c capture.c)
set_target_properties(rngtk-weston-input PROPERTIES PREFIX "")
target_compile_options(rngtk-weston-input PRIVATE -Wall -Werror)
target_link_libraries(rngtk-weston-input PRIVATE PkgConfig::LIBWESTON)
