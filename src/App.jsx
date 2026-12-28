import React, { useState, useEffect, useMemo } from 'react';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import {
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Download,
  Copy,
  Check,
  PhoneCall,
  AlertTriangle,
  Calendar as CalendarIcon,
  ListTodo,
  Search,
  Share2,
  Sparkles,
  ShieldCheck,
  Wallet,
  X,
  Pencil,
  LogOut,
  KeyRound,
} from 'lucide-react';
import { auth, db, ROOM_STORAGE_KEY } from './firebase';
import {
  INITIAL_TASKS,
  INITIAL_CONTACTS,
  INITIAL_PAYMENTS,
  INITIAL_CAUTIONS,
} from './initialData';

const TIMING_ORDER_MAP = {
  '사전 완료': 0,
  '12월(10개월 전)': 1,
  '1월(9개월 전)': 2,
  '2월(8개월 전)': 3,
  '3월(7개월 전)': 4,
  '4월(6개월 전)': 5,
  '5월(5개월 전)': 6,
  '6월(4개월 전)': 7,
  '7월(3개월 전)': 8,
  '8월(2개월 전)': 9,
  '9월(1개월 전)': 10,
  '10월(♥)': 11,
};

function getTimingRank(timing) {
  if (!timing) return 999;
  if (TIMING_ORDER_MAP[timing] !== undefined) return TIMING_ORDER_MAP[timing];
  const m = timing.match(/(\d{1,2})월/);
  return m ? (parseInt(m[1], 10) === 12 ? 1 : parseInt(m[1], 10) + 1) : 500;
}
function hashText(str = '') {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}
// 시기/카테고리별 서로 다른 색상을 위한 헬퍼 (고정 맵에 없을 때 사용)
function getDistinctFallbackStyle(value = '', kind = 'timing') {
  const key = String(value || '').trim();
  const DEFAULT_STYLE = {
    bg: 'hsl(210, 20%, 92%)',
    fg: 'hsl(215, 22%, 25%)',
    border: 'hsl(210, 18%, 74%)',
  };

  const toStyleObj = (entry) => {
    const safe = entry && entry.bg && entry.fg && entry.border ? entry : DEFAULT_STYLE;
    return {
      backgroundColor: safe.bg,
      color: safe.fg,
      borderColor: safe.border,
    };
  };

  if (kind === 'timing') {
    const timingByMonth = {
      12: { bg: 'hsl(220, 82%, 89%)', fg: 'hsl(222, 72%, 26%)', border: 'hsl(220, 65%, 70%)' },
      1:  { bg: 'hsl(272, 82%, 90%)', fg: 'hsl(274, 68%, 27%)', border: 'hsl(272, 64%, 72%)' },
      2:  { bg: 'hsl(168, 74%, 87%)', fg: 'hsl(170, 78%, 21%)', border: 'hsl(168, 60%, 62%)' },
      3:  { bg: 'hsl(36, 94%, 87%)',  fg: 'hsl(28, 86%, 23%)',  border: 'hsl(34, 78%, 64%)' },
      4:  { bg: 'hsl(334, 86%, 89%)', fg: 'hsl(336, 76%, 26%)', border: 'hsl(334, 72%, 70%)' },
      5:  { bg: 'hsl(142, 66%, 86%)', fg: 'hsl(144, 72%, 21%)', border: 'hsl(142, 54%, 60%)' },
      6:  { bg: 'hsl(204, 88%, 89%)', fg: 'hsl(208, 78%, 25%)', border: 'hsl(204, 72%, 68%)' },
      7:  { bg: 'hsl(24, 92%, 88%)',  fg: 'hsl(20, 84%, 24%)',  border: 'hsl(22, 76%, 66%)' },
      8:  { bg: 'hsl(296, 76%, 89%)', fg: 'hsl(298, 64%, 26%)', border: 'hsl(296, 60%, 71%)' },
      9:  { bg: 'hsl(52, 94%, 85%)',  fg: 'hsl(44, 86%, 21%)',  border: 'hsl(50, 78%, 60%)' },
      10: { bg: 'hsl(186, 80%, 87%)', fg: 'hsl(190, 80%, 22%)', border: 'hsl(186, 64%, 63%)' },
      11: { bg: 'hsl(352, 86%, 89%)', fg: 'hsl(354, 76%, 26%)', border: 'hsl(352, 72%, 70%)' },
    };

    if (key === '사전 완료') {
      return toStyleObj({ bg: 'hsl(210, 18%, 90%)', fg: 'hsl(215, 16%, 30%)', border: 'hsl(210, 14%, 72%)' });
    }

    const m = key.match(/(\d{1,2})\s*월/);
    if (m) {
      const month = parseInt(m[1], 10);
      if (timingByMonth[month]) return toStyleObj(timingByMonth[month]);
    }

    const timingFallback = Object.values(timingByMonth);
    const rawHash = typeof hashText === 'function' ? hashText(`timing:${key}`) : 0;
    const idx = Math.abs(Number(rawHash) || 0) % timingFallback.length;
    return toStyleObj(timingFallback[idx]);
  }

  const pinnedCategory = {
    '기본 준비':                  { bg: 'hsl(214, 90%, 88%)', fg: 'hsl(216, 82%, 24%)', border: 'hsl(214, 74%, 66%)' },
    '예물':                       { bg: 'hsl(26, 94%, 87%)',  fg: 'hsl(22, 86%, 23%)',  border: 'hsl(24, 78%, 64%)' },
    '신부/신랑 의상 및 스타일링': { bg: 'hsl(274, 86%, 89%)', fg: 'hsl(276, 72%, 26%)', border: 'hsl(274, 68%, 70%)' },
    '가족 의상 및 스타일링':        { bg: 'hsl(188, 84%, 86%)', fg: 'hsl(192, 84%, 21%)', border: 'hsl(188, 68%, 62%)' },
    '신혼여행':                   { bg: 'hsl(48, 95%, 85%)',  fg: 'hsl(40, 88%, 21%)',  border: 'hsl(46, 80%, 60%)' },
    '촬영·스냅·영상':             { bg: 'hsl(346, 88%, 88%)', fg: 'hsl(348, 78%, 25%)', border: 'hsl(346, 72%, 68%)' },
    '본식 기획·진행':             { bg: 'hsl(196, 88%, 86%)', fg: 'hsl(200, 82%, 22%)', border: 'hsl(196, 72%, 62%)' },
    '하객/청첩장/교통':           { bg: 'hsl(152, 74%, 85%)', fg: 'hsl(154, 80%, 20%)', border: 'hsl(152, 60%, 58%)' },
  };

  if (pinnedCategory[key]) return toStyleObj(pinnedCategory[key]);

  const categoryPalette = [
    { bg: 'hsl(214, 90%, 88%)', fg: 'hsl(216, 82%, 24%)', border: 'hsl(214, 74%, 66%)' },
    { bg: 'hsl(26, 94%, 87%)',  fg: 'hsl(22, 86%, 23%)',  border: 'hsl(24, 78%, 64%)' },
    { bg: 'hsl(274, 86%, 89%)', fg: 'hsl(276, 72%, 26%)', border: 'hsl(274, 68%, 70%)' },
    { bg: 'hsl(188, 84%, 86%)', fg: 'hsl(192, 84%, 21%)', border: 'hsl(188, 68%, 62%)' },
    { bg: 'hsl(346, 88%, 88%)', fg: 'hsl(348, 78%, 25%)', border: 'hsl(346, 72%, 68%)' },
    { bg: 'hsl(48, 95%, 85%)',  fg: 'hsl(40, 88%, 21%)',  border: 'hsl(46, 80%, 60%)' },
    { bg: 'hsl(152, 74%, 85%)', fg: 'hsl(154, 80%, 20%)', border: 'hsl(152, 60%, 58%)' },
    { bg: 'hsl(306, 80%, 88%)', fg: 'hsl(308, 68%, 25%)', border: 'hsl(306, 64%, 69%)' },
    { bg: 'hsl(236, 84%, 89%)', fg: 'hsl(238, 70%, 26%)', border: 'hsl(236, 66%, 70%)' },
    { bg: 'hsl(12, 90%, 88%)',  fg: 'hsl(10, 80%, 24%)',  border: 'hsl(12, 74%, 67%)' },
    { bg: 'hsl(168, 76%, 86%)', fg: 'hsl(170, 78%, 21%)', border: 'hsl(168, 62%, 61%)' },
    { bg: 'hsl(88, 74%, 85%)',  fg: 'hsl(90, 70%, 20%)',  border: 'hsl(88, 58%, 59%)' },
  ];

  let h = typeof hashText === 'function' ? hashText(`category:${key}`) : 0;
  h = (Number(h) >>> 0);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  const idx = (h >>> 0) % categoryPalette.length;
  return toStyleObj(categoryPalette[idx]);
}

const PAYMENT_TYPES = [
  '대관',
  '식장 디렉팅',
  '식대',
  '스드메(희윤·도형)',
  '예물',
  '부대비용',
  '신혼여행',
  '기타',
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState('checklist');
  const [syncStatus, setSyncStatus] = useState('idle');
  const [toast, setToast] = useState(null);

  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [contacts, setContacts] = useState(INITIAL_CONTACTS);
  const [payments, setPayments] = useState(INITIAL_PAYMENTS);
  const [cautions, setCautions] = useState(INITIAL_CAUTIONS);

  const savedRoom =
    typeof window !== 'undefined'
      ? localStorage.getItem(ROOM_STORAGE_KEY) || ''
      : '';
  const [roomCode, setRoomCode] = useState(savedRoom);
  const [roomInput, setRoomInput] = useState(savedRoom);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterTiming, setFilterTiming] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);

  const [newTimingMode, setNewTimingMode] = useState('select');
  const [newTimingSelect, setNewTimingSelect] = useState('6월(4개월 전)');
  const [newTimingCustom, setNewTimingCustom] = useState('');
  const [newCategoryMode, setNewCategoryMode] = useState('select');
  const [newCategorySelect, setNewCategorySelect] = useState('본식 기획·진행');
  const [newCategoryCustom, setNewCategoryCustom] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskNote, setNewTaskNote] = useState('');

  const [copiedExcel, setCopiedExcel] = useState(false);
  const [newPayment, setNewPayment] = useState({
    date: '2027-08-15',
    type: '대관', // 또는 PAYMENT_TYPES[0]
    vendor: '',
    amount: '',
    method: '계좌이체',
    institution: '',
    memo: '',
  });
  const [customPaymentType, setCustomPaymentType] = useState('');
  const [newContact, setNewContact] = useState({
    role: '',
    name: '',
    phone: '',
    backup: '',
    note: '',
  });
  const [newCaution, setNewCaution] = useState({
    title: '',
    tag: '추가 규칙',
    detail: '',
  });

  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editingTaskDraft, setEditingTaskDraft] = useState({
    timing: '',
    category: '',
    task: '',
    note: '',
  });
  const [editingPaymentId, setEditingPaymentId] = useState(null);
  const [editingPaymentDraft, setEditingPaymentDraft] = useState({
    date: '',
    type: '대관', // 또는 PAYMENT_TYPES[0]
    vendor: '',
    amount: '',
    method: '계좌이체',
    institution: '',
    memo: '',
  });
  const [editingCautionId, setEditingCautionId] = useState(null);
  const [editingCautionDraft, setEditingCautionDraft] = useState({
    title: '',
    tag: '',
    detail: '',
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!user || !roomCode) return;
    setSyncStatus('connecting');
    const roomDocRef = doc(db, 'weddingRooms', roomCode);
    return onSnapshot(
      roomDocRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          if (Array.isArray(d.tasks) && d.tasks.length > 0) setTasks(d.tasks);
          if (Array.isArray(d.contacts)) setContacts(d.contacts);
          if (Array.isArray(d.payments)) setPayments(d.payments);
          if (Array.isArray(d.cautions)) setCautions(d.cautions);
        } else {
          setDoc(roomDocRef, {
            tasks: INITIAL_TASKS,
            contacts: INITIAL_CONTACTS,
            payments: INITIAL_PAYMENTS,
            cautions: INITIAL_CAUTIONS,
            updatedAt: new Date().toISOString(),
          });
        }
        setSyncStatus('synced');
      },
      () => setSyncStatus('local')
    );
  }, [user, roomCode]);

  const persistAll = async (nextState) => {
    if (!user || !roomCode) return;
    const payload = {
      tasks: nextState.tasks ?? tasks,
      contacts: nextState.contacts ?? contacts,
      payments: nextState.payments ?? payments,
      cautions: nextState.cautions ?? cautions,
      updatedAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'weddingRooms', roomCode), payload, { merge: true });
      setSyncStatus('synced');
    } catch {
      setSyncStatus('local');
      showToast('저장에 실패했습니다. Firestore 규칙/UID를 확인하세요.');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPassword('');
    } catch {
      setLoginError('이메일 또는 비밀번호를 다시 확인해주세요.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleConnectRoom = () => {
    const clean = roomInput.trim();
    if (!clean) {
      showToast('방 코드를 입력해주세요.');
      return;
    }
    localStorage.setItem(ROOM_STORAGE_KEY, clean);
    setRoomCode(clean);
    showToast('공유 코드가 저장되고 연결되었습니다.');
  };

  const timingOptions = useMemo(() => {
    const s = new Set([
      ...Object.keys(TIMING_ORDER_MAP),
      ...tasks.map((t) => t.timing).filter(Boolean),
    ]);
    return Array.from(s).sort((a, b) => getTimingRank(a) - getTimingRank(b));
  }, [tasks]);

  const categoryOptions = useMemo(() => {
    const s = new Set([
      '예물',
      '기본 준비',
      '촬영·스냅·영상',
      '신부/신랑 의상 및 스타일링',
      '가족 의상 및 스타일링',
      '본식 기획·진행',
      '신혼여행',
      '상견례',
      '하객/청첩장/교통',
      ...tasks.map((t) => t.category).filter(Boolean),
    ]);
    return Array.from(s);
  }, [tasks]);

  const sortedTasks = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        const diff = getTimingRank(a.timing) - getTimingRank(b.timing);
        return diff !== 0 ? diff : a.category.localeCompare(b.category, 'ko');
      }),
    [tasks]
  );

  const filteredTasks = useMemo(
    () =>
      sortedTasks.filter((t) => {
        if (onlyIncomplete && t.done) return false;
        if (filterTiming !== 'ALL' && t.timing !== filterTiming) return false;
        if (filterCategory !== 'ALL' && t.category !== filterCategory) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            t.task.toLowerCase().includes(q) ||
            (t.note || '').toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.timing.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [sortedTasks, onlyIncomplete, filterTiming, filterCategory, searchQuery]
  );

  const progressStats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.done).length;
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  }, [tasks]);

  const handleToggleTask = async (id) => {
    const nextTasks = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTasks(nextTasks);
    await persistAll({ tasks: nextTasks });
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    const timing = newTimingMode === 'custom' ? newTimingCustom.trim() : newTimingSelect;
    const category = newCategoryMode === 'custom' ? newCategoryCustom.trim() : newCategorySelect;
    const taskText = newTaskText.trim();
    if (!timing || !category || !taskText) return;
    const nextTasks = [
      ...tasks,
      { id: `t-${Date.now()}`, done: false, timing, category, task: taskText, note: newTaskNote.trim() },
    ];
    setTasks(nextTasks);
    await persistAll({ tasks: nextTasks });
    setNewTaskText('');
    setNewTaskNote('');
  };

  const handleDeleteTask = async (id) => {
    const nextTasks = tasks.filter((t) => t.id !== id);
    setTasks(nextTasks);
    await persistAll({ tasks: nextTasks });
  };

  const startEditTask = (item) => {
    setEditingTaskId(item.id);
    setEditingTaskDraft({ timing: item.timing, category: item.category, task: item.task, note: item.note || '' });
  };

  const handleSaveTaskEdit = async (id) => {
    const nextTasks = tasks.map((t) => (t.id === id ? { ...t, ...editingTaskDraft } : t));
    setTasks(nextTasks);
    setEditingTaskId(null);
    await persistAll({ tasks: nextTasks });
  };

  const excelTsv = useMemo(() => {
    const header = ['완료', '시기', '카테고리', '할 일', '비고'].join('\t');
    const rows = sortedTasks.map((t) =>
      [t.done ? 'O' : '', t.timing, t.category, t.task, t.note || '']
        .map((c) => String(c).replace(/\t|\r?\n/g, ' '))
        .join('\t')
    );
    return [header, ...rows].join('\n');
  }, [sortedTasks]);

  const handleCopyExcel = async () => {
    await navigator.clipboard.writeText(excelTsv);
    setCopiedExcel(true);
    showToast('엑셀 복사용으로 복사되었습니다.');
    setTimeout(() => setCopiedExcel(false), 2000);
  };

  const handleDownloadCsv = () => {
    const BOM = '\uFEFF';
    const header = ['완료', '시기', '카테고리', '할 일', '비고'];
    const rows = sortedTasks.map((t) =>
      [t.done ? 'O' : '', t.timing, t.category, t.task, t.note || '']
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([BOM + [header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '결혼준비_체크리스트_2027.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!newContact.role.trim() || !newContact.name.trim()) return;
    const nextContacts = [...contacts, { id: `c-${Date.now()}`, ...newContact }];
    setContacts(nextContacts);
    await persistAll({ contacts: nextContacts });
    setNewContact({ role: '', name: '', phone: '', backup: '', note: '' });
  };

  const handleUpdateContactField = async (id, field, value) => {
    const nextContacts = contacts.map((c) => (c.id === id ? { ...c, [field]: value } : c));
    setContacts(nextContacts);
    await persistAll({ contacts: nextContacts });
  };

  const handleDeleteContact = async (id) => {
    const nextContacts = contacts.filter((c) => c.id !== id);
    setContacts(nextContacts);
    await persistAll({ contacts: nextContacts });
  };

  const handleAddCaution = async (e) => {
    e.preventDefault();
    if (!newCaution.title.trim() || !newCaution.detail.trim()) return;
    const nextCautions = [...cautions, { id: `rule-${Date.now()}`, ...newCaution }];
    setCautions(nextCautions);
    await persistAll({ cautions: nextCautions });
    setNewCaution({ title: '', tag: '추가 규칙', detail: '' });
  };

  const startEditCaution = (r) => {
    setEditingCautionId(r.id);
    setEditingCautionDraft({ title: r.title, tag: r.tag || '', detail: r.detail });
  };

  const handleSaveCautionEdit = async (id) => {
    const nextCautions = cautions.map((r) => (r.id === id ? { ...r, ...editingCautionDraft } : r));
    setCautions(nextCautions);
    setEditingCautionId(null);
    await persistAll({ cautions: nextCautions });
  };

  const handleDeleteCaution = async (id) => {
    const nextCautions = cautions.filter((r) => r.id !== id);
    setCautions(nextCautions);
    await persistAll({ cautions: nextCautions });
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    const amt = Number(String(newPayment.amount).replace(/[^0-9]/g, ''));
    if (!newPayment.vendor.trim() || !amt) return;
    const nextPayments = [...payments, { id: `p-${Date.now()}`, ...newPayment, amount: amt, paid: false }].sort((a, b) => a.date.localeCompare(b.date));
    setPayments(nextPayments);
    await persistAll({ payments: nextPayments });
    setNewPayment({ ...newPayment, vendor: '', amount: '', institution: '', memo: '' });
  };

  const handleTogglePayment = async (id) => {
    const nextPayments = payments.map((p) => (p.id === id ? { ...p, paid: !p.paid } : p));
    setPayments(nextPayments);
    await persistAll({ payments: nextPayments });
  };

  const handleUpdatePaymentField = async (id, field, value) => {
    const nextPayments = payments.map((p) => (p.id === id ? { ...p, [field]: value } : p));
    setPayments(nextPayments);
    await persistAll({ payments: nextPayments });
  };

  const startEditPayment = (p) => {
    setEditingPaymentId(p.id);
    setEditingPaymentDraft({ date: p.date, type: p.type, vendor: p.vendor, amount: String(p.amount), method: p.method || '계좌이체', institution: p.institution || '', memo: p.memo || '' });
  };

  const handleSavePaymentEdit = async (id) => {
    const amt = Number(String(editingPaymentDraft.amount).replace(/[^0-9]/g, ''));
    if (!editingPaymentDraft.vendor.trim() || !amt) return;
    const nextPayments = payments.map((p) => (p.id === id ? { ...p, ...editingPaymentDraft, amount: amt } : p)).sort((a, b) => a.date.localeCompare(b.date));
    setPayments(nextPayments);
    setEditingPaymentId(null);
    await persistAll({ payments: nextPayments });
  };

  const handleDeletePayment = async (id) => {
    const nextPayments = payments.filter((p) => p.id !== id);
    setPayments(nextPayments);
    await persistAll({ payments: nextPayments });
  };

  const monthlyPayments = useMemo(() => {
    const groups = new Map();
    [...payments].sort((a, b) => a.date.localeCompare(b.date)).forEach((p) => {
      const ym = (p.date || '').slice(0, 7) || '미정';
      if (!groups.has(ym)) groups.set(ym, []);
      groups.get(ym).push(p);
    });
    return Array.from(groups.entries()).map(([ym, items]) => {
      const total = items.reduce((s, x) => s + Number(x.amount || 0), 0);
      const paid = items.filter((x) => x.paid).reduce((s, x) => s + Number(x.amount || 0), 0);
      const [y, m] = ym.split('-');
      return { ym, label: y && m ? `${y}년 ${Number(m)}월` : ym, items, total, paid };
    });
  }, [payments]);

  const paymentSummary = useMemo(() => {
    const total = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const paid = payments.filter((p) => p.paid).reduce((s, p) => s + Number(p.amount || 0), 0);
    return { total, paid, remain: total - paid };
  }, [payments]);

  if (!authReady) {
    return <div className="min-h-screen bg-stone-50 flex items-center justify-center text-sm text-stone-600">인증 확인 중...</div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 font-bold text-lg text-stone-900"><KeyRound className="w-5 h-5 text-rose-600" /> 로그인</div>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일" className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="비밀번호" className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm" />
          {loginError && <p className="text-xs text-red-600">{loginError}</p>}
          <button type="submit" disabled={loggingIn} className="w-full bg-stone-900 text-white rounded-xl py-2.5 text-sm font-semibold hover:bg-stone-800 disabled:opacity-50">{loggingIn ? '로그인 중...' : '로그인'}</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-800 flex flex-col">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-stone-900 text-white px-4 py-3 rounded-xl shadow-lg text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-rose-300" />
          <span>{toast}</span>
        </div>
      )}

      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">2027.10.16 D-Day</span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${syncStatus === 'synced' ? 'bg-emerald-100 text-emerald-800' : syncStatus === 'connecting' ? 'bg-amber-100 text-amber-800' : 'bg-stone-200 text-stone-700'}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {syncStatus === 'synced' ? '실시간 공유 저장 중' : syncStatus === 'connecting' ? '연결 중...' : '연결 대기/로컬'}
              </span>
              <span className="text-xs text-stone-500">{user.email}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 mt-1">우리 결혼준비 플래너 &amp; 체크리스트</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-stone-100 p-2 rounded-xl">
            <Share2 className="w-4 h-4 text-stone-500 ml-1" />
            <input type="text" value={roomInput} onChange={(e) => setRoomInput(e.target.value)} className="bg-white border border-stone-300 rounded-lg px-2.5 py-1 text-xs w-40 sm:w-52" placeholder="랜덤 방 코드 붙여넣기" />
            <button type="button" onClick={handleConnectRoom} className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800">연결</button>
            <button type="button" onClick={() => signOut(auth)} className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-xs flex items-center gap-1 hover:bg-stone-50"><LogOut className="w-3.5 h-3.5" />로그아웃</button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-3">
          <div className="flex items-center justify-between text-xs text-stone-600 mb-1">
            <span>전체 진행률: <strong>{progressStats.done}</strong> / {progressStats.total} 완료</span>
            <span className="font-semibold text-rose-700">{progressStats.pct}%</span>
          </div>
          <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
            <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${progressStats.pct}%` }} />
          </div>
        </div>

        <nav className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1 sm:gap-2 overflow-x-auto border-t border-stone-100">
          {[
            { id: 'checklist', label: '체크리스트', icon: ListTodo },
            { id: 'excel', label: '엑셀 복사용 표', icon: Download },
            { id: 'calendar', label: '계약금·중도금·잔금 캘린더', icon: CalendarIcon },
            { id: 'contacts', label: '당일 연락망 (비상)', icon: PhoneCall },
            { id: 'cautions', label: '주의사항 & 정산규칙', icon: AlertTriangle },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition ${activeTab === tab.id ? 'border-rose-500 text-rose-700 bg-rose-50/50' : 'border-transparent text-stone-600 hover:text-stone-900'}`}>
                <Icon className="w-4 h-4" />{tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {!roomCode && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm">
            상단에 콘솔에서 만든 <strong>랜덤 방 코드</strong>를 붙여넣고 <strong>연결</strong>을 눌러주세요.
          </div>
        )}

        {activeTab === 'checklist' && (
          <div className="space-y-6">
            <form onSubmit={handleAddTask} className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-3 space-y-1">
                <div className="flex justify-between text-xs"><span className="font-semibold">시기</span><button type="button" onClick={() => setNewTimingMode((m) => (m === 'select' ? 'custom' : 'select'))} className="text-rose-600">{newTimingMode === 'select' ? '+ 직접 입력' : '목록'}</button></div>
                {newTimingMode === 'select' ? (
                  <select value={newTimingSelect} onChange={(e) => setNewTimingSelect(e.target.value)} className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm bg-white">{timingOptions.map((o) => <option key={o} value={o}>{o}</option>)}</select>
                ) : (
                  <input type="text" value={newTimingCustom} onChange={(e) => setNewTimingCustom(e.target.value)} placeholder="예: 11월" className="w-full border border-rose-300 rounded-xl px-3 py-2 text-sm" />
                )}
              </div>
              <div className="md:col-span-3 space-y-1">
                <div className="flex justify-between text-xs"><span className="font-semibold">카테고리</span><button type="button" onClick={() => setNewCategoryMode((m) => (m === 'select' ? 'custom' : 'select'))} className="text-rose-600">{newCategoryMode === 'select' ? '+ 직접 입력' : '목록'}</button></div>
                {newCategoryMode === 'select' ? (
                  <select value={newCategorySelect} onChange={(e) => setNewCategorySelect(e.target.value)} className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm bg-white">{categoryOptions.map((o) => <option key={o} value={o}>{o}</option>)}</select>
                ) : (
                  <input type="text" value={newCategoryCustom} onChange={(e) => setNewCategoryCustom(e.target.value)} placeholder="예: 혼수/가전" className="w-full border border-rose-300 rounded-xl px-3 py-2 text-sm" />
                )}
              </div>
              <div className="md:col-span-3 space-y-1">
                <span className="text-xs font-semibold">할 일</span>
                <input type="text" value={newTaskText} onChange={(e) => setNewTaskText(e.target.value)} placeholder="새 할 일" className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm" />
              </div>
              <div className="md:col-span-3 space-y-1">
                <span className="text-xs font-semibold">비고</span>
                <div className="flex gap-2">
                  <input type="text" value={newTaskNote} onChange={(e) => setNewTaskNote(e.target.value)} placeholder="메모" className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm" />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold shrink-0"><Plus className="w-4 h-4" /></button>
                </div>
              </div>
            </form>

            <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col md:flex-row gap-3 justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="검색..." className="w-full pl-9 pr-3 py-2 border border-stone-200 rounded-xl text-sm" />
              </div>
              <div className="flex flex-wrap gap-2">
                <select value={filterTiming} onChange={(e) => setFilterTiming(e.target.value)} className="border border-stone-200 rounded-xl px-3 py-2 text-xs sm:text-sm bg-white"><option value="ALL">모든 시기</option>{timingOptions.map((o) => <option key={o} value={o}>{o}</option>)}</select>
                <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="border border-stone-200 rounded-xl px-3 py-2 text-xs sm:text-sm bg-white"><option value="ALL">모든 카테고리</option>{categoryOptions.map((o) => <option key={o} value={o}>{o}</option>)}</select>
                <button type="button" onClick={() => setOnlyIncomplete((v) => !v)} className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-medium border ${onlyIncomplete ? 'bg-rose-50 border-rose-300 text-rose-700' : 'bg-white border-stone-200'}`}>미완료만</button>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-stone-100 text-stone-700 text-xs border-b border-stone-200">
                      <th className="py-3 px-4 w-16 text-center">완료</th>
                      <th className="py-3 px-4 w-40">시기</th>
                      <th className="py-3 px-4 w-48">카테고리</th>
                      <th className="py-3 px-4">할 일</th>
                      <th className="py-3 px-4 w-64">비고</th>
                      <th className="py-3 px-3 w-20 text-center">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-sm">
                    {filteredTasks.map((item) => {
                      const isEditing = editingTaskId === item.id;
                      return (
                        <tr key={item.id} className={item.done ? 'bg-stone-50/70 text-stone-400' : 'hover:bg-rose-50/30'}>
                          <td className="py-3 px-4 text-center"><button type="button" onClick={() => handleToggleTask(item.id)} className="text-rose-600">{item.done ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-stone-400" />}</button></td>
                          <td className="py-3 px-4 whitespace-nowrap">
  {isEditing ? (
    <input value={editingTaskDraft.timing} onChange={(e) => setEditingTaskDraft({ ...editingTaskDraft, timing: e.target.value })} className="w-32 border rounded px-2 py-1 text-xs text-stone-900" />
  ) : (() => {
    const timingMap = typeof TIMING_BADGE_STYLES !== 'undefined' ? TIMING_BADGE_STYLES : null;
    const hasCustomTiming = Boolean(timingMap && timingMap[item.timing]);
    return (
      <span
        style={hasCustomTiming ? undefined : getDistinctFallbackStyle(item.timing, 'timing')}
        className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-medium border ${hasCustomTiming ? timingMap[item.timing] : ''}`}
      >
        {item.timing}
      </span>
    );
  })()}
</td>
                          <td className="py-3 px-4 whitespace-nowrap">
  {isEditing ? (
    <input value={editingTaskDraft.category} onChange={(e) => setEditingTaskDraft({ ...editingTaskDraft, category: e.target.value })} className="w-36 border rounded px-2 py-1 text-xs text-stone-900" />
  ) : (() => {
    const categoryMap = typeof CATEGORY_BADGE_STYLES !== 'undefined' ? CATEGORY_BADGE_STYLES : null;
    const hasCustomCategory = Boolean(categoryMap && categoryMap[item.category]);
    return (
      <span
        style={hasCustomCategory ? undefined : getDistinctFallbackStyle(item.category, 'category')}
        className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-medium border ${hasCustomCategory ? categoryMap[item.category] : ''}`}
      >
        {item.category}
      </span>
    );
  })()}
</td>
                          <td className={`py-3 px-4 font-medium ${item.done ? 'line-through text-stone-400' : 'text-stone-900'}`}>{isEditing ? <input value={editingTaskDraft.task} onChange={(e) => setEditingTaskDraft({ ...editingTaskDraft, task: e.target.value })} className="w-full border rounded px-2 py-1 text-sm text-stone-900" /> : item.task}</td>
                          <td className="py-3 px-4 text-xs text-stone-500">{isEditing ? <input value={editingTaskDraft.note} onChange={(e) => setEditingTaskDraft({ ...editingTaskDraft, note: e.target.value })} className="w-full border rounded px-2 py-1 text-xs text-stone-900" /> : item.note || '-'}</td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex gap-1"><button type="button" onClick={() => handleSaveTaskEdit(item.id)} className="text-emerald-600 p-1"><Check className="w-4 h-4" /></button><button type="button" onClick={() => setEditingTaskId(null)} className="text-stone-400 p-1"><X className="w-4 h-4" /></button></div>
                            ) : (
                              <div className="inline-flex gap-1"><button type="button" onClick={() => startEditTask(item)} className="text-stone-400 hover:text-rose-600 p-1"><Pencil className="w-4 h-4" /></button><button type="button" onClick={() => handleDeleteTask(item.id)} className="text-stone-400 hover:text-red-600 p-1"><Trash2 className="w-4 h-4" /></button></div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'excel' && (
          <div className="space-y-4">
            <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-wrap justify-between gap-4">
              <div><h2 className="text-lg font-bold">엑셀 붙여넣기 전용 표</h2><p className="text-sm text-stone-500">복사 후 엑셀 A1에서 붙여넣거나 CSV로 다운로드하세요.</p></div>
              <div className="flex gap-2">
                <button type="button" onClick={handleCopyExcel} className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center gap-2">{copiedExcel ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copiedExcel ? '복사됨!' : '엑셀 복사용 복사'}</button>
                <button type="button" onClick={handleDownloadCsv} className="px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold flex items-center gap-2"><Download className="w-4 h-4" />CSV 다운로드</button>
              </div>
            </div>
            <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm"><thead className="bg-emerald-50 border-b"><tr><th className="py-2.5 px-3">완료</th><th className="py-2.5 px-3">시기</th><th className="py-2.5 px-3">카테고리</th><th className="py-2.5 px-3">할 일</th><th className="py-2.5 px-3">비고</th></tr></thead><tbody className="divide-y">{sortedTasks.map((t) => <tr key={t.id}><td className="py-2 px-3">{t.done ? 'O' : ''}</td><td className="py-2 px-3">{t.timing}</td><td className="py-2 px-3">{t.category}</td><td className="py-2 px-3">{t.task}</td><td className="py-2 px-3 text-stone-600">{t.note}</td></tr>)}</tbody></table>
            </div>
          </div>
        )}

        {activeTab === 'calendar' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border rounded-2xl p-4"><div className="text-xs text-stone-500 flex items-center gap-1"><Wallet className="w-4 h-4" />총 예정</div><div className="text-2xl font-bold mt-1">{paymentSummary.total.toLocaleString()}원</div></div>
              <div className="bg-white border border-emerald-200 rounded-2xl p-4"><div className="text-xs text-emerald-700">납부 완료</div><div className="text-2xl font-bold text-emerald-700 mt-1">{paymentSummary.paid.toLocaleString()}원</div></div>
              <div className="bg-white border border-rose-200 rounded-2xl p-4"><div className="text-xs text-rose-700">남은 금액</div><div className="text-2xl font-bold text-rose-700 mt-1">{paymentSummary.remain.toLocaleString()}원</div></div>
            </div>

            <form onSubmit={handleAddPayment} className="bg-white border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              <input type="date" value={newPayment.date} onChange={(e) => setNewPayment({ ...newPayment, date: e.target.value })} className="border rounded-xl px-3 py-2 text-sm" />
              <div className="flex flex-wrap items-center gap-2">
  <select
    value={PAYMENT_TYPES.includes(newPayment.type) ? newPayment.type : '__CUSTOM__'}
    onChange={(e) => {
      const val = e.target.value;
      if (val === '__CUSTOM__') {
        const nextCustom = PAYMENT_TYPES.includes(newPayment.type) ? '' : newPayment.type;
        setCustomPaymentType(nextCustom);
        setNewPayment({ ...newPayment, type: nextCustom });
      } else {
        setCustomPaymentType('');
        setNewPayment({ ...newPayment, type: val });
      }
    }}
    className="border rounded-xl px-3 py-2 text-sm bg-white"
  >
    {PAYMENT_TYPES.map((t) => (
      <option key={t} value={t}>
        {t}
      </option>
    ))}
    <option value="__CUSTOM__">직접 입력</option>
  </select>

  {!PAYMENT_TYPES.includes(newPayment.type) && (
    <input
      type="text"
      value={customPaymentType || newPayment.type}
      onChange={(e) => {
        const val = e.target.value;
        setCustomPaymentType(val);
        setNewPayment({ ...newPayment, type: val });
      }}
      placeholder="카테고리 직접 입력"
      className="border rounded-xl px-3 py-2 text-sm bg-white w-40"
    />
  )}
</div>
              <input value={newPayment.vendor} onChange={(e) => setNewPayment({ ...newPayment, vendor: e.target.value })} placeholder="업체명" className="border rounded-xl px-3 py-2 text-sm" />
              <input type="number" value={newPayment.amount} onChange={(e) => setNewPayment({ ...newPayment, amount: e.target.value })} placeholder="금액" className="border rounded-xl px-3 py-2 text-sm" />
              <select value={newPayment.method} onChange={(e) => setNewPayment({ ...newPayment, method: e.target.value })} className="border rounded-xl px-3 py-2 text-sm bg-white"><option value="계좌이체">계좌이체</option><option value="카드">카드</option><option value="현금">현금</option><option value="기타">기타</option></select>
              <input value={newPayment.institution} onChange={(e) => setNewPayment({ ...newPayment, institution: e.target.value })} placeholder="은행/카드사" className="border rounded-xl px-3 py-2 text-sm" />
              <button type="submit" className="bg-rose-600 text-white rounded-xl px-4 py-2 text-sm font-semibold">추가</button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {monthlyPayments.map((g) => (
                <div key={g.ym} className="bg-white border rounded-2xl p-4 space-y-2">
                  <div className="flex justify-between font-bold border-b pb-2"><span>{g.label}</span><span className="text-xs">{g.total.toLocaleString()}원</span></div>
                  {g.items.map((p) => (
                    <button key={p.id} type="button" onClick={() => handleTogglePayment(p.id)} className={`w-full text-left rounded-xl border px-3 py-2 flex justify-between ${p.paid ? 'bg-emerald-50 border-emerald-200' : 'bg-stone-50'}`}>
                      <div><div className="text-xs font-semibold">{p.vendor} ({p.type})</div><div className="text-[11px] text-stone-500">{p.date} · {p.method} {p.institution ? `· ${p.institution}` : ''}</div></div>
                      <div className="text-xs font-bold">{Number(p.amount).toLocaleString()}원</div>
                    </button>
                  ))}
                </div>
              ))}
            </div>

            <div className="bg-white border rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm"><thead className="bg-stone-100 text-xs border-b"><tr><th className="py-2.5 px-4">납부</th><th className="py-2.5 px-4">날짜</th><th className="py-2.5 px-4">구분</th><th className="py-2.5 px-4">업체</th><th className="py-2.5 px-4">수단</th><th className="py-2.5 px-4">은행/카드사</th><th className="py-2.5 px-4 text-right">금액</th><th className="py-2.5 px-3 text-center">관리</th></tr></thead><tbody className="divide-y">{payments.map((p) => {
                const isEditing = editingPaymentId === p.id;
                return (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4"><button type="button" onClick={() => handleTogglePayment(p.id)} className="text-emerald-600">{p.paid ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-stone-400" />}</button></td>
                    <td className="py-2.5 px-4">{isEditing ? <input type="date" value={editingPaymentDraft.date} onChange={(e) => setEditingPaymentDraft({ ...editingPaymentDraft, date: e.target.value })} className="border rounded px-2 py-1 text-xs" /> : p.date}</td>
                    <td className="py-2.5 px-4">
  {isEditing ? (
    <div className="flex flex-col gap-1">
      <select
        value={PAYMENT_TYPES.includes(editingPaymentDraft.type) ? editingPaymentDraft.type : '__CUSTOM__'}
        onChange={(e) => {
          const val = e.target.value;
          setEditingPaymentDraft({
            ...editingPaymentDraft,
            type: val === '__CUSTOM__' ? '' : val,
          });
        }}
        className="border rounded px-2 py-1 text-xs bg-white"
      >
        {PAYMENT_TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
        <option value="__CUSTOM__">직접 입력</option>
      </select>
      {!PAYMENT_TYPES.includes(editingPaymentDraft.type) && (
        <input
          type="text"
          value={editingPaymentDraft.type}
          onChange={(e) =>
            setEditingPaymentDraft({ ...editingPaymentDraft, type: e.target.value })
          }
          placeholder="직접 입력"
          className="border rounded px-2 py-1 text-xs bg-white w-28"
        />
      )}
    </div>
  ) : (
    p.type
  )}
</td>
                    <td className="py-2.5 px-4">{isEditing ? <input value={editingPaymentDraft.vendor} onChange={(e) => setEditingPaymentDraft({ ...editingPaymentDraft, vendor: e.target.value })} className="border rounded px-2 py-1 text-xs" /> : p.vendor}</td>
                    <td className="py-2.5 px-4"><select value={p.method || '계좌이체'} onChange={(e) => handleUpdatePaymentField(p.id, 'method', e.target.value)} className="border rounded px-2 py-1 text-xs bg-white"><option value="계좌이체">계좌이체</option><option value="카드">카드</option><option value="현금">현금</option><option value="기타">기타</option></select></td>
                    <td className="py-2.5 px-4"><input value={p.institution || ''} onChange={(e) => handleUpdatePaymentField(p.id, 'institution', e.target.value)} className="border rounded px-2 py-1 text-xs w-24" /></td>
                    <td className="py-2.5 px-4 text-right font-semibold">{isEditing ? <input type="number" value={editingPaymentDraft.amount} onChange={(e) => setEditingPaymentDraft({ ...editingPaymentDraft, amount: e.target.value })} className="border rounded px-2 py-1 text-xs w-24 text-right" /> : `${Number(p.amount).toLocaleString()}원`}</td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">{isEditing ? <><button type="button" onClick={() => handleSavePaymentEdit(p.id)} className="text-emerald-600 p-1"><Check className="w-4 h-4" /></button><button type="button" onClick={() => setEditingPaymentId(null)} className="text-stone-400 p-1"><X className="w-4 h-4" /></button></> : <><button type="button" onClick={() => startEditPayment(p)} className="text-stone-400 hover:text-rose-600 p-1"><Pencil className="w-4 h-4" /></button><button type="button" onClick={() => handleDeletePayment(p.id)} className="text-stone-400 hover:text-red-600 p-1"><Trash2 className="w-4 h-4" /></button></>}</td>
                  </tr>
                );
              })}</tbody></table>
            </div>
          </div>
        )}

        {activeTab === 'contacts' && (
          <div className="space-y-5">
            <form onSubmit={handleAddContact} className="bg-white border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5">
              <input value={newContact.role} onChange={(e) => setNewContact({ ...newContact, role: e.target.value })} placeholder="역할" className="border rounded-xl px-3 py-2 text-sm" />
              <input value={newContact.name} onChange={(e) => setNewContact({ ...newContact, name: e.target.value })} placeholder="담당자" className="border rounded-xl px-3 py-2 text-sm" />
              <input value={newContact.phone} onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })} placeholder="연락처" className="border rounded-xl px-3 py-2 text-sm" />
              <input value={newContact.backup} onChange={(e) => setNewContact({ ...newContact, backup: e.target.value })} placeholder="비상 대안" className="border rounded-xl px-3 py-2 text-sm" />
              <input value={newContact.note} onChange={(e) => setNewContact({ ...newContact, note: e.target.value })} placeholder="메모" className="border rounded-xl px-3 py-2 text-sm" />
              <button type="submit" className="bg-rose-600 text-white rounded-xl px-3 py-2 text-sm font-semibold">추가</button>
            </form>
            <div className="bg-white border rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm"><thead className="bg-rose-50 text-xs border-b"><tr><th className="py-3 px-4">역할</th><th className="py-3 px-4">담당자</th><th className="py-3 px-4">연락처</th><th className="py-3 px-4">비상 대안</th><th className="py-3 px-4">메모</th><th className="py-3 px-3">삭제</th></tr></thead><tbody className="divide-y">{contacts.map((c) => (
                <tr key={c.id}>
                  <td className="py-2 px-3"><input value={c.role} onChange={(e) => handleUpdateContactField(c.id, 'role', e.target.value)} className="w-full border rounded px-1.5 py-1" /></td>
                  <td className="py-2 px-3"><input value={c.name} onChange={(e) => handleUpdateContactField(c.id, 'name', e.target.value)} className="w-full border rounded px-1.5 py-1" /></td>
                  <td className="py-2 px-3 flex items-center gap-1.5"><input type="tel" value={c.phone} onChange={(e) => handleUpdateContactField(c.id, 'phone', e.target.value)} className="w-28 border rounded px-1.5 py-1 text-rose-600" /><a href={`tel:${c.phone}`} className="text-[11px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700">발신</a></td>
                  <td className="py-2 px-3"><input value={c.backup} onChange={(e) => handleUpdateContactField(c.id, 'backup', e.target.value)} className="w-full border rounded px-1.5 py-1 text-xs" /></td>
                  <td className="py-2 px-3"><input value={c.note} onChange={(e) => handleUpdateContactField(c.id, 'note', e.target.value)} className="w-full border rounded px-1.5 py-1 text-xs" /></td>
                  <td className="py-2 px-3 text-center"><button type="button" onClick={() => handleDeleteContact(c.id)} className="text-stone-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button></td>
                </tr>
              ))}</tbody></table>
            </div>
          </div>
        )}

        {activeTab === 'cautions' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cautions.map((rule) => {
                const isEditing = editingCautionId === rule.id;
                return (
                  <div key={rule.id} className="bg-white border rounded-2xl p-5 space-y-2">
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2"><input value={editingCautionDraft.tag} onChange={(e) => setEditingCautionDraft({ ...editingCautionDraft, tag: e.target.value })} className="border rounded px-2 py-1 text-xs" /><input value={editingCautionDraft.title} onChange={(e) => setEditingCautionDraft({ ...editingCautionDraft, title: e.target.value })} className="border rounded px-2 py-1 text-sm font-bold" /></div>
                        <textarea rows={3} value={editingCautionDraft.detail} onChange={(e) => setEditingCautionDraft({ ...editingCautionDraft, detail: e.target.value })} className="w-full border rounded px-2 py-1 text-sm" />
                        <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditingCautionId(null)} className="px-3 py-1 border rounded text-xs">취소</button><button type="button" onClick={() => handleSaveCautionEdit(rule.id)} className="px-3 py-1 bg-emerald-600 text-white rounded text-xs">저장</button></div>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between items-center"><span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900"><ShieldCheck className="w-3.5 h-3.5" />{rule.tag}</span><div className="flex gap-1"><button type="button" onClick={() => startEditCaution(rule)} className="text-stone-400 hover:text-rose-600 p-1"><Pencil className="w-4 h-4" /></button><button type="button" onClick={() => handleDeleteCaution(rule.id)} className="text-stone-400 hover:text-red-600 p-1"><Trash2 className="w-4 h-4" /></button></div></div>
                        <h3 className="font-bold text-stone-900">{rule.title}</h3>
                        <p className="text-sm text-stone-600">{rule.detail}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddCaution} className="bg-white border rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold">양가 합의 주의사항 추가</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input value={newCaution.title} onChange={(e) => setNewCaution({ ...newCaution, title: e.target.value })} placeholder="제목" className="border rounded-xl px-3 py-2 text-sm" />
                <input value={newCaution.tag} onChange={(e) => setNewCaution({ ...newCaution, tag: e.target.value })} placeholder="태그" className="border rounded-xl px-3 py-2 text-sm" />
                <button type="submit" className="bg-stone-900 text-white rounded-xl px-4 py-2 text-sm font-semibold">추가</button>
              </div>
              <textarea rows={3} value={newCaution.detail} onChange={(e) => setNewCaution({ ...newCaution, detail: e.target.value })} placeholder="상세 내용" className="w-full border rounded-xl px-3 py-2 text-sm" />
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
