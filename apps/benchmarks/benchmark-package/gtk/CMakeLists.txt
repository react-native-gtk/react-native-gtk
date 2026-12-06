# The benchmarks' native package: rngtk_benchmark_package, which records the
# frames the app paints for run.mts.

add_library(rngtk_benchmark_package STATIC BenchmarkPackage.cpp)
target_include_directories(rngtk_benchmark_package PUBLIC include)
target_link_libraries(rngtk_benchmark_package PUBLIC rngtk::host)
target_compile_definitions(rngtk_benchmark_package
  PRIVATE ${RNGTK_LIBRARY_VERSION_DEFINITIONS})
target_compile_options(rngtk_benchmark_package PRIVATE -Wall -Werror)
