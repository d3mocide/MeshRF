# RF Simulator

The **RF Simulator** provides a radio propagation heatmap from a transmitter. Unlike the optical Viewshed, it accounts for frequency-specific attenuation and signal quality metrics.

Coverage is computed by the RF Engine with NTIA's reference **ITM
(Longley-Rice)** model over your full-resolution elevation data:

- Rays are cast from the transmitter and terrain along each is sampled every
  10 m (the NED 1/3" resolution).
- ITM is evaluated at every grid cell's distance along each ray, and each
  cell shows the nearest ray's result.
- The grid is up to 257 × 257 cells, so the cell size is about radius ÷ 128
  (≈ 40 m at 5 km, 195 m at 25 km, 390 m at 50 km). The radius can be up to
  100 km.
- Typical times: 0.4 s at 5 km, 1.6 s at 25 km, 3.7 s at 50 km.

**How exact is a cell?** A cell's value is the prediction for a point in that
cell. In mountainous terrain, two points inside the same 200 m cell can
differ by 10 dB or more (one on a ridge, one just behind it), so read the map
as "what you can expect around here", and use Link Analysis for a specific
site. Areas without elevation data are left blank rather than guessed.

## Features

- **SNR Heatmap**: Color-coded visualization of signal quality (SNR) across the area.
- **Threshold Awareness**: Fades out signals that fall below the configured receiver sensitivity.
- **Multi-Parameter Support**: Factors in Frequency, TX Power, Antenna Gain, and Spreading Factor.
- **Environment-Aware**: Honours the **Ground Type** (permittivity/conductivity) and **Climate Zone** set in the Environment sidebar.
- **Reliability Modes**: The **Reliability** control selects ITM's statistical confidence — Best Case (10%), Typical (50%, default) or Reliable (90%). Planning at *Reliable* shows the coverage you can count on in poor conditions rather than on a median day.

## How to Use

1. Select **RF Simulator** from the toolbar.
2. Click on the map to place your **Transmitter**.
3. Review the color-coded dots representing signal strength in the area.

### User Interface

![RF Simulator interface](assets/rf-simulator.png)

## Signal Quality Legend

| Color           | Quality   | Description            |
| --------------- | --------- | ---------------------- |
| **Dark Green**  | Excellent | > 10dB Margin          |
| **Soft Green**  | Good      | 5-10dB Margin          |
| **Yellow**      | Fair      | 0-5dB Margin           |
| **Orange**      | Marginal  | Near Sensitivity Floor |
| **Purple/Fade** | Poor      | Below Reliable Limit   |

> [!IMPORTANT]
> Ensure your **Frequency** and **Bandwidth** settings match your hardware for the most accurate simulation.

> [!NOTE]  
> **Tool Switching**: Selecting a different tool will clear the current RF heatmap from the map.
