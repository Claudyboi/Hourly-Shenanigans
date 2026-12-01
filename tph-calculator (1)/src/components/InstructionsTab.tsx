import React from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';

export default function InstructionsTab() {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 sm:p-8 overflow-y-auto h-full">
      <div className="max-w-3xl mx-auto space-y-8">
        
        {/* Header */}
        <div>
          <h2 className="text-2xl font-bold text-slate-800">How to Use This Tool</h2>
          <p className="text-slate-600 mt-2 leading-relaxed">
            This tool was created to make the hourly ECE TPH update process faster and easier for RTAs.
          </p>
          <p className="text-slate-600 mt-4 leading-relaxed">
            Previously, preparing the hourly TPH update required manually downloading and cleaning Timelogs, Breaklogs, and Zendesk agent comment data for all Flex agents. Since the raw reports include data from multiple companies and customers, the process also required filtering only ECE agents, dealing with inconsistent CSV formats, sorting dates, and manually adjusting incomplete log end times.
          </p>
          <p className="text-slate-600 mt-4 font-medium">
            This tool handles most of that work automatically. It dynamically maps inconsistent column headers into our strict 22-column template, filters out blank logins, and injects EST-formatted timestamps for missing logouts.
          </p>
        </div>

        {/* Timelogs and Breaklogs */}
        <section>
          <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
            <span className="bg-indigo-100 text-indigo-700 w-6 h-6 rounded-full flex items-center justify-center text-sm">1</span>
            Timelogs and Breaklogs
          </h3>
          <div className="bg-slate-50 rounded-lg p-5 border border-slate-100 space-y-3 text-sm text-slate-700">
            <p>Download the Timelog and Breaklog reports for the date or date range you need.</p>
            <p>Upload them to the web app. The tool will automatically:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>sort the records chronologically by date, then alphabetically by employee name</li>
              <li>standardize the output and filter out blank login/start rows</li>
              <li>by default, use the latest completed EST hour as the temporary end time for logs without a Logout/End time. You can also choose a specific <strong>manual EST hour</strong> (or edit the timestamp directly) in the top bar while keeping the same <code>DD MMM YYYY HH:00:00</code> format, or uncheck <strong>Fill missing Logout/End times</strong> to keep them blank</li>
            </ul>
            
            <div className="mt-5 bg-amber-50 border border-amber-200 rounded-lg p-4 flex gap-3 text-amber-900 shadow-sm">
              <AlertTriangle className="shrink-0 mt-0.5 text-amber-600" size={18} />
              <div>
                <strong className="block mb-1 text-amber-800">Important:</strong> 
                Before pasting updated data into the TPH Calculator, delete the existing records for the date you are updating. This prevents duplicate entries.
              </div>
            </div>
          </div>
        </section>

        {/* Zendesk */}
        <section>
          <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
            <span className="bg-indigo-100 text-indigo-700 w-6 h-6 rounded-full flex items-center justify-center text-sm">2</span>
            Zendesk Data
          </h3>
          <div className="bg-slate-50 rounded-lg p-5 border border-slate-100 space-y-3 text-sm text-slate-700">
            <p>
              Get the Zendesk report here:{' '}
              <a 
                href="https://getflex.zendesk.com/explore?brand_id=360002102693#/pivot-table/connection/9929971/report/264874421"
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 break-all font-medium"
              >
                Zendesk Explore Report <ExternalLink size={14} />
              </a>
            </p>
            <p>Set the report to the date you want to update, then export it as CSV.</p>
            <p className="leading-relaxed">
              Upload the CSV to the web app. Once processed, copy the output and paste it into the <strong>Tickets RD</strong> tab of:
              <br />
              <span className="inline-block mt-2 px-3 py-1.5 bg-white border border-slate-200 rounded font-mono text-xs shadow-sm">
                ECE/GetFlex | TPH Calculator - Sept 2026
              </span>
            </p>
          </div>
        </section>

        {/* Hourly Comments */}
        <section>
          <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
            <span className="bg-indigo-100 text-indigo-700 w-6 h-6 rounded-full flex items-center justify-center text-sm">3</span>
            Hourly Comments (Columns B to G for Google Sheets)
          </h3>
          <div className="bg-slate-50 rounded-lg p-5 border border-slate-100 space-y-3 text-sm text-slate-700">
            <p>
              Upload raw comment logs containing <code>Updater email</code>, <code>Update - Date</code>, <code>Update - Hour</code>, <code>Internal comments</code>, and <code>Public comments</code>.
            </p>
            <p>The tool automatically:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li><strong>Filters agents:</strong> Strictly includes only agent emails containing <code>.h@getflex.com</code>, <code>.e@getflex.com</code>, or <code>.t@getflex.com</code> to isolate company employees</li>
              <li>Groups and aggregates records by Date, Hour, and Agent Email</li>
              <li>Calculates <strong>Total Comments</strong> (Public comments + Internal comments)</li>
              <li>Maps exactly 6 columns in sequence matching Google Sheets: Col B (Email), Col C (Date), Col D (Blank for VLOOKUP formula), Col E (Hour 0–23), Col F (Total Comments), Col G (Public comments)</li>
              <li>Sorts 1st by Date ascending, 2nd by Agent Email alphabetically, and 3rd by Hour ascending</li>
            </ul>
            <p className="mt-2 text-xs text-slate-500">
              Use the default <strong>Data Only</strong> mode (unchecked Headers) to paste directly starting at cell <strong>B2</strong> in your sheet without overwriting column headers.
            </p>
          </div>
        </section>

        {/* Hourly Interval Tool */}
        <section>
          <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
            <span className="bg-indigo-100 text-indigo-700 w-6 h-6 rounded-full flex items-center justify-center text-sm">4</span>
            Hourly Interval Tracker (Columns B through N)
          </h3>
          <div className="bg-slate-50 rounded-lg p-5 border border-slate-100 text-sm text-slate-700 space-y-3">
            <p>
              Designed specifically for the <strong>Non BP Week Intervals</strong> Google Sheet, mapped strictly for pasting starting at <strong>Cell B</strong> (leaving pre-filled Column A Interval untouched).
            </p>
            <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-2 text-xs">
              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-indigo-700">
                2-Part Architecture &amp; Column Mapping
              </h4>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
                <li>
                  <strong>Part 1: Queue Volumes (Cols B–K):</strong> Drop Zendesk export (.csv / .txt). Automatically extracts 10 queue counts (Normal OCR, Priority OCR, FA Normal, FA Priority, EPF, Move in, IV, Disputes, P2P, Control Center). <em>Time column is strictly excluded when copying so it starts directly at Normal OCR.</em>
                </li>
                <li>
                  <strong>Part 2: Overwatch &amp; Backlog (Cols L–N):</strong> Paste Ctrl+A text from the Overwatch dashboard. Auto-calculates <strong>Column L: ZD Total Tickets</strong> (Unassigned General + Unassigned Priority), provides a manual input for <strong>Column M: Pending callback</strong>, and extracts <strong>Column N: Total Unsolved</strong>.
                </li>
                <li>
                  <strong>Master Row (Columns B–N):</strong> Click <strong>&quot;Copy Full Row (Cols B–N)&quot;</strong> to copy all 13 values in sequence and paste the entire interval across columns B to N at once in cell <strong>B2</strong> (or cell B for that specific hour)! Individual section copy buttons (B–K, L–N) are also available.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Daily Reports */}
        <section>
          <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
            <span className="bg-indigo-100 text-indigo-700 w-6 h-6 rounded-full flex items-center justify-center text-sm">5</span>
            Daily Reports & Daily Prod (Columns J through R)
          </h3>
          <div className="bg-slate-50 rounded-lg p-5 border border-slate-100 text-sm text-slate-700 space-y-3">
            <p>
              Dedicated workspace containing <strong>Timelogs</strong>, <strong>Breaklogs</strong>, <strong>Daily Prod</strong>, and <strong>Hourly Prod</strong>.
            </p>
            <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-2">
              <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider text-emerald-700">
                Daily Prod Workflow (Pasting starting at Cell J2)
              </h4>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600 text-xs">
                <li><strong>Upload 1 (Raw Agent Replies):</strong> Main CSV with <code>Updater email</code>, <code>Update - Date</code>, <code>Updater name</code>, <code>Public comments</code>, and <code>Internal comments</code>. Strictly filters for <code>.t@getflex</code>, <code>.e@getflex</code>, and <code>.h@getflex</code>.</li>
                <li><strong>Upload 2 (Roster CSV):</strong> Lookup CSV mapping <code>Flex Email</code> to <code>Position</code> (Role) and <code>Specialty 1</code> (Task).</li>
                <li><strong>Live Form Responses:</strong> Automatically connects to the published Google Sheet to count <code>SME - Manual</code> entries matching each agent email and date.</li>
                <li><strong>Total Comments Calculation (Column M):</strong>
                  <ul className="list-circle pl-4 mt-1 space-y-0.5 text-slate-500">
                    <li>IF <code>Role === "Senior Agent"</code>: Internal Comments + SME - Manual + Agent Replies</li>
                    <li>ELSE IF <code>Task === "Eng Escalations"</code> or <code>"Payment Ops"</code>: Internal Comments + Agent Replies</li>
                    <li>ELSE: Agent Replies</li>
                  </ul>
                </li>
                <li><strong>Output Columns (J to R):</strong> Assignee email, Ticket Update - Date, Assignee name, Total Comments, Internal Comments, SME - Manual, Agent Replies, Role, Task.</li>
                <li>Sorted 1st by <strong>Date (ascending)</strong> and 2nd by <strong>Email (alphabetically)</strong>.</li>
              </ul>
              <p className="text-[11px] text-slate-500 pt-1">
                Click <strong>"Copy Data for Google Sheets (J2)"</strong> with headers unchecked to paste directly into cell <strong>J2</strong> in your Google Sheet.
              </p>
            </div>
          </div>
        </section>

        {/* Master Roster Directory */}
        <section>
          <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
            <span className="bg-indigo-100 text-indigo-700 w-6 h-6 rounded-full flex items-center justify-center text-sm">6</span>
            Master Roster Directory (5th Tab)
          </h3>
          <div className="bg-slate-50 rounded-lg p-5 border border-slate-100 text-sm text-slate-700 space-y-3">
            <p>
              Instead of uploading your roster repeatedly, upload your company Roster CSV once in the <strong>Roster</strong> tab.
            </p>
            <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-2">
              <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider text-amber-700">
                Key Benefits & Capabilities
              </h4>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600 text-xs">
                <li><strong>Universal Auto-Fill:</strong> Daily Prod automatically links to this roster. When active, you only need to upload 1 file (Raw Agent Replies) in Daily Prod!</li>
                <li><strong>Local Storage Persistence:</strong> The roster is stored safely in your browser and persists across browser refreshes and tab switches.</li>
                <li><strong>Search & Filter Directory:</strong> Search by agent name, email, employee ID, role, or task with live counts of Senior Agents and Escalation Specialists.</li>
                <li><strong>One-Click Export:</strong> Easily copy formatted TSV for Google Sheets or download a clean roster backup at any time.</li>
                <li><strong>Default Fallback:</strong> If no custom CSV has been uploaded yet, the app automatically defaults to the company's verified employee base.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Summary */}
        <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-6 text-center shadow-sm">
          <p className="font-bold text-indigo-900 mb-3 uppercase tracking-wider text-xs">In short</p>
          <p className="text-indigo-800 font-bold flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-sm sm:text-base">
            <span>Download reports</span>
            <span className="text-indigo-400">→</span>
            <span>Upload to web app</span>
            <span className="text-indigo-400">→</span>
            <span>Copy output</span>
            <span className="text-indigo-400">→</span>
            <span>Paste into Calculator</span>
          </p>
        </div>
        
      </div>
    </div>
  );
}
