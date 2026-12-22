import React from 'react';
import { useMapLibre } from '../MapContext';
import BatchNodesPanel from '../BatchNodesPanel';

const BatchNodesPanelWrapper = ({
  nodes,
  selectedNodes,
  onClear,
  onNodeSelect,
  forceMinimized = false,
}) => {
  const { map } = useMapLibre();

  const handleCenter = (node) => {
    if (map) {
      map.flyTo({ center: [node.lng, node.lat], zoom: 14.5, duration: 1200 });
    }
  };

  const handleNodeSelect = (node) => {
    handleCenter(node);
    if (onNodeSelect) onNodeSelect(node);
  };

  return (
    <BatchNodesPanel
      nodes={nodes}
      selectedNodes={selectedNodes}
      onCenter={handleCenter}
      onClear={onClear}
      onNodeSelect={handleNodeSelect}
      forceMinimized={forceMinimized}
    />
  );
};

export default BatchNodesPanelWrapper;
