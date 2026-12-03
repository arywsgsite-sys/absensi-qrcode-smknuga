/**
 * Data service for Sistem Presensi Siswa SMK Muhammadiyah 3 Weleri.
 * Supabase is the primary store when configured; localStorage/in-memory data
 * remains the fallback if configuration, network, schema, or RLS prevents access.
 */
import {
  Student,
  AttendanceRecord,
  SchoolSettings,
  ScanResult,
  DashboardSummary,
  AttendanceStatus,
} from '../types';
import {
  DEFAULT_SETTINGS,
  INITIAL_STUDENTS_SAMPLE,
  generateFull1500Students,
  generateInitialAttendanceLogs,
} from '../data/seedData';
import { supabase } from '../lib/supabase';

const STORAGE_KEYS = {
  STUDENTS: 'm3w_presensi_students_v1',
  SETTINGS: 'm3w_presensi_settings_v1',
  ATTENDANCE: 'm3w_presensi_attendance_v1',
  LAST_SCANS: 'm3w_presensi_cooldown_v1',
};

let memoryStudents: Student[] | null = null;
let memorySettings: SchoolSettings | null = null;
let memoryAttendance: AttendanceRecord[] | null = null;

const todayLocal = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function initStorage() {
  if (typeof window === 'undefined') return;
  try {
    const settings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    memorySettings = settings ? safeJsonParse(settings, DEFAULT_SETTINGS) : DEFAULT_SETTINGS;
    if (!settings) localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(DEFAULT_SETTINGS));

    const students = localStorage.getItem(STORAGE_KEYS.STUDENTS);
    memoryStudents = students
      ? safeJsonParse<Student[]>(students, generateFull1500Students())
      : generateFull1500Students();
    if (!students) localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(memoryStudents));

    const attendance = localStorage.getItem(STORAGE_KEYS.ATTENDANCE);
    if (attendance) {
      memoryAttendance = safeJsonParse<AttendanceRecord[]>(attendance, []);
    } else {
      memoryAttendance = generateInitialAttendanceLogs(memoryStudents, memorySettings);
      localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(memoryAttendance));
    }
  } catch (error) {
    console.warn('Local storage initialization failed; using in-memory defaults:', error);
    memorySettings ||= DEFAULT_SETTINGS;
    memoryStudents ||= generateFull1500Students();
    memoryAttendance ||= generateInitialAttendanceLogs(memoryStudents, memorySettings);
  }
}

function getStoredStudents(): Student[] {
  if (typeof window === 'undefined') return memoryStudents || INITIAL_STUDENTS_SAMPLE;
  if (!memoryStudents) initStorage();
  try {
    const parsed = safeJsonParse<Student[] | null>(localStorage.getItem(STORAGE_KEYS.STUDENTS), null);
    if (parsed?.length) memoryStudents = parsed;
  } catch { /* use memory fallback */ }
  return memoryStudents || generateFull1500Students();
}

function saveStoredStudents(students: Student[]) {
  memoryStudents = students;
  try {
    if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
  } catch (error) { console.warn('Could not cache students locally:', error); }
}

function getStoredAttendance(): AttendanceRecord[] {
  if (typeof window === 'undefined') return memoryAttendance || [];
  if (!memoryAttendance) initStorage();
  try {
    const parsed = safeJsonParse<AttendanceRecord[] | null>(localStorage.getItem(STORAGE_KEYS.ATTENDANCE), null);
    if (parsed) memoryAttendance = parsed;
  } catch { /* use memory fallback */ }
  return memoryAttendance || [];
}

function saveStoredAttendance(records: AttendanceRecord[]) {
  memoryAttendance = records;
  try {
    if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(records));
  } catch (error) { console.warn('Could not cache attendance locally:', error); }
}

export function getStoredSettingsSync(): SchoolSettings {
  if (typeof window === 'undefined') return memorySettings || DEFAULT_SETTINGS;
  if (!memorySettings) initStorage();
  try {
    const parsed = safeJsonParse<SchoolSettings | null>(localStorage.getItem(STORAGE_KEYS.SETTINGS), null);
    if (parsed) memorySettings = parsed;
  } catch { /* use memory fallback */ }
  return memorySettings || DEFAULT_SETTINGS;
}

function saveStoredSettings(settings: SchoolSettings) {
  memorySettings = settings;
  try {
    if (typeof window !== 'undefined') localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (error) { console.warn('Could not cache settings locally:', error); }
}

// App models use camelCase; Postgres table columns use snake_case.
type DbRow = Record<string, unknown>;

function studentToRow(student: Student): DbRow {
  return {
    id: student.id,
    nisn: student.nisn,
    name: student.name,
    gender: student.gender,
    class_grade: student.classGrade,
    major: student.major,
    class_name: student.className,
    parent_name: student.parentName,
    parent_phone: student.parentPhone,
    qr_token: student.qrToken,
    photo_url: student.photoUrl,
    is_active: student.isActive,
    ...(student.createdAt ? { created_at: student.createdAt } : {}),
  };
}

function rowToStudent(row: DbRow): Student {
  return {
    id: String(row.id),
    nisn: String(row.nisn ?? ''),
    name: String(row.name ?? ''),
    gender: row.gender === 'P' ? 'P' : 'L',
    classGrade: String(row.class_grade ?? ''),
    major: String(row.major ?? ''),
    className: String(row.class_name ?? ''),
    parentName: String(row.parent_name ?? ''),
    parentPhone: String(row.parent_phone ?? ''),
    qrToken: String(row.qr_token ?? ''),
    photoUrl: String(row.photo_url ?? ''),
    isActive: row.is_active !== false,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

function attendanceToRow(record: AttendanceRecord): DbRow {
  return {
    id: record.id,
    student_id: record.studentId,
    nisn: record.nisn,
    student_name: record.studentName,
    class_name: record.className,
    photo_url: record.photoUrl,
    parent_phone: record.parentPhone,
    parent_name: record.parentName,
    attendance_date: record.date,
    attendance_time: record.time,
    check_in_time: record.checkInTime ?? null,
    check_out_time: record.checkOutTime ?? null,
    status: record.status,
    minutes_late: record.minutesLate,
    notes: record.notes ?? null,
    whatsapp_status: record.whatsappStatus,
    whatsapp_sent_at: record.whatsappSentAt ?? null,
    whatsapp_message: record.whatsappMessage ?? null,
    scan_mode: record.scanMode,
    gate_location: record.gateLocation ?? null,
  };
}

function rowToAttendance(row: DbRow): AttendanceRecord {
  const time = String(row.attendance_time ?? '00:00:00');
  return {
    id: String(row.id),
    studentId: String(row.student_id ?? ''),
    nisn: String(row.nisn ?? ''),
    studentName: String(row.student_name ?? ''),
    className: String(row.class_name ?? ''),
    photoUrl: String(row.photo_url ?? ''),
    parentPhone: String(row.parent_phone ?? ''),
    parentName: String(row.parent_name ?? ''),
    date: String(row.attendance_date ?? todayLocal()),
    time,
    checkInTime: row.check_in_time ? String(row.check_in_time) : null,
    checkOutTime: row.check_out_time ? String(row.check_out_time) : null,
    status: String(row.status ?? 'HADIR_TEPAT_WAKTU') as AttendanceStatus,
    minutesLate: Number(row.minutes_late ?? 0),
    notes: row.notes ? String(row.notes) : undefined,
    whatsappStatus: String(row.whatsapp_status ?? 'ANTREAN') as AttendanceRecord['whatsappStatus'],
    whatsappSentAt: row.whatsapp_sent_at ? String(row.whatsapp_sent_at) : undefined,
    whatsappMessage: row.whatsapp_message ? String(row.whatsapp_message) : undefined,
    scanMode: String(row.scan_mode ?? 'MASUK') as AttendanceRecord['scanMode'],
    gateLocation: row.gate_location ? String(row.gate_location) : undefined,
  };
}

function upsertLocalAttendance(record: AttendanceRecord) {
  const records = getStoredAttendance();
  const existing = records.findIndex((item) => item.id === record.id);
  if (existing >= 0) records[existing] = record;
  else records.unshift(record);
  saveStoredAttendance(records);
}

export function formatWhatsAppMessage(
  template: string,
  data: { studentName: string; nisn: string; className: string; time: string; status: string; notes?: string; schoolName: string }
): string {
  return template
    .replace(/{nama_siswa}/g, data.studentName)
    .replace(/{nisn}/g, data.nisn)
    .replace(/{kelas}/g, data.className)
    .replace(/{waktu}/g, data.time)
    .replace(/{status}/g, data.status)
    .replace(/{keterangan}/g, data.notes || '-')
    .replace(/{nama_sekolah}/g, data.schoolName);
}

function makeStudent(studentData: Partial<Student> & { name: string; nisn: string; className: string }, existing?: Student): Student {
  const gender = studentData.gender || existing?.gender || 'L';
  return {
    id: studentData.id || existing?.id || `std-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    nisn: studentData.nisn,
    name: studentData.name,
    gender,
    classGrade: studentData.classGrade || existing?.classGrade || studentData.className.split(' ')[0] || 'X',
    major: studentData.major || existing?.major || 'Teknik Komputer & Jaringan',
    className: studentData.className,
    parentName: studentData.parentName || existing?.parentName || `Orang Tua ${studentData.name}`,
    parentPhone: studentData.parentPhone || existing?.parentPhone || '081234567890',
    qrToken: studentData.qrToken || existing?.qrToken || `M3W-${studentData.nisn}`,
    photoUrl: studentData.photoUrl || existing?.photoUrl || (gender === 'P'
      ? 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&h=200&fit=crop&crop=faces&q=80'
      : 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&h=200&fit=crop&crop=faces&q=80'),
    isActive: studentData.isActive ?? existing?.isActive ?? true,
    createdAt: studentData.createdAt || existing?.createdAt || new Date().toISOString(),
  };
}

export const apiService = {
  async submitScan(qrToken: string, options?: { forceMode?: 'MASUK' | 'PULANG'; customTime?: string }): Promise<ScanResult> {
    const cleanToken = (qrToken || '').trim();
    if (!cleanToken) return { success: false, message: 'Token QR tidak valid atau kosong.', code: 'INVALID_TOKEN' };

    let student: Student | undefined;
    let recentScans: AttendanceRecord[] = [];
    let remoteLookupSucceeded = false;
    if (supabase) {
      try {
        let result = await supabase.from('students').select('*').eq('qr_token', cleanToken).maybeSingle();
        if (result.error) throw result.error;
        if (!result.data) {
          result = await supabase.from('students').select('*').eq('nisn', cleanToken).maybeSingle();
          if (result.error) throw result.error;
        }
        remoteLookupSucceeded = true;
        if (result.data) student = rowToStudent(result.data as DbRow);
        if (!student) return { success: false, message: `Siswa dengan token/NISN "${cleanToken}" tidak ditemukan di database.`, code: 'STUDENT_NOT_FOUND' };

        const scanQuery = await supabase.from('attendance_records').select('*')
          .eq('student_id', student.id).eq('attendance_date', todayLocal())
          .order('attendance_time', { ascending: false });
        if (scanQuery.error) throw scanQuery.error;
        recentScans = (scanQuery.data || []).map((row) => rowToAttendance(row as DbRow));
      } catch (error) {
        console.warn('Supabase scan lookup failed; using localStorage:', error);
        student = undefined;
        remoteLookupSucceeded = false;
      }
    }

    if (!student && (!supabase || !remoteLookupSucceeded)) {
      student = getStoredStudents().find((item) =>
        item.qrToken.toLowerCase() === cleanToken.toLowerCase() || item.nisn === cleanToken
      );
    }
    if (!student) return { success: false, message: `Siswa dengan token/NISN "${cleanToken}" tidak ditemukan di database.`, code: 'STUDENT_NOT_FOUND' };

    const settings = await this.getSettings();
    const now = new Date();
    const today = todayLocal();
    const timeStr = options?.customTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    if (!remoteLookupSucceeded) recentScans = getStoredAttendance().filter((record) => record.studentId === student!.id && record.date === today);
    recentScans.sort((a, b) => b.time.localeCompare(a.time));

    const cooldownMs = (settings.cooldownMinutes || 5) * 60 * 1000;
    const lastRecord = recentScans[0];
    if (lastRecord) {
      const [h, m, s] = (lastRecord.time || '00:00:00').split(':').map(Number);
      const lastAt = new Date(now);
      lastAt.setHours(h || 0, m || 0, s || 0, 0);
      const elapsed = now.getTime() - lastAt.getTime();
      if (elapsed >= 0 && elapsed < cooldownMs) {
        const remaining = Math.ceil((cooldownMs - elapsed) / 1000);
        return {
          success: false,
          code: 'ALREADY_SCANNED',
          message: `Siswa "${student.name}" sudah melakukan scan pada ${lastRecord.time}. Anti-Double Scan aktif: Tunggu ${Math.floor(remaining / 60)} menit ${remaining % 60} detik lagi.`,
          student,
          record: lastRecord,
          cooldownRemainingSeconds: remaining,
          lastScannedTime: lastRecord.time,
        };
      }
    }

    const [limitH, limitM] = settings.checkInLimitTime.split(':').map(Number);
    const [outH, outM] = settings.checkOutStartTime.split(':').map(Number);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const limitMinutes = limitH * 60 + limitM;
    const checkoutMinutes = outH * 60 + outM;
    const scanMode = options?.forceMode || (nowMinutes >= checkoutMinutes ? 'PULANG' : 'MASUK');
    let status: AttendanceStatus = 'HADIR_TEPAT_WAKTU';
    let minutesLate = 0;
    let notes = '';
    if (scanMode === 'PULANG') {
      status = 'PULANG';
      notes = 'Presensi Kepulangan Siswa';
    } else if (nowMinutes <= limitMinutes) {
      status = 'HADIR_TEPAT_WAKTU';
      notes = 'Hadir sebelum batas jam masuk';
    } else {
      status = 'TERLAMBAT';
      minutesLate = nowMinutes - limitMinutes;
      notes = `Terlambat ${minutesLate} menit`;
    }

    let template = settings.templates.onTime;
    let statusLabel = 'HADIR TEPAT WAKTU';
    if (status === 'TERLAMBAT') { template = settings.templates.late; statusLabel = `TERLAMBAT (${minutesLate} menit)`; }
    else if (status === 'PULANG') { template = settings.templates.checkOut; statusLabel = 'PULANG'; }
    const waMessage = formatWhatsAppMessage(template, {
      studentName: student.name, nisn: student.nisn, className: student.className,
      time: timeStr, status: statusLabel, notes, schoolName: settings.schoolName,
    });
    const record: AttendanceRecord = {
      id: `att-${today}-${student.nisn}-${Date.now()}`,
      studentId: student.id, nisn: student.nisn, studentName: student.name,
      className: student.className, photoUrl: student.photoUrl, parentPhone: student.parentPhone,
      parentName: student.parentName, date: today, time: timeStr,
      checkInTime: scanMode === 'MASUK' ? timeStr : (lastRecord?.checkInTime || null),
      checkOutTime: scanMode === 'PULANG' ? timeStr : null,
      status, minutesLate, notes,
      whatsappStatus: settings.autoSendWhatsApp ? 'TERKIRIM' : 'ANTREAN',
      whatsappSentAt: settings.autoSendWhatsApp ? `${today} ${timeStr}` : undefined,
      whatsappMessage: waMessage, scanMode, gateLocation: 'Gerbang Utama SMK Muhammadiyah 3 Weleri',
    };

    if (supabase && remoteLookupSucceeded) {
      try {
        const { error } = await supabase.from('attendance_records').insert(attendanceToRow(record));
        if (error) throw error;
      } catch (error) {
        console.warn('Supabase attendance insert failed; saving locally:', error);
        upsertLocalAttendance(record);
      }
    } else {
      const local = getStoredAttendance();
      local.unshift(record);
      saveStoredAttendance(local);
    }
    return { success: true, message: `Presensi ${student.name} berhasil dicatat (${statusLabel}).`, code: 'SUCCESS', record, student };
  },

  async getStudents(params?: { search?: string; className?: string; page?: number; limit?: number }): Promise<{ students: Student[]; total: number; page: number; totalPages: number }> {
    const page = Math.max(1, params?.page || 1);
    const limit = Math.max(1, params?.limit || 15);
    if (supabase) {
      try {
        let query = supabase.from('students').select('*', { count: 'exact' });
        if (params?.className && params.className !== 'ALL') query = query.eq('class_name', params.className);
        const search = params?.search?.trim().replace(/[,%()]/g, ' ');
        if (search) query = query.or(`name.ilike.%${search}%,nisn.ilike.%${search}%,parent_phone.ilike.%${search}%,parent_name.ilike.%${search}%,class_name.ilike.%${search}%`);
        const start = (page - 1) * limit;
        const { data, error, count } = await query.order('name').range(start, start + limit - 1);
        if (error) throw error;
        const students = (data || []).map((row) => rowToStudent(row as DbRow));
        const total = count || 0;
        return { students, total, page, totalPages: Math.ceil(total / limit) || 1 };
      } catch (error) { console.warn('Supabase getStudents failed; using localStorage:', error); }
    }

    let list = getStoredStudents();
    const search = (params?.search || '').toLowerCase().trim();
    if (search) list = list.filter((s) => s.name.toLowerCase().includes(search) || s.nisn.includes(search) || s.parentPhone.includes(search) || s.parentName.toLowerCase().includes(search) || s.className.toLowerCase().includes(search));
    if (params?.className && params.className !== 'ALL') list = list.filter((s) => s.className === params.className);
    const total = list.length;
    return { students: list.slice((page - 1) * limit, page * limit), total, page, totalPages: Math.ceil(total / limit) || 1 };
  },

  async getRecentScans(limit = 10): Promise<AttendanceRecord[]> {
    const today = todayLocal();
    if (supabase) {
      try {
        const { data, error } = await supabase.from('attendance_records').select('*')
          .eq('attendance_date', today).order('attendance_time', { ascending: false }).limit(limit);
        if (error) throw error;
        return (data || []).map((row) => rowToAttendance(row as DbRow));
      } catch (error) { console.warn('Supabase recent scans failed; using localStorage:', error); }
    }
    return getStoredAttendance().filter((record) => record.date === today).slice(0, limit);
  },

  async getAttendanceLogs(params?: { date?: string; search?: string; className?: string; status?: string }): Promise<AttendanceRecord[]> {
    const targetDate = params?.date || todayLocal();
    if (supabase) {
      try {
        let query = supabase.from('attendance_records').select('*').eq('attendance_date', targetDate);
        if (params?.className && params.className !== 'ALL') query = query.eq('class_name', params.className);
        if (params?.status && params.status !== 'ALL') query = query.eq('status', params.status);
        const search = params?.search?.trim().replace(/[,%()]/g, ' ');
        if (search) query = query.or(`student_name.ilike.%${search}%,nisn.ilike.%${search}%,class_name.ilike.%${search}%`);
        const { data, error } = await query.order('attendance_time', { ascending: false });
        if (error) throw error;
        return (data || []).map((row) => rowToAttendance(row as DbRow));
      } catch (error) { console.warn('Supabase attendance query failed; using localStorage:', error); }
    }
    let logs = getStoredAttendance().filter((record) => record.date === targetDate);
    if (params?.search) {
      const search = params.search.toLowerCase().trim();
      logs = logs.filter((record) => record.studentName.toLowerCase().includes(search) || record.nisn.includes(search) || record.className.toLowerCase().includes(search));
    }
    if (params?.className && params.className !== 'ALL') logs = logs.filter((record) => record.className === params.className);
    if (params?.status && params.status !== 'ALL') logs = logs.filter((record) => record.status === params.status);
    return logs;
  },

  async manualAttendance(studentId: string, status: AttendanceStatus, notes?: string): Promise<AttendanceRecord> {
    let student: Student | undefined;
    let remoteStudentLookup = false;
    if (supabase) {
      try {
        const { data, error } = await supabase.from('students').select('*').eq('id', studentId).maybeSingle();
        if (error) throw error;
        remoteStudentLookup = true;
        if (data) student = rowToStudent(data as DbRow);
        if (!student) throw new Error('Siswa tidak ditemukan');
      } catch (error) {
        if (remoteStudentLookup) throw error;
        console.warn('Supabase student lookup failed; using localStorage:', error);
      }
    }
    student ||= getStoredStudents().find((item) => item.id === studentId);
    if (!student) throw new Error('Siswa tidak ditemukan');

    const settings = await this.getSettings();
    const now = new Date();
    const today = todayLocal();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    let template = settings.templates.onTime;
    if (status === 'IZIN') template = settings.templates.permit;
    else if (status === 'SAKIT') template = settings.templates.sick;
    else if (status === 'TERLAMBAT') template = settings.templates.late;
    const waMessage = formatWhatsAppMessage(template, { studentName: student.name, nisn: student.nisn, className: student.className, time, status, notes, schoolName: settings.schoolName });
    const record: AttendanceRecord = {
      id: `att-manual-${today}-${student.nisn}-${Date.now()}`,
      studentId: student.id, nisn: student.nisn, studentName: student.name,
      className: student.className, photoUrl: student.photoUrl, parentPhone: student.parentPhone,
      parentName: student.parentName, date: today, time,
      checkInTime: status === 'HADIR_TEPAT_WAKTU' || status === 'TERLAMBAT' ? time : null,
      checkOutTime: null, status, minutesLate: status === 'TERLAMBAT' ? 15 : 0,
      notes: notes || `Input Manual (${status})`, whatsappStatus: 'TERKIRIM',
      whatsappSentAt: `${today} ${time}`, whatsappMessage: waMessage,
      scanMode: 'MANUAL', gateLocation: 'Piket Guru / Tata Usaha',
    };
    if (supabase && remoteStudentLookup) {
      try {
        const { error } = await supabase.from('attendance_records').insert(attendanceToRow(record));
        if (error) throw error;
      } catch (error) { console.warn('Supabase manual attendance insert failed; saving locally:', error); upsertLocalAttendance(record); }
    } else upsertLocalAttendance(record);
    return record;
  },

  async saveStudent(studentData: Partial<Student> & { name: string; nisn: string; className: string }): Promise<Student> {
    const localStudents = getStoredStudents();
    const localExisting = localStudents.find((item) => item.id === studentData.id || item.nisn === studentData.nisn);
    let existing = localExisting;
    if (supabase) {
      try {
        const lookup = studentData.id
          ? await supabase.from('students').select('*').eq('id', studentData.id).maybeSingle()
          : await supabase.from('students').select('*').eq('nisn', studentData.nisn).maybeSingle();
        if (lookup.error) throw lookup.error;
        if (lookup.data) existing = rowToStudent(lookup.data as DbRow);
        const student = makeStudent(studentData, existing);
        let result;
        if (lookup.data) result = await supabase.from('students').update(studentToRow(student)).eq('id', student.id).select().single();
        else result = await supabase.from('students').upsert(studentToRow(student), { onConflict: 'nisn' }).select().single();
        if (result.error) throw result.error;
        const saved = rowToStudent(result.data as DbRow);
        const next = localStudents.filter((item) => item.id !== saved.id && item.nisn !== saved.nisn);
        next.unshift(saved);
        saveStoredStudents(next);
        return saved;
      } catch (error) { console.warn('Supabase saveStudent failed; using localStorage:', error); }
    }
    const student = makeStudent(studentData, localExisting);
    const next = localStudents.filter((item) => item.id !== student.id && item.nisn !== student.nisn);
    next.unshift(student);
    saveStoredStudents(next);
    return student;
  },

  async deleteStudent(studentId: string): Promise<boolean> {
    if (supabase) {
      try {
        const { error } = await supabase.from('students').delete().eq('id', studentId);
        if (error) throw error;
        saveStoredStudents(getStoredStudents().filter((student) => student.id !== studentId));
        return true;
      } catch (error) { console.warn('Supabase deleteStudent failed; using localStorage:', error); }
    }
    saveStoredStudents(getStoredStudents().filter((student) => student.id !== studentId));
    return true;
  },

  async importStudents(incoming: Partial<Student>[]): Promise<{ count: number; imported: Student[] }> {
    const valid = incoming.filter((item): item is Partial<Student> & { name: string; nisn: string } => Boolean(item.nisn && item.name));
    const localStudents = getStoredStudents();
    if (supabase && valid.length) {
      try {
        const nisns = valid.map((item) => item.nisn);
        const { data: existingRows, error: lookupError } = await supabase.from('students').select('*').in('nisn', nisns);
        if (lookupError) throw lookupError;
        const byNisn = new Map((existingRows || []).map((row) => {
          const student = rowToStudent(row as DbRow);
          return [student.nisn, student];
        }));
        const rows = valid.map((item) => {
          const existing = byNisn.get(item.nisn) || localStudents.find((student) => student.nisn === item.nisn);
          const className = item.className || existing?.className || 'X TKJ 1';
          const student = makeStudent({ ...item, className, classGrade: item.classGrade || className.split(' ')[0] || 'X' }, existing);
          return student;
        });
        const { data, error } = await supabase.from('students').upsert(rows.map(studentToRow), { onConflict: 'nisn' }).select();
        if (error) throw error;
        const imported = (data || []).map((row) => rowToStudent(row as DbRow));
        const importedByNisn = new Map(imported.map((student) => [student.nisn, student]));
        const merged = [...localStudents.filter((student) => !importedByNisn.has(student.nisn)), ...imported];
        saveStoredStudents(merged);
        return { count: imported.length, imported };
      } catch (error) { console.warn('Supabase importStudents failed; using localStorage:', error); }
    }
    const imported: Student[] = [];
    const merged = [...localStudents];
    for (const item of valid) {
      const existing = merged.find((student) => student.nisn === item.nisn);
      const className = item.className || existing?.className || 'X TKJ 1';
      const student = makeStudent({ ...item, className, classGrade: item.classGrade || className.split(' ')[0] || 'X' }, existing);
      const index = merged.findIndex((candidate) => candidate.nisn === student.nisn);
      if (index >= 0) merged[index] = student;
      else merged.push(student);
      imported.push(student);
    }
    saveStoredStudents(merged);
    return { count: imported.length, imported };
  },

  async getSettings(): Promise<SchoolSettings> {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('school_settings').select('settings').eq('id', 1).maybeSingle();
        if (error) throw error;
        if (data?.settings) {
          const settings = { ...DEFAULT_SETTINGS, ...(data.settings as Partial<SchoolSettings>) };
          saveStoredSettings(settings);
          return settings;
        }
      } catch (error) { console.warn('Supabase getSettings failed; using localStorage:', error); }
    }
    return getStoredSettingsSync();
  },

  async updateSettings(newSettings: Partial<SchoolSettings>): Promise<SchoolSettings> {
    const current = await this.getSettings();
    const updated = { ...current, ...newSettings };
    saveStoredSettings(updated);
    if (supabase) {
      try {
        const { error } = await supabase.from('school_settings').upsert({ id: 1, settings: updated, updated_at: new Date().toISOString() }, { onConflict: 'id' });
        if (error) throw error;
      } catch (error) { console.warn('Supabase updateSettings failed; retaining local copy:', error); }
    }
    return updated;
  },

  async getDashboardSummary(date?: string): Promise<DashboardSummary> {
    const targetDate = date || todayLocal();
    let totalStudents: number;
    let logs: AttendanceRecord[];
    if (supabase) {
      try {
        const [studentResult, attendanceResult] = await Promise.all([
          supabase.from('students').select('id', { count: 'exact', head: true }),
          supabase.from('attendance_records').select('*').eq('attendance_date', targetDate),
        ]);
        if (studentResult.error) throw studentResult.error;
        if (attendanceResult.error) throw attendanceResult.error;
        totalStudents = studentResult.count || 0;
        logs = (attendanceResult.data || []).map((row) => rowToAttendance(row as DbRow));
        const localLogs = getStoredAttendance();
        for (const record of logs) upsertLocalAttendance(record);
      } catch (error) {
        console.warn('Supabase dashboard query failed; using localStorage:', error);
        totalStudents = getStoredStudents().length;
        logs = getStoredAttendance().filter((record) => record.date === targetDate);
      }
    } else {
      totalStudents = getStoredStudents().length;
      logs = getStoredAttendance().filter((record) => record.date === targetDate);
    }
    let presentOnTime = 0;
    let presentLate = 0;
    let checkedOut = 0;
    let permitOrSick = 0;
    let waSent = 0;
    let waQueue = 0;
    const statusByStudent = new Map<string, AttendanceStatus>();
    logs.forEach((record) => {
      statusByStudent.set(record.studentId, record.status);
      if (record.status === 'PULANG') checkedOut++;
      if (record.whatsappStatus === 'TERKIRIM') waSent++;
      else if (record.whatsappStatus === 'ANTREAN') waQueue++;
    });
    statusByStudent.forEach((status) => {
      if (status === 'HADIR_TEPAT_WAKTU') presentOnTime++;
      else if (status === 'TERLAMBAT') presentLate++;
      else if (status === 'IZIN' || status === 'SAKIT') permitOrSick++;
    });
    const attended = presentOnTime + presentLate + permitOrSick;
    return {
      totalStudents, presentOnTime, presentLate, checkedOut, permitOrSick,
      absent: Math.max(0, totalStudents - attended),
      attendanceRate: totalStudents ? Math.round((attended / totalStudents) * 100) : 0,
      whatsappQueueCount: waQueue, whatsappSentCount: waSent,
    };
  },

  async resendWhatsApp(recordId: string): Promise<AttendanceRecord> {
    let record = getStoredAttendance().find((item) => item.id === recordId);
    if (supabase) {
      try {
        const { data, error } = await supabase.from('attendance_records').select('*').eq('id', recordId).maybeSingle();
        if (error) throw error;
        if (data) record = rowToAttendance(data as DbRow);
        if (!record) throw new Error('Log presensi tidak ditemukan');
        record = { ...record, whatsappStatus: 'TERKIRIM', whatsappSentAt: new Date().toISOString().replace('T', ' ').slice(0, 19) };
        const { error: updateError } = await supabase.from('attendance_records').update(attendanceToRow(record)).eq('id', recordId);
        if (updateError) throw updateError;
        upsertLocalAttendance(record);
        return record;
      } catch (error) { console.warn('Supabase resendWhatsApp failed; using localStorage:', error); }
    }
    if (!record) throw new Error('Log presensi tidak ditemukan');
    record = { ...record, whatsappStatus: 'TERKIRIM', whatsappSentAt: new Date().toISOString().replace('T', ' ').slice(0, 19) };
    upsertLocalAttendance(record);
    return record;
  },

  async resetCohort1500(): Promise<number> {
    const fullList = generateFull1500Students();
    if (supabase) {
      try {
        const { error: studentsError } = await supabase.from('students').upsert(fullList.map(studentToRow), { onConflict: 'nisn' });
        if (studentsError) throw studentsError;
        const settings = await this.getSettings();
        const initialLogs = generateInitialAttendanceLogs(fullList, settings);
        const { error: attendanceError } = await supabase.from('attendance_records').upsert(initialLogs.map(attendanceToRow), { onConflict: 'id' });
        if (attendanceError) throw attendanceError;
        saveStoredStudents(fullList);
        saveStoredAttendance(initialLogs);
        return fullList.length;
      } catch (error) { console.warn('Supabase reset failed; resetting local data only:', error); }
    }
    saveStoredStudents(fullList);
    saveStoredAttendance(generateInitialAttendanceLogs(fullList, getStoredSettingsSync()));
    return fullList.length;
  },
};
