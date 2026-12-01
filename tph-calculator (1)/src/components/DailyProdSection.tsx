import React, { useState, useEffect, useMemo } from 'react';
import { 
  UploadCloud, 
  Table, 
  FileText, 
  Copy, 
  Check, 
  Search, 
  X, 
  Maximize2, 
  Minimize2, 
  FileSpreadsheet, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  ExternalLink,
  Users,
  MessageSquare
} from 'lucide-react';
import Papa from 'papaparse';
import { 
  processDailyProdWorkflow, 
  fetchLiveFormResponses, 
  FORM_RESPONSES_URL, 
  DailyProdWorkflowResult 
} from '../lib/csv-processor';
import { useRoster } from '../lib/roster-store';

interface DailyProdSectionProps {
  globalIncludeHeaders: boolean;
  onNavigateToRoster?: () => void;
}

export function DailyProdSection({ globalIncludeHeaders, onNavigateToRoster }: DailyProdSectionProps) {
  // Master roster from central store
  const { 
    entries: masterRosterEntries, 
    isCustom: isCustomRoster, 
    fileName: masterRosterFileName, 
    totalCount: masterRosterCount 
  } = useRoster();

  // Primary file upload: Raw Agent Replies (Main CSV)
  const [mainFile, setMainFile] = useState<File | null>(null);
  // Optional local files
  const [rosterFile, setRosterFile] = useState<File | null>(null);
  const [formResponsesFile, setFormResponsesFile] = useState<File | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Drag states
  const [isMainDragOver, setIsMainDragOver] = useState(false);

  // Live Form Responses fetch state (background)
  const [formResponsesStatus, setFormResponsesStatus] = useState<{
    loading: boolean;
    success: boolean;
    count: number;
    error?: string;
    dataMap?: Map<string, number>;
  }>({
    loading: false,
    success: false,
    count: 0
  });

  // Processing state
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [output, setOutput] = useState('');
  const [rows, setRows] = useState<Record<string, any>[] | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [resultStats, setResultStats] = useState<{
    rawCount?: number;
    filteredCount?: number;
    rosterMatches?: number;
    smeCount?: number;
  }>({});
  const [logs, setLogs] = useState<{ type: string; msg: string }[]>([]);
  const [copied, setCopied] = useState(false);

  // Interactive controls
  const [viewMode, setViewMode] = useState<'table' | 'tsv'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  // User prompt specifies: "A toggle switch to select between 'Data Only' (no headers, for pasting into an existing table) and 'Include Headers'."
  // Default to false (Data Only) for pasting into J2.
  const [localIncludeHeaders, setLocalIncludeHeaders] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState(false);

  // Prefetch live Form Responses on mount
  useEffect(() => {
    loadLiveFormResponses();
  }, []);

  const loadLiveFormResponses = async () => {
    setFormResponsesStatus(prev => ({ ...prev, loading: true, error: undefined }));
    try {
      const res = await fetchLiveFormResponses();
      if (res.success) {
        setFormResponsesStatus({
          loading: false,
          success: true,
          count: res.totalEntries,
          dataMap: res.data
        });
      } else {
        setFormResponsesStatus({
          loading: false,
          success: false,
          count: 0,
          error: res.error || 'Requires Google Workspace sign-in'
        });
      }
    } catch (err: any) {
      setFormResponsesStatus({
        loading: false,
        success: false,
        count: 0,
        error: err.message
      });
    }
  };

  // Recalculate TSV string when localIncludeHeaders or rows change
  useEffect(() => {
    if (rows && columns.length > 0) {
      const updatedTsv = Papa.unparse(rows, {
        delimiter: '\t',
        header: localIncludeHeaders,
        columns
      });
      setOutput(updatedTsv);
    }
  }, [localIncludeHeaders, rows, columns]);

  const addLog = (type: string, msg: string) => {
    setLogs(prev => [...prev, { type, msg }]);
  };

  const handleProcess = async () => {
    if (!mainFile) {
      addLog('ERROR', 'Raw Agent Replies CSV is required.');
      return;
    }

    setLogs([]);
    setStatus('processing');
    addLog('INFO', `Processing Main CSV: ${mainFile.name}...`);
    
    if (rosterFile) {
      addLog('INFO', `Using local override Roster CSV: ${rosterFile.name}...`);
    } else {
      addLog('INFO', `Using Central Master Roster: ${isCustomRoster ? (masterRosterFileName || 'Custom Upload') : 'Default Embedded'} (${masterRosterCount} agents)...`);
    }

    if (formResponsesFile) {
      addLog('INFO', `Using manual Form Responses CSV: ${formResponsesFile.name}...`);
    } else if (formResponsesStatus.success) {
      addLog('INFO', `Live Form Responses connected: ${formResponsesStatus.count} entries available.`);
    } else {
      addLog('INFO', `Live Google Sheet requires domain auth (SME count will default to 0).`);
    }

    const result: DailyProdWorkflowResult = await processDailyProdWorkflow(
      mainFile,
      rosterFile,
      localIncludeHeaders,
      formResponsesStatus.dataMap,
      masterRosterEntries,
      formResponsesFile
    );

    if (result.success) {
      setStatus('success');
      setOutput(result.tsvData || '');
      setRows(result.rows || null);
      setColumns(result.columns || []);
      setResultStats({
        rawCount: result.rawRowCount,
        filteredCount: result.filteredCount,
        rosterMatches: result.rosterMatchCount,
        smeCount: result.smeCount
      });
      setViewMode('table');
      addLog('OK', `Processed ${result.rawRowCount} raw rows.`);
      addLog('OK', `Filtered strictly to .t@getflex, .e@getflex, and .h@getflex agents.`);
      addLog('OK', `Generated ${result.rowCount} aggregated agent-date rows (Columns J to R).`);
      if (result.smeCount) {
        addLog('OK', `Matched ${result.smeCount} total SME - Manual entries from Form Responses.`);
      }
    } else {
      setStatus('error');
      addLog('ERROR', result.error || 'Failed to process files.');
    }
  };

  const handleCopy = () => {
    if (!output) return;
    navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Filtered rows for interactive preview table
  const filteredRows = useMemo(() => {
    if (!rows) return [];
    if (!searchTerm.trim()) return rows;
    const term = searchTerm.toLowerCase().trim();
    return rows.filter(row => {
      return Object.values(row).some(val => 
        String(val ?? '').toLowerCase().includes(term)
      );
    });
  }, [rows, searchTerm]);

  return (
    <>
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col h-full overflow-hidden transition-shadow hover:shadow-md">
        
        {/* Header */}
        <div className="bg-slate-50 p-4 border-b border-slate-200 flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-bold text-base text-slate-800">3. Daily Prod</h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded border border-emerald-200">
                Columns J–R (Cell J2)
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded border border-indigo-200">
                {isCustomRoster ? `Roster: ${masterRosterFileName}` : `Master Roster (${masterRosterCount})`}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Merges Raw Agent Replies with Master Roster and Form Responses. Mapped strictly for Columns J–R.
            </p>
          </div>
          {rows && (
            <button 
              onClick={() => setIsExpanded(true)}
              title="Expand table preview"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-md transition-colors"
            >
              <Maximize2 size={16} />
            </button>
          )}
        </div>

        {/* Card Body */}
        <div className="p-4 flex-1 flex flex-col gap-3 overflow-hidden">
          
          {/* Main Upload Zone: Raw Agent Replies (Main CSV) */}
          <div 
            className={`border-2 border-dashed rounded-xl p-3.5 flex flex-col items-center justify-center relative cursor-pointer transition-colors select-none ${
              isMainDragOver 
                ? 'border-indigo-500 bg-indigo-50/70' 
                : mainFile
                  ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/60'
                  : 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/30'
            }`}
            onClick={() => document.getElementById('daily-prod-main-file')?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsMainDragOver(true); }}
            onDragLeave={() => setIsMainDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsMainDragOver(false);
              if (e.dataTransfer.files?.length) {
                setMainFile(e.dataTransfer.files[0]);
                setStatus('idle');
                setOutput('');
                setRows(null);
              }
            }}
          >
            <input 
              type="file" 
              id="daily-prod-main-file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  setMainFile(e.target.files[0]);
                  setStatus('idle');
                  setOutput('');
                  setRows(null);
                }
              }}
            />
            <div className="flex items-center gap-1.5 mb-1">
              <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="text-xs font-bold text-slate-800">
                Raw Agent Replies (Main CSV)
              </span>
            </div>
            <span className="text-[11px] text-slate-600 truncate max-w-[260px] text-center font-medium">
              {mainFile ? mainFile.name : 'Drop Main CSV here or click to browse'}
            </span>
            <span className="text-[10px] text-slate-400 mt-0.5">
              {mainFile ? `${(mainFile.size / 1024).toFixed(1)} KB` : 'Headers: Updater email, Update - Date, Public / Internal comments'}
            </span>
          </div>

          {/* Optional Advanced / Fallback Inputs */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/60">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 flex items-center justify-between transition-colors select-none"
            >
              <span className="flex items-center gap-1.5">
                <span>Optional Fallback Files (Form Responses / Roster Override)</span>
                {(formResponsesFile || rosterFile) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                )}
              </span>
              <span className="text-slate-400 text-[10px] font-semibold">{showAdvanced ? 'Hide ▲' : 'Show ▼'}</span>
            </button>

            {showAdvanced && (
              <div className="p-3 border-t border-slate-200 bg-white flex flex-col gap-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* Optional Upload: Form Responses CSV */}
                  <div 
                    className={`border border-dashed rounded-lg p-2.5 flex flex-col items-center justify-center cursor-pointer transition-colors ${
                      formResponsesFile ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-300 hover:border-indigo-400 bg-slate-50'
                    }`}
                    onClick={() => document.getElementById('daily-prod-form-file')?.click()}
                  >
                    <input 
                      type="file" 
                      id="daily-prod-form-file"
                      accept=".csv"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          setFormResponsesFile(e.target.files[0]);
                        }
                      }}
                    />
                    <div className="flex items-center gap-1 mb-0.5">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                      <span className="text-[11px] font-semibold text-slate-700">Form Responses CSV</span>
                    </div>
                    <span className="text-[10px] text-slate-500 truncate max-w-[170px] text-center">
                      {formResponsesFile ? formResponsesFile.name : 'Upload if Google Sheet requires login'}
                    </span>
                    {formResponsesFile && (
                      <button 
                        onClick={(e) => { e.stopPropagation(); setFormResponsesFile(null); }}
                        className="text-[10px] text-rose-600 hover:underline mt-1 font-semibold"
                      >
                        Remove file
                      </button>
                    )}
                  </div>

                  {/* Optional Upload: Roster Override */}
                  <div 
                    className={`border border-dashed rounded-lg p-2.5 flex flex-col items-center justify-center cursor-pointer transition-colors ${
                      rosterFile ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-300 hover:border-indigo-400 bg-slate-50'
                    }`}
                    onClick={() => document.getElementById('daily-prod-roster-file')?.click()}
                  >
                    <input 
                      type="file" 
                      id="daily-prod-roster-file"
                      accept=".csv"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          setRosterFile(e.target.files[0]);
                        }
                      }}
                    />
                    <div className="flex items-center gap-1 mb-0.5">
                      <Users className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-[11px] font-semibold text-slate-700">Roster Override CSV</span>
                    </div>
                    <span className="text-[10px] text-slate-500 truncate max-w-[170px] text-center">
                      {rosterFile ? rosterFile.name : 'Defaults to Master Roster'}
                    </span>
                    {rosterFile && (
                      <button 
                        onClick={(e) => { e.stopPropagation(); setRosterFile(null); }}
                        className="text-[10px] text-rose-600 hover:underline mt-1 font-semibold"
                      >
                        Remove file
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-[10px] text-slate-500 bg-slate-50 rounded p-2 leading-relaxed border border-slate-200">
                  <strong className="text-slate-700">Tip for Live Sheet:</strong> In Google Sheets, go to <span className="font-mono bg-slate-200/60 px-1 rounded">File &gt; Share &gt; Publish to web &gt; Published content &amp; settings</span> and uncheck <span className="font-semibold">&quot;Require viewers to sign in with their getflex.com account&quot;</span> to enable automatic live fetching without uploading Form Responses.
                </div>
              </div>
            )}
          </div>

          {/* Action Row */}
          <div className="flex items-center gap-2">
            <button 
              onClick={handleProcess}
              disabled={!mainFile || status === 'processing'}
              className="flex-1 py-2.5 bg-indigo-600 text-white text-sm font-bold rounded-lg shadow-sm hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
            >
              {status === 'processing' ? 'Processing Data...' : 'Process Data'}
            </button>
          </div>

          {/* Console Logs */}
          {logs.length > 0 && status !== 'success' && (
            <div className="bg-slate-900 rounded-lg p-3 h-20 overflow-y-auto font-mono text-[11px] shrink-0">
              {logs.map((log, i) => (
                <div key={i} className="mb-0.5">
                  <span className={
                    log.type === 'INFO' ? 'text-blue-400 font-semibold' :
                    log.type === 'OK' ? 'text-green-400 font-semibold' :
                    log.type === 'WARN' ? 'text-amber-400 font-semibold' :
                    'text-red-400 font-semibold'
                  }>[{log.type}]</span> <span className="text-slate-300">{log.msg}</span>
                </div>
              ))}
            </div>
          )}

          {/* Success Dashboard & Preview */}
          {status === 'success' && (
            <div className="flex flex-col gap-2 flex-1 min-h-[220px] overflow-hidden">
              
              {/* Summary Stats Banner */}
              <div className="flex flex-wrap items-center justify-between text-xs bg-slate-100/80 px-2.5 py-1.5 rounded-lg border border-slate-200">
                <span className="text-slate-600 font-medium">
                  {resultStats.rawCount ? `Processed ${resultStats.rawCount} raw rows → ` : ''}
                  <strong className="text-slate-900 font-bold">{rows?.length || 0}</strong> records
                  {resultStats.smeCount !== undefined && resultStats.smeCount > 0 && (
                    <span className="text-emerald-700 font-medium ml-1.5">
                      ({resultStats.smeCount} SME)
                    </span>
                  )}
                </span>
                
                {/* Header Mode Toggle */}
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
                  <input 
                    type="checkbox"
                    checked={localIncludeHeaders}
                    onChange={(e) => setLocalIncludeHeaders(e.target.checked)}
                    className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300"
                  />
                  <span>Include Headers</span>
                </label>
              </div>

              {/* View Mode & Copy Toolbar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center bg-slate-100 p-0.5 rounded-md text-xs">
                  <button 
                    onClick={() => setViewMode('table')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                      viewMode === 'table' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Table size={13} /> Table
                  </button>
                  <button 
                    onClick={() => setViewMode('tsv')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                      viewMode === 'tsv' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <FileText size={13} /> TSV
                  </button>
                </div>

                <button 
                  onClick={handleCopy}
                  className={`text-xs flex items-center gap-1 font-bold px-3 py-1.5 rounded-md transition-colors shadow-xs ${
                    copied 
                      ? 'bg-emerald-600 text-white' 
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                  title={localIncludeHeaders ? "Copy table with headers" : "Copy tab-separated data for cell J2 (Data Only)"}
                >
                  {copied ? (
                    <><Check className="w-3.5 h-3.5" /> Copied!</>
                  ) : (
                    <><Copy className="w-3.5 h-3.5" /> Copy Data for Google Sheets (J2)</>
                  )}
                </button>
              </div>

              {/* View Content */}
              {viewMode === 'table' && rows ? (
                <div className="flex flex-col flex-1 border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                  {/* Search Bar */}
                  <div className="p-2 border-b border-slate-200 bg-white flex items-center gap-2">
                    <Search size={14} className="text-slate-400 shrink-0" />
                    <input 
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Filter by agent email, name, role, task, date..."
                      className="w-full text-xs bg-transparent focus:outline-none placeholder:text-slate-400"
                    />
                    {searchTerm && (
                      <button onClick={() => setSearchTerm('')} className="text-slate-400 hover:text-slate-600">
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  {/* Scrollable Data Table Preview */}
                  <div className="flex-1 overflow-auto max-h-[220px]">
                    <DailyProdPreviewTable rows={filteredRows} />
                  </div>
                  
                  {/* Table Footer */}
                  <div className="bg-white px-3 py-1 border-t border-slate-200 text-[11px] text-slate-500 flex justify-between">
                    <span>Showing {filteredRows.length} of {rows.length} rows</span>
                    <button 
                      onClick={() => setIsExpanded(true)} 
                      className="text-indigo-600 hover:underline flex items-center gap-1"
                    >
                      <span>Full screen</span>
                      <Maximize2 size={10} />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-100 px-3 py-1.5 border-b border-slate-200 flex justify-between items-center text-xs text-slate-600">
                    <span className="font-mono text-[11px]">Tab-Separated Values (Cols J to R)</span>
                    <span className="text-[11px] text-slate-400">
                      {localIncludeHeaders ? 'With Headers' : 'Data Only (Pastes at J2)'}
                    </span>
                  </div>
                  <textarea 
                    readOnly
                    value={output}
                    placeholder="Processed TSV output will appear here..."
                    className="w-full flex-1 p-3 font-mono text-xs text-slate-800 bg-slate-50 resize-none focus:outline-none min-h-[140px]"
                  />
                </div>
              )}

            </div>
          )}

        </div>
      </div>

      {/* Expanded Fullscreen Modal */}
      {isExpanded && rows && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 md:p-8 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-7xl h-[90vh] flex flex-col overflow-hidden">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="text-emerald-600 w-5 h-5" />
                <div>
                  <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                    Daily Prod Preview — Columns J through R
                    <span className="text-xs font-semibold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                      {rows.length} records
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Formatted for direct copy-paste into Google Sheets starting at cell J2
                  </p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <button 
                  onClick={handleCopy}
                  className={`text-xs flex items-center gap-1.5 font-bold px-4 py-2 rounded-lg transition-colors shadow-xs ${
                    copied 
                      ? 'bg-emerald-600 text-white' 
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {copied ? (
                    <><Check className="w-4 h-4" /> Copied for Sheets!</>
                  ) : (
                    <><Copy className="w-4 h-4" /> Copy Data for Google Sheets (J2)</>
                  )}
                </button>
                <button 
                  onClick={() => setIsExpanded(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <Minimize2 size={18} />
                </button>
              </div>
            </div>

            {/* Modal Toolbar */}
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
              <div className="flex items-center gap-2 flex-1 max-w-md">
                <Search size={16} className="text-slate-400 shrink-0" />
                <input 
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by email, date, name, role, task..."
                  className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')} className="text-slate-400 hover:text-slate-600">
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input 
                    type="checkbox"
                    checked={localIncludeHeaders}
                    onChange={(e) => setLocalIncludeHeaders(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300"
                  />
                  <span>Include Column Headers in Copy</span>
                </label>

                <div className="flex items-center bg-slate-100 p-0.5 rounded-md text-xs">
                  <button 
                    onClick={() => setViewMode('table')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-medium transition-colors ${
                      viewMode === 'table' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Table size={14} /> Table View
                  </button>
                  <button 
                    onClick={() => setViewMode('tsv')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded font-medium transition-colors ${
                      viewMode === 'tsv' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <FileText size={14} /> TSV View
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-auto p-4 bg-slate-50">
              {viewMode === 'table' ? (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                  <DailyProdPreviewTable rows={filteredRows} isFullscreen />
                </div>
              ) : (
                <textarea 
                  readOnly
                  value={output}
                  className="w-full h-full p-4 font-mono text-xs text-slate-800 bg-white border border-slate-200 rounded-lg resize-none focus:outline-none"
                />
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-xs text-slate-500">
              <span>Showing {filteredRows.length} of {rows.length} rows</span>
              <span>Sequence: J: Email, K: Date, L: Name, M: Total, N: Internal, O: SME, P: Replies, Q: Role, R: Task</span>
            </div>

          </div>
        </div>
      )}
    </>
  );
}

/**
 * Preview table specifically styled for Columns J through R
 */
function DailyProdPreviewTable({
  rows,
  isFullscreen = false
}: {
  rows: Record<string, any>[];
  isFullscreen?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-400">
        No records found matching your search.
      </div>
    );
  }

  const cols = [
    { key: 'Assignee email', label: 'Col J: Assignee email' },
    { key: 'Ticket Update - Date', label: 'Col K: Ticket Update - Date' },
    { key: 'Assignee name', label: 'Col L: Assignee name' },
    { key: 'Total Comments', label: 'Col M: Total Comments' },
    { key: 'Internal Comments', label: 'Col N: Internal Comments' },
    { key: 'SME - Manual', label: 'Col O: SME - Manual' },
    { key: 'Agent Replies', label: 'Col P: Agent Replies' },
    { key: 'Role', label: 'Col Q: Role' },
    { key: 'Task', label: 'Col R: Task' }
  ];

  return (
    <table className="w-full text-left border-collapse text-xs">
      <thead>
        <tr className="bg-slate-100/90 border-b border-slate-200 sticky top-0 z-10">
          <th className="p-2 font-mono text-[10px] text-slate-400 w-10 text-center border-r border-slate-200">#</th>
          {cols.map(c => (
            <th 
              key={c.key} 
              className={`p-2 font-bold text-slate-700 whitespace-nowrap border-r border-slate-200 last:border-r-0 ${
                c.key === 'Total Comments' ? 'bg-indigo-50/80 text-indigo-900' : ''
              }`}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
        {rows.slice(0, isFullscreen ? 500 : 80).map((row, idx) => (
          <tr key={idx} className="hover:bg-indigo-50/30 transition-colors">
            <td className="p-2 text-center text-slate-400 border-r border-slate-100 select-none text-[10px]">
              {idx + 1}
            </td>
            <td className="p-2 text-slate-800 border-r border-slate-100 truncate max-w-[180px]">
              {row['Assignee email']}
            </td>
            <td className="p-2 text-slate-600 border-r border-slate-100 whitespace-nowrap">
              {row['Ticket Update - Date']}
            </td>
            <td className="p-2 text-slate-700 border-r border-slate-100 truncate max-w-[140px]">
              {row['Assignee name'] || <span className="text-slate-300 italic">—</span>}
            </td>
            <td className="p-2 font-bold text-indigo-700 bg-indigo-50/40 border-r border-slate-100 text-center">
              {row['Total Comments']}
            </td>
            <td className="p-2 text-slate-600 border-r border-slate-100 text-center">
              {row['Internal Comments']}
            </td>
            <td className="p-2 text-slate-600 border-r border-slate-100 text-center">
              {row['SME - Manual'] > 0 ? (
                <span className="font-bold text-emerald-600">{row['SME - Manual']}</span>
              ) : (
                '0'
              )}
            </td>
            <td className="p-2 text-slate-600 border-r border-slate-100 text-center">
              {row['Agent Replies']}
            </td>
            <td className="p-2 text-slate-700 border-r border-slate-100 whitespace-nowrap">
              {row['Role'] ? (
                <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                  row['Role'].toLowerCase() === 'senior agent' 
                    ? 'bg-purple-100 text-purple-700 font-semibold' 
                    : 'bg-slate-100 text-slate-700'
                }`}>
                  {row['Role']}
                </span>
              ) : (
                <span className="text-slate-300 italic">—</span>
              )}
            </td>
            <td className="p-2 text-slate-700 whitespace-nowrap">
              {row['Task'] ? (
                <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                  ['eng escalations', 'payment ops'].includes(row['Task'].toLowerCase())
                    ? 'bg-amber-100 text-amber-800 font-semibold'
                    : 'bg-slate-100 text-slate-700'
                }`}>
                  {row['Task']}
                </span>
              ) : (
                <span className="text-slate-300 italic">—</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
