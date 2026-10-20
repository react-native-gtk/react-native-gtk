# The tests' native package: rngtk_test_package, a module and a component,
# with its codegen library, which autolink-gtk generates.

add_library(rngtk_test_package STATIC TestPackage.cpp)
target_include_directories(rngtk_test_package PUBLIC include)
target_link_libraries(rngtk_test_package
  PUBLIC rngtk::host
  PRIVATE react_codegen_RNGtkTestPackageSpec)
target_compile_definitions(rngtk_test_package
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_test_package PRIVATE -Wall -Werror)
