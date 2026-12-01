import React, { useState } from 'react';
import { 
  UploadCloud, 
  Copy, 
  Check, 
  RotateCcw, 
  Activity, 
  Layers, 
  Sparkles,
  Info
} from 'lucide-react';
import { processHourlyVolume, HourlyData } from '../lib/csv-processor';

export default function VolumeExtractorWidget() {
  // Part 1: Queue Volumes (Cols B-K)
  const [queueData, setQueueData] = useState<HourlyData | null>(null);
  const [queueFileName, setQueueFileName] = useState<string>('');
  const [isQueueDragOver, setIsQueueDragOver] = useState(false);

  // Part 2: Overwatch & Backlog (Cols L-N)
  const [overwatchText, setOverwatchText] = useState<string>('');
  const [unassignedPriority, setUnassignedPriority] = useState<number | ''>('');
  const [unassignedGeneral, setUnassignedGeneral] = useState<number | ''>('');
  const [zdTotal, setZdTotal] = useState<number | ''>('');
  const [pendingCallback, setPendingCallback] = useState<number | ''>('');
  const [totalUnsolved, setTotalUnsolved] = useState<number | ''>('');

  // Copy feedback states
  const [copyStatus, setCopyStatus] = useState<{
    fullRow?: boolean;
    queues?: boolean;
    overwatch?: boolean;
  }>({});

  // Trigger temporary copy indicator
  const setCopiedKey = (key: 'fullRow' | 'queues' | 'overwatch') => {
    setCopyStatus(prev => ({ ...prev, [key]: true }));
    setTimeout(() => {
      setCopyStatus(prev => ({ ...prev, [key]: false }));
    }, 2000);
  };

  // --- Handlers for Part 1: Queues ---
  const handleQueueFileUpload = async (file: File) => {
    try {
      const parsedData = await processHourlyVolume(file);
      setQueueData(parsedData);
      setQueueFileName(file.name);
    } catch {
      alert("Error parsing Zendesk export file. Please ensure it is a valid .csv or .txt file.");
    }
  };

  // --- Handlers for Part 2: Overwatch Text ---
  const handleOverwatchPaste = (text: string) => {
    setOverwatchText(text);
    if (!text.trim()) {
      setUnassignedPriority('');
      setUnassignedGeneral('');
      setZdTotal('');
      setTotalUnsolved('');
      return;
    }

    let parsedPriority = 0;
    let parsedGeneral = 0;
    let parsedUnsolved = 0;
    let hasPriority = false;
    let hasGeneral = false;
    let hasUnsolved = false;

    // Unassigned Priority: number before or after "unassigned priority"
    const pMatch = text.match(/(\d[\d,]*)\s*(?:\r?\n\s*)?unassigned priority/i) ||
                   text.match(/unassigned priority\s*(?:\r?\n\s*)?(\d[\d,]*)/i);
    if (pMatch) {
      parsedPriority = parseInt(pMatch[1].replace(/,/g, ''), 10) || 0;
      hasPriority = true;
    }

    // Unassigned General: number before or after "unassigned general"
    const gMatch = text.match(/(\d[\d,]*)\s*(?:\r?\n\s*)?unassigned general/i) ||
                   text.match(/unassigned general\s*(?:\r?\n\s*)?(\d[\d,]*)/i);
    if (gMatch) {
      parsedGeneral = parseInt(gMatch[1].replace(/,/g, ''), 10) || 0;
      hasGeneral = true;
    }

    // Total Unsolved: number before or after "unsolved"
    const uMatch = text.match(/(\d[\d,]*)\s*(?:\r?\n\s*)?unsolved/i) ||
                   text.match(/unsolved\s*(?:\r?\n\s*)?(\d[\d,]*)/i);
    if (uMatch) {
      parsedUnsolved = parseInt(uMatch[1].replace(/,/g, ''), 10) || 0;
      hasUnsolved = true;
    }

    if (hasPriority) setUnassignedPriority(parsedPriority);
    if (hasGeneral) setUnassignedGeneral(parsedGeneral);
    if (hasPriority || hasGeneral) {
      setZdTotal(parsedGeneral + parsedPriority);
    }
    if (hasUnsolved) setTotalUnsolved(parsedUnsolved);
  };

  // Recalculate zdTotal when priority or general are manually edited
  const updateGeneral = (val: number | '') => {
    setUnassignedGeneral(val);
    const g = typeof val === 'number' ? val : 0;
    const p = typeof unassignedPriority === 'number' ? unassignedPriority : 0;
    setZdTotal(g + p);
  };

  const updatePriority = (val: number | '') => {
    setUnassignedPriority(val);
    const g = typeof unassignedGeneral === 'number' ? unassignedGeneral : 0;
    const p = typeof val === 'number' ? val : 0;
    setZdTotal(g + p);
  };

  // --- Reset All Function ---
  const handleResetAll = () => {
    setQueueData(null);
    setQueueFileName('');
    setOverwatchText('');
    setUnassignedPriority('');
    setUnassignedGeneral('');
    setZdTotal('');
    setPendingCallback('');
    setTotalUnsolved('');
  };

  // --- Quick Example Data Loader ---
  const handleLoadSample = () => {
    setQueueData({
      time: '08:00:00',
      queues: {
        normalOcr: 0,
        priorityOcr: 0,
        faNormal: 0,
        faPriority: 0,
        epf: 0,
        moveIn: 0,
        iv: 0,
        disputes: 11,
        p2p: 0,
        controlCenter: 0
      }
    });
    setQueueFileName('sample_queue_export_08-00.csv');
    setUnassignedPriority(73);
    setUnassignedGeneral(256);
    setZdTotal(329);
    setPendingCallback(142);
    setTotalUnsolved(3197);
  };

  // --- Clipboard Copy Functions ---

  // Part 1 Copy: Columns B through K (10 values, NO TIME COLUMN)
  const copyQueuesOnly = async () => {
    if (!queueData) return;
    const q = queueData.queues;
    // Exactly 10 columns: B to K
    const tsv = [
      q.normalOcr,
      q.priorityOcr,
      q.faNormal,
      q.faPriority,
      q.epf,
      q.moveIn,
      q.iv,
      q.disputes,
      q.p2p,
      q.controlCenter
    ].join('\t');

    await navigator.clipboard.writeText(tsv);
    setCopiedKey('queues');
  };

  // Part 2 Copy: Columns L through N (3 values: Col L, Col M, Col N)
  const copyOverwatchOnly = async () => {
    const colL = zdTotal !== '' ? zdTotal : 0;
    const colM = pendingCallback !== '' ? pendingCallback : 0;
    const colN = totalUnsolved !== '' ? totalUnsolved : 0;
    const tsv = `${colL}\t${colM}\t${colN}`;

    await navigator.clipboard.writeText(tsv);
    setCopiedKey('overwatch');
  };

  // Master Copy: Columns B through N (13 columns in sequence: B–K + L–N)
  const copyFullRow = async () => {
    // Queues (B-K)
    const q = queueData?.queues || {
      normalOcr: 0, priorityOcr: 0, faNormal: 0, faPriority: 0,
      epf: 0, moveIn: 0, iv: 0, disputes: 0, p2p: 0, controlCenter: 0
    };
    const queuesPart = [
      q.normalOcr, q.priorityOcr, q.faNormal, q.faPriority,
      q.epf, q.moveIn, q.iv, q.disputes, q.p2p, q.controlCenter
    ];

    // Backlog (L-N)
    const colL = zdTotal !== '' ? zdTotal : 0;
    const colM = pendingCallback !== '' ? pendingCallback : 0;
    const colN = totalUnsolved !== '' ? totalUnsolved : 0;
    const overwatchPart = [colL, colM, colN];

    const fullRowTsv = [...queuesPart, ...overwatchPart].join('\t');
    await navigator.clipboard.writeText(fullRowTsv);
    setCopiedKey('fullRow');
  };

  const hasAnyData = !!queueData || zdTotal !== '' || pendingCallback !== '' || totalUnsolved !== '';

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-6 flex flex-col gap-6">
      
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-bold text-xl text-slate-800">Hourly Volumes &amp; Interval Tracker</h1>
            <span className="text-xs font-semibold px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded-md border border-indigo-200">
              Columns B–N (Cell B2)
            </span>
            <span className="text-xs font-medium px-2 py-0.5 bg-slate-100 text-slate-600 rounded">
              Non BP Week Intervals
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Combines Zendesk Queues (B–K) and Overwatch Backlog (L–N) into a single row for pasting starting at Cell B.
          </p>
        </div>

        {/* Global Toolbar */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleLoadSample}
            title="Load sample data to test clipboard and row mapping"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200"
          >
            <Sparkles size={14} className="text-amber-500" />
            <span>Load Example</span>
          </button>
          {hasAnyData && (
            <button
              onClick={handleResetAll}
              title="Reset all sections for next interval"
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors border border-rose-200"
            >
              <RotateCcw size={14} />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Master Row All-in-One Bar (Columns B through N) */}
      <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-xl p-4 shadow-md flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Layers size={18} />
            </div>
            <div>
              <h2 className="font-bold text-sm text-white flex items-center gap-2">
                <span>Master Row: Columns B through N (13 Columns)</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-semibold px-2 py-0.5 rounded border border-emerald-500/30">
                  Ready for Cell B
                </span>
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Pastes from <strong>Normal OCR (Col B)</strong> through <strong>Total Unsolved (Col N)</strong> in one single click.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={copyFullRow}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold shadow transition-all ${
                copyStatus.fullRow
                  ? 'bg-emerald-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white hover:shadow-lg'
              }`}
            >
              {copyStatus.fullRow ? <Check size={16} /> : <Copy size={16} />}
              <span>{copyStatus.fullRow ? 'Copied Full Row (B–N)!' : 'Copy Full Row (Cols B–N)'}</span>
            </button>
          </div>
        </div>

        {/* Live 13-Column Preview Strip */}
        <div className="overflow-x-auto rounded-lg bg-slate-950/70 border border-white/10 p-2">
          <table className="w-full text-xs text-center border-collapse">
            <thead>
              <tr className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">
                <th colSpan={10} className="px-2 py-1 bg-indigo-900/40 text-indigo-300 rounded-l border-r border-white/10">
                  Part 1: Queues (Cols B–K)
                </th>
                <th colSpan={3} className="px-2 py-1 bg-amber-900/40 text-amber-300 rounded-r">
                  Part 2: Backlog (Cols L–N)
                </th>
              </tr>
              <tr className="text-[9px] text-slate-300 font-semibold border-b border-white/10">
                {/* B-K */}
                <th className="px-1.5 py-1 text-indigo-200">B: Normal</th>
                <th className="px-1.5 py-1 text-indigo-200">C: Priority</th>
                <th className="px-1.5 py-1 text-indigo-200">D: FA Norm</th>
                <th className="px-1.5 py-1 text-indigo-200">E: FA Prio</th>
                <th className="px-1.5 py-1 text-indigo-200">F: EPF</th>
                <th className="px-1.5 py-1 text-indigo-200">G: Move In</th>
                <th className="px-1.5 py-1 text-indigo-200">H: IV</th>
                <th className="px-1.5 py-1 text-indigo-200">I: Disputes</th>
                <th className="px-1.5 py-1 text-indigo-200">J: P2P</th>
                <th className="px-1.5 py-1 text-indigo-200 border-r border-white/10">K: Control</th>
                {/* L-N */}
                <th className="px-1.5 py-1 text-amber-200">L: ZD Total</th>
                <th className="px-1.5 py-1 text-amber-200">M: Callback</th>
                <th className="px-1.5 py-1 text-amber-200">N: Unsolved</th>
              </tr>
            </thead>
            <tbody className="font-mono text-xs">
              <tr className="divide-x divide-white/10">
                {/* B-K values */}
                <td className="px-2 py-1.5 text-white">{queueData?.queues.normalOcr ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.priorityOcr ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.faNormal ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.faPriority ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.epf ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.moveIn ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.iv ?? 0}</td>
                <td className="px-2 py-1.5 text-rose-300 font-bold">{queueData?.queues.disputes ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.p2p ?? 0}</td>
                <td className="px-2 py-1.5 text-white">{queueData?.queues.controlCenter ?? 0}</td>

                {/* L-N values */}
                <td className="px-2 py-1.5 text-amber-300 font-bold">{zdTotal !== '' ? zdTotal : 0}</td>
                <td className="px-2 py-1.5 text-amber-200">{pendingCallback !== '' ? pendingCallback : 0}</td>
                <td className="px-2 py-1.5 text-amber-300 font-bold">{totalUnsolved !== '' ? totalUnsolved.toLocaleString() : 0}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Grid of the 2 Parts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* ---------------- PART 1: QUEUE VOLUMES (Cols B–K) ---------------- */}
        <div className="bg-slate-50/70 rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center">1</span>
                <h3 className="font-bold text-sm text-slate-800">Queue Volumes</h3>
                <span className="text-[10px] font-bold px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded">Cols B–K</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Upload Zendesk Export (.csv / .txt). <em>Time is excluded when copying</em> so it starts at Normal OCR.
              </p>
            </div>
            
            <button
              onClick={copyQueuesOnly}
              disabled={!queueData}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                copyStatus.queues ? 'bg-emerald-600 text-white' : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
              title="Copy 10 queue numbers for Cell B"
            >
              {copyStatus.queues ? <Check size={13} /> : <Copy size={13} />}
              <span>{copyStatus.queues ? 'Copied B–K' : 'Copy B–K'}</span>
            </button>
          </div>

          {/* Upload Zone */}
          <div
            className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer transition-colors select-none ${
              isQueueDragOver 
                ? 'border-indigo-500 bg-indigo-50' 
                : queueData 
                  ? 'border-emerald-300 bg-emerald-50/40' 
                  : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/30'
            }`}
            onClick={() => document.getElementById('queue-volume-file')?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsQueueDragOver(true); }}
            onDragLeave={() => setIsQueueDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsQueueDragOver(false);
              if (e.dataTransfer.files?.length) {
                handleQueueFileUpload(e.dataTransfer.files[0]);
              }
            }}
          >
            <input
              type="file"
              id="queue-volume-file"
              accept=".csv,.txt"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  handleQueueFileUpload(e.target.files[0]);
                }
              }}
            />
            <UploadCloud className={`w-6 h-6 mb-1 ${queueData ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className="text-xs font-bold text-slate-700 truncate max-w-[240px]">
              {queueFileName ? queueFileName : 'Drop Zendesk Export (.csv / .txt)'}
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5">
              {queueData ? `Hour detected: ${queueData.time}` : 'Click to browse file'}
            </span>
          </div>

          {/* Queue Counts Grid */}
          {queueData ? (
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
              <div className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2.5 py-1 border-b border-slate-200 flex justify-between">
                <span>Extracted Queues (10 Columns)</span>
                <span className="text-emerald-700">Time: {queueData.time}</span>
              </div>
              <div className="grid grid-cols-2 gap-px bg-slate-200 text-xs">
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">Normal OCR (B):</span>
                  <strong className="text-slate-800">{queueData.queues.normalOcr}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">Priority OCR (C):</span>
                  <strong className="text-slate-800">{queueData.queues.priorityOcr}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">FA Normal (D):</span>
                  <strong className="text-slate-800">{queueData.queues.faNormal}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">FA Priority (E):</span>
                  <strong className="text-slate-800">{queueData.queues.faPriority}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">EPF (F):</span>
                  <strong className="text-slate-800">{queueData.queues.epf}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">Move In (G):</span>
                  <strong className="text-slate-800">{queueData.queues.moveIn}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">IV (H):</span>
                  <strong className="text-slate-800">{queueData.queues.iv}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">Disputes (I):</span>
                  <strong className="text-rose-600 font-bold">{queueData.queues.disputes}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">P2P (J):</span>
                  <strong className="text-slate-800">{queueData.queues.p2p}</strong>
                </div>
                <div className="bg-white p-1.5 flex justify-between">
                  <span className="text-slate-500">Control Center (K):</span>
                  <strong className="text-slate-800">{queueData.queues.controlCenter}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 text-xs text-slate-400 bg-white rounded-lg border border-slate-200 border-dashed">
              Waiting for queue export upload
            </div>
          )}
        </div>

        {/* ---------------- PART 2: OVERWATCH & BACKLOG (Cols L–N) ---------------- */}
        <div className="bg-slate-50/70 rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-600 text-white text-[11px] font-bold flex items-center justify-center">2</span>
                <h3 className="font-bold text-sm text-slate-800">Overwatch &amp; Backlog</h3>
                <span className="text-[10px] font-bold px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded">Cols L–N</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Paste Ctrl+A text from Overwatch. Calculates ZD Total (L) and Unsolved (N).
              </p>
            </div>

            <button
              onClick={copyOverwatchOnly}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 ${
                copyStatus.overwatch ? 'bg-emerald-600 text-white' : 'bg-amber-600 hover:bg-amber-700 text-white'
              }`}
              title="Copy Columns L to N for Cell L"
            >
              {copyStatus.overwatch ? <Check size={13} /> : <Copy size={13} />}
              <span>{copyStatus.overwatch ? 'Copied L–N' : 'Copy L–N'}</span>
            </button>
          </div>

          {/* Paste Textarea */}
          <div className="relative">
            <textarea
              rows={3}
              value={overwatchText}
              onChange={(e) => handleOverwatchPaste(e.target.value)}
              placeholder="Click on Overwatch dashboard, press Ctrl+A, then paste here..."
              className="w-full text-xs font-mono p-2.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none text-slate-700"
            />
            {overwatchText && (
              <button
                onClick={() => handleOverwatchPaste('')}
                className="absolute top-2 right-2 text-[10px] text-slate-400 hover:text-slate-600 bg-white/80 px-1.5 py-0.5 rounded border border-slate-200"
              >
                Clear
              </button>
            )}
          </div>

          {/* Extracted Metrics & Input */}
          <div className="bg-white rounded-lg border border-slate-200 p-3 flex flex-col gap-2.5">
            {/* Calculation Row: Unassigned General + Priority = Col L */}
            <div className="bg-amber-50/70 rounded-lg p-2.5 border border-amber-200 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-amber-900 flex items-center gap-1">
                  <Activity size={13} className="text-amber-600" />
                  <span>Column L: ZD Total Tickets</span>
                </span>
                <span className="font-mono font-bold text-base text-amber-950">
                  {zdTotal !== '' ? zdTotal : 0}
                </span>
              </div>
              
              <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-amber-200/60">
                <div className="flex items-center gap-1">
                  <span>General:</span>
                  <input
                    type="number"
                    value={unassignedGeneral}
                    onChange={(e) => updateGeneral(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    placeholder="0"
                    className="w-16 px-1.5 py-0.5 text-xs font-mono font-bold rounded border border-slate-300 text-center"
                  />
                </div>
                <span>+</span>
                <div className="flex items-center gap-1">
                  <span>Priority:</span>
                  <input
                    type="number"
                    value={unassignedPriority}
                    onChange={(e) => updatePriority(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    placeholder="0"
                    className="w-16 px-1.5 py-0.5 text-xs font-mono font-bold rounded border border-slate-300 text-center"
                  />
                </div>
              </div>
            </div>

            {/* Column M: Pending callback Manual Input */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200">
              <div>
                <label htmlFor="pending-callback-input" className="block text-xs font-bold text-slate-800">
                  Column M: Pending callback
                </label>
                <span className="text-[10px] text-slate-500">Taken from external website</span>
              </div>
              <input
                id="pending-callback-input"
                type="number"
                value={pendingCallback}
                onChange={(e) => setPendingCallback(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                placeholder="e.g. 142"
                className="w-24 px-2 py-1 text-sm font-mono font-bold rounded border border-slate-300 text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Column N: Total Unsolved Extracted */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200">
              <div>
                <span className="block text-xs font-bold text-slate-800">Column N: Total Unsolved</span>
                <span className="text-[10px] text-slate-500">Extracted from Overwatch dashboard</span>
              </div>
              <input
                type="number"
                value={totalUnsolved}
                onChange={(e) => setTotalUnsolved(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                placeholder="e.g. 3197"
                className="w-24 px-2 py-1 text-sm font-mono font-bold rounded border border-slate-300 text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>
        </div>

      </div>

      {/* Paste & Google Sheet Quick Guide Footer */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex items-start gap-2">
          <Info size={16} className="text-indigo-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-bold text-slate-800">Direct Paste Guide: </span>
            Click <strong>Copy Full Row (Cols B–N)</strong> to paste the entire interval across columns B to N at once in cell <strong>B2</strong> (or cell B for that specific hour). 
            Column A (Interval, e.g. 8:00 AM) remains untouched.
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          <button
            onClick={copyQueuesOnly}
            disabled={!queueData}
            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded border border-slate-300 font-semibold text-[11px] disabled:opacity-40"
          >
            Copy B–K
          </button>
          <button
            onClick={copyOverwatchOnly}
            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded border border-slate-300 font-semibold text-[11px]"
          >
            Copy L–N
          </button>
        </div>
      </div>

    </div>
  );
}
