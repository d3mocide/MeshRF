/**
 * Determines the color and style of a link based on its budget analysis.
 * Uses calibrated Cartographic Studio signal semantics for high legibility
 * across dark, light, topo, and satellite basemaps.
 */
export const getLinkStyle = (budget, linkStats, diffractionLoss) => {
  let finalColor = '#4ade80';
  let isBadLink = false;

  if (
    linkStats.isObstructed ||
    (linkStats.linkQuality && linkStats.linkQuality.includes('Obstructed'))
  ) {
    finalColor = '#f87171';
    isBadLink = true;
  } else {
    const m = budget.margin - diffractionLoss;
    if (m >= 10) {
      finalColor = '#4ade80'; // Excellent
    } else if (m >= 5) {
      finalColor = '#4ade80'; // Good
    } else if (m >= 0) {
      finalColor = '#facc15'; // Fair
    } else if (m >= -10) {
      finalColor = '#f97316'; // Marginal
      isBadLink = false;
    } else {
      finalColor = '#f87171'; // No Signal
      isBadLink = true;
    }
  }

  const dashArray = isBadLink ? '10, 10' : null;
  return { color: finalColor, dashArray, isBadLink };
};
