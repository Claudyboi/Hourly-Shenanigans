import React, { useState } from 'react';
import { 
  DollarSign, 
  UploadCloud, 
  Clock, 
  FileSpreadsheet, 
  Sparkles, 
  Info, 
  Layers,
  ArrowRight
} from 'lucide-react';

export default function BillableHoursTab() {
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);

  const handleFileDrop = (file: File) => {
    setSelectedFileName(file.name);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-7 flex flex-col gap-6 overflow-y-auto h-full">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold shadow-sm">
              <DollarSign size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-800">Billable Hours</h2>
                <span className="text-xs font-semibold px-2.5 py-0.5 bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200">
                  Tab 1 • Standing By
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Dedicated workspace for calculating, aggregating, and formatting billable hours for Google Sheets.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 flex items-center gap-1.5">
            <Sparkles size={14} className="text-amber-500" />
            <span>Ready for Instructions</span>
          </span>
        </div>
      </div>

      {/* Awaiting Instructions Welcome Hero */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-850 to-emerald-950 text-white rounded-xl p-6 shadow-sm border border-emerald-900/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-500/20 text-emerald-300 text-xs font-semibold border border-emerald-500/30">
            <Info size={14} />
            <span>Awaiting Workflow Rules</span>
          </div>
          <h3 className="text-lg font-bold text-white">
            This workspace is ready for your Billable Hours instructions
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Whenever you are ready, provide the rules for your billable hours workflow: which CSV file(s) to upload, which columns to extract or aggregate, the formula/logic to determine billable vs non-billable time, and the exact column layout for Google Sheets.
          </p>
        </div>

        <div className="shrink-0 bg-white/10 backdrop-blur-sm p-4 rounded-xl border border-white/10 text-xs space-y-2 w-full md:w-auto">
          <span className="text-emerald-300 font-bold block uppercase tracking-wider text-[10px]">What can be configured</span>
          <ul className="space-y-1 text-slate-200 text-xs">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>Billable vs Non-Billable task rules</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>Timelog hours minus unpaid breaks</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>Agent roster &amp; billable rate lookup</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>1-click copy formatted for Google Sheets</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Placeholder Upload & Layout Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Upload Drop Zone Card */}
        <div className="bg-slate-50/80 rounded-xl border border-slate-200 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                1
              </div>
              <h4 className="font-bold text-sm text-slate-800">Source File Upload</h4>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
              CSV / TSV
            </span>
          </div>

          <div
            className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all select-none ${
              isDragOver 
                ? 'border-emerald-500 bg-emerald-50' 
                : selectedFileName 
                  ? 'border-emerald-300 bg-emerald-50/40' 
                  : 'border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/20'
            }`}
            onClick={() => document.getElementById('billable-file-input')?.click()}
            onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              if (e.dataTransfer.files?.length) {
                handleFileDrop(e.dataTransfer.files[0]);
              }
            }}
          >
            <input
              type="file"
              id="billable-file-input"
              accept=".csv,.txt,.tsv"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  handleFileDrop(e.target.files[0]);
                }
              }}
            />
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
              <UploadCloud size={24} />
            </div>
            <span className="text-sm font-bold text-slate-700 truncate max-w-[280px]">
              {selectedFileName ? selectedFileName : 'Drop Billable Source CSV here'}
            </span>
            <span className="text-xs text-slate-400 mt-1">
              {selectedFileName ? 'File staged • Waiting for calculation rules' : 'Click to select or drag and drop a file'}
            </span>
          </div>

          {selectedFileName && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900 flex items-center justify-between">
              <span className="font-medium truncate">Selected: <strong>{selectedFileName}</strong></span>
              <button 
                onClick={(e) => { e.stopPropagation(); setSelectedFileName(''); }}
                className="text-xs text-emerald-700 hover:underline shrink-0 ml-2 font-semibold"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Expected Output Card */}
        <div className="bg-slate-50/80 rounded-xl border border-slate-200 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                2
              </div>
              <h4 className="font-bold text-sm text-slate-800">Target Google Sheet Output</h4>
            </div>
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Ready to map
            </span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3 flex-1 justify-center">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-100 shrink-0">
                <FileSpreadsheet size={20} />
              </div>
              <div className="space-y-1">
                <h5 className="font-bold text-xs text-slate-800">Paste Directly into Google Sheets</h5>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Once you specify your target column arrangement, this panel will generate the tab-separated (`\t`) dataset and an interactive preview table with a one-click <strong>Copy to Clipboard</strong> button.
                </p>
              </div>
            </div>

            <div className="mt-2 pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
              <Clock size={14} className="text-emerald-600 shrink-0" />
              <span>Prompt anytime with your instructions to activate this tab.</span>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
