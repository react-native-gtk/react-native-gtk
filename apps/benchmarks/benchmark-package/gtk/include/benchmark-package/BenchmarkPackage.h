#pragma once

#include <rngtk/Package.h>

#include <memory>

namespace benchmarkpackage {

// What the benchmarks' apps do for run.mts beyond running their JavaScript:
// between SIGUSR1 and SIGUSR2, they record what GDK knows of each frame they
// paint, which goes to BENCHMARK_FRAMES, and, with BENCHMARK_RESIZE, resize
// their window on each frame, as a person dragging its edge does.
std::unique_ptr<rngtk::Package> createBenchmarkPackage();

} // namespace benchmarkpackage
