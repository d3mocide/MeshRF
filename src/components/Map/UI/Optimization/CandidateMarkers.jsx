import React from 'react';
import { MapMarker } from '../../MapContext';

const createRankedHtml = (rank) => `<div style="
  background:#60a5fa;
  width:24px;height:24px;border-radius:50%;
  border:2px solid #ffffff;
  display:flex;align-items:center;justify-content:center;
  color:#09090b;font-weight:800;font-family:monospace;font-size:12px;
  box-shadow:0 2px 10px rgba(96,165,250,0.65);
">${rank}</div>`;

const CandidateMarkers = ({ ghostNodes, setSelectedNode }) => {
  return (
    <>
      {ghostNodes.map((node, i) => (
        <MapMarker
          key={i}
          lat={node.lat}
          lng={node.lon}
          html={createRankedHtml(i + 1)}
          onClick={() => setSelectedNode(node)}
          popupHtml={`<strong>Best Signal #${i + 1}</strong><br/>Score: ${node.score}<div style="font-size:11px;opacity:.7;margin-top:2px">Click marker to inspect profile</div>`}
        />
      ))}
    </>
  );
};

export default CandidateMarkers;
