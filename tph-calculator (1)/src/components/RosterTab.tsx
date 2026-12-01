import React, { useState, useMemo, useRef } from 'react';
import { 
  Users, 
  UploadCloud, 
  Search, 
  FileSpreadsheet, 
  Copy, 
  Check, 
  RotateCcw, 
  Download, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  Sparkles,
  ArrowUpDown,
  Filter,
  FileCheck,
  Maximize2,
  Minimize2,
  X
} from 'lucide-react';
import Papa from 'papaparse';
import { useRoster, RosterEntry } from '../lib/roster-store';

export default function RosterTab() {
  const { 
    state, 
    entries, 
    isCustom, 
    fileName, 
    uploadedAt, 
    detectedColumns, 
    totalCount, 
    parseAndSaveRosterCSV, 
    resetRosterToDefault 
  } = useRoster();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);

  // Filters and search
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [taskFilter, setTaskFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [sortField, setSortField] = useState<'name' | 'email' | 'role' | 'task' | 'id'>('name');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Derive distinct roles and tasks for filters
  const { distinctRoles, distinctTasks, seniorAgentCount, escalationsCount } = useMemo(() => {
    const roles = new Set<string>();
    const tasks = new Set<string>();
    let senior = 0;
    let escalations = 0;

    entries.forEach(e => {
      if (e.role) roles.add(e.role.trim());
      if (e.task) tasks.add(e.task.trim());

      const r = (e.role || '').toLowerCase();
      const t = (e.task || '').toLowerCase();
      if (r === 'senior agent') senior++;
      if (t === 'eng escalations' || t === 'payment ops') escalations++;
    });

    return {
      distinctRoles: Array.from(roles).sort(),
      distinctTasks: Array.from(tasks).sort(),
      seniorAgentCount: senior,
      escalationsCount: escalations
    };
  }, [entries]);

  const handleFileUpload = async (file: File) => {
    setIsProcessing(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const result = await parseAndSaveRosterCSV(file);
      if (result.success) {
        setUploadSuccess(`Successfully loaded ${result.count} roster entries from "${file.name}"!`);
        setCurrentPage(1);
        setTimeout(() => setUploadSuccess(null), 6000);
      } else {
        setUploadError(result.error || 'Failed to process CSV file.');
      }
    } catch (err: any) {
      setUploadError(err.message || 'An unexpected error occurred during CSV parsing.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileUpload(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleReset = () => {
    if (window.confirm('Reset to the default embedded company roster? Your custom uploaded CSV will be cleared from browser storage.')) {
      resetRosterToDefault();
      setUploadSuccess('Reset to default company roster.');
      setCurrentPage(1);
      setTimeout(() => setUploadSuccess(null), 4000);
    }
  };

  // Filtered & sorted entries
  const filteredEntries = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return entries.filter(entry => {
      const matchesSearch = 
        !term ||
        entry.name.toLowerCase().includes(term) ||
        entry.email.toLowerCase().includes(term) ||
        entry.id.toLowerCase().includes(term) ||
        entry.role.toLowerCase().includes(term) ||
        entry.task.toLowerCase().includes(term);

      const matchesRole = roleFilter === 'ALL' || entry.role.trim() === roleFilter;
      const matchesTask = taskFilter === 'ALL' || entry.task.trim() === taskFilter;

      return matchesSearch && matchesRole && matchesTask;
    }).sort((a, b) => {
      const valA = (a[sortField] || '').toLowerCase();
      const valB = (b[sortField] || '').toLowerCase();
      return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
    });
  }, [entries, searchTerm, roleFilter, taskFilter, sortField, sortAsc]);

  // Pagination
  const totalPages = Math.ceil(filteredEntries.length / pageSize) || 1;
  const paginatedEntries = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEntries.slice(start, start + pageSize);
  }, [filteredEntries, currentPage, pageSize]);

  // Copy as TSV for Google Sheets
  const handleCopyTSV = () => {
    const exportRows = filteredEntries.map(e => ({
      'Employee Number': e.id,
      'Name': e.name,
      'Flex Email': e.email,
      'Position': e.role,
      'Specialty 1': e.task
    }));

    const tsv = Papa.unparse(exportRows, { delimiter: '\t', header: true });
    navigator.clipboard.writeText(tsv);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Download CSV
  const handleDownloadCSV = () => {
    const exportRows = entries.map(e => ({
      'Employee Number': e.id,
      'Name': e.name,
      'Flex Email': e.email,
      'Position': e.role,
      'Specialty 1': e.task
    }));

    const csv = Papa.unparse(exportRows, { header: true });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', isCustom && fileName ? `Roster_${fileName}` : 'Master_Company_Roster.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSort = (field: 'name' | 'email' | 'role' | 'task' | 'id') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="flex flex-col gap-5 h-full overflow-y-auto pr-1">
      {/* Top Banner & Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                <Users size={26} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Master Roster Directory</h2>
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    isCustom 
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' 
                      : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                  }`}>
                    {isCustom ? 'Custom Upload Active' : 'Default Embedded Roster'}
                  </span>
                </div>
                <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-2xl">
                  Upload your team roster CSV here. All tabs—including <span className="text-emerald-300 font-semibold">Daily Prod (Columns J–R)</span>, <span className="text-blue-300 font-semibold">Timelogs</span>, <span className="text-blue-300 font-semibold">Breaklogs</span>, and <span className="text-blue-300 font-semibold">Zendesk TPH</span>—automatically draw employee mappings, roles, and tasks from this central store.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Roster Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={handleCopyTSV}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-white text-slate-800 hover:bg-slate-100 shadow transition-colors"
            >
              {copied ? <Check size={16} className="text-emerald-600" /> : <Copy size={16} className="text-slate-600" />}
              <span>{copied ? 'Copied TSV!' : 'Copy for Sheets'}</span>
            </button>

            <button
              onClick={handleDownloadCSV}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 transition-colors"
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>

            {isCustom && (
              <button
                onClick={handleReset}
                title="Restore default embedded roster"
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold bg-rose-950/60 text-rose-300 hover:bg-rose-900/80 border border-rose-800/60 transition-colors"
              >
                <RotateCcw size={15} />
                <span>Reset Default</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Indicators */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <FileCheck size={14} className="text-emerald-400" />
              <span>Active File: <strong>{fileName || 'embedded-roster-defaults'}</strong></span>
            </span>
            {uploadedAt && (
              <span className="text-slate-400">
                Uploaded: {uploadedAt}
              </span>
            )}
            {detectedColumns && (
              <div className="hidden md:flex items-center gap-1.5 text-slate-400">
                <span>Columns Detected:</span>
                {detectedColumns.emailCol && <span className="bg-slate-800 text-slate-200 px-1.5 py-0.5 rounded text-[11px] font-mono">{detectedColumns.emailCol}</span>}
                {detectedColumns.roleCol && <span className="bg-slate-800 text-slate-200 px-1.5 py-0.5 rounded text-[11px] font-mono">{detectedColumns.roleCol}</span>}
                {detectedColumns.taskCol && <span className="bg-slate-800 text-slate-200 px-1.5 py-0.5 rounded text-[11px] font-mono">{detectedColumns.taskCol}</span>}
              </div>
            )}
          </div>
          <span className="text-amber-400 font-semibold flex items-center gap-1">
            <Sparkles size={13} /> Persists across page reloads
          </span>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Total Agents</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-800 mt-2">{totalCount}</div>
          <div className="text-xs text-slate-400 mt-1">Available in all lookup maps</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="text-indigo-600 text-xs font-semibold uppercase tracking-wider flex items-center gap-1">
            <ShieldCheck size={14} /> Senior Agents
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-indigo-700 mt-2">{seniorAgentCount}</div>
          <div className="text-xs text-slate-500 mt-1">Gets Internal + SME + Replies</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="text-emerald-600 text-xs font-semibold uppercase tracking-wider">Escalations & Ops</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700 mt-2">{escalationsCount}</div>
          <div className="text-xs text-slate-500 mt-1">Eng Esc. / Payment Ops</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="text-amber-600 text-xs font-semibold uppercase tracking-wider">Unique Roles</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-amber-700 mt-2">{distinctRoles.length}</div>
          <div className="text-xs text-slate-500 mt-1">{distinctTasks.length} distinct tasks</div>
        </div>
      </div>

      {/* CSV Upload Zone */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <UploadCloud size={18} className="text-indigo-600" />
            Upload New Master Roster CSV
          </h3>
          <span className="text-xs text-slate-400">
            Expected headers: <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded">Flex Email</code>, <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded">Position</code> (Role), <code className="bg-slate-100 text-slate-700 px-1 py-0.5 rounded">Specialty 1</code> (Task)
          </span>
        </div>

        <input 
          type="file" 
          ref={fileInputRef} 
          accept=".csv,.tsv,.txt" 
          className="hidden" 
          onChange={handleFileChange} 
        />

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
            isDragOver 
              ? 'border-indigo-500 bg-indigo-50/80 scale-[0.99]' 
              : 'border-slate-300 bg-slate-50/50 hover:bg-indigo-50/30 hover:border-indigo-400'
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3 shadow-inner">
            <UploadCloud size={24} className={isProcessing ? 'animate-bounce' : ''} />
          </div>
          <p className="text-sm font-bold text-slate-700">
            {isProcessing ? 'Processing Master Roster...' : 'Drop your company Roster CSV here or click to browse'}
          </p>
          <p className="text-xs text-slate-400 mt-1 max-w-md">
            Instantly maps agent emails, roles, and tasks. Once uploaded, Daily Prod will automatically use this roster without asking you to upload it again!
          </p>
        </div>

        {/* Feedback messages */}
        {uploadError && (
          <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0 text-rose-600" />
            <span>{uploadError}</span>
          </div>
        )}

        {uploadSuccess && (
          <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
            <span>{uploadSuccess}</span>
          </div>
        )}
      </div>

      {/* Roster Data Preview Grid */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
        {/* Table controls */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                placeholder="Search by name, email, role, or ID..."
                className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 placeholder-slate-400"
              />
              {searchTerm && (
                <button 
                  onClick={() => setSearchTerm('')} 
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Filter by Role */}
            <div className="flex items-center gap-1.5 text-xs">
              <Filter size={13} className="text-slate-400" />
              <select
                value={roleFilter}
                onChange={(e) => { setRoleFilter(e.target.value); setCurrentPage(1); }}
                className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="ALL">All Roles ({distinctRoles.length})</option>
                {distinctRoles.map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            {/* Filter by Task */}
            <div className="flex items-center gap-1.5 text-xs">
              <select
                value={taskFilter}
                onChange={(e) => { setTaskFilter(e.target.value); setCurrentPage(1); }}
                className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="ALL">All Tasks ({distinctTasks.length})</option>
                {distinctTasks.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs text-slate-500">
            <span>
              Showing <strong>{filteredEntries.length}</strong> of <strong>{totalCount}</strong> agents
            </span>
            <button
              onClick={() => setIsModalOpen(true)}
              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
              title="Expand full screen"
            >
              <Maximize2 size={16} />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto max-h-[500px] border-b border-slate-100">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-100/80 sticky top-0 z-10 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 w-12 text-slate-400 font-mono">#</th>
                <th 
                  onClick={() => handleSort('id')} 
                  className="py-2.5 px-3 cursor-pointer hover:bg-slate-200/60 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Employee ID</span>
                    <ArrowUpDown size={12} className={sortField === 'id' ? 'text-indigo-600' : 'text-slate-400'} />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('name')} 
                  className="py-2.5 px-3 cursor-pointer hover:bg-slate-200/60 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Agent Name</span>
                    <ArrowUpDown size={12} className={sortField === 'name' ? 'text-indigo-600' : 'text-slate-400'} />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('email')} 
                  className="py-2.5 px-3 cursor-pointer hover:bg-slate-200/60 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Flex Email</span>
                    <ArrowUpDown size={12} className={sortField === 'email' ? 'text-indigo-600' : 'text-slate-400'} />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('role')} 
                  className="py-2.5 px-3 cursor-pointer hover:bg-slate-200/60 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Position / Role</span>
                    <ArrowUpDown size={12} className={sortField === 'role' ? 'text-indigo-600' : 'text-slate-400'} />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('task')} 
                  className="py-2.5 px-3 cursor-pointer hover:bg-slate-200/60 select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Specialty 1 / Task</span>
                    <ArrowUpDown size={12} className={sortField === 'task' ? 'text-indigo-600' : 'text-slate-400'} />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <p className="font-medium">No agents found matching your filter criteria.</p>
                    <p className="text-xs mt-1">Try clearing your search term or filters.</p>
                  </td>
                </tr>
              ) : (
                paginatedEntries.map((agent, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const isSenior = (agent.role || '').toLowerCase() === 'senior agent';
                  const isEscalation = 
                    (agent.task || '').toLowerCase() === 'eng escalations' || 
                    (agent.task || '').toLowerCase() === 'payment ops';

                  return (
                    <tr key={`${agent.email}-${globalIdx}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{globalIdx}</td>
                      <td className="py-2 px-3 font-mono text-slate-700 font-medium">
                        {agent.id || <span className="text-slate-300 italic">—</span>}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        {agent.name || <span className="text-slate-300 italic">—</span>}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600">
                        {agent.email || <span className="text-slate-300 italic">—</span>}
                      </td>
                      <td className="py-2 px-3">
                        {agent.role ? (
                          <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                            isSenior 
                              ? 'bg-indigo-100 text-indigo-800 border border-indigo-200' 
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {agent.role}
                          </span>
                        ) : (
                          <span className="text-slate-300 italic">—</span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        {agent.task ? (
                          <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                            isEscalation 
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' 
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {agent.task}
                          </span>
                        ) : (
                          <span className="text-slate-300 italic">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-3 bg-white flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
              className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-700 font-medium"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={500}>500</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span>Page {currentPage} of {totalPages}</span>
            <div className="flex gap-1">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:hover:bg-slate-100 rounded text-slate-700 font-bold transition-colors"
              >
                Previous
              </button>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:hover:bg-slate-100 rounded text-slate-700 font-bold transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Modal View */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Users size={18} className="text-indigo-600" />
                <h3 className="font-bold text-slate-800">Master Roster Directory (Fullscreen)</h3>
                <span className="text-xs text-slate-500">({filteredEntries.length} records)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyTSV}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg transition-colors"
                >
                  {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  <span>{copied ? 'Copied TSV' : 'Copy for Sheets'}</span>
                </button>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Table Content */}
            <div className="flex-1 overflow-auto p-4">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 sticky top-0 z-10 text-slate-600 font-bold">
                  <tr>
                    <th className="py-2.5 px-3 w-12 font-mono">#</th>
                    <th className="py-2.5 px-3">Employee ID</th>
                    <th className="py-2.5 px-3">Agent Name</th>
                    <th className="py-2.5 px-3">Flex Email</th>
                    <th className="py-2.5 px-3">Position / Role</th>
                    <th className="py-2.5 px-3">Specialty 1 / Task</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((agent, idx) => (
                    <tr key={`modal-${agent.email}-${idx}`} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                      <td className="py-2 px-3 font-mono font-medium">{agent.id || '—'}</td>
                      <td className="py-2 px-3 font-semibold text-slate-900">{agent.name || '—'}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{agent.email || '—'}</td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">{agent.role || '—'}</span>
                      </td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">{agent.task || '—'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
