/**
 * MeshRF 2.0 Radio, Device, Antenna & Feedline Presets
 *
 * Radio presets cover MeshCore (US/CA, SoCal, EU/UK, AU/NZ), Meshtastic
 * (US 915 Slot 20 & EU 868 official modem presets), and Reticulum / RNode
 * community profiles.
 */

export const RADIO_PRESETS = {
  // ─── MeshCore ────────────────────────────────────────────────────────────
  MESHCORE_PNW: {
    id: 'MESHCORE_PNW',
    group: 'MeshCore',
    name: 'MeshCore US / CA (Narrow · SF7)',
    freq: 910.525,
    bw: 62.5,
    sf: 7,
    cr: 5,
    power: 22,
  },
  MESHCORE_US: {
    id: 'MESHCORE_US',
    group: 'MeshCore',
    name: 'MeshCore US (Legacy Wide · SF11)',
    freq: 915.0,
    bw: 250.0,
    sf: 11,
    cr: 5,
    power: 22,
  },
  MESHCORE_US_SOCAL: {
    id: 'MESHCORE_US_SOCAL',
    group: 'MeshCore',
    name: 'MeshCore US SoCal (927.875 · SF7)',
    freq: 927.875,
    bw: 62.5,
    sf: 7,
    cr: 5,
    power: 22,
  },
  MESHCORE_EU_UK: {
    id: 'MESHCORE_EU_UK',
    group: 'MeshCore',
    name: 'MeshCore EU / UK (Narrow · SF8)',
    freq: 869.618,
    bw: 62.5,
    sf: 8,
    cr: 8,
    power: 22,
  },
  MESHCORE_AU_NZ: {
    id: 'MESHCORE_AU_NZ',
    group: 'MeshCore',
    name: 'MeshCore AU / NZ (915.8 · SF7)',
    freq: 915.8,
    bw: 62.5,
    sf: 7,
    cr: 5,
    power: 22,
  },

  // ─── Meshtastic (US 915 — Slot 20: 906.875 MHz) ──────────────────────────
  MESHTASTIC_US_LONG_FAST: {
    id: 'MESHTASTIC_US_LONG_FAST',
    group: 'Meshtastic (US 915)',
    name: 'Meshtastic US · LongFast (SF11 / 250k)',
    freq: 906.875,
    bw: 250.0,
    sf: 11,
    cr: 5,
    power: 30,
  },
  MESHTASTIC_US_LONG_MODERATE: {
    id: 'MESHTASTIC_US_LONG_MODERATE',
    group: 'Meshtastic (US 915)',
    name: 'Meshtastic US · LongModerate (SF11 / 125k)',
    freq: 906.875,
    bw: 125.0,
    sf: 11,
    cr: 8,
    power: 30,
  },
  MESHTASTIC_US_LONG_SLOW: {
    id: 'MESHTASTIC_US_LONG_SLOW',
    group: 'Meshtastic (US 915)',
    name: 'Meshtastic US · LongSlow (SF12 / 125k)',
    freq: 906.875,
    bw: 125.0,
    sf: 12,
    cr: 8,
    power: 30,
  },
  MESHTASTIC_US_MEDIUM_FAST: {
    id: 'MESHTASTIC_US_MEDIUM_FAST',
    group: 'Meshtastic (US 915)',
    name: 'Meshtastic US · MediumFast (SF9 / 250k)',
    freq: 906.875,
    bw: 250.0,
    sf: 9,
    cr: 5,
    power: 30,
  },
  MESHTASTIC_US_MEDIUM_SLOW: {
    id: 'MESHTASTIC_US_MEDIUM_SLOW',
    group: 'Meshtastic (US 915)',
    name: 'Meshtastic US · MediumSlow (SF10 / 250k)',
    freq: 906.875,
    bw: 250.0,
    sf: 10,
    cr: 5,
    power: 30,
  },
  MESHTASTIC_US_SHORT_FAST: {
    id: 'MESHTASTIC_US_SHORT_FAST',
    group: 'Meshtastic (US 915)',
    name: 'Meshtastic US · ShortFast (SF7 / 250k)',
    freq: 906.875,
    bw: 250.0,
    sf: 7,
    cr: 5,
    power: 30,
  },
  MESHTASTIC_US_SHORT_TURBO: {
    id: 'MESHTASTIC_US_SHORT_TURBO',
    group: 'Meshtastic (US 915)',
    name: 'Meshtastic US · ShortTurbo (SF7 / 500k)',
    freq: 906.875,
    bw: 500.0,
    sf: 7,
    cr: 5,
    power: 30,
  },

  // ─── Meshtastic (EU 868 — 869.525 MHz) ───────────────────────────────────
  MESHTASTIC_EU_LONG_FAST: {
    id: 'MESHTASTIC_EU_LONG_FAST',
    group: 'Meshtastic (EU 868)',
    name: 'Meshtastic EU 868 · LongFast (SF11 / 250k)',
    freq: 869.525,
    bw: 250.0,
    sf: 11,
    cr: 5,
    power: 27,
  },
  MESHTASTIC_EU_MEDIUM_FAST: {
    id: 'MESHTASTIC_EU_MEDIUM_FAST',
    group: 'Meshtastic (EU 868)',
    name: 'Meshtastic EU 868 · MediumFast (SF9 / 250k)',
    freq: 869.525,
    bw: 250.0,
    sf: 9,
    cr: 5,
    power: 27,
  },
  MESHTASTIC_EU_SHORT_FAST: {
    id: 'MESHTASTIC_EU_SHORT_FAST',
    group: 'Meshtastic (EU 868)',
    name: 'Meshtastic EU 868 · ShortFast (SF7 / 250k)',
    freq: 869.525,
    bw: 250.0,
    sf: 7,
    cr: 5,
    power: 27,
  },

  // ─── Reticulum (RNode) ───────────────────────────────────────────────────
  RETICULUM_US_STANDARD: {
    id: 'RETICULUM_US_STANDARD',
    group: 'Reticulum (RNode)',
    name: 'Reticulum US · 915 Standard (SF8 / 125k)',
    freq: 914.875,
    bw: 125.0,
    sf: 8,
    cr: 5,
    power: 22,
  },
  RETICULUM_US_BACKBONE: {
    id: 'RETICULUM_US_BACKBONE',
    group: 'Reticulum (RNode)',
    name: 'Reticulum US · 920 High-Speed (SF9 / 500k)',
    freq: 920.125,
    bw: 500.0,
    sf: 9,
    cr: 5,
    power: 22,
  },
  RETICULUM_US_LONG_RANGE: {
    id: 'RETICULUM_US_LONG_RANGE',
    group: 'Reticulum (RNode)',
    name: 'Reticulum US · 915 Long Range (SF10 / 125k)',
    freq: 914.875,
    bw: 125.0,
    sf: 10,
    cr: 5,
    power: 22,
  },
  RETICULUM_EU_STANDARD: {
    id: 'RETICULUM_EU_STANDARD',
    group: 'Reticulum (RNode)',
    name: 'Reticulum EU · 868 Standard (SF8 / 125k)',
    freq: 869.431,
    bw: 125.0,
    sf: 8,
    cr: 5,
    power: 14,
  },
  RETICULUM_EU_NARROW: {
    id: 'RETICULUM_EU_NARROW',
    group: 'Reticulum (RNode)',
    name: 'Reticulum EU · 868 Narrow (SF9 / 62.5k)',
    freq: 869.431,
    bw: 62.5,
    sf: 9,
    cr: 7,
    power: 14,
  },

  // ─── Custom ──────────────────────────────────────────────────────────────
  CUSTOM: {
    id: 'CUSTOM',
    group: 'Custom',
    name: 'Custom Radio Settings',
    freq: 915.0,
    bw: 125.0,
    sf: 9,
    cr: 5,
    power: 20,
  },
};

export const DEVICE_PRESETS = {
  // ─── Heltec ──────────────────────────────────────────────────────────────
  HELTEC_V3: {
    id: 'HELTEC_V3',
    group: 'Heltec',
    name: 'Heltec V3',
    tx_power_max: 22,
    loss: 1.5,
  },
  HELTEC_V4: {
    id: 'HELTEC_V4',
    group: 'Heltec',
    name: 'Heltec V4 (High Power)',
    tx_power_max: 28,
    loss: 1.5,
  },
  HELTEC_T114: {
    id: 'HELTEC_T114',
    group: 'Heltec',
    name: 'Heltec MeshNode T114',
    tx_power_max: 22,
    loss: 1.0,
  },
  HELTEC_WIRELESS_TRACKER: {
    id: 'HELTEC_WIRELESS_TRACKER',
    group: 'Heltec',
    name: 'Heltec Wireless Tracker',
    tx_power_max: 22,
    loss: 1.5,
  },
  HELTEC_VISION_MASTER_E290: {
    id: 'HELTEC_VISION_MASTER_E290',
    group: 'Heltec',
    name: 'Heltec Vision Master E290',
    tx_power_max: 22,
    loss: 1.5,
  },
  HELTEC_CAPSULE_SENSOR: {
    id: 'HELTEC_CAPSULE_SENSOR',
    group: 'Heltec',
    name: 'Heltec Capsule Sensor V3',
    tx_power_max: 22,
    loss: 2.0,
  },

  // ─── RAKwireless ─────────────────────────────────────────────────────────
  RAK_4631: {
    id: 'RAK_4631',
    group: 'RAKwireless',
    name: 'RAK WisBlock 4631',
    tx_power_max: 22,
    loss: 0.5,
  },
  RAK_WISMESH_POCKET: {
    id: 'RAK_WISMESH_POCKET',
    group: 'RAKwireless',
    name: 'RAK WisMesh Pocket V2',
    tx_power_max: 22,
    loss: 1.0,
  },
  RAK_WISMESH_TAG: {
    id: 'RAK_WISMESH_TAG',
    group: 'RAKwireless',
    name: 'RAK WisMesh Tag',
    tx_power_max: 22,
    loss: 2.0,
  },
  RAK_WISMESH_TAP: {
    id: 'RAK_WISMESH_TAP',
    group: 'RAKwireless',
    name: 'RAK WisMesh Tap',
    tx_power_max: 22,
    loss: 1.0,
  },
  RAK_WISMESH_REPEATER: {
    id: 'RAK_WISMESH_REPEATER',
    group: 'RAKwireless',
    name: 'RAK WisMesh Repeater (Solar)',
    tx_power_max: 22,
    loss: 0.5,
  },

  // ─── Seeed Studio ────────────────────────────────────────────────────────
  SEEED_T1000E: {
    id: 'SEEED_T1000E',
    group: 'Seeed Studio',
    name: 'Seeed SenseCAP T1000-E',
    tx_power_max: 22,
    loss: 2.0,
  },
  SEEED_WIO_TRACKER_L1: {
    id: 'SEEED_WIO_TRACKER_L1',
    group: 'Seeed Studio',
    name: 'Seeed Wio Tracker L1 / Pro',
    tx_power_max: 22,
    loss: 1.0,
  },
  SEEED_WIO_TRACKER_L1_1W: {
    id: 'SEEED_WIO_TRACKER_L1_1W',
    group: 'Seeed Studio',
    name: 'Seeed Wio Tracker L1 (1W)',
    tx_power_max: 30,
    loss: 1.0,
  },
  SEEED_SOLAR_P1: {
    id: 'SEEED_SOLAR_P1',
    group: 'Seeed Studio',
    name: 'Seeed SenseCAP Solar Node P1',
    tx_power_max: 22,
    loss: 0.5,
  },
  SEEED_XIAO: {
    id: 'SEEED_XIAO',
    group: 'Seeed Studio',
    name: 'Seeed Studio Xiao (SX1262)',
    tx_power_max: 22,
    loss: 2.0,
  },

  // ─── LilyGO ──────────────────────────────────────────────────────────────
  T_DECK: {
    id: 'T_DECK',
    group: 'LilyGO',
    name: 'LilyGO T-Deck / T-Deck Plus',
    tx_power_max: 22,
    loss: 2.0,
  },
  T_BEAM_SUPREME: {
    id: 'T_BEAM_SUPREME',
    group: 'LilyGO',
    name: 'LilyGO T-Beam Supreme',
    tx_power_max: 22,
    loss: 1.0,
  },
  T_BEAM_1W: {
    id: 'T_BEAM_1W',
    group: 'LilyGO',
    name: 'LilyGO T-Beam (1W PA)',
    tx_power_max: 30,
    loss: 1.0,
  },
  T_ECHO: {
    id: 'T_ECHO',
    group: 'LilyGO',
    name: 'LilyGO T-Echo',
    tx_power_max: 22,
    loss: 1.5,
  },
  T_LORA_PAGER: {
    id: 'T_LORA_PAGER',
    group: 'LilyGO',
    name: 'LilyGO T-LoRa Pager',
    tx_power_max: 22,
    loss: 1.5,
  },
  T3_S3: {
    id: 'T3_S3',
    group: 'LilyGO',
    name: 'LilyGO LoRa32 T3-S3',
    tx_power_max: 22,
    loss: 1.5,
  },

  // ─── High-Power & Base Stations ──────────────────────────────────────────
  STATION_G2: {
    id: 'STATION_G2',
    group: 'Base Stations & High Power',
    name: 'Station G2',
    tx_power_max: 37,
    loss: 0.5,
  },
  NANO_G2_ULTRA: {
    id: 'NANO_G2_ULTRA',
    group: 'Base Stations & High Power',
    name: 'B&Q Nano G2 Ultra',
    tx_power_max: 28,
    loss: 1.0,
  },
  RNODE_1W: {
    id: 'RNODE_1W',
    group: 'Base Stations & High Power',
    name: 'RNode High-Power (1W)',
    tx_power_max: 30,
    loss: 0.5,
  },
  SPEC5_RELAY: {
    id: 'SPEC5_RELAY',
    group: 'Base Stations & High Power',
    name: 'SpecFive Solar Relay',
    tx_power_max: 28,
    loss: 0.5,
  },

  // ─── Standalone & Community Boards ───────────────────────────────────────
  THINKNODE_M1: {
    id: 'THINKNODE_M1',
    group: 'Standalone & Community',
    name: 'Elecrow ThinkNode M1 (E-Ink)',
    tx_power_max: 22,
    loss: 1.5,
  },
  THINKNODE_M2: {
    id: 'THINKNODE_M2',
    group: 'Standalone & Community',
    name: 'Elecrow ThinkNode M2',
    tx_power_max: 22,
    loss: 1.5,
  },
  MUZI_R1_NEO: {
    id: 'MUZI_R1_NEO',
    group: 'Standalone & Community',
    name: 'Muzī Works R1 Neo',
    tx_power_max: 22,
    loss: 1.0,
  },
  MUZI_H2T: {
    id: 'MUZI_H2T',
    group: 'Standalone & Community',
    name: 'Muzī Works H2T',
    tx_power_max: 22,
    loss: 1.0,
  },
  NOMADSTAR_METEOR_PRO: {
    id: 'NOMADSTAR_METEOR_PRO',
    group: 'Standalone & Community',
    name: 'NomadStar Meteor Pro',
    tx_power_max: 22,
    loss: 1.0,
  },

  // ─── Custom ──────────────────────────────────────────────────────────────
  CUSTOM: {
    id: 'CUSTOM',
    group: 'Custom',
    name: 'Custom Device',
    tx_power_max: 37,
    loss: 0,
  },
};

export const ANTENNA_PRESETS = {
  INTERNAL_PCB: {
    id: 'INTERNAL_PCB',
    name: 'Internal PCB / Card Tracker',
    gain: 0.0,
    type: 'omni',
  },
  STUBBY: {
    id: 'STUBBY',
    name: 'Stock / Stubby',
    gain: 2.15,
    type: 'omni',
  },
  DIPOLE: {
    id: 'DIPOLE',
    name: 'Standard Dipole',
    gain: 3.0,
    type: 'omni',
  },
  OMNI_MEDIUM: {
    id: 'OMNI_MEDIUM',
    name: 'Fiberglass Omni (Medium)',
    gain: 5.8,
    type: 'omni',
  },
  PATCH: {
    id: 'PATCH',
    name: 'Panel / Patch (Directional)',
    gain: 6.5,
    type: 'directional',
  },
  OMNI_HIGH: {
    id: 'OMNI_HIGH',
    name: 'Fiberglass Omni (High)',
    gain: 8.0,
    type: 'omni',
  },
  COLLINEAR_10: {
    id: 'COLLINEAR_10',
    name: 'Collinear Base Omni',
    gain: 10.0,
    type: 'omni',
  },
  YAGI: {
    id: 'YAGI',
    name: 'Yagi (Directional)',
    gain: 11.0,
    type: 'directional',
  },
  CUSTOM: {
    id: 'CUSTOM',
    name: 'Custom Antenna',
    gain: 0,
    type: 'omni',
  },
};

export const CABLE_TYPES = {
  LMR400: { id: 'LMR400', name: 'LMR-400', loss_per_meter: 0.128 },
  RG58: { id: 'RG58', name: 'RG-58', loss_per_meter: 0.5 },
  RG8X: { id: 'RG8X', name: 'RG-8X', loss_per_meter: 0.262 },
  LMR240: { id: 'LMR240', name: 'LMR-240', loss_per_meter: 0.249 },
  HELIAX: { id: 'HELIAX', name: '1/2" Heliax', loss_per_meter: 0.038 },
  NONE: { id: 'NONE', name: 'None / Direct', loss_per_meter: 0 },
};

/**
 * Group a preset dictionary by its `.group` property while preserving insertion order.
 */
export function groupPresets(presetMap) {
  const groups = new Map();
  Object.values(presetMap).forEach((item) => {
    const key = item.group || 'Other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });
  return Array.from(groups.entries());
}
