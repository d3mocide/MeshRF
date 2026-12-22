import React, { useState } from 'react';
import LinkLayer from '../LinkLayer';
import LinkAnalysisPanel from '../LinkAnalysisPanel';

const LinkLayerManager = ({
  active,
  locked,
  nodes,
  setNodes,
  linkStats,
  setLinkStats,
  propagationSettings,
  setPropagationSettings,
  budget,
  distance,
  units,
  onManualClick,
}) => {
  const [hoverPoint, setHoverPoint] = useState(null);

  return (
    <>
      <LinkLayer
        nodes={nodes}
        setNodes={setNodes}
        linkStats={linkStats}
        setLinkStats={setLinkStats}
        active={active}
        locked={locked}
        propagationSettings={propagationSettings}
        onManualClick={onManualClick}
        hoverPoint={hoverPoint}
      />
      {nodes.length === 2 && (
        <LinkAnalysisPanel
          nodes={nodes}
          linkStats={linkStats}
          budget={budget}
          distance={distance}
          units={units}
          propagationSettings={propagationSettings}
          setPropagationSettings={setPropagationSettings}
          onHoverPoint={setHoverPoint}
        />
      )}
    </>
  );
};

export default LinkLayerManager;
