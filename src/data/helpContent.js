export const HELP_CONTENT = {
  link: {
    title: 'Point-to-Point Link Analysis',
    summary: 'Simulate a direct radio link between two locations.',
    steps: [
      'Click the map to place your Transmitter (Node A).',
      'Click a second location to place your Receiver (Node B).',
      'Hover the Terrain Profile chart to inspect elevation & Fresnel clearance along the path.',
    ],
    extra: 'Use the Radio dock (Global / Node A / Node B) and click Update Calculation to apply hardware changes.',
  },
  coverage: {
    title: 'Radial Coverage Scan',
    summary: 'Identify optimal reception spots within a radius of your transmitter.',
    steps: [
      'Click the map to place your Transmitter center.',
      'Move your cursor to size the scan radius, then click to run.',
      'Click any numbered candidate marker to open its full terrain profile.',
    ],
  },
  multiSite: {
    title: 'Multi-Site Analysis',
    summary: 'Place or import multiple candidate locations to evaluate combined coverage and mesh topology.',
    steps: [
      'Click locations on the map, enter coordinates, or import a CSV.',
      'Optionally enable Greedy Marginal-Gain Selection to pick the best subset.',
      'Run Site Analysis to view per-site coverage, inter-node links, and multi-hop mesh score.',
    ],
  },
  viewshed: {
    title: 'Optical Line-of-Sight Viewshed',
    summary: 'Shows terrain physically visible from the observer using high-resolution DEM data.',
    steps: [
      'Green area: Visible line-of-sight.',
      'Purple area: Obstructed by terrain.',
      'Drag the marker or adjust Max Radius to recalculate.',
    ],
  },
  rfSimulator: {
    title: 'RF Propagation Simulator',
    summary: 'Models radio coverage across terrain using Longley-Rice ITM in WASM.',
    steps: [
      'Hover over colored sample points to inspect RSSI, Link Margin, and SNR.',
      'Adjust Receiver Height or Reliability in the inspector / Env dock and recalculate.',
      'Drag the transmitter marker to evaluate a new hilltop.',
    ],
  },
};
