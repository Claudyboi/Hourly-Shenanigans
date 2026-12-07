import Papa from 'papaparse';
import { embeddedRoster } from './roster';
import { getActiveRosterState, getRosterLookupMaps, RosterEntry } from './roster-store';

export interface ProcessingResult {
  success: boolean;
  rowCount?: number;
  rawRowCount?: number;
  tsvData?: string;
  error?: string;
  rows?: Record<string, any>[];
  columns?: string[];
}

async function parseCSV(file: File): Promise<Record<string, any>[]> {
  const content = typeof file.text === 'function' ? await file.text() : file;
  return new Promise((resolve, reject) => {
    Papa.parse(content as any, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(results.errors[0].message));
        } else {
          resolve(results.data as Record<string, any>[]);
        }
      },
      error: (error) => {
        reject(error);
      },
    });
  });
}

export function getRoundedEstNowString(customHour?: number | string | null): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23'
  });
  
  const parts = formatter.formatToParts(new Date());
  const p: Record<string, string> = {};
  parts.forEach(part => p[part.type] = part.value);
  const currentHour = p.hour === '24' ? '00' : p.hour;
  const hourStr = (customHour !== undefined && customHour !== null && customHour !== '')
    ? String(customHour).padStart(2, '0')
    : currentHour;
  // Format: DD MMM YYYY HH:00:00 (e.g. 03 Sep 2026 14:00:00)
  return `${p.day} ${p.month} ${p.year} ${hourStr}:00:00`;
}

/**
 * Cleans numbers with unnecessary trailing zeroes (e.g., "24.000000000000000000" -> 24, "0.000000000000000000" -> 0)
 * which often come from Zendesk Explore or automated database exports.
 */
export function cleanTrailingZeroes(val: any): any {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  const s = String(val).trim();
  if (s === '') return '';
  
  // If it's a decimal number string like "0.000000000000000000" or "24.000000000000000000"
  if (/^-?\d+\.\d+$/.test(s)) {
    const num = Number(s);
    if (!isNaN(num)) {
      if (Number.isInteger(num)) return num;
      return parseFloat(num.toFixed(6));
    }
  }
  return s;
}

export async function processZendesk(file: File, includeHeaders: boolean): Promise<ProcessingResult> {
  try {
    const data = await parseCSV(file);
    const { emailToName } = getRosterLookupMaps();
    const processedRows: Record<string, any>[] = [];

    const getRowVal = (row: Record<string, any>, candidates: string[]): any => {
      const keys = Object.keys(row);
      for (const cand of candidates) {
        const key = keys.find(k => k.trim().toLowerCase() === cand.toLowerCase());
        if (key && row[key] !== undefined && row[key] !== null) {
          return row[key];
        }
      }
      return undefined;
    };

    const cleanMetric = (val: any): number => {
      if (val === null || val === undefined) return 0;
      const s = String(val).trim();
      if (!s) return 0;
      const num = Number(s.replace(/,/g, ''));
      if (isNaN(num)) return 0;
      return Number.isInteger(num) ? num : parseFloat(num.toFixed(4));
    };

    for (const row of data) {
      const rawEmail = String(getRowVal(row, ['updater email', 'email', 'agent email']) || row['Updater email'] || '').toLowerCase().trim();
      
      if (rawEmail.includes('.e@getflex')) {
        const mappedName = emailToName.get(rawEmail) || getRowVal(row, ['updater name', 'name', 'agent name']) || row['Updater name'] || rawEmail;
        const dateVal = getRowVal(row, ['update - date', 'update date', 'date']) || row['Update - Date'] || '';
        
        processedRows.push({
          'Updater name': mappedName,
          'Update - Date': dateVal,
          'Comments': cleanMetric(getRowVal(row, ['comments', 'total comments']) ?? row['Comments']),
          'Internal comments': cleanMetric(getRowVal(row, ['internal comments', 'internal comment', 'internal']) ?? row['Internal comments']),
          'Public comments': cleanMetric(getRowVal(row, ['public comments', 'public comment', 'public']) ?? row['Public comments']),
          'Tickets solved': cleanMetric(getRowVal(row, ['tickets solved', 'tickets closed', 'solved']) ?? row['Tickets solved']),
          'Agent comments': cleanMetric(getRowVal(row, ['agent comments', 'agent comment']) ?? row['Agent comments'])
        });
      }
    }

    processedRows.sort((a, b) => {
      const dateA = new Date(a['Update - Date'] || 0).getTime();
      const dateB = new Date(b['Update - Date'] || 0).getTime();
      
      if (dateA !== dateB) {
        return dateA - dateB;
      }
      
      return String(a['Updater name']).localeCompare(String(b['Updater name']));
    });

    const columns = ['Updater name', 'Update - Date', 'Comments', 'Internal comments', 'Public comments', 'Tickets solved', 'Agent comments'];

    const tsvString = Papa.unparse(processedRows, {
      delimiter: '\t',
      header: includeHeaders,
      columns
    });

    return {
      success: true,
      rawRowCount: data.length,
      rowCount: processedRows.length,
      tsvData: tsvString,
      rows: processedRows,
      columns
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function processTimelogs(
  file: File,
  includeHeaders: boolean,
  autoFillMissingEnd: boolean = true,
  customEndTime?: string
): Promise<ProcessingResult> {
  try {
    const rawData = await parseCSV(file);
    if (!rawData.length) {
      throw new Error("File is empty or invalid.");
    }

    const targetColumns = [
      'Employee Number', 'Employee', 'Team', 'Account', 'Date',
      'Schedule (Start)', 'Schedule (End)', 'Working Hrs', 'Late',
      'Undertime', 'Absent', 'Lunch', 'Log In', 'Log Out',
      'Login Hours', 'Status', 'Dispute Note', 'Note',
      'Modified Time', 'Modified User', 'OT Filed', 'Error Checking'
    ];

    // Configuration dictionary of header aliases in order of priority
    const priorityAliases: Record<string, string[]> = {
      'Employee Number': ['employee number', 'emp id', 'emp no'],
      'Employee': ['employee', 'name', 'agent name', 'employee name'],
      'Team': ['team', 'department'],
      'Account': ['account', 'client'],
      'Date': ['date', 'log date'],
      'Schedule (Start)': ['schedule (start)', 'shift start'],
      'Schedule (End)': ['schedule (end)', 'shift end'],
      'Working Hrs': ['working hrs', 'working hours', 'hours'],
      'Late': ['late'],
      'Undertime': ['undertime'],
      'Absent': ['absent'],
      'Lunch': ['lunch', 'break'],
      'Log In': ['log in', 'login', 'start time'],
      'Log Out': ['log out', 'logout', 'end time'],
      'Login Hours': ['login hours'],
      'Status': ['status'],
      'Dispute Note': ['dispute note'],
      'Note': ['note', 'notes'],
      'Modified Time': ['modified time'],
      'Modified User': ['modified user'],
      'OT Filed': ['ot filed'],
      'Error Checking': ['error checking']
    };

    // Build header mapping from the first row
    const rawHeaders = Object.keys(rawData[0]);
    const headerMapping: Record<string, string> = {};
    
    // For each target column, find the first matching alias in the raw headers
    for (const targetKey of targetColumns) {
      const aliases = priorityAliases[targetKey] || [];
      for (const alias of aliases) {
        const matchedHeader = rawHeaders.find(h => h.toLowerCase().trim() === alias);
        if (matchedHeader) {
          headerMapping[matchedHeader] = targetKey;
          break; // Stop looking once we found the highest priority match
        }
      }
    }

    // Generate EST fallback time (manual override or rounded down to nearest current EST hour)
    const estFallbackTime = (customEndTime && customEndTime.trim())
      ? customEndTime.trim()
      : getRoundedEstNowString();

    const processedData: Record<string, any>[] = [];

    for (const row of rawData) {
      const mappedRow: Record<string, any> = {};
      
      // Initialize with empty strings for all target columns
      targetColumns.forEach(tc => mappedRow[tc] = "");

      // Map values
      Object.keys(row).forEach(rawKey => {
        const targetKey = headerMapping[rawKey];
        if (targetKey) {
          mappedRow[targetKey] = row[rawKey] === null || row[rawKey] === undefined ? "" : String(row[rawKey]).trim();
        }
      });

      // Mandatory filtering: Skip if Log In is empty
      if (!mappedRow['Log In']) {
        continue;
      }

      // EST Time Injection for missing Log Out (only when autoFillMissingEnd is enabled)
      if (!mappedRow['Log Out']) {
        mappedRow['Log Out'] = autoFillMissingEnd ? estFallbackTime : "";
      }

      processedData.push(mappedRow);
    }

    // Sort: Primary by Date, Secondary by Employee
    processedData.sort((a, b) => {
      const dateA = new Date(a['Date'] || 0).getTime();
      const dateB = new Date(b['Date'] || 0).getTime();
      
      if (dateA !== dateB) {
        return dateA - dateB;
      }
      
      const empA = (a['Employee'] || "").toLowerCase();
      const empB = (b['Employee'] || "").toLowerCase();
      return empA.localeCompare(empB);
    });

    // Export as TSV enforcing target columns
    const tsvString = Papa.unparse(processedData, {
      delimiter: '\t',
      header: includeHeaders,
      columns: targetColumns
    });

    return {
      success: true,
      rawRowCount: rawData.length,
      rowCount: processedData.length,
      tsvData: tsvString,
      rows: processedData,
      columns: targetColumns
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function processBreaklogs(
  file: File,
  includeHeaders: boolean,
  autoFillMissingEnd: boolean = true,
  customEndTime?: string
): Promise<ProcessingResult> {
  try {
    const rawData = await parseCSV(file);
    if (!rawData.length) {
      throw new Error("File is empty or invalid.");
    }

    const estFallbackTime = (customEndTime && customEndTime.trim())
      ? customEndTime.trim()
      : getRoundedEstNowString();

    // 1. Mandatory filtering: Discard rows where Start time or Date is missing/empty
    const validRows: Record<string, any>[] = [];

    for (const row of rawData) {
      const startVal = row['Start'] || row['Start Time'] || row['Log In'] || row['Date'];
      if (!startVal || String(startVal).trim() === '') {
        continue;
      }

      // 2. Data Cleansing & EST Time Injection for missing End times
      const endKey = 'End' in row ? 'End' : ('End Time' in row ? 'End Time' : ('Log Out' in row ? 'Log Out' : 'End'));
      const endVal = row[endKey];
      if (!endVal || String(endVal).trim() === '') {
        row[endKey] = autoFillMissingEnd ? estFallbackTime : '';
      }

      validRows.push(row);
    }

    // 3. Sorting: Primary Chronological by Date, Secondary Alphabetical by Employee
    validRows.sort((a, b) => {
      const rawDateA = a['Date'] || a['Start'] || a['Start Time'] || 0;
      const rawDateB = b['Date'] || b['Start'] || b['Start Time'] || 0;

      const dateA = new Date(rawDateA).getTime();
      const dateB = new Date(rawDateB).getTime();
      
      if (!isNaN(dateA) && !isNaN(dateB) && dateA !== dateB) {
        return dateA - dateB;
      }
      
      const nameA = String(a['Employee'] || a['Name'] || a['Employee Name'] || a['Agent Name'] || '').toLowerCase().trim();
      const nameB = String(b['Employee'] || b['Name'] || b['Employee Name'] || b['Agent Name'] || '').toLowerCase().trim();
      return nameA.localeCompare(nameB);
    });

    // 4. Column selection: Enforce 'Tracked Time (Hours)' as the final column
    // The raw Hubstaff/RTA CSV contains trailing device columns (e.g., 'Break Start Device' = 'web', 'Break End Device')
    // which should NOT be included in the Google Sheets export.
    const rawHeaders = validRows.length > 0 ? Object.keys(validRows[0]) : [];
    const trackedTimeIndex = rawHeaders.findIndex(h => {
      const norm = h.toLowerCase().trim();
      return norm === 'tracked time (hours)' || norm === 'tracked time (hrs)' || norm.startsWith('tracked time');
    });

    let targetColumns: string[] = [];
    if (trackedTimeIndex !== -1) {
      targetColumns = rawHeaders.slice(0, trackedTimeIndex + 1);
    } else {
      targetColumns = rawHeaders;
    }

    // Explicitly exclude any remaining device columns
    targetColumns = targetColumns.filter(h => {
      const norm = h.toLowerCase().trim();
      return !norm.includes('device');
    });

    // Map rows strictly to targetColumns so trailing columns (like Break Start Device) are dropped
    const cleanedRows = validRows.map(row => {
      const mappedRow: Record<string, any> = {};
      for (const col of targetColumns) {
        mappedRow[col] = row[col] !== undefined && row[col] !== null ? row[col] : '';
      }
      return mappedRow;
    });

    const tsvString = Papa.unparse(cleanedRows, {
      delimiter: '\t',
      header: includeHeaders,
      columns: targetColumns
    });

    return {
      success: true,
      rawRowCount: rawData.length,
      rowCount: cleanedRows.length,
      tsvData: tsvString,
      rows: cleanedRows,
      columns: targetColumns
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11
};

function parseDateOnlyParts(rawDate: string): { year: number; month: number; day: number } | null {
  const s = rawDate.trim();
  if (!s) return null;

  // DD MMM YYYY (e.g. 07 Dec 2026)
  let m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (m) {
    const mon = MONTH_MAP[m[2].toLowerCase()];
    if (mon !== undefined) {
      return { year: Number(m[3]), month: mon, day: Number(m[1]) };
    }
  }

  // MMM DD, YYYY (e.g. Dec 07, 2026)
  m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) {
    const mon = MONTH_MAP[m[1].toLowerCase()];
    if (mon !== undefined) {
      return { year: Number(m[3]), month: mon, day: Number(m[2]) };
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD
  m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
  }

  // MM/DD/YYYY
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    return { year: Number(m[3]), month: Number(m[1]) - 1, day: Number(m[2]) };
  }

  return null;
}

function parseTimeParts(rawTime: string): { hour: number; minute: number; second: number } | null {
  const m = rawTime.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(AM|PM)?$/i);
  if (!m) return null;

  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const second = m[3] ? Number(m[3]) : 0;
  const ampm = m[4]?.toUpperCase();

  if (ampm === 'AM' && hour === 12) hour = 0;
  else if (ampm === 'PM' && hour < 12) hour += 12;

  if (hour > 23 || minute > 59 || second > 59) return null;
  return { hour, minute, second };
}

/**
 * Parses break timestamps deterministically into UTC wall-clock ms so comparisons
 * and duration differences are unaffected by the user's browser timezone.
 */
function parseBreakTimestampMs(rawVal: any, fallbackDateStr?: string): number | null {
  if (rawVal === null || rawVal === undefined) return null;
  const s = String(rawVal).trim().replace(/\s+(?:EST|EDT)$/i, '');
  if (!s) return null;

  // 1. DD MMM YYYY HH:MM(:SS)? (AM/PM)?
  let m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)$/i);
  if (m) {
    const mon = MONTH_MAP[m[2].toLowerCase()];
    const t = parseTimeParts(m[4]);
    if (mon !== undefined && t) {
      return Date.UTC(Number(m[3]), mon, Number(m[1]), t.hour, t.minute, t.second);
    }
  }

  // 2. MMM DD, YYYY HH:MM(:SS)? (AM/PM)?
  m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)$/i);
  if (m) {
    const mon = MONTH_MAP[m[1].toLowerCase()];
    const t = parseTimeParts(m[4]);
    if (mon !== undefined && t) {
      return Date.UTC(Number(m[3]), mon, Number(m[2]), t.hour, t.minute, t.second);
    }
  }

  // 3. YYYY-MM-DD[T ]HH:MM(:SS)?
  m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:\s*[AP]M)?)$/i);
  if (m) {
    const t = parseTimeParts(m[4]);
    if (t) {
      return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), t.hour, t.minute, t.second);
    }
  }

  // 4. MM/DD/YYYY HH:MM(:SS)? (AM/PM)?
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[,\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)$/i);
  if (m) {
    const t = parseTimeParts(m[4]);
    if (t) {
      return Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), t.hour, t.minute, t.second);
    }
  }

  // 5. Time-only value combined with fallbackDateStr (e.g., row['Date'])
  const timeOnly = parseTimeParts(s);
  if (timeOnly && fallbackDateStr) {
    const d = parseDateOnlyParts(fallbackDateStr);
    if (d) {
      return Date.UTC(d.year, d.month, d.day, timeOnly.hour, timeOnly.minute, timeOnly.second);
    }
  }

  // 6. Fallback native parse
  const fallback = new Date(s).getTime();
  return isNaN(fallback) ? null : fallback;
}

export async function processBreaklogsCutoff(
  file: File,
  includeHeaders: boolean,
  autoFillMissingEnd: boolean = true,
  customEndTime?: string
): Promise<ProcessingResult> {
  try {
    const rawData = await parseCSV(file);
    if (!rawData.length) {
      throw new Error("File is empty or invalid.");
    }

    const cutoffTimeStr = (customEndTime && customEndTime.trim())
      ? customEndTime.trim()
      : getRoundedEstNowString();

    const cutoffMs = parseBreakTimestampMs(cutoffTimeStr);
    if (cutoffMs === null) {
      throw new Error(`Invalid cutoff time format: "${cutoffTimeStr}". Expected format like "07 Dec 2026 05:00:00".`);
    }

    const rawHeaders = Object.keys(rawData[0] || {});
    const trackedTimeHeader = rawHeaders.find(h => {
      const norm = h.toLowerCase().trim();
      return norm === 'tracked time (hours)' || norm === 'tracked time (hrs)' || norm.startsWith('tracked time');
    });

    const validRows: Record<string, any>[] = [];

    for (const row of rawData) {
      const startKey = 'Start' in row ? 'Start' : ('Start Time' in row ? 'Start Time' : ('Log In' in row ? 'Log In' : 'Date'));
      const rawStartVal = row[startKey];
      if (!rawStartVal || String(rawStartVal).trim() === '') {
        continue;
      }

      const rowDateStr = row['Date'] ? String(row['Date']).trim() : cutoffTimeStr;
      const startMs = parseBreakTimestampMs(rawStartVal, rowDateStr);

      // Remove breaks that started after the selected cutoff time
      if (startMs !== null && startMs > cutoffMs) {
        continue;
      }

      const endKey = 'End' in row ? 'End' : ('End Time' in row ? 'End Time' : ('Log Out' in row ? 'Log Out' : 'End'));
      const rawEndVal = row[endKey];
      const hasEndVal = rawEndVal !== undefined && rawEndVal !== null && String(rawEndVal).trim() !== '';

      let shouldCapToCutoff = false;

      if (!hasEndVal) {
        // Ongoing break (no End time yet)
        if (autoFillMissingEnd) {
          row[endKey] = cutoffTimeStr;
          shouldCapToCutoff = true;
        } else {
          row[endKey] = '';
        }
      } else {
        const endMs = parseBreakTimestampMs(rawEndVal, rowDateStr);
        // Crossed break: started at/before cutoff, ended after cutoff
        if (endMs !== null && endMs > cutoffMs) {
          row[endKey] = cutoffTimeStr;
          shouldCapToCutoff = true;
        }
      }

      // Recalculate Tracked Time (Hours) when End was set/capped to the selected cutoff time (limit to 2 decimals)
      if (shouldCapToCutoff && trackedTimeHeader && startMs !== null) {
        const diffHours = Math.max(0, (cutoffMs - startMs) / 3600000);
        row[trackedTimeHeader] = parseFloat(diffHours.toFixed(2));
      } else if (trackedTimeHeader && row[trackedTimeHeader] !== undefined) {
        const cleaned = cleanTrailingZeroes(row[trackedTimeHeader]);
        if (typeof cleaned === 'number') {
          row[trackedTimeHeader] = parseFloat(cleaned.toFixed(2));
        } else if (typeof cleaned === 'string' && cleaned !== '' && !isNaN(Number(cleaned))) {
          row[trackedTimeHeader] = parseFloat(Number(cleaned).toFixed(2));
        } else {
          row[trackedTimeHeader] = cleaned;
        }
      }

      validRows.push(row);
    }

    // Sort: Primary Chronological by Date/Start, Secondary Alphabetical by Employee
    validRows.sort((a, b) => {
      const rawDateA = a['Date'] || a['Start'] || a['Start Time'] || 0;
      const rawDateB = b['Date'] || b['Start'] || b['Start Time'] || 0;

      const dateA = parseBreakTimestampMs(rawDateA) ?? new Date(rawDateA).getTime();
      const dateB = parseBreakTimestampMs(rawDateB) ?? new Date(rawDateB).getTime();

      if (!isNaN(dateA) && !isNaN(dateB) && dateA !== dateB) {
        return dateA - dateB;
      }

      const nameA = String(a['Employee'] || a['Name'] || a['Employee Name'] || a['Agent Name'] || '').toLowerCase().trim();
      const nameB = String(b['Employee'] || b['Name'] || b['Employee Name'] || b['Agent Name'] || '').toLowerCase().trim();
      return nameA.localeCompare(nameB);
    });

    // Enforce 'Tracked Time (Hours)' as the final column and exclude device columns
    const trackedTimeIndex = rawHeaders.findIndex(h => {
      const norm = h.toLowerCase().trim();
      return norm === 'tracked time (hours)' || norm === 'tracked time (hrs)' || norm.startsWith('tracked time');
    });

    let targetColumns = trackedTimeIndex !== -1
      ? rawHeaders.slice(0, trackedTimeIndex + 1)
      : rawHeaders;

    targetColumns = targetColumns.filter(h => !h.toLowerCase().trim().includes('device'));

    const cleanedRows = validRows.map(row => {
      const mappedRow: Record<string, any> = {};
      for (const col of targetColumns) {
        mappedRow[col] = row[col] !== undefined && row[col] !== null ? row[col] : '';
      }
      return mappedRow;
    });

    const tsvString = Papa.unparse(cleanedRows, {
      delimiter: '\t',
      header: includeHeaders,
      columns: targetColumns
    });

    return {
      success: true,
      rawRowCount: rawData.length,
      rowCount: cleanedRows.length,
      tsvData: tsvString,
      rows: cleanedRows,
      columns: targetColumns
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export interface HourlyData {
  time: string;
  queues: {
    normalOcr: number;
    priorityOcr: number;
    faNormal: number;
    faPriority: number;
    epf: number;
    moveIn: number;
    iv: number;
    disputes: number;
    p2p: number;
    controlCenter: number;
  };
}

export const processHourlyVolume = async (file: File): Promise<HourlyData> => {
  return new Promise((resolve, reject) => {
    // 1. Extract hour from filename (e.g., "export_14-00.csv" -> "14:00:00")
    const timeMatch = file.name.match(/(\d{1,2})[-_]?(\d{2})/);
    const time = timeMatch 
      ? `${timeMatch[1].padStart(2, '0')}:00:00` 
      : `${new Date().getHours().toString().padStart(2, '0')}:00:00`; // Fallback to current hour

    Papa.parse(file, {
      complete: (results) => {
        const data = results.data as string[][];
        if (data.length < 2) return reject(new Error("File is empty or invalid"));

        // Initialize queue counts at 0
        const queues = {
          normalOcr: 0, priorityOcr: 0, faNormal: 0, faPriority: 0,
          epf: 0, moveIn: 0, iv: 0, disputes: 0, p2p: 0, controlCenter: 0
        };

        const headers = data[0].map(h => h?.toLowerCase().trim());
        const queueIdx = headers.findIndex(h => h.includes('queue'));
        const ticketIdx = headers.findIndex(h => h.includes('tickets in queue') || h.includes('tickets'));

        if (queueIdx === -1 || ticketIdx === -1) {
          return reject(new Error("Could not find 'Queue' or 'Tickets in queue' columns."));
        }

        // Loop through rows and categorize
        for (let i = 1; i < data.length; i++) {
          const row = data[i];
          if (!row[queueIdx] || !row[ticketIdx]) continue;

          const queueName = row[queueIdx].toLowerCase().trim();
          // Remove commas from numbers (e.g., "1,250" -> 1250)
          const count = parseInt(row[ticketIdx].replace(/,/g, ''), 10) || 0;

          // Fuzzy match logic
          if (queueName.includes('normal ocr')) queues.normalOcr += count;
          else if (queueName.includes('priority ocr')) queues.priorityOcr += count;
          else if (queueName.includes('flex anywhere normal') || queueName.includes('fa normal')) queues.faNormal += count;
          else if (queueName.includes('flex anywhere priority') || queueName.includes('fa priority')) queues.faPriority += count;
          else if (queueName.includes('epf')) queues.epf += count;
          else if (queueName.includes('move in')) queues.moveIn += count;
          else if (queueName.includes('income verification') || queueName.includes('iv')) queues.iv += count;
          else if (queueName.includes('disputes')) queues.disputes += count;
          else if (queueName.includes('p2p')) queues.p2p += count;
          else if (queueName.includes('control center')) queues.controlCenter += count;
        }

        resolve({ time, queues });
      },
      error: (error) => reject(error),
      header: false,
      skipEmptyLines: true
    });
  });
};

export const FORM_RESPONSES_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vS_Fz4RCrDAnbldW2BlrbU70rABHPrYjDJbCKQNRiKobGtG_0pt1Ni7NphK-Q-n-OG5NkiDU2a8SQsS/pub?output=csv";

/**
 * Standardizes date string to YYYY-MM-DD for reliable cross-dataset matching
 */
export function standardizeDate(val: any): string {
  if (!val) return '';
  const s = String(val).trim();
  if (!s) return '';

  // 1. Check YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, '0');
    const d = ymdMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // 2. Check MM/DD/YYYY or M/D/YYYY
  const mdyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (mdyMatch) {
    const m = mdyMatch[1].padStart(2, '0');
    const d = mdyMatch[2].padStart(2, '0');
    const y = mdyMatch[3];
    return `${y}-${m}-${d}`;
  }

  // 3. Fallback date parse
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return s;
}

/**
 * Fetches and parses live Form Responses CSV from the published Google Sheet
 */
export async function fetchLiveFormResponses(): Promise<{
  data: Map<string, number>;
  totalEntries: number;
  success: boolean;
  error?: string;
}> {
  const countMap = new Map<string, number>();
  try {
    const response = await fetch(FORM_RESPONSES_URL, {
      credentials: 'include'
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    const csvText = await response.text();
    if (csvText.trim().startsWith('<')) {
      throw new Error("Received HTML sign-in page instead of CSV data. Google account authentication or public share required.");
    }

    return new Promise((resolve) => {
      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const rawRows = results.data as Record<string, any>[];
          let totalCount = 0;
          for (const row of rawRows) {
            const keys = Object.keys(row);
            const emailKey = keys.find(k => k.trim().toLowerCase().includes('email'));
            const dateKey = keys.find(k => k.trim().toLowerCase() === 'date' || k.trim().toLowerCase().includes('date'));
            const timestampKey = keys.find(k => k.trim().toLowerCase().includes('timestamp'));

            const rawEmail = emailKey ? String(row[emailKey] || '').toLowerCase().trim() : '';
            const rawDateVal = (dateKey && row[dateKey]) ? row[dateKey] : (timestampKey ? row[timestampKey] : '');
            const stdDate = standardizeDate(rawDateVal);

            if (rawEmail && stdDate) {
              const key = `${rawEmail}|${stdDate}`;
              countMap.set(key, (countMap.get(key) || 0) + 1);
              totalCount++;
            }
          }
          resolve({
            data: countMap,
            totalEntries: totalCount,
            success: true
          });
        },
        error: (err) => {
          resolve({
            data: countMap,
            totalEntries: 0,
            success: false,
            error: err.message
          });
        }
      });
    });
  } catch (err: any) {
    return {
      data: countMap,
      totalEntries: 0,
      success: false,
      error: err.message
    };
  }
}

export interface DailyProdWorkflowResult extends ProcessingResult {
  smeCount?: number;
  rosterMatchCount?: number;
  filteredCount?: number;
  formResponsesStatus?: {
    loaded: boolean;
    count: number;
    error?: string;
  };
}

/**
 * Daily Prod Full Workflow:
 * 1. Reads Raw Agent Replies (Main CSV)
 * 2. Filters strictly for .t@getflex, .e@getflex, .h@getflex
 * 3. Reads Roster CSV (Flex Email -> Role / Position, Specialty 1 -> Task)
 * 4. Merges live Google Sheet Form Responses (SME - Manual count by email + date)
 * 5. Aggregates by (Updater email, Update - Date, Updater name)
 * 6. Calculates Total Comments hierarchy (Senior Agent vs Eng Escalations/Payment Ops vs others)
 * 7. Formats strictly into Columns J through R:
 *    [Assignee email, Ticket Update - Date, Assignee name, Total Comments, Internal Comments, SME - Manual, Agent Replies, Role, Task]
 * 8. Sorts primarily by Date ascending, then Email alphabetically
 */
export async function processDailyProdWorkflow(
  mainFile: File,
  rosterFile?: File | null,
  includeHeaders: boolean = false,
  preloadedFormResponses?: Map<string, number>,
  rosterEntriesOverride?: RosterEntry[],
  formResponsesFile?: File | null
): Promise<DailyProdWorkflowResult> {
  try {
    // 1. Parse Main CSV (Raw Agent Replies)
    const rawMainData = await parseCSV(mainFile);
    if (!rawMainData.length) {
      throw new Error("Raw Agent Replies CSV is empty or invalid.");
    }

    // 2. Build Roster Lookup Map
    const rosterMap = new Map<string, { role: string; task: string }>();

    if (rosterFile) {
      // Parse uploaded Roster CSV (Lookup Table override)
      const rawRosterData = await parseCSV(rosterFile);
      if (!rawRosterData.length) {
        throw new Error("Uploaded Roster CSV is empty or invalid.");
      }

      const rosterSample = rawRosterData[0] || {};
      const rosterKeys = Object.keys(rosterSample);
      const flexEmailKey = rosterKeys.find(k => {
        const lower = k.trim().toLowerCase();
        return lower === 'flex email' || lower.includes('flex email') || lower === 'email';
      });
      const positionKey = rosterKeys.find(k => {
        const lower = k.trim().toLowerCase();
        return lower === 'position' || lower === 'role';
      });
      const specialtyKey = rosterKeys.find(k => {
        const lower = k.trim().toLowerCase();
        return lower === 'specialty 1' || lower.includes('specialty 1') || lower === 'specialty' || lower === 'task';
      });

      if (flexEmailKey) {
        for (const r of rawRosterData) {
          const email = String(r[flexEmailKey] || '').toLowerCase().trim();
          if (email) {
            const role = positionKey ? String(r[positionKey] || '').trim() : '';
            const task = specialtyKey ? String(r[specialtyKey] || '').trim() : '';
            rosterMap.set(email, { role, task });
          }
        }
      }
    } else {
      // Use active roster from Roster tab (or default embedded roster)
      const entriesToUse = rosterEntriesOverride || getActiveRosterState().entries;
      for (const entry of entriesToUse) {
        const email = entry.email.toLowerCase().trim();
        if (email) {
          rosterMap.set(email, {
            role: entry.role || '',
            task: entry.task || ''
          });
        }
      }
    }

    // 3. Form Responses (Uploaded file, preloaded map, or live URL fetch)
    let smeMap = new Map<string, number>();
    let formResponsesStatus: { loaded: boolean; count: number; error?: string };

    if (formResponsesFile) {
      const rawFormRows = await parseCSV(formResponsesFile);
      let total = 0;
      for (const row of rawFormRows) {
        const keys = Object.keys(row);
        const emailKey = keys.find(k => k.trim().toLowerCase().includes('email'));
        const dateKey = keys.find(k => k.trim().toLowerCase() === 'date' || k.trim().toLowerCase().includes('date'));
        const timestampKey = keys.find(k => k.trim().toLowerCase().includes('timestamp'));

        const rawEmail = emailKey ? String(row[emailKey] || '').toLowerCase().trim() : '';
        const rawDateVal = (dateKey && row[dateKey]) ? row[dateKey] : (timestampKey ? row[timestampKey] : '');
        const stdDate = standardizeDate(rawDateVal);

        if (rawEmail && stdDate) {
          const key = `${rawEmail}|${stdDate}`;
          smeMap.set(key, (smeMap.get(key) || 0) + 1);
          total++;
        }
      }
      formResponsesStatus = { loaded: true, count: total };
    } else if (preloadedFormResponses && preloadedFormResponses.size > 0) {
      smeMap = preloadedFormResponses;
      formResponsesStatus = { loaded: true, count: preloadedFormResponses.size };
    } else {
      const liveRes = await fetchLiveFormResponses();
      smeMap = liveRes.data;
      formResponsesStatus = {
        loaded: liveRes.success,
        count: liveRes.totalEntries,
        error: liveRes.error
      };
    }

    // 4. Identify Main CSV Columns
    const mainSample = rawMainData[0] || {};
    const mainKeys = Object.keys(mainSample);

    const emailCol = mainKeys.find(k => {
      const lower = k.trim().toLowerCase();
      return lower === 'updater email' || lower.includes('updater email') || lower === 'email';
    });
    const dateCol = mainKeys.find(k => {
      const lower = k.trim().toLowerCase();
      return lower === 'update - date' || lower.includes('update - date') || lower === 'date';
    });
    const nameCol = mainKeys.find(k => {
      const lower = k.trim().toLowerCase();
      return lower === 'updater name' || lower.includes('updater name') || lower === 'name';
    });
    const publicCol = mainKeys.find(k => {
      const lower = k.trim().toLowerCase();
      return lower === 'public comments' || lower.includes('public comments') || lower === 'public';
    });
    const internalCol = mainKeys.find(k => {
      const lower = k.trim().toLowerCase();
      return lower === 'internal comments' || lower.includes('internal comments') || lower === 'internal';
    });

    if (!emailCol || !dateCol) {
      throw new Error("Raw Agent Replies CSV missing required 'Updater email' or 'Update - Date' columns.");
    }

    // Parse integer counts safely
    const parseCount = (val: any): number => {
      if (val === null || val === undefined) return 0;
      const cleaned = String(val).replace(/,/g, '').trim();
      const num = parseInt(cleaned, 10);
      return isNaN(num) ? 0 : Math.max(0, num);
    };

    // 5. Filter & Aggregate
    // Group by: (Updater email, Update - Date, Updater name)
    const groupMap = new Map<string, {
      email: string;
      date: string;
      rawDate: string;
      name: string;
      internalComments: number;
      publicComments: number;
    }>();

    let filteredOutCount = 0;

    for (const row of rawMainData) {
      const rawEmail = String(row[emailCol] || '').toLowerCase().trim();
      
      // Filter rows to ONLY include agents whose Updater email contains .t@getflex, .e@getflex, or .h@getflex
      const isAllowedFlex = 
        rawEmail.includes('.t@getflex') ||
        rawEmail.includes('.e@getflex') ||
        rawEmail.includes('.h@getflex');

      if (!rawEmail || !isAllowedFlex) {
        filteredOutCount++;
        continue;
      }

      const rawDateStr = String(row[dateCol] || '').trim();
      if (!rawDateStr) continue;

      const stdDate = standardizeDate(rawDateStr);
      const updaterName = nameCol ? String(row[nameCol] || '').trim() : '';

      const internal = internalCol ? parseCount(row[internalCol]) : 0;
      const pub = publicCol ? parseCount(row[publicCol]) : 0;

      // Group key: email + stdDate + name
      const groupKey = `${rawEmail}___${stdDate}___${updaterName}`;
      const existing = groupMap.get(groupKey);

      if (existing) {
        existing.internalComments += internal;
        existing.publicComments += pub;
      } else {
        groupMap.set(groupKey, {
          email: rawEmail,
          date: stdDate,
          rawDate: rawDateStr,
          name: updaterName,
          internalComments: internal,
          publicComments: pub
        });
      }
    }

    let rosterMatches = 0;
    let totalSmeMatches = 0;

    // 6. Build final dataset mapping Columns J through R
    const finalRows = Array.from(groupMap.values()).map(g => {
      // Lookup Roster
      const rosterInfo = rosterMap.get(g.email);
      const role = rosterInfo ? rosterInfo.role : '';
      const task = rosterInfo ? rosterInfo.task : '';
      if (rosterInfo) rosterMatches++;

      // Lookup SME Count from Form Responses (matching email + standardized date)
      const smeLookupKey = `${g.email}|${g.date}`;
      const smeManual = smeMap.get(smeLookupKey) || 0;
      if (smeManual > 0) {
        totalSmeMatches += smeManual;
      }

      const internalComments = g.internalComments;
      const agentReplies = g.publicComments;

      // Total Comments Logic (Column M):
      // 1. IF Role === "Senior Agent" -> Internal Comments + SME - Manual + Agent Replies
      // 2. ELSE IF Task === "Eng Escalations" OR Task === "Payment Ops" -> Internal Comments + Agent Replies
      // 3. ELSE -> Agent Replies
      const normalizedRole = role.trim().toLowerCase();
      const normalizedTask = task.trim().toLowerCase();

      let totalComments = agentReplies;
      if (normalizedRole === 'senior agent') {
        totalComments = internalComments + smeManual + agentReplies;
      } else if (normalizedTask === 'eng escalations' || normalizedTask === 'payment ops') {
        totalComments = internalComments + agentReplies;
      } else {
        totalComments = agentReplies;
      }

      return {
        'Assignee email': g.email,
        'Ticket Update - Date': g.date,
        'Assignee name': g.name,
        'Total Comments': Math.round(totalComments),
        'Internal Comments': Math.round(internalComments),
        'SME - Manual': Math.round(smeManual),
        'Agent Replies': Math.round(agentReplies),
        'Role': role,
        'Task': task
      };
    });

    // 7. Sort: primarily by Date (ascending) and secondarily by Email (alphabetically)
    finalRows.sort((a, b) => {
      const dateComparison = a['Ticket Update - Date'].localeCompare(b['Ticket Update - Date']);
      if (dateComparison !== 0) return dateComparison;
      return a['Assignee email'].localeCompare(b['Assignee email']);
    });

    const columns = [
      'Assignee email',
      'Ticket Update - Date',
      'Assignee name',
      'Total Comments',
      'Internal Comments',
      'SME - Manual',
      'Agent Replies',
      'Role',
      'Task'
    ];

    const tsvData = Papa.unparse(finalRows, {
      delimiter: '\t',
      header: includeHeaders,
      columns
    });

    return {
      success: true,
      rawRowCount: rawMainData.length,
      rowCount: finalRows.length,
      filteredCount: filteredOutCount,
      rosterMatchCount: rosterMatches,
      smeCount: totalSmeMatches,
      formResponsesStatus,
      tsvData,
      rows: finalRows,
      columns
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message
    };
  }
}

/**
 * Fallback Daily Prod CSV processor for single file testing
 */
export async function processDailyProd(
  file: File,
  includeHeaders: boolean
): Promise<ProcessingResult> {
  try {
    const rawData = await parseCSV(file);
    if (!rawData.length) {
      throw new Error("File is empty or invalid.");
    }
    const columns = Object.keys(rawData[0] || {});
    const cleanedRows = rawData.map(row => {
      const cleanRow: Record<string, any> = {};
      for (const col of columns) {
        cleanRow[col] = cleanTrailingZeroes(row[col]);
      }
      return cleanRow;
    });
    const tsvString = Papa.unparse(cleanedRows, {
      delimiter: '\t',
      header: includeHeaders,
      columns
    });
    return {
      success: true,
      rawRowCount: rawData.length,
      rowCount: cleanedRows.length,
      tsvData: tsvString,
      rows: cleanedRows,
      columns
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Hourly Prod CSV processor placeholder (loads, normalizes, and allows TSV export & preview)
 */
export async function processHourlyProd(
  file: File,
  includeHeaders: boolean
): Promise<ProcessingResult> {
  try {
    const rawData = await parseCSV(file);
    if (!rawData.length) {
      throw new Error("File is empty or invalid.");
    }
    const columns = Object.keys(rawData[0] || {});
    const cleanedRows = rawData.map(row => {
      const cleanRow: Record<string, any> = {};
      for (const col of columns) {
        cleanRow[col] = cleanTrailingZeroes(row[col]);
      }
      return cleanRow;
    });
    const tsvString = Papa.unparse(cleanedRows, {
      delimiter: '\t',
      header: includeHeaders,
      columns
    });
    return {
      success: true,
      rawRowCount: rawData.length,
      rowCount: cleanedRows.length,
      tsvData: tsvString,
      rows: cleanedRows,
      columns
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}