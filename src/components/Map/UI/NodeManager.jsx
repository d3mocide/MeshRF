import React, { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, Play } from 'lucide-react';
import useSimulationStore from '../../../store/useSimulationStore';
import { parseNodeCSV, downloadNodeTemplate } from '../../../utils/csvImportExport';
import NodeListTable from './NodeListTable';
import AddNodeForm from './AddNodeForm';
import { Button, FieldLabel, Slider, useToast } from '../../ui';

const NodeManager = ({ selectedLocation }) => {
  const {
    nodes: simNodes,
    addNode,
    removeNode,
    startScan,
    isScanning,
    scanProgress,
    setNodes,
  } = useSimulationStore();
  const { toast } = useToast();
  const fileInputRef = useRef(null);
  const [isGreedy, setIsGreedy] = useState(false);
  const [targetCount, setTargetCount] = useState(3);

  const handleCSVImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const importedNodes = parseNodeCSV(event.target.result);
      if (importedNodes.length > 0) {
        setNodes(importedNodes);
        toast({
          type: 'success',
          title: 'Candidates Loaded',
          message: `Imported ${importedNodes.length} sites for Multi-Site analysis.`,
        });
      } else {
        toast({
          type: 'error',
          title: 'Import Failed',
          message: 'No valid candidate rows found in CSV.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = null;
  };

  const handleAdd = (lat, lon) => {
    addNode({
      lat,
      lon,
      height: 10,
      name: `Node ${simNodes.length + 1}`,
    });
  };

  const handleRunScan = () => {
    startScan(isGreedy ? targetCount : null);
  };

  const canRun = simNodes.length >= (isGreedy ? 1 : 2);

  return (
    <div className="flex flex-col">
      <AddNodeForm selectedLocation={selectedLocation} onAdd={handleAdd} />

      <div className="flex items-center gap-2 mb-3">
        <Button
          variant="secondary"
          size="xs"
          className="flex-1"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={12} />
          Import CSV
        </Button>
        <Button
          variant="ghost"
          size="xs"
          onClick={downloadNodeTemplate}
        >
          <FileSpreadsheet size={12} />
          Template
        </Button>
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept=".csv"
          onChange={handleCSVImport}
          aria-label="Import candidate sites CSV"
        />
      </div>

      <NodeListTable nodes={simNodes} onRemove={removeNode} />

      {/* Greedy Optimization Toggle */}
      <div className="p-2.5 rounded-[8px] bg-surface/60 border border-border mb-3 space-y-2">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isGreedy}
            onChange={(e) => setIsGreedy(e.target.checked)}
            onClick={(e) => e.stopPropagation()}
            className="accent-accent w-3.5 h-3.5 cursor-pointer"
          />
          <span className="text-xs font-semibold text-ink">
            Greedy Marginal-Gain Selection
          </span>
        </label>

        {isGreedy && (
          <div>
            <FieldLabel
              htmlFor="target-node-count"
              label="Target Site Count"
              value={targetCount}
            />
            <Slider
              id="target-node-count"
              ariaLabel="Target Node Count"
              min={1}
              max={Math.max(1, simNodes.length)}
              step={1}
              value={Math.min(targetCount, Math.max(1, simNodes.length))}
              onChange={(e) => setTargetCount(parseInt(e.target.value, 10))}
            />
          </div>
        )}
      </div>

      {isScanning ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-accent tabular-nums">
            <span>Scanning coverage…</span>
            <span>{Math.round(scanProgress)}%</span>
          </div>
          <div className="h-1.5 w-full bg-surface rounded-full overflow-hidden border border-border">
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${scanProgress}%` }}
            />
          </div>
        </div>
      ) : (
        <Button
          variant="primary"
          size="sm"
          className="w-full"
          disabled={!canRun}
          onClick={handleRunScan}
        >
          <Play size={13} />
          Run Site Analysis
        </Button>
      )}
    </div>
  );
};

export default NodeManager;
