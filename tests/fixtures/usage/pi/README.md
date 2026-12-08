# pi fixtures (SYNTHETIC)

Every file here is synthetic: written purely from the spec's description of
Pi's session format (header with `cwd`, `message` entries carrying
`usage {input, output, cacheRead, cacheWrite, cost.total}`, `compaction` entries
carrying usage). No real Pi session was available, so these prove only that the
adapter matches the documented format, not the real one. Each file begins with a
`{"_synthetic": true}` marker line. `gitBranch` on the header is an assumed
field; it is the only branch source the adapter reads.
