# The Weston module that gives the screenshot tests a mouse, a keyboard
# and a touchscreen.
# Scenarios with real input need it: dnf install libweston-devel.
find_package(PkgConfig REQUIRED)
pkg_check_modules(LIBWESTON QUIET IMPORTED_TARGET libweston-15 weston)
if(NOT LIBWESTON_FOUND)
  message(STATUS "No libweston-devel: scenarios with real input will not run")
  return()
endif()

add_library(rngtk-test-input MODULE input.c)
set_target_properties(rngtk-test-input PROPERTIES PREFIX "")
target_compile_options(rngtk-test-input PRIVATE -Wall -Werror)
target_link_libraries(rngtk-test-input PRIVATE PkgConfig::LIBWESTON)
