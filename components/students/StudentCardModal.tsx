'use client';

import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Printer, ShieldCheck, User, X } from 'lucide-react';
import { Student } from '../../src/types';
import { SchoolLogo } from '../common/SchoolLogo';

interface StudentCardModalProps {
  student: Student | null;
  onClose: () => void;
  batchStudents?: Student[];
}

export const StudentCardModal: React.FC<StudentCardModalProps> = ({ student, onClose, batchStudents }) => {
  const studentsToRender = batchStudents?.length ? batchStudents : student ? [student] : [];
  const isBatch = Boolean(batchStudents?.length);

  const handleDownloadQr = (st: Student) => {
    const svg = document.getElementById(`qr-code-svg-${st.id}`);
    if (!svg) return;
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `QR_${st.nisn}_${st.name.replace(/\s+/g, '_')}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (!studentsToRender.length) return null;

  return (
    <div className="student-card-modal fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-md sm:p-6">
      <div className="relative my-auto flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="no-print flex items-center justify-between gap-3 border-b border-slate-700 bg-slate-800 px-4 py-4 text-white sm:px-6">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <h3 className="text-sm font-extrabold sm:text-base">
                {isBatch ? `Cetak Massal Kartu Pelajar (${studentsToRender.length} Siswa)` : `Kartu Pelajar QR - ${student?.name}`}
              </h3>
              <p className="text-xs text-slate-400">Kartu potrait PVC • 54 × 86 mm</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isBatch && student && (
              <button type="button" onClick={() => handleDownloadQr(student)} className="flex items-center gap-1.5 rounded-xl bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-600" title="Unduh QR Code SVG">
                <Download className="h-3.5 w-3.5" /><span className="hidden sm:inline">Unduh QR</span>
              </button>
            )}
            <button type="button" onClick={() => window.print()} className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500">
              <Printer className="h-4 w-4" /><span>Cetak Kartu</span>
            </button>
            <button type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-700 hover:text-white" aria-label="Tutup">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="print-card-area flex flex-1 flex-col items-center gap-8 overflow-y-auto bg-slate-950 p-6 sm:p-8">
          {studentsToRender.map((st) => (
            <article key={st.id} className="printable-card-container student-card relative flex h-[86mm] w-[54mm] shrink-0 flex-col overflow-hidden border border-emerald-700 bg-white text-slate-900 shadow-2xl">
              <header className="flex shrink-0 items-center gap-2 border-b-2 border-amber-400 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 px-2 py-1.5 text-white">
                <SchoolLogo size={26} />
                <div className="min-w-0 flex-1 text-center">
                  <div className="text-[5.5px] font-bold uppercase tracking-wide text-emerald-200">MAJELIS DIKDASMEN PDM KENDAL</div>
                  <div className="text-[8px] font-black leading-tight">SMK MUHAMMADIYAH 3 WELERI</div>
                  <div className="text-[5px] leading-tight text-emerald-100">Jl. Bahari No. 345 Weleri, Kab. Kendal</div>
                </div>
              </header>

              <div className="shrink-0 border-b border-emerald-100 bg-emerald-50 px-2 py-1 text-center">
                <div className="text-[7px] font-black uppercase tracking-wide text-emerald-900">Kartu Tanda Pelajar</div>
                <div className="text-[5.5px] font-bold text-emerald-700">Presensi Gerbang • Berlaku S/D Lulus</div>
              </div>

              <main className="student-card-main flex min-h-0 flex-1 flex-col items-center px-3 pt-1.5">
                <div className="student-card-photo h-[21mm] w-[18mm] shrink-0 overflow-hidden rounded border border-emerald-700 bg-slate-100">
                  {st.photoUrl ? (
                    <img src={st.photoUrl} alt={st.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center"><User className="h-8 w-8 text-slate-400" /></div>
                  )}
                </div>
                <div className="mt-0.5 shrink-0 text-center text-[5px] font-bold text-slate-500">{st.gender === 'L' ? 'LAKI-LAKI' : 'PEREMPUAN'}</div>

                <div className="mt-0.5 w-full shrink-0 space-y-[1px] text-center leading-tight">
                  <div><span className="block text-[5px] font-semibold uppercase text-slate-400">Nama Lengkap</span><span className="block break-words text-[7.5px] font-black text-slate-900">{st.name}</span></div>
                  <div><span className="block text-[5px] font-semibold uppercase text-slate-400">NISN</span><span className="block font-mono text-[7px] font-black">{st.nisn}</span></div>
                  <div><span className="block text-[5px] font-semibold uppercase text-slate-400">Kelas / Kompetensi</span><span className="block break-words text-[5.8px] font-bold text-emerald-800">{st.className} • {st.major}</span></div>
                  <div><span className="block text-[5px] font-semibold uppercase text-slate-400">WA Orang Tua / Wali</span><span className="block break-all font-mono text-[6px] text-slate-700">{st.parentPhone}</span></div>
                </div>

                <div className="student-card-qr-area mt-auto flex shrink-0 flex-col items-center pb-0.5">
                  <div className="student-card-qr flex items-center justify-center rounded-md border border-slate-200 bg-white p-[1mm]">
                    <QRCodeSVG
                      id={`qr-code-svg-${st.id}`}
                      value={st.qrToken}
                      size={64}
                      level="H"
                      marginSize={1}
                      includeMargin={true}
                    />
                  </div>
                  <span className="mt-0.5 max-w-[44mm] truncate text-center font-mono text-[5px] font-bold text-slate-600">{st.qrToken}</span>
                </div>
              </main>

              <footer className="shrink-0 border-t border-slate-200 bg-gradient-to-r from-slate-100 to-emerald-50 px-2 py-0.5 text-center text-[5px] font-semibold text-slate-600">SMK Muga 3 Weleri • Presensi Digital</footer>
            </article>
          ))}
        </div>

        <div className="no-print border-t border-slate-700 bg-slate-800 px-6 py-3 text-center text-xs text-slate-400">Atur ukuran kertas 54 × 86 mm atau gunakan kertas PVC/foto tebal. Pastikan skala cetak 100%.</div>
      </div>
    </div>
  );
};
