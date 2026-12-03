'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit,
  FileSpreadsheet,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { apiService } from '../../src/services/apiService';
import { Student, Gender } from '../../src/types';
import { CLASSES, MAJORS } from '../../src/data/seedData';
import { downloadStudentCsvTemplate, parseStudentCsv } from '../../src/utils/csv';
import { StudentCardModal } from './StudentCardModal';

interface StudentManagementProps {
  highContrast: boolean;
}

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_COMPRESSED_PHOTO_BYTES = 450 * 1024;

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Foto tidak dapat dibaca.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      image.onload = () => {
        const scale = Math.min(1, 800 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) return reject(new Error('Tidak dapat memproses foto.'));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let quality = 0.82;
        const encode = () => {
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const size = Math.ceil((dataUrl.length * 3) / 4);
          if (size <= MAX_COMPRESSED_PHOTO_BYTES || quality <= 0.4) {
            if (size > MAX_COMPRESSED_PHOTO_BYTES) {
              reject(new Error('Ukuran foto masih terlalu besar setelah dikompres. Pilih foto lain.'));
            } else {
              resolve(dataUrl);
            }
            return;
          }
          quality -= 0.1;
          encode();
        };
        encode();
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const StudentManagement: React.FC<StudentManagementProps> = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStudentForCard, setSelectedStudentForCard] = useState<Student | null>(null);
  const [batchPrintList, setBatchPrintList] = useState<Student[] | null>(null);
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [formName, setFormName] = useState('');
  const [formNisn, setFormNisn] = useState('');
  const [formGender, setFormGender] = useState<Gender>('L');
  const [formClass, setFormClass] = useState(CLASSES[0]);
  const [formMajor, setFormMajor] = useState(MAJORS[0].name);
  const [formParentName, setFormParentName] = useState('');
  const [formParentPhone, setFormParentPhone] = useState('0812');
  const [formPhotoUrl, setFormPhotoUrl] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importPreview, setImportPreview] = useState<Partial<Student>[]>([]);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const loadStudents = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await apiService.getStudents({
        search: searchQuery,
        className: selectedClass,
        page: currentPage,
        limit: pageSize,
      });
      setStudents(result.students);
      setTotalStudents(result.total);
      setTotalPages(result.totalPages);
    } catch (error) {
      console.error('Failed to load students', error);
      alert('Gagal memuat data siswa. Silakan coba lagi.');
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, selectedClass, currentPage, pageSize]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const resetForm = () => {
    setEditingStudent(null);
    setFormName('');
    setFormNisn(`007${Math.floor(1000000 + Math.random() * 9000000)}`);
    setFormGender('L');
    setFormClass(CLASSES[0]);
    setFormMajor(MAJORS[0].name);
    setFormParentName('');
    setFormParentPhone('0812');
    setFormPhotoUrl('');
    setPhotoError('');
  };

  const handleOpenEdit = (st: Student) => {
    setEditingStudent(st);
    setFormName(st.name);
    setFormNisn(st.nisn);
    setFormGender(st.gender);
    setFormClass(st.className);
    setFormMajor(st.major);
    setFormParentName(st.parentName);
    setFormParentPhone(st.parentPhone);
    setFormPhotoUrl(st.photoUrl || '');
    setPhotoError('');
    setShowAddEditModal(true);
  };

  const handlePhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    if (!file.type.startsWith('image/')) {
      setPhotoError('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('Ukuran foto maksimal 10 MB sebelum dikompres.');
      return;
    }
    try {
      setFormPhotoUrl(await compressPhoto(file));
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Gagal memproses foto.');
    }
  };

  const handleSaveStudent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formName.trim() || !formNisn.trim()) return;
    setIsSaving(true);
    try {
      await apiService.saveStudent({
        id: editingStudent?.id,
        name: formName.trim(),
        nisn: formNisn.trim(),
        gender: formGender,
        className: formClass,
        classGrade: formClass.split(' ')[0],
        major: formMajor,
        parentName: formParentName.trim() || `Orang Tua ${formName.trim()}`,
        parentPhone: formParentPhone.trim(),
        qrToken: editingStudent?.qrToken || `M3W-${formNisn.trim()}`,
        photoUrl: formPhotoUrl || editingStudent?.photoUrl || '',
      });
      setShowAddEditModal(false);
      await loadStudents();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      alert(`Gagal menyimpan siswa: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteStudent = async (st: Student) => {
    if (!confirm(`Hapus siswa "${st.name}" (${st.nisn})?`)) return;
    try {
      await apiService.deleteStudent(st.id);
      await loadStudents();
    } catch {
      alert('Gagal menghapus data siswa.');
    }
  };

  const handleCsvFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => setImportStatus('File CSV tidak dapat dibaca.');
    reader.onload = () => {
      try {
        const parsed = parseStudentCsv(String(reader.result || ''));
        setImportPreview(parsed);
        setImportStatus(`Terbaca ${parsed.length} calon siswa dari file CSV.`);
      } catch {
        setImportStatus('Format CSV tidak valid.');
      }
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = async () => {
    if (!importPreview.length) return;
    try {
      const result = await apiService.importStudents(importPreview);
      alert(`Berhasil mengimpor ${result.count} data siswa.`);
      setShowImportModal(false);
      setImportPreview([]);
      setImportStatus(null);
      await loadStudents();
    } catch {
      alert('Gagal mengimpor data CSV.');
    }
  };

  const handleResetCohort = async () => {
    if (!confirm('Atur ulang seluruh database ke 1.500 siswa bawaan?')) return;
    try {
      const count = await apiService.resetCohort1500();
      alert(`Berhasil memulihkan ${count} data siswa.`);
      setCurrentPage(1);
      await loadStudents();
    } catch {
      alert('Gagal memulihkan database siswa.');
    }
  };

  const closeCard = () => {
    setSelectedStudentForCard(null);
    setBatchPrintList(null);
  };

  return (
    <div className="space-y-6">
      {(selectedStudentForCard || batchPrintList) && (
        <StudentCardModal student={selectedStudentForCard} batchStudents={batchPrintList || undefined} onClose={closeCard} />
      )}

      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
            MANAJEMEN DATA SISWA & KARTU QR
            <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">KAPASITAS 2.000+ SISWA</span>
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">Kelola data siswa, kartu potrait ber-QR, dan impor CSV.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setBatchPrintList(students)} disabled={!students.length} className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50"><Printer className="h-4 w-4 text-emerald-400" />Cetak Halaman ({students.length})</button>
          <button type="button" onClick={() => { setShowImportModal(true); setImportStatus(null); }} className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"><Upload className="h-4 w-4" />Impor CSV</button>
          <button type="button" onClick={() => { resetForm(); setShowAddEditModal(true); }} className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-500"><Plus className="h-4 w-4" />Tambah Siswa</button>
        </div>
      </header>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col items-center gap-3 md:flex-row">
          <div className="relative w-full flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }} placeholder="Cari nama, NISN, atau nomor wali..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:text-sm" />
          </div>
          <select value={selectedClass} onChange={(e) => { setSelectedClass(e.target.value); setCurrentPage(1); }} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 md:w-60">
            <option value="ALL">Semua Kelas</option>{CLASSES.map((cls) => <option key={cls} value={cls}>{cls}</option>)}
          </select>
          <label className="flex shrink-0 items-center gap-2 text-xs text-slate-500">Tampilkan:
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-bold text-slate-800">{[10, 15, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Menampilkan {totalStudents ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, totalStudents)} dari <strong className="text-emerald-700">{totalStudents.toLocaleString('id-ID')} siswa</strong></span>
          <button type="button" onClick={handleResetCohort} className="text-[11px] text-slate-400 underline hover:text-emerald-700">Muat ulang database 1.500 siswa bawaan</button>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600"><tr><th className="px-4 py-3">Siswa</th><th className="px-3 py-3">NISN & Token QR</th><th className="px-3 py-3">Kelas & Jurusan</th><th className="px-3 py-3">Orang Tua / Wali</th><th className="px-3 py-3">WhatsApp Wali</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400">Memuat data siswa…</td></tr> : students.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400">Tidak ada siswa yang cocok dengan pencarian.</td></tr> : students.map((st) => (
                <tr key={st.id} className="transition-colors hover:bg-slate-50/80">
                  <td className="px-4 py-3"><div className="flex items-center gap-2.5">
                    {st.photoUrl ? <img src={st.photoUrl} alt={st.name} className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 object-cover" /> : <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100"><User className="h-5 w-5 text-slate-400" /></div>}
                    <div><span className="block font-bold text-slate-900">{st.name}</span><span className="text-[10px] text-slate-400">{st.gender === 'L' ? 'Laki-Laki' : 'Perempuan'}</span></div>
                  </div></td>
                  <td className="px-3 py-3"><span className="block font-mono font-bold text-slate-800">{st.nisn}</span><span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700">{st.qrToken}</span></td>
                  <td className="px-3 py-3"><span className="mb-0.5 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-800">{st.className}</span><span className="block max-w-xs truncate text-[10px] text-slate-500">{st.major}</span></td>
                  <td className="px-3 py-3 font-medium text-slate-700">{st.parentName}</td><td className="px-3 py-3 font-mono font-semibold text-emerald-800">{st.parentPhone}</td>
                  <td className="px-4 py-3 text-right"><div className="inline-flex items-center gap-1.5">
                    <button type="button" onClick={() => setSelectedStudentForCard(st)} className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100" title="Pratinjau dan cetak kartu"><QrCode className="h-3.5 w-3.5"/><span>Kartu QR</span></button>
                    <button type="button" onClick={() => { handleOpenEdit(st); setShowAddEditModal(true); }} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" title="Edit siswa"><Edit className="h-3.5 w-3.5"/></button>
                    <button type="button" onClick={() => void handleDeleteStudent(st)} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" title="Hapus siswa"><Trash2 className="h-3.5 w-3.5"/></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 p-4 text-xs">
          <span className="text-slate-500">Halaman <strong className="text-slate-900">{currentPage}</strong> dari <strong className="text-slate-900">{totalPages}</strong></span>
          <div className="flex gap-2">
            <button type="button" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="h-4 w-4"/>Sebelumnya</button>
            <button type="button" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))} className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">Selanjutnya<ChevronRight className="h-4 w-4"/></button>
          </div>
        </div>
      </section>

      {showAddEditModal && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm">
        <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-slate-900 px-6 py-3.5 font-bold text-white"><span>{editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}</span><button type="button" onClick={() => setShowAddEditModal(false)} aria-label="Tutup" className="text-slate-400 hover:text-white"><X className="h-5 w-5"/></button></div>
          <form onSubmit={handleSaveStudent} className="max-h-[85vh] space-y-4 overflow-y-auto p-6">
            <div><label className="mb-1 block text-xs font-bold text-slate-700">Nama Lengkap Siswa</label><input value={formName} onChange={(e) => setFormName(e.target.value)} required className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" placeholder="Nama lengkap"/></div>
            <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs font-bold text-slate-700">NISN</label><input value={formNisn} onChange={(e) => setFormNisn(e.target.value)} required className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500"/></div><div><label className="mb-1 block text-xs font-bold text-slate-700">Jenis Kelamin</label><select value={formGender} onChange={(e) => setFormGender(e.target.value as Gender)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs"><option value="L">Laki-Laki</option><option value="P">Perempuan</option></select></div></div>
            <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs font-bold text-slate-700">Kelas</label><select value={formClass} onChange={(e) => setFormClass(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs">{CLASSES.map((cls) => <option key={cls} value={cls}>{cls}</option>)}</select></div><div><label className="mb-1 block text-xs font-bold text-slate-700">Kompetensi Keahlian</label><select value={formMajor} onChange={(e) => setFormMajor(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs">{MAJORS.map((major) => <option key={major.code} value={major.name}>{major.name}</option>)}</select></div></div>
            <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs font-bold text-slate-700">Nama Orang Tua / Wali</label><input value={formParentName} onChange={(e) => setFormParentName(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs"/></div><div><label className="mb-1 block text-xs font-bold text-slate-700">WhatsApp Wali</label><input value={formParentPhone} onChange={(e) => setFormParentPhone(e.target.value)} required className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-xs"/></div></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><label className="mb-2 block text-xs font-bold text-slate-700">Foto siswa (opsional, maks. 10 MB)</label><div className="flex items-center gap-3">
              {formPhotoUrl ? <img src={formPhotoUrl} alt="Pratinjau foto siswa" className="h-16 w-16 rounded-lg border border-slate-200 object-cover"/> : <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white"><User className="h-7 w-7 text-slate-400"/></div>}
              <div className="flex flex-wrap gap-2"><button type="button" onClick={() => photoInputRef.current?.click()} className="flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"><Upload className="h-3.5 w-3.5"/>{formPhotoUrl ? 'Ganti Foto' : 'Pilih Foto'}</button>{formPhotoUrl && <button type="button" onClick={() => setFormPhotoUrl('')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-white">Hapus Foto</button>}<input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void handlePhotoChange(e)} className="hidden"/></div>
            </div>{photoError && <p role="alert" className="mt-2 text-xs font-semibold text-red-600">{photoError}</p>}<p className="mt-2 text-[10px] text-slate-500">Foto dikompres otomatis agar lebih ringan untuk penyimpanan.</p></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600"><span className="block font-semibold text-slate-800">Token QR Otomatis</span><span className="font-mono text-emerald-700">M3W-{formNisn || '0000000000'}</span></div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowAddEditModal(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">Batal</button><button type="submit" disabled={isSaving || Boolean(photoError)} className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-black text-white shadow-md hover:bg-emerald-700 disabled:opacity-50">{isSaving ? 'Menyimpan…' : 'Simpan Siswa'}</button></div>
          </form>
        </div>
      </div>}

      {showImportModal && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"><div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-slate-900 px-6 py-3.5 font-bold text-white"><span className="flex items-center gap-2"><FileSpreadsheet className="h-4 w-4 text-emerald-400"/>Impor Data Siswa dari CSV</span><button type="button" onClick={() => setShowImportModal(false)} aria-label="Tutup" className="text-slate-400 hover:text-white"><X className="h-5 w-5"/></button></div>
        <div className="space-y-4 p-6"><div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:flex-row sm:items-center"><div><span className="block font-bold text-slate-800">Kolom CSV: nisn, nama, jenis_kelamin, kelas, jurusan, nama_ortu, no_wa_ortu</span></div><button type="button" onClick={downloadStudentCsvTemplate} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 font-bold text-emerald-800 hover:bg-emerald-100"><Download className="h-3.5 w-3.5"/>Unduh Template</button></div>
          <button type="button" onClick={() => csvInputRef.current?.click()} className="w-full rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/30 p-6 text-center hover:border-emerald-500"><Upload className="mx-auto mb-2 h-9 w-9 text-emerald-600"/><span className="block text-sm font-bold text-slate-800">Pilih file CSV</span><span className="mt-1 block text-xs text-slate-400">Dapat memuat data lebih dari 2.000 siswa</span><input ref={csvInputRef} type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden"/></button>
          {importStatus && <div className="flex items-center gap-2 rounded-xl bg-emerald-100 p-3 text-xs font-semibold text-emerald-900"><Check className="h-4 w-4 text-emerald-700"/>{importStatus}</div>}
          {importPreview.length > 0 && <div className="max-h-48 overflow-auto rounded-xl border border-slate-200"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-slate-100 font-bold text-slate-700"><tr><th className="p-2">NISN</th><th className="p-2">Nama</th><th className="p-2">Kelas</th><th className="p-2">WhatsApp</th></tr></thead><tbody className="divide-y divide-slate-100">{importPreview.slice(0, 10).map((row, i) => <tr key={`${row.nisn}-${i}`}><td className="p-2 font-mono">{row.nisn}</td><td className="p-2">{row.name}</td><td className="p-2">{row.className}</td><td className="p-2 font-mono">{row.parentPhone}</td></tr>)}</tbody></table>{importPreview.length > 10 && <p className="p-2 text-[11px] text-slate-400">+ {importPreview.length - 10} baris lainnya</p>}</div>}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowImportModal(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">Batal</button><button type="button" disabled={!importPreview.length} onClick={() => void handleExecuteImport()} className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-black text-white disabled:opacity-40"><Check className="h-4 w-4"/>Proses {importPreview.length} Siswa</button></div>
        </div>
      </div></div>}
      <div className="sr-only" aria-live="polite">{isLoading ? 'Memuat data siswa' : `${totalStudents} siswa`}</div>
    </div>
  );
};
