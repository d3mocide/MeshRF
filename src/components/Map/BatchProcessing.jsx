import React, { useRef, useState, useCallback } from 'react';
import { Upload, Download, FileSpreadsheet, Info, Trash2, Eye, EyeOff } from 'lucide-react';
import { useRF, GROUND_TYPES } from '../../context/RFContext';
import { toVariabilityParams } from '../../context/EnvironmentContext';
import { fetchElevationPath } from '../../utils/elevation';
import { analyzeLinkProfile, calculateLinkBudget, calculateBullingtonDiffraction } from '../../utils/rfMath';
import { parseBatchNodesCSV } from '../../utils/csvParser';
import { resolveNodeConfig } from '../../utils/nodeConfig';
import { csvEscape, downloadTextFile, downloadBatchNodesTemplate } from '../../utils/csvImportExport';
import { useWasmITM } from '../../hooks/useWasmITM';
import { Button, FieldLabel, Select, useToast } from '../ui';

/**
 * Elevation samples per link. ITM needs a denser profile to resolve terrain
 * (the backend uses 100 for the same reason); Bullington stays coarse so large
 * meshes remain quick.
 */
const PROFILE_SAMPLES = {
  bullington: 20,
  itm_wasm: 100,
};

const BatchProcessing = () => {
  const {
    batchNodes,
    setBatchNodes,
    showBatchPanel,
    setShowBatchPanel,
    freq,
    nodeConfigs,
    kFactor,
    clutterHeight,
    sf,
    bw,
    fadeMargin,
    groundType,
    climate,
    variability,
  } = useRF();

  const { toast } = useToast();
  const [showHelp, setShowHelp] = useState(false);
  const [batchModel, setBatchModel] = useState('bullington');
  const [progress, setProgress] = useState(null); // { done, total }
  const fileInputRef = useRef(null);

  const itmSelected = batchModel === 'itm_wasm';
  const { calculatePathLoss: calculateITM, isReady: itmReady } = useWasmITM(itmSelected);

  const analyzePair = useCallback(
    async (n1, n2, useITM) => {
      const samples = useITM ? PROFILE_SAMPLES.itm_wasm : PROFILE_SAMPLES.bullington;
      const profile = await fetchElevationPath(
        { lat: n1.lat, lng: n1.lng },
        { lat: n2.lat, lng: n2.lng },
        samples
      );

      if (!profile || profile.length < 2) return null;

      const cfgA = resolveNodeConfig(n1, nodeConfigs.A);
      const cfgB = resolveNodeConfig(n2, nodeConfigs.B);

      const analysis = analyzeLinkProfile(
        profile,
        freq,
        cfgA.antennaHeight,
        cfgB.antennaHeight,
        kFactor,
        clutterHeight
      );

      const distKm = profile[profile.length - 1].distance;

      let pathLossOverride = null;
      let excessLoss = 0;
      let modelUsed = 'Bullington';

      if (useITM) {
        try {
          const ground = GROUND_TYPES[groundType] || GROUND_TYPES['Average Ground'];
          const totalDistMeters = distKm * 1000;
          const loss = await calculateITM({
            elevationProfile: new Float32Array(profile.map((p) => p.elevation)),
            stepSizeMeters: totalDistMeters / (profile.length - 1),
            frequencyMHz: freq,
            txHeightM: cfgA.antennaHeight,
            rxHeightM: cfgB.antennaHeight,
            groundEpsilon: ground.epsilon,
            groundSigma: ground.sigma,
            climate,
            ...toVariabilityParams(variability),
          });

          if (Number.isFinite(loss)) {
            pathLossOverride = loss;
            modelUsed = `ITM ${variability.time}/${variability.loc}/${variability.sit}`;
          }
        } catch (e) {
          console.error('Batch ITM failed, falling back to Bullington', e);
        }
      }

      if (pathLossOverride === null) {
        excessLoss = analysis.profileWithStats
          ? calculateBullingtonDiffraction(
              analysis.profileWithStats,
              freq,
              cfgA.antennaHeight,
              cfgB.antennaHeight
            )
          : 0;
      }

      const budget = calculateLinkBudget({
        txPower: cfgA.txPower,
        txGain: cfgA.antennaGain,
        txLoss: cfgA.loss,
        rxGain: cfgB.antennaGain,
        rxLoss: cfgB.loss,
        distanceKm: distKm,
        freqMHz: freq,
        sf,
        bw,
        pathLossOverride,
        excessLoss,
        fadeMargin,
      });

      const status = analysis.isObstructed
        ? 'OBSTRUCTED'
        : budget.margin > 10
          ? 'GOOD'
          : 'MARGINAL';

      return [
        n1.name,
        n2.name,
        distKm.toFixed(3),
        status,
        analysis.linkQuality,
        budget.margin,
        analysis.minClearance,
        modelUsed,
        (pathLossOverride !== null ? pathLossOverride : budget.fspl + excessLoss).toFixed(2),
        cfgA.antennaHeight,
        cfgB.antennaHeight,
        cfgA.antennaGain,
        cfgB.antennaGain,
        cfgA.txPower,
      ];
    },
    [
      nodeConfigs,
      freq,
      kFactor,
      clutterHeight,
      sf,
      bw,
      fadeMargin,
      groundType,
      climate,
      variability,
      calculateITM,
    ]
  );

  const runMeshReport = useCallback(async () => {
    const useITM = batchModel === 'itm_wasm' && itmReady;
    const total = (batchNodes.length * (batchNodes.length - 1)) / 2;

    const header = [
      'Source',
      'Target',
      'Distance_km',
      'Status',
      'Quality',
      'Margin_dB',
      'Clearance_m',
      'Model',
      'PathLoss_dB',
      'TxHeight_m',
      'RxHeight_m',
      'TxGain_dBi',
      'RxGain_dBi',
      'TxPower_dBm',
    ];
    const rows = [header.join(',')];

    setProgress({ done: 0, total });
    let done = 0;

    for (let i = 0; i < batchNodes.length; i++) {
      for (let j = i + 1; j < batchNodes.length; j++) {
        const n1 = batchNodes[i];
        const n2 = batchNodes[j];

        try {
          const fields = await analyzePair(n1, n2, useITM);
          if (fields) rows.push(fields.map(csvEscape).join(','));
        } catch (e) {
          console.error('Batch Error', e);
          rows.push(
            [n1.name, n2.name, ...Array(header.length - 2).fill('ERR')]
              .map(csvEscape)
              .join(',')
          );
        }

        done += 1;
        setProgress({ done, total });
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    downloadTextFile(
      rows.join('\n'),
      `mesh_rf_analysis_${new Date().toISOString().slice(0, 10)}.csv`
    );
    setProgress(null);
    toast({
      type: 'success',
      title: 'Mesh Report Exported',
      message: `Analyzed ${total} node pairs.`,
    });
  }, [batchNodes, batchModel, itmReady, analyzePair, toast]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const newNodes = parseBatchNodesCSV(event.target.result);
        if (newNodes.length > 0) {
          setBatchNodes(newNodes);
          setShowBatchPanel(true);
          toast({
            type: 'success',
            title: 'Nodes Imported',
            message: `Loaded ${newNodes.length} sites from ${file.name}.`,
          });
        } else {
          toast({
            type: 'error',
            title: 'Import Failed',
            message: 'No valid nodes found in CSV.',
          });
        }
      } catch (err) {
        console.error('CSV Parse Error', err);
        toast({
          type: 'error',
          title: 'CSV Parse Error',
          message: 'Check that columns include Name, Lat, Lon.',
        });
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const perNodeConfigCount = batchNodes.filter((n) => n.config).length;

  return (
    <div className="space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold text-ink m-0">Batch Sites (CSV)</h3>
          <p className="text-[11px] text-ink-muted m-0 mt-0.5">
            Import sites for point-to-point checks or all-pairs mesh reports.
          </p>
        </div>
        <Button
          variant="ghost"
          size="iconSm"
          onClick={() => setShowHelp((prev) => !prev)}
          title="Batch import help"
          aria-label="Batch import help"
        >
          <Info size={14} className={showHelp ? 'text-accent' : undefined} />
        </Button>
      </div>

      {/* Inline Collapsible Guide */}
      {showHelp && (
        <div
          style={{ animation: 'meshrf-fade 0.15s ease-out' }}
          className="p-3 rounded-[8px] bg-surface border border-border-strong/50 text-xs text-ink-secondary space-y-1.5"
        >
          <div className="font-semibold text-ink">CSV Format</div>
          <ul className="list-disc pl-4 space-y-1 text-[11px] m-0">
            <li>
              Required: <code className="font-mono text-accent">Name, Lat, Lon</code>
            </li>
            <li>
              Optional per-node:{' '}
              <code className="font-mono">
                Antenna_Height, Antenna_Gain, TX_Power, Device, Antenna
              </code>
            </li>
            <li>Bullington is fast; ITM WASM matches Link Analysis on 100-pt profiles.</li>
          </ul>
        </div>
      )}

      {/* Import + Template Actions */}
      <div className="space-y-2">
        <input
          id="csv-upload"
          name="csv-upload"
          ref={fileInputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleFileChange}
        />
        <Button
          variant="subtle"
          size="sm"
          className="w-full"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={13} />
          Import Nodes CSV
        </Button>

        <button
          type="button"
          onClick={downloadBatchNodesTemplate}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium text-ink-muted hover:text-accent transition-colors cursor-pointer"
        >
          <FileSpreadsheet size={12} />
          Download CSV Template
        </button>
      </div>

      {/* Loaded Nodes Summary */}
      {batchNodes.length > 0 && (
        <div className="p-2.5 rounded-[8px] bg-surface border border-border space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-ink tabular-nums">
                {batchNodes.length} sites loaded
              </div>
              {perNodeConfigCount > 0 && (
                <div className="text-[11px] text-accent">
                  {perNodeConfigCount} with per-node config
                </div>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="iconSm"
                onClick={() => setShowBatchPanel(!showBatchPanel)}
                title={showBatchPanel ? 'Hide sites overlay' : 'Show sites overlay'}
                aria-label={showBatchPanel ? 'Hide sites overlay' : 'Show sites overlay'}
              >
                {showBatchPanel ? <EyeOff size={13} /> : <Eye size={13} />}
              </Button>
              <Button
                variant="ghost"
                size="iconSm"
                onClick={() => {
                  setBatchNodes([]);
                  setShowBatchPanel(false);
                }}
                title="Clear loaded sites"
                aria-label="Clear loaded sites"
                className="text-bad hover:text-bad"
              >
                <Trash2 size={13} />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Propagation Model & Export Report */}
      {batchNodes.length > 1 && (
        <div className="space-y-2.5 pt-2 border-t border-border">
          <div>
            <FieldLabel htmlFor="batch-model" label="Report Model" />
            <Select
              id="batch-model"
              value={batchModel}
              onChange={(e) => setBatchModel(e.target.value)}
              disabled={progress !== null}
            >
              <option value="bullington">Bullington (Fast · 20 pts)</option>
              <option value="itm_wasm">Longley-Rice ITM (Accurate · 100 pts)</option>
            </Select>
            <p className="text-[11px] text-ink-muted mt-1 m-0">
              {!itmSelected && 'FSPL + knife-edge diffraction.'}
              {itmSelected && itmReady && 'Terrain-aware WASM ITM matching Link Analysis.'}
              {itmSelected && !itmReady && (
                <span className="text-warn">Loading ITM engine…</span>
              )}
            </p>
          </div>

          <Button
            variant="primary"
            size="sm"
            className="w-full"
            disabled={progress !== null || (itmSelected && !itmReady)}
            onClick={async () => {
              const totalLinks = (batchNodes.length * (batchNodes.length - 1)) / 2;
              const modelNote = batchModel === 'itm_wasm' ? ' using ITM' : '';
              if (
                batchNodes.length > 20 &&
                !window.confirm(
                  `Analyze ${totalLinks} links${modelNote}? This may take a moment.`
                )
              ) {
                return;
              }
              try {
                await runMeshReport();
              } catch (e) {
                console.error('Mesh report failed', e);
                setProgress(null);
                toast({
                  type: 'error',
                  title: 'Mesh Report Failed',
                  message: 'See browser console for details.',
                });
              }
            }}
          >
            <Download size={13} />
            {progress
              ? `Analyzing ${progress.done}/${progress.total}…`
              : itmSelected && !itmReady
                ? 'Loading ITM Engine…'
                : 'Export Mesh Report (CSV)'}
          </Button>

          {progress && progress.total > 0 && (
            <div className="h-1.5 w-full bg-surface rounded-full overflow-hidden border border-border">
              <div
                className="h-full bg-accent transition-all duration-200"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BatchProcessing;
