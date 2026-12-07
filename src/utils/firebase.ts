import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.AIzaSyDQ9jvKKhh9i16qlVJ9JTrL_NlcPAViFT8!,
  authDomain: process.env.absensi-qr-code-smk-muga.firebaseapp.com!,
  projectId: process.env.absensi-qr-code-smk-muga!,
  storageBucket: process.env.absensi-qr-code-smk-muga.firebasestorage.app!,
  messagingSenderId: process.env.948970365655!,
  appId: process.env.1:948970365655:web:a255d1691291948b40c692!,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app);