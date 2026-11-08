# The driver's Weston module, which gives the apps it runs a mouse, a keyboard
# and a touchscreen.
# Real input needs it: dnf install libweston-devel.
find_package(PkgConfig REQUIRED)
pkg_check_modules(LIBWESTON QUIET IMPORTED_TARGET libweston-15 weston)
if(NOT LIBWESTON_FOUND)
  message(STATUS "No libweston-devel: the driver will have no real input")
  return()
endif()

add_library(rngtk-weston-input MODULE input.c)
set_target_properties(rngtk-weston-input PROPERTIES PREFIX "")
target_compile_options(rngtk-weston-input PRIVATE -Wall -Werror)
target_link_libraries(rngtk-weston-input PRIVATE PkgConfig::LIBWESTON)
