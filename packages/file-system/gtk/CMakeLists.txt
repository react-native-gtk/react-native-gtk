# The file system package, which apps link: rngtk::file-system, built with
# the host it links, rngtk::host, and its codegen library,
# react_codegen_RNGtkFileSystemSpec, which generate-gtk generates.

add_library(rngtk_file_system STATIC
  FileDialog.cpp
  FileSystemModule.cpp
  FileSystemPackage.cpp)
add_library(rngtk::file-system ALIAS rngtk_file_system)
target_include_directories(rngtk_file_system PUBLIC include)
target_link_libraries(rngtk_file_system
  PUBLIC rngtk::host
  PRIVATE react_codegen_RNGtkFileSystemSpec)
target_compile_definitions(rngtk_file_system
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_file_system PRIVATE -Wall -Werror)
