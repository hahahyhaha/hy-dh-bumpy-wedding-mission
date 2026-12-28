import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCRJphYlTS3S1ycsLvLL2IyKSTDwJM-fWc',
  authDomain: 'hy-dh-bumpy-wedding-miss-95d61.firebaseapp.com',
  projectId: 'hy-dh-bumpy-wedding-miss-95d61',
  storageBucket: 'hy-dh-bumpy-wedding-miss-95d61.firebasestorage.app',
  messagingSenderId: '506972079338',
  appId: '1:506972079338:web:6befda1264b297b97c8393',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const ROOM_STORAGE_KEY = 'wedding_room_code_v1';
