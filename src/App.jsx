import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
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
  Users,
  Share2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  Wallet,
  X,
  Pencil,
} from 'lucide-react';

// ==========================================
// 1. Firebase 초기화 (환경 변수 안전 처리)
// ==========================================
let db = null;
let auth = null;
let appId = 'default-app-id';

try {
  const rawConfig =
    typeof __firebase_config !== 'undefined' ? __firebase_config : null;
  if (rawConfig) {
    const firebaseConfig = JSON.parse(rawConfig);
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  }
  appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
} catch (err) {
  console.error('Firebase initialization error:', err);
}

// ==========================================
// 2. 시기 정렬 헬퍼 (12월 -> 1월 -> ... -> 10월 D-Day)
// ==========================================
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
  '10월(D-Day)': 11,
};

function getTimingRank(timing) {
  if (!timing) return 999;
  if (TIMING_ORDER_MAP[timing] !== undefined) return TIMING_ORDER_MAP[timing];
  const monthMatch = timing.match(/(\d{1,2})월/);
  if (monthMatch) {
    const m = parseInt(monthMatch[1], 10);
    // 12월을 시작점으로 1~11월 순서 정렬
    return m === 12 ? 1 : m + 1;
  }
  return 500;
}

// ==========================================
// 3. 초기 체크리스트 데이터 (이미지 + 추가 요청 반영)
// ==========================================
const INITIAL_TASKS = [
  { id: 't-1', done: true, timing: '사전 완료', category: '예물', task: '웨딩링', note: '완료' },
  { id: 't-2', done: true, timing: '사전 완료', category: '기본 준비', task: '웨딩홀 계약', note: '27년 10월 16일' },

  // 12월
  { id: 't-3', done: false, timing: '12월(10개월 전)', category: '기본 준비', task: '결혼식 예산 정하기', note: '총예산 및 분담 비율' },
  { id: 't-4', done: false, timing: '12월(10개월 전)', category: '기본 준비', task: '플래너 상담 예약', note: '동행/비동행 비교' },
  { id: 't-5', done: false, timing: '12월(10개월 전)', category: '촬영·스냅·영상', task: '스튜디오 선정 및 예약', note: '' },
  { id: 't-6', done: false, timing: '12월(10개월 전)', category: '신부/신랑 의상 및 스타일링', task: '2부 드레스 결정', note: '' },
  { id: 't-7', done: false, timing: '12월(10개월 전)', category: '신부/신랑 의상 및 스타일링', task: '모드니 드레스 2월 신상 입고 여부 확인', note: '' },

  // 1월
  { id: 't-8', done: false, timing: '1월(9개월 전)', category: '촬영·스냅·영상', task: '본식스냅 및 DVD 업체 선정 및 예약', note: '' },
  { id: 't-9', done: false, timing: '1월(9개월 전)', category: '촬영·스냅·영상', task: '아이폰 스냅 예약', note: '' },
  { id: 't-10', done: false, timing: '1월(9개월 전)', category: '본식 기획·진행', task: '사회자 결정', note: '지인 또는 전문 사회자' },
  { id: 't-11', done: false, timing: '1월(9개월 전)', category: '신혼여행', task: '신혼여행지 및 예산 정하기', note: '' },
  { id: 't-12', done: false, timing: '1월(9개월 전)', category: '신혼여행', task: '여행사 상담', note: '자유여행 시 생략 가능' },
  { id: 't-13', done: false, timing: '1월(9개월 전)', category: '신부/신랑 의상 및 스타일링', task: '항공권 및 숙소 예약', note: '' },
  { id: 't-14', done: false, timing: '1월(9개월 전)', category: '신부/신랑 의상 및 스타일링', task: '신랑 예복 업체 선정', note: '' },
  { id: 't-15', done: false, timing: '1월(9개월 전)', category: '가족 의상 및 스타일링', task: '혼주 옷 업체 선정 및 예약', note: '한복/정장' },
  { id: 't-16', done: false, timing: '1월(9개월 전)', category: '신부/신랑 의상 및 스타일링', task: '본식 헤어 업체 선정 및 예약', note: '' },
  { id: 't-17', done: false, timing: '1월(9개월 전)', category: '신부/신랑 의상 및 스타일링', task: '헤어 변형 업체 선정 및 예약', note: '' },
  { id: 't-18', done: false, timing: '1월(9개월 전)', category: '신부/신랑 의상 및 스타일링', task: '메이크업 선정', note: '' },
  { id: 't-19', done: false, timing: '1월(9개월 전)', category: '예물', task: '예단/예물 여부 결정', note: '' },
  { id: 't-20', done: false, timing: '1월(9개월 전)', category: '가족 의상 및 스타일링', task: '혼주 메이크업 선정 및 예약', note: '' },

  // 2월
  { id: 't-21', done: false, timing: '2월(8개월 전)', category: '신부/신랑 의상 및 스타일링', task: '신랑 예복 대여 또는 구매', note: '' },
  { id: 't-22', done: false, timing: '2월(8개월 전)', category: '촬영·스냅·영상', task: '촬영 컨셉 및 무드보드 정리', note: '' },
  { id: 't-23', done: false, timing: '2월(8개월 전)', category: '촬영·스냅·영상', task: '촬영 의상 및 소품 준비', note: '' },
  { id: 't-24', done: false, timing: '2월(8개월 전)', category: '신부/신랑 의상 및 스타일링', task: '모드니 본식 드레스 피팅 후 결정', note: '' },
  { id: 't-25', done: false, timing: '2월(8개월 전)', category: '신부/신랑 의상 및 스타일링', task: '신랑 예복 가봉 (1차)', note: '' },

  // 3월
  { id: 't-26', done: false, timing: '3월(7개월 전)', category: '상견례', task: '상견례 일정 장소 예약', note: '4월 상견례 대비' },
  { id: 't-27', done: false, timing: '3월(7개월 전)', category: '촬영·스냅·영상', task: '스튜디오 촬영용 부케·간식 준비', note: '' },

  // 4월
  { id: 't-28', done: false, timing: '4월(6개월 전)', category: '상견례', task: '양가 상견례', note: '' },
  { id: 't-29', done: false, timing: '4월(6개월 전)', category: '촬영·스냅·영상', task: '스튜디오 촬영', note: '' },
  { id: 't-30', done: false, timing: '4월(6개월 전)', category: '촬영·스냅·영상', task: '원본 사진 셀렉', note: '오타 수정 반영' },
  { id: 't-31', done: false, timing: '4월(6개월 전)', category: '촬영·스냅·영상', task: '사진 보정 및 앨범 진행', note: '' },

  // 5월
  { id: 't-32', done: false, timing: '5월(5개월 전)', category: '촬영·스냅·영상', task: '야외 스냅 촬영 (1차)', note: '7월 촬영과 컨셉 분리' },
  { id: 't-33', done: false, timing: '5월(5개월 전)', category: '본식 기획·진행', task: '웨딩홀 디렉팅 업체 미팅', note: '' },

  // 6월 (요청 추가 항목 포함)
  { id: 't-34', done: false, timing: '6월(4개월 전)', category: '하객/청첩장/교통', task: '종이 청첩장 제작', note: '' },
  { id: 't-35', done: false, timing: '6월(4개월 전)', category: '촬영·스냅·영상', task: '야외 스냅 촬영 (2차)', note: '' },
  { id: 't-36', done: false, timing: '6월(4개월 전)', category: '본식 기획·진행', task: '축가 및 축사 부탁하기', note: '' },
  { id: 't-37', done: false, timing: '6월(4개월 전)', category: '하객/청첩장/교통', task: '청첩장 전달 대상 정리', note: '' },
  { id: 't-38', done: false, timing: '6월(4개월 전)', category: '본식 기획·진행', task: '식권 제작', note: '웨딩홀 제공 여부 확인' },
  { id: 't-39', done: false, timing: '6월(4개월 전)', category: '본식 기획·진행', task: '폐백/포토테이블/웰컴보드 준비물', note: '시안 확인 및 소품·액자 체크' },

  // 7월 (요청 추가 항목 포함)
  { id: 't-40', done: false, timing: '7월(3개월 전)', category: '촬영·스냅·영상', task: '스냅 촬영 (3차)', note: '' },
  { id: 't-41', done: false, timing: '7월(3개월 전)', category: '하객/청첩장/교통', task: '청첩장 모임', note: '' },
  { id: 't-42', done: false, timing: '7월(3개월 전)', category: '본식 기획·진행', task: '본식 영상 및 식순 준비', note: '' },
  { id: 't-43', done: false, timing: '7월(3개월 전)', category: '본식 기획·진행', task: '혼인서약서 작성 및 음원 준비', note: '' },
  { id: 't-44', done: false, timing: '7월(3개월 전)', category: '본식 기획·진행', task: '본식 및 2부 공연 준비', note: '' },
  { id: 't-45', done: false, timing: '7월(3개월 전)', category: '하객/청첩장/교통', task: '버스 대절 예약', note: '' },
  { id: 't-46', done: false, timing: '7월(3개월 전)', category: '본식 기획·진행', task: '부케 받을 친구 구하기', note: '' },
  { id: 't-47', done: false, timing: '7월(3개월 전)', category: '하객/청첩장/교통', task: '답례품 준비', note: '' },
  { id: 't-48', done: false, timing: '7월(3개월 전)', category: '하객/청첩장/교통', task: '모바일 청첩장 제작', note: '' },
  { id: 't-49', done: false, timing: '7월(3개월 전)', category: '본식 기획·진행', task: '부케 예약', note: '본식 부케·부토니에·코사지' },
  { id: 't-50', done: false, timing: '7월(3개월 전)', category: '본식 기획·진행', task: '도움 줄 친구 구하기', note: '가방순이·축의대 등' },
  { id: 't-51', done: false, timing: '7월(3개월 전)', category: '본식 기획·진행', task: '하객 안내·동선 체크', note: '주차·엘리베이터·포토존 동선 시뮬레이션' },

  // 8월 (요청 추가 항목 포함)
  { id: 't-52', done: false, timing: '8월(2개월 전)', category: '하객/청첩장/교통', task: '청첩장 모임', note: '' },
  { id: 't-53', done: false, timing: '8월(2개월 전)', category: '가족 의상', task: '혼주 옷 가봉 및 피팅', note: '' },
  { id: 't-54', done: false, timing: '8월(2개월 전)', category: '가족 의상', task: '형제, 자매 옷 피팅', note: '' },
  { id: 't-55', done: false, timing: '8월(2개월 전)', category: '기본 준비', task: '예식장·업체 계약서 재점검', note: '보증인원·식대·취소위약금·특약 확인' },

  // 9월
  { id: 't-56', done: false, timing: '9월(1개월 전)', category: '하객/청첩장/교통', task: '청첩장 모임', note: '' },
  { id: 't-57', done: false, timing: '9월(1개월 전)', category: '신부/신랑 의상 및 스타일링', task: '최종 드레스 피팅', note: '' },
  { id: 't-58', done: false, timing: '9월(1개월 전)', category: '신부/신랑 의상 및 스타일링', task: '신랑 예복 가봉 (최종)', note: '' },
  { id: 't-59', done: false, timing: '9월(1개월 전)', category: '본식 기획·진행', task: '보증 인원 최종 결정', note: '' },
  { id: 't-60', done: false, timing: '9월(1개월 전)', category: '본식 기획·진행', task: '축의금 봉투·필기구 준비', note: '' },
  { id: 't-61', done: false, timing: '9월(1개월 전)', category: '신혼여행', task: '신혼여행 짐 준비', note: '여권 만료일·비자 확인' },

  // 10월
  { id: 't-62', done: false, timing: '10월(D-Day)', category: '본식 기획·진행', task: '업체별 도착 시간 확인', note: '' },
  { id: 't-63', done: false, timing: '10월(D-Day)', category: '본식 기획·진행', task: '업체별 잔금 및 결제 내역 확인', note: '' },
  { id: 't-64', done: false, timing: '10월(D-Day)', category: '본식 기획·진행', task: '식순, 대본, 음원, 영상 최종 확인 및 제출', note: '' },
  { id: 't-65', done: false, timing: '10월(D-Day)', category: '본식 기획·진행', task: '본식 당일 가방 및 준비물 점검', note: '' },
  { id: 't-66', done: false, timing: '10월(D-Day)', category: '본식 기획·진행', task: '혼인서약서 낭독 및 행진 연습', note: '' },
  { id: 't-67', done: false, timing: '10월(D-Day)', category: '본식 기획·진행', task: '신부/신랑/혼주 가방 싸기', note: '' },
  { id: 't-68', done: false, timing: '10월(D-Day)', category: '본식 기획·진행', task: '식권/웨딩링/USB 챙기기', note: '' },
];

const INITIAL_CONTACTS = [
  { id: 'c-1', role: '웨딩홀 매니저 / 연회장', name: '담당자 입력', phone: '010-0000-0000', backup: '비상 시 대표번호 확인', note: '식순·보증인원·식권 정산' },
  { id: 'c-2', role: '사회자', name: '지인/전문사회자', phone: '010-0000-0000', backup: '예비 큐시트 공유', note: '축사·이벤트 타이밍' },
  { id: 'c-3', role: '본식 스냅 / DVD', name: '작가팀 입력', phone: '010-0000-0000', backup: '메이크업샵 도착 확인', note: '원판·가족컷 동선' },
  { id: 'c-4', role: '헤어·메이크업 / 변형', name: '실장님 입력', phone: '010-0000-0000', backup: '여분 핀·립 준비', note: '1부/2부 스타일 전환' },
  { id: 'c-5', role: '신랑측 축의대 담당', name: '친구/친척 입력', phone: '010-0000-0000', backup: '봉투·명부 백업', note: '현금/계좌이체 내역 기록' },
  { id: 'c-6', role: '신부측 축의대 담당', name: '친구/친척 입력', phone: '010-0000-0000', backup: '봉투·명부 백업', note: '답례품 수량 체크' },
  { id: 'c-7', role: '가방순이 / 플라워', name: '부케/소품 담당', phone: '010-0000-0000', backup: '웨딩링 보관 확인', note: '부케 전달·퇴장 케어' },
  { id: 'c-8', role: '양가 부모님 (신랑/신부)', name: '어머님/아버님', phone: '010-0000-0000', backup: '대절버스 기사님 연락처', note: '폐백·인사 동선' },
];

const INITIAL_PAYMENTS = [
  { id: 'p-1', date: '2026-12-20', type: '계약금', vendor: '웨딩홀', amount: 1000000, method: '계좌이체', institution: '국민은행', paid: true, memo: '27년 10월 16일 계약 완료' },
  { id: 'p-2', date: '2027-01-15', type: '계약금', vendor: '스튜디오/스냅/DVD', amount: 800000, method: '카드', institution: '현대카드', paid: false, memo: '예약금 입금 예정' },
  { id: 'p-3', date: '2027-02-10', type: '중도금', vendor: '드레스/예복/메이크업', amount: 1500000, method: '카드', institution: '신한카드', paid: false, memo: '가봉 및 피팅 일정 연동' },
  { id: 'p-4', date: '2027-07-15', type: '중도금', vendor: '답례품/청첩장/버스', amount: 1200000, method: '계좌이체', institution: '토스뱅크', paid: false, memo: '수량 확정 후 결제' },
  { id: 'p-5', date: '2027-09-25', type: '잔금', vendor: '웨딩홀 (대관·식대)', amount: 8000000, method: '계좌이체', institution: '하나은행', paid: false, memo: '보증인원 확정 기준 정산' },
  { id: 'p-6', date: '2027-10-16', type: '잔금', vendor: '본식 당일 업체 잔금', amount: 2200000, method: '현금', institution: '현금 보관함', paid: false, memo: '현금영수증·이체확인증 보관' },
];

const INITIAL_CAUTIONS = [
  {
    id: 'rule-1',
    title: '웨딩 보험 / 배상 여부 확인',
    tag: '필수 체크',
    detail:
      '식기·소품 파손, 조명/음향 사고, 악천후·업체 노쇼 시 배상 책임 주체를 계약서 특약으로 확인하세요. 예식장 영업배상책임보험 가입 여부와 스냅/플라워 업체 배상 한도를 미리 캡처해 두는 것이 안전합니다.',
  },
  {
    id: 'rule-2',
    title: '축의금 · 답례품 정산 규칙',
    tag: '정산 기준',
    detail:
      '신랑측/신부측 축의금은 당일 봉투별 금액·성명·계좌이체 내역을 이중 기록하고, 현금 보관 책임자를 지정합니다. 답례품은 실제 출석·축의 기준(미참석 이체자 발송 여부)을 사전에 합의하고 여분 5~10%를 확보하세요.',
  },
  {
    id: 'rule-3',
    title: '보증인원 및 취소 위약금 기준',
    tag: '계약 점검',
    detail:
      '8월 계약서 재점검 시 식대 단가, 음료·주류 포함 여부, 미달 시 환불/식권 전환 규정, 기한 내 인원 감축 가능 마감일을 반드시 확인하세요.',
  },
  {
    id: 'rule-4',
    title: '원본/수정본·영상 납품 기한 및 오타 책임',
    tag: '분쟁 예방',
    detail:
      '청첩장·식순·영상 자막 오타는 최종 컨펌 후 업체 책임이 제한될 수 있으므로 양가 교차 검수를 진행하세요. 스냅/DVD 납품 기한과 백업 보관 기간도 명시합니다.',
  },
];

// ==========================================
// 4. 메인 앱 컴포넌트
// ==========================================
export default function App() {
  const [activeTab, setActiveTab] = useState('checklist'); // checklist | excel | contacts | cautions | calendar
  const [user, setUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState('connecting'); // connecting | synced | local
  const [toast, setToast] = useState(null);

  // 데이터 상태
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [contacts, setContacts] = useState(INITIAL_CONTACTS);
  const [payments, setPayments] = useState(INITIAL_PAYMENTS);
  const [cautions, setCautions] = useState(INITIAL_CAUTIONS);

  // 공유 워크스페이스 코드 (남자친구와 같은 코드로 접속)
  const [roomCode, setRoomCode] = useState('our-wedding-2027');
  const [roomInput, setRoomInput] = useState('our-wedding-2027');

  // 체크리스트 필터 및 추가 폼
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTiming, setFilterTiming] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);

  const [newTimingMode, setNewTimingMode] = useState('select'); // select | custom
  const [newTimingSelect, setNewTimingSelect] = useState('6월(4개월 전)');
  const [newTimingCustom, setNewTimingCustom] = useState('');

  const [newCategoryMode, setNewCategoryMode] = useState('select'); // select | custom
  const [newCategorySelect, setNewCategorySelect] = useState('본식 기획·진행');
  const [newCategoryCustom, setNewCategoryCustom] = useState('');

  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskNote, setNewTaskNote] = useState('');

  // 엑셀 복사 상태
  const [copiedExcel, setCopiedExcel] = useState(false);

  // 캘린더 월 상태 (기본 2027년 10월 또는 현재/선택 월)
  const [calendarMonth, setCalendarMonth] = useState(new Date(2027, 9, 1)); // 2027-10
  const [newPayment, setNewPayment] = useState({
    date: '2027-08-15',
    type: '중도금',
    vendor: '',
    amount: '',
    method: '계좌이체',
    institution: '',
    memo: '',
  });

  // 비상 연락망 추가 폼
  const [newContact, setNewContact] = useState({
    role: '',
    name: '',
    phone: '',
    backup: '',
    note: '',
  });

  // 주의사항 추가 폼
  const [newCaution, setNewCaution] = useState({
    title: '',
    tag: '추가 규칙',
    detail: '',
  });

  // 기존 항목 수정 상태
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
    type: '계약금',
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

  // Firebase Auth 초기화
  useEffect(() => {
    if (!auth || !db) {
      setSyncStatus('local');
      return;
    }

    let unsubscribeAuth = () => {};
    const initAuth = async () => {
      try {
        if (
          typeof __initial_auth_token !== 'undefined' &&
          __initial_auth_token
        ) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (e) {
        console.error('Auth error:', e);
        setSyncStatus('local');
      }
      unsubscribeAuth = onAuthStateChanged(auth, (u) => {
        setUser(u);
      });
    };

    initAuth();
    return () => unsubscribeAuth();
  }, []);

  // Firestore 실시간 동기화 (공유 방 코드 기준)
  useEffect(() => {
    if (!db || !user) return;

    setSyncStatus('connecting');
    const roomDocRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'wedding_planners',
      roomCode
    );

    const unsub = onSnapshot(
      roomDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.tasks) && data.tasks.length > 0) {
            setTasks(data.tasks);
          }
          if (Array.isArray(data.contacts)) {
            setContacts(data.contacts);
          }
          if (Array.isArray(data.payments)) {
            setPayments(data.payments);
          }
          if (Array.isArray(data.cautions)) {
            setCautions(data.cautions);
          }
          setSyncStatus('synced');
        } else {
          // 최초 생성 시 기본 데이터 저장
          setDoc(roomDocRef, {
            tasks: INITIAL_TASKS,
            contacts: INITIAL_CONTACTS,
            payments: INITIAL_PAYMENTS,
            cautions: INITIAL_CAUTIONS,
            updatedAt: new Date().toISOString(),
          }).catch(() => setSyncStatus('local'));
          setSyncStatus('synced');
        }
      },
      (err) => {
        console.error('Firestore snapshot error:', err);
        setSyncStatus('local');
      }
    );

    return () => unsub();
  }, [user, roomCode]);

  // 변경사항 저장 헬퍼 (Firestore 공유 저장 + 인메모리 상태 유지)
  const persistAll = async (nextState) => {
    const payload = {
      tasks: nextState.tasks ?? tasks,
      contacts: nextState.contacts ?? contacts,
      payments: nextState.payments ?? payments,
      cautions: nextState.cautions ?? cautions,
      updatedAt: new Date().toISOString(),
    };

    if (db && user) {
      try {
        const roomDocRef = doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'wedding_planners',
          roomCode
        );
        await setDoc(roomDocRef, payload, { merge: true });
        setSyncStatus('synced');
      } catch (e) {
        console.error('Save error:', e);
        setSyncStatus('local');
      }
    }
  };

  // 고유 시기/카테고리 목록 (드롭다운 선택용)
  const timingOptions = useMemo(() => {
    const set = new Set([
      '사전 완료',
      '12월(10개월 전)',
      '1월(9개월 전)',
      '2월(8개월 전)',
      '3월(7개월 전)',
      '4월(6개월 전)',
      '5월(5개월 전)',
      '6월(4개월 전)',
      '7월(3개월 전)',
      '8월(2개월 전)',
      '9월(1개월 전)',
      '10월(D-Day)',
      ...tasks.map((t) => t.timing).filter(Boolean),
    ]);
    return Array.from(set).sort((a, b) => getTimingRank(a) - getTimingRank(b));
  }, [tasks]);

  const categoryOptions = useMemo(() => {
    const set = new Set([
      '예물',
      '기본 준비',
      '촬영·스냅·영상',
      '신부/신랑 의상 및 스타일링',
      '가족 의상 및 스타일링',
      '가족 의상',
      '본식 기획·진행',
      '신혼여행',
      '상견례',
      '하객/청첩장/교통',
      ...tasks.map((t) => t.category).filter(Boolean),
    ]);
    return Array.from(set);
  }, [tasks]);

  // 자동 시기순 정렬된 할 일
  const sortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      const rankDiff = getTimingRank(a.timing) - getTimingRank(b.timing);
      if (rankDiff !== 0) return rankDiff;
      return a.category.localeCompare(b.category, 'ko');
    });
  }, [tasks]);

  // 필터링된 할 일
  const filteredTasks = useMemo(() => {
    return sortedTasks.filter((t) => {
      if (onlyIncomplete && t.done) return false;
      if (filterTiming !== 'ALL' && t.timing !== filterTiming) return false;
      if (filterCategory !== 'ALL' && t.category !== filterCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          t.task.toLowerCase().includes(q) ||
          (t.note || '').toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.timing.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [sortedTasks, onlyIncomplete, filterTiming, filterCategory, searchQuery]);

  // 진행률 계산
  const progressStats = useMemo(() => {
    const total = tasks.length;
    const done = tasks.filter((t) => t.done).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    return { total, done, pct };
  }, [tasks]);

  // 할 일 토글
  const handleToggleTask = async (id) => {
    const nextTasks = tasks.map((t) =>
      t.id === id ? { ...t, done: !t.done } : t
    );
    setTasks(nextTasks);
    await persistAll({ tasks: nextTasks });
  };

  // 할 일 추가 (자동 시기순 정렬)
  const handleAddTask = async (e) => {
    e.preventDefault();
    const timing =
      newTimingMode === 'custom' ? newTimingCustom.trim() : newTimingSelect;
    const category =
      newCategoryMode === 'custom' ? newCategoryCustom.trim() : newCategorySelect;
    const taskText = newTaskText.trim();

    if (!timing || !category || !taskText) {
      showToast('시기, 카테고리, 할 일을 모두 입력해주세요.');
      return;
    }

    const item = {
      id: `t-${Date.now()}`,
      done: false,
      timing,
      category,
      task: taskText,
      note: newTaskNote.trim(),
    };

    const nextTasks = [...tasks, item];
    setTasks(nextTasks);
    await persistAll({ tasks: nextTasks });

    setNewTaskText('');
    setNewTaskNote('');
    if (newTimingMode === 'custom') {
      setNewTimingSelect(timing);
      setNewTimingMode('select');
      setNewTimingCustom('');
    }
    if (newCategoryMode === 'custom') {
      setNewCategorySelect(category);
      setNewCategoryMode('select');
      setNewCategoryCustom('');
    }
    showToast(`'${timing}' 순서에 맞게 할 일이 추가되었습니다.`);
  };

  // 할 일 삭제
  const handleDeleteTask = async (id) => {
    const nextTasks = tasks.filter((t) => t.id !== id);
    setTasks(nextTasks);
    await persistAll({ tasks: nextTasks });
    showToast('할 일이 삭제되었습니다.');
  };

  // 할 일 수정 시작/저장/취소
  const startEditTask = (item) => {
    setEditingTaskId(item.id);
    setEditingTaskDraft({
      timing: item.timing,
      category: item.category,
      task: item.task,
      note: item.note || '',
    });
  };

  const handleSaveTaskEdit = async (id) => {
    const timing = editingTaskDraft.timing.trim();
    const category = editingTaskDraft.category.trim();
    const taskText = editingTaskDraft.task.trim();
    if (!timing || !category || !taskText) {
      showToast('시기, 카테고리, 할 일을 모두 입력해주세요.');
      return;
    }
    const nextTasks = tasks.map((t) =>
      t.id === id
        ? {
            ...t,
            timing,
            category,
            task: taskText,
            note: editingTaskDraft.note.trim(),
          }
        : t
    );
    setTasks(nextTasks);
    setEditingTaskId(null);
    await persistAll({ tasks: nextTasks });
    showToast('할 일이 수정되었습니다.');
  };

  // 엑셀용 TSV 생성 (복사 시 엑셀에 바로 붙여넣기 가능)
  const excelTsv = useMemo(() => {
    const header = ['완료', '시기', '카테고리', '할 일', '비고'].join('\t');
    const rows = sortedTasks.map((t) =>
      [
        t.done ? 'O' : '',
        t.timing,
        t.category,
        t.task,
        t.note || '',
      ]
        .map((cell) => String(cell).replace(/\t|\r?\n/g, ' '))
        .join('\t')
    );
    return [header, ...rows].join('\n');
  }, [sortedTasks]);

  const handleCopyExcel = async () => {
    try {
      await navigator.clipboard.writeText(excelTsv);
      setCopiedExcel(true);
      showToast('엑셀에 바로 붙여넣을 수 있게 복사되었습니다!');
      setTimeout(() => setCopiedExcel(false), 2000);
    } catch {
      showToast('복사에 실패했습니다. 아래 표를 직접 드래그해 복사하세요.');
    }
  };

  const handleDownloadCsv = () => {
    const BOM = '\uFEFF';
    const header = ['완료', '시기', '카테고리', '할 일', '비고'];
    const rows = sortedTasks.map((t) =>
      [
        t.done ? 'O' : '',
        t.timing,
        t.category,
        t.task,
        t.note || '',
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = BOM + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '결혼준비_체크리스트_2027.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV 파일이 다운로드되었습니다.');
  };

  // 연락망 추가/수정/삭제
  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!newContact.role.trim() || !newContact.name.trim()) {
      showToast('역할과 이름을 입력해주세요.');
      return;
    }
    const nextContacts = [
      ...contacts,
      { id: `c-${Date.now()}`, ...newContact },
    ];
    setContacts(nextContacts);
    await persistAll({ contacts: nextContacts });
    setNewContact({ role: '', name: '', phone: '', backup: '', note: '' });
    showToast('비상 연락망이 추가되었습니다.');
  };

  const handleUpdateContactField = async (id, field, value) => {
    const nextContacts = contacts.map((c) =>
      c.id === id ? { ...c, [field]: value } : c
    );
    setContacts(nextContacts);
    await persistAll({ contacts: nextContacts });
  };

  const handleDeleteContact = async (id) => {
    const nextContacts = contacts.filter((c) => c.id !== id);
    setContacts(nextContacts);
    await persistAll({ contacts: nextContacts });
  };

  // 주의사항 추가
  const handleAddCaution = async (e) => {
    e.preventDefault();
    if (!newCaution.title.trim() || !newCaution.detail.trim()) {
      showToast('제목과 내용을 입력해주세요.');
      return;
    }
    const nextCautions = [
      ...cautions,
      { id: `rule-${Date.now()}`, ...newCaution },
    ];
    setCautions(nextCautions);
    await persistAll({ cautions: nextCautions });
    setNewCaution({ title: '', tag: '추가 규칙', detail: '' });
    showToast('주의사항이 추가되었습니다.');
  };

  // 주의사항 수정/삭제
  const startEditCaution = (rule) => {
    setEditingCautionId(rule.id);
    setEditingCautionDraft({
      title: rule.title,
      tag: rule.tag || '',
      detail: rule.detail,
    });
  };

  const handleSaveCautionEdit = async (id) => {
    if (!editingCautionDraft.title.trim() || !editingCautionDraft.detail.trim()) {
      showToast('제목과 내용을 입력해주세요.');
      return;
    }
    const nextCautions = cautions.map((r) =>
      r.id === id
        ? {
            ...r,
            title: editingCautionDraft.title.trim(),
            tag: editingCautionDraft.tag.trim() || '추가 규칙',
            detail: editingCautionDraft.detail.trim(),
          }
        : r
    );
    setCautions(nextCautions);
    setEditingCautionId(null);
    await persistAll({ cautions: nextCautions });
    showToast('주의사항이 수정되었습니다.');
  };

  const handleDeleteCaution = async (id) => {
    const nextCautions = cautions.filter((r) => r.id !== id);
    setCautions(nextCautions);
    if (editingCautionId === id) setEditingCautionId(null);
    await persistAll({ cautions: nextCautions });
    showToast('주의사항이 삭제되었습니다.');
  };

  // 결제 캘린더 추가/토글/수정/삭제
  const handleAddPayment = async (e) => {
    e.preventDefault();
    const amt = Number(String(newPayment.amount).replace(/[^0-9]/g, ''));
    if (!newPayment.vendor.trim() || !amt) {
      showToast('업체명과 금액을 입력해주세요.');
      return;
    }
    const item = {
      id: `p-${Date.now()}`,
      date: newPayment.date,
      type: newPayment.type,
      vendor: newPayment.vendor.trim(),
      amount: amt,
      method: newPayment.method || '계좌이체',
      institution: newPayment.institution.trim(),
      paid: false,
      memo: newPayment.memo.trim(),
    };
    const nextPayments = [...payments, item].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    setPayments(nextPayments);
    await persistAll({ payments: nextPayments });
    setNewPayment({
      ...newPayment,
      vendor: '',
      amount: '',
      institution: '',
      memo: '',
    });
    showToast('결제 일정이 캘린더에 추가되었습니다.');
  };

  const handleTogglePayment = async (id) => {
    const nextPayments = payments.map((p) =>
      p.id === id ? { ...p, paid: !p.paid } : p
    );
    setPayments(nextPayments);
    await persistAll({ payments: nextPayments });
  };

  const handleUpdatePaymentField = async (id, field, value) => {
    const nextPayments = payments.map((p) =>
      p.id === id ? { ...p, [field]: value } : p
    );
    setPayments(nextPayments);
    await persistAll({ payments: nextPayments });
  };

  const handleDeletePayment = async (id) => {
    const nextPayments = payments.filter((p) => p.id !== id);
    setPayments(nextPayments);
    if (editingPaymentId === id) setEditingPaymentId(null);
    await persistAll({ payments: nextPayments });
  };

  const startEditPayment = (payment) => {
    setEditingPaymentId(payment.id);
    setEditingPaymentDraft({
      date: payment.date || '',
      type: payment.type || '계약금',
      vendor: payment.vendor || '',
      amount: String(payment.amount ?? ''),
      method: payment.method || '계좌이체',
      institution: payment.institution || '',
      memo: payment.memo || '',
    });
  };

  const handleSavePaymentEdit = async (id) => {
    const amt = Number(String(editingPaymentDraft.amount).replace(/[^0-9]/g, ''));
    if (!editingPaymentDraft.vendor.trim() || !amt) {
      showToast('업체명과 금액을 입력해주세요.');
      return;
    }
    const nextPayments = payments
      .map((p) =>
        p.id === id
          ? {
              ...p,
              date: editingPaymentDraft.date,
              type: editingPaymentDraft.type,
              vendor: editingPaymentDraft.vendor.trim(),
              amount: amt,
              method: editingPaymentDraft.method || '계좌이체',
              institution: editingPaymentDraft.institution.trim(),
              memo: editingPaymentDraft.memo.trim(),
            }
          : p
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    setPayments(nextPayments);
    setEditingPaymentId(null);
    await persistAll({ payments: nextPayments });
    showToast('납부 일정이 수정되었습니다.');
  };

  // 캘린더 그리드 계산
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= lastDate; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push(`${year}-${mm}-${dd}`);
    }
    return cells;
  }, [calendarMonth]);

  // 전체 납부 월별 그룹화 (한눈에 보기용)
  const monthlyPayments = useMemo(() => {
    const groups = new Map();
    [...payments]
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((p) => {
        const ym = (p.date || '').slice(0, 7) || '미정';
        if (!groups.has(ym)) groups.set(ym, []);
        groups.get(ym).push(p);
      });
    return Array.from(groups.entries()).map(([ym, items]) => {
      const total = items.reduce((s, x) => s + Number(x.amount || 0), 0);
      const paid = items
        .filter((x) => x.paid)
        .reduce((s, x) => s + Number(x.amount || 0), 0);
      const [y, m] = ym.split('-');
      const label = y && m ? `${y}년 ${Number(m)}월` : ym;
      return { ym, label, items, total, paid };
    });
  }, [payments]);

  const paymentSummary = useMemo(() => {
    const total = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const paid = payments
      .filter((p) => p.paid)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return { total, paid, remain: total - paid };
  }, [payments]);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-800 flex flex-col">
      {/* 토스트 알림 */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-stone-900 text-white px-4 py-3 rounded-xl shadow-lg text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-rose-300" />
          <span>{toast}</span>
        </div>
      )}

      {/* 상단 헤더 */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">
                2027.10.16 D-Day
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  syncStatus === 'synced'
                    ? 'bg-emerald-100 text-emerald-800'
                    : syncStatus === 'connecting'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-stone-200 text-stone-700'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {syncStatus === 'synced'
                  ? '실시간 공유 저장 중'
                  : syncStatus === 'connecting'
                  ? '연결 중...'
                  : '현재 세션 저장'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 mt-1">
              우리 결혼준비 플래너 &amp; 체크리스트
            </h1>
          </div>

          {/* 공유 코드 변경 바 */}
          <div className="flex flex-wrap items-center gap-2 bg-stone-100 p-2 rounded-xl">
            <Share2 className="w-4 h-4 text-stone-500 ml-1" />
            <span className="text-xs font-medium text-stone-600">공유 코드:</span>
            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              className="bg-white border border-stone-300 rounded-lg px-2.5 py-1 text-xs w-36 sm:w-44 focus:outline-none focus:ring-2 focus:ring-rose-300"
              placeholder="예: our-wedding-2027"
            />
            <button
              onClick={() => {
                const clean = roomInput.trim() || 'our-wedding-2027';
                setRoomCode(clean);
                showToast(`공유 코드 '${clean}'로 전환했습니다.`);
              }}
              className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 transition"
            >
              연결
            </button>
          </div>
        </div>

        {/* 진행률 바 */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-3">
          <div className="flex items-center justify-between text-xs text-stone-600 mb-1">
            <span>
              전체 진행률: <strong>{progressStats.done}</strong> /{' '}
              {progressStats.total} 완료
            </span>
            <span className="font-semibold text-rose-700">
              {progressStats.pct}%
            </span>
          </div>
          <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-rose-500 transition-all duration-300"
              style={{ width: `${progressStats.pct}%` }}
            />
          </div>
        </div>

        {/* 네비게이션 탭 */}
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 flex gap-1 sm:gap-2 overflow-x-auto border-t border-stone-100">
          {[
            { id: 'checklist', label: '체크리스트', icon: ListTodo },
            { id: 'excel', label: '엑셀 복사용 표', icon: Download },
            { id: 'calendar', label: '계약금·중도금·잔금 캘린더', icon: CalendarIcon },
            { id: 'contacts', label: '당일 연락망 (비상)', icon: PhoneCall },
            { id: 'cautions', label: '주의사항 & 정산규칙', icon: AlertTriangle },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition ${
                  active
                    ? 'border-rose-500 text-rose-700 bg-rose-50/50'
                    : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {/* =====================================================
            TAB 1: 인터랙티브 체크리스트
           ===================================================== */}
        {activeTab === 'checklist' && (
          <div className="space-y-6">
            {/* 할 일 추가 폼 (시기/카테고리 선택 또는 신규 추가) */}
            <form
              onSubmit={handleAddTask}
              className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-bold text-stone-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-rose-600" />
                  새 할 일 추가 (시기 순서대로 자동 정렬)
                </h2>
                <span className="text-xs text-stone-500">
                  기존 항목 선택 또는 직접 추가 가능
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* 시기 선택/추가 */}
                <div className="md:col-span-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-stone-700">
                      시기
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setNewTimingMode((m) =>
                          m === 'select' ? 'custom' : 'select'
                        )
                      }
                      className="text-[11px] text-rose-600 hover:underline"
                    >
                      {newTimingMode === 'select' ? '+ 새 시기 입력' : '목록 선택'}
                    </button>
                  </div>
                  {newTimingMode === 'select' ? (
                    <select
                      value={newTimingSelect}
                      onChange={(e) => setNewTimingSelect(e.target.value)}
                      className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-300"
                    >
                      {timingOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newTimingCustom}
                      onChange={(e) => setNewTimingCustom(e.target.value)}
                      placeholder="예: 6월(4개월 전) 또는 11월"
                      className="w-full border border-rose-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                    />
                  )}
                </div>

                {/* 카테고리 선택/추가 */}
                <div className="md:col-span-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-stone-700">
                      카테고리
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setNewCategoryMode((m) =>
                          m === 'select' ? 'custom' : 'select'
                        )
                      }
                      className="text-[11px] text-rose-600 hover:underline"
                    >
                      {newCategoryMode === 'select'
                        ? '+ 새 카테고리'
                        : '목록 선택'}
                    </button>
                  </div>
                  {newCategoryMode === 'select' ? (
                    <select
                      value={newCategorySelect}
                      onChange={(e) => setNewCategorySelect(e.target.value)}
                      className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-300"
                    >
                      {categoryOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newCategoryCustom}
                      onChange={(e) => setNewCategoryCustom(e.target.value)}
                      placeholder="예: 혼수/가전"
                      className="w-full border border-rose-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                    />
                  )}
                </div>

                {/* 할 일 */}
                <div className="md:col-span-3 space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700">
                    할 일
                  </label>
                  <input
                    type="text"
                    value={newTaskText}
                    onChange={(e) => setNewTaskText(e.target.value)}
                    placeholder="예: 폐백 수모 확인"
                    className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                  />
                </div>

                {/* 비고 + 버튼 */}
                <div className="md:col-span-3 space-y-1.5">
                  <label className="text-xs font-semibold text-stone-700">
                    비고
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTaskNote}
                      onChange={(e) => setNewTaskNote(e.target.value)}
                      placeholder="메모"
                      className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 transition shrink-0"
                    >
                      추가
                    </button>
                  </div>
                </div>
              </div>
            </form>

            {/* 검색 및 필터 */}
            <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="할 일, 비고, 카테고리 검색..."
                  className="w-full pl-9 pr-3 py-2 border border-stone-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                />
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select
                  value={filterTiming}
                  onChange={(e) => setFilterTiming(e.target.value)}
                  className="border border-stone-200 rounded-xl px-3 py-2 text-xs sm:text-sm bg-white"
                >
                  <option value="ALL">모든 시기</option>
                  {timingOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="border border-stone-200 rounded-xl px-3 py-2 text-xs sm:text-sm bg-white"
                >
                  <option value="ALL">모든 카테고리</option>
                  {categoryOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setOnlyIncomplete((v) => !v)}
                  className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-medium border transition ${
                    onlyIncomplete
                      ? 'bg-rose-50 border-rose-300 text-rose-700'
                      : 'bg-white border-stone-200 text-stone-600'
                  }`}
                >
                  미완료만 보기
                </button>
              </div>
            </div>

            {/* 체크리스트 테이블 */}
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-stone-100 text-stone-700 text-xs uppercase tracking-wider border-b border-stone-200">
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
                        <tr
                          key={item.id}
                          className={`transition ${
                            item.done ? 'bg-stone-50/70 text-stone-400' : 'hover:bg-rose-50/30'
                          }`}
                        >
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleTask(item.id)}
                              className="inline-flex items-center justify-center text-rose-600 hover:scale-110 transition"
                              aria-label="완료 토글"
                            >
                              {item.done ? (
                                <CheckSquare className="w-5 h-5" />
                              ) : (
                                <Square className="w-5 h-5 text-stone-400" />
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4 font-medium whitespace-nowrap">
                            {isEditing ? (
                              <input
                                type="text"
                                list="timing-options-list"
                                value={editingTaskDraft.timing}
                                onChange={(e) =>
                                  setEditingTaskDraft({
                                    ...editingTaskDraft,
                                    timing: e.target.value,
                                  })
                                }
                                className="w-36 border border-rose-300 rounded-lg px-2 py-1 text-xs bg-white text-stone-900"
                              />
                            ) : (
                              <span className="inline-flex px-2.5 py-1 rounded-lg text-xs bg-stone-100 text-stone-700">
                                {item.timing}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {isEditing ? (
                              <input
                                type="text"
                                list="category-options-list"
                                value={editingTaskDraft.category}
                                onChange={(e) =>
                                  setEditingTaskDraft({
                                    ...editingTaskDraft,
                                    category: e.target.value,
                                  })
                                }
                                className="w-44 border border-rose-300 rounded-lg px-2 py-1 text-xs bg-white text-stone-900"
                              />
                            ) : (
                              <span className="inline-flex px-2.5 py-1 rounded-lg text-xs bg-rose-50 text-rose-700 border border-rose-100">
                                {item.category}
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-3 px-4 font-medium ${
                              item.done ? 'line-through text-stone-400' : 'text-stone-900'
                            }`}
                          >
                            {isEditing ? (
                              <input
                                type="text"
                                value={editingTaskDraft.task}
                                onChange={(e) =>
                                  setEditingTaskDraft({
                                    ...editingTaskDraft,
                                    task: e.target.value,
                                  })
                                }
                                className="w-full border border-rose-300 rounded-lg px-2.5 py-1 text-sm bg-white text-stone-900"
                              />
                            ) : (
                              item.task
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-stone-500">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editingTaskDraft.note}
                                onChange={(e) =>
                                  setEditingTaskDraft({
                                    ...editingTaskDraft,
                                    note: e.target.value,
                                  })
                                }
                                placeholder="비고"
                                className="w-full border border-rose-300 rounded-lg px-2 py-1 text-xs bg-white text-stone-900"
                              />
                            ) : (
                              item.note || '-'
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSaveTaskEdit(item.id)}
                                  className="text-emerald-600 hover:text-emerald-700 p-1"
                                  title="저장"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTaskId(null)}
                                  className="text-stone-400 hover:text-stone-700 p-1"
                                  title="취소"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditTask(item)}
                                  className="text-stone-400 hover:text-rose-600 transition p-1"
                                  title="수정"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(item.id)}
                                  className="text-stone-400 hover:text-red-600 transition p-1"
                                  title="삭제"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredTasks.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-stone-400 text-sm"
                        >
                          조건에 맞는 할 일이 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <datalist id="timing-options-list">
                {timingOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
              <datalist id="category-options-list">
                {categoryOptions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>
          </div>
        )}

        {/* =====================================================
            TAB 2: 엑셀 복사용 표
           ===================================================== */}
        {activeTab === 'excel' && (
          <div className="space-y-4">
            <div className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-stone-900">
                  엑셀 붙여넣기 전용 표 (시기순 자동 정렬)
                </h2>
                <p className="text-sm text-stone-500 mt-1">
                  ‘엑셀 복사용 복사’를 누른 뒤 엑셀 A1 셀에서 Ctrl+V(Cmd+V) 하거나 CSV로 다운로드하세요.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCopyExcel}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition"
                >
                  {copiedExcel ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {copiedExcel ? '복사됨!' : '엑셀 복사용 복사'}
                </button>
                <button
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 transition"
                >
                  <Download className="w-4 h-4" />
                  CSV 다운로드
                </button>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-emerald-50 text-emerald-950 border-b border-emerald-200">
                      <th className="py-2.5 px-3 border-r border-emerald-100 w-16 text-center">
                        완료
                      </th>
                      <th className="py-2.5 px-3 border-r border-emerald-100 w-40">
                        시기
                      </th>
                      <th className="py-2.5 px-3 border-r border-emerald-100 w-52">
                        카테고리
                      </th>
                      <th className="py-2.5 px-3 border-r border-emerald-100">
                        할 일
                      </th>
                      <th className="py-2.5 px-3 w-64">비고</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {sortedTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-stone-50">
                        <td className="py-2 px-3 border-r border-stone-100 text-center font-semibold">
                          {t.done ? 'O' : ''}
                        </td>
                        <td className="py-2 px-3 border-r border-stone-100">
                          {t.timing}
                        </td>
                        <td className="py-2 px-3 border-r border-stone-100">
                          {t.category}
                        </td>
                        <td className="py-2 px-3 border-r border-stone-100">
                          {t.task}
                        </td>
                        <td className="py-2 px-3 text-stone-600">{t.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================
            TAB 3: 계약금·중도금·잔금 캘린더
           ===================================================== */}
        {activeTab === 'calendar' && (
          <div className="space-y-6">
            {/* 요약 카드 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-stone-200 rounded-2xl p-4">
                <div className="text-xs text-stone-500 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-stone-400" /> 총 예정 금액
                </div>
                <div className="text-2xl font-bold text-stone-900 mt-1">
                  {paymentSummary.total.toLocaleString()}원
                </div>
              </div>
              <div className="bg-white border border-emerald-200 rounded-2xl p-4">
                <div className="text-xs text-emerald-700">납부 완료</div>
                <div className="text-2xl font-bold text-emerald-700 mt-1">
                  {paymentSummary.paid.toLocaleString()}원
                </div>
              </div>
              <div className="bg-white border border-rose-200 rounded-2xl p-4">
                <div className="text-xs text-rose-700">남은 잔금/중도금</div>
                <div className="text-2xl font-bold text-rose-700 mt-1">
                  {paymentSummary.remain.toLocaleString()}원
                </div>
              </div>
            </div>

            {/* 일정 추가 */}
            <form
              onSubmit={handleAddPayment}
              className="bg-white border border-stone-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3"
            >
              <input
                type="date"
                value={newPayment.date}
                onChange={(e) =>
                  setNewPayment({ ...newPayment, date: e.target.value })
                }
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <select
                value={newPayment.type}
                onChange={(e) =>
                  setNewPayment({ ...newPayment, type: e.target.value })
                }
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm bg-white"
              >
                <option value="계약금">계약금</option>
                <option value="중도금">중도금</option>
                <option value="잔금">잔금</option>
              </select>
              <input
                type="text"
                value={newPayment.vendor}
                onChange={(e) =>
                  setNewPayment({ ...newPayment, vendor: e.target.value })
                }
                placeholder="업체명 (예: 웨딩홀)"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="number"
                value={newPayment.amount}
                onChange={(e) =>
                  setNewPayment({ ...newPayment, amount: e.target.value })
                }
                placeholder="금액 (원)"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <select
                value={newPayment.method}
                onChange={(e) =>
                  setNewPayment({ ...newPayment, method: e.target.value })
                }
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm bg-white"
              >
                <option value="계좌이체">계좌이체</option>
                <option value="카드">카드</option>
                <option value="현금">현금</option>
                <option value="기타">기타</option>
              </select>
              <input
                type="text"
                value={newPayment.institution}
                onChange={(e) =>
                  setNewPayment({ ...newPayment, institution: e.target.value })
                }
                placeholder="은행/카드사 (예: 국민은행, 현대카드)"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="bg-rose-600 text-white rounded-xl px-4 py-2 text-sm font-semibold hover:bg-rose-700 transition"
              >
                일정 추가
              </button>
            </form>

            {/* 월간 캘린더 */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">
                    전체 달 납부 한눈에 보기 (계약금·중도금·잔금)
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    항목을 클릭하면 납부 완료 여부가 바로 전환됩니다.
                  </p>
                </div>
                <span className="text-xs font-medium text-stone-600 bg-stone-100 px-3 py-1.5 rounded-full self-start sm:self-auto">
                  총 {monthlyPayments.length}개 월 일정
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {monthlyPayments.map((group) => (
                  <div
                    key={group.ym}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                      group.ym === '2027-10'
                        ? 'border-rose-300 bg-rose-50/40'
                        : 'border-stone-200 bg-stone-50/50'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between border-b border-stone-200/80 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-stone-900">
                            {group.label}
                          </span>
                          {group.ym === '2027-10' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                              본식월
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-stone-700">
                          {group.total.toLocaleString()}원
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {group.items.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleTogglePayment(p.id)}
                            className={`w-full text-left rounded-xl border px-3 py-2 transition flex items-start justify-between gap-2 ${
                              p.paid
                                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                                : 'bg-white border-stone-200 hover:border-rose-300 text-stone-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                    p.paid
                                      ? 'bg-emerald-200/80 text-emerald-900'
                                      : p.type === '잔금'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {p.type}
                                </span>
                                <span className="text-xs font-semibold truncate">
                                  {p.vendor}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1 text-[11px] text-stone-500 mt-0.5">
                                <span>{p.date}</span>
                                <span>·</span>
                                <span className="font-medium text-stone-700">
                                  {p.method || '미지정'}
                                </span>
                                {p.institution && (
                                  <span className="px-1.5 py-0.2 rounded bg-stone-100 text-stone-700">
                                    {p.institution}
                                  </span>
                                )}
                                {p.memo ? ` · ${p.memo}` : ''}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div
                                className={`text-xs font-bold ${
                                  p.paid ? 'line-through text-emerald-700' : 'text-stone-900'
                                }`}
                              >
                                {Number(p.amount).toLocaleString()}원
                              </div>
                              <div className="text-[10px] text-stone-500">
                                {p.paid ? '납부완료' : '미납'}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between text-xs text-stone-600">
                      <span>납부 {group.paid.toLocaleString()}원</span>
                      <span className="font-medium text-rose-700">
                        잔여 {(group.total - group.paid).toLocaleString()}원
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 전체 납부 리스트 */}
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-stone-100 text-stone-700 text-xs border-b border-stone-200">
                    <th className="py-2.5 px-4">납부</th>
                    <th className="py-2.5 px-4">날짜</th>
                    <th className="py-2.5 px-4">구분</th>
                    <th className="py-2.5 px-4">업체</th>
                    <th className="py-2.5 px-4">결제수단</th>
                    <th className="py-2.5 px-4">은행/카드사</th>
                    <th className="py-2.5 px-4 text-right">금액</th>
                    <th className="py-2.5 px-4">메모</th>
                    <th className="py-2.5 px-3 text-center">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {payments.map((p) => {
                    const isEditing = editingPaymentId === p.id;
                    return (
                      <tr key={p.id} className={p.paid ? 'bg-stone-50 text-stone-400' : ''}>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleTogglePayment(p.id)}
                            className="text-emerald-600"
                          >
                            {p.paid ? (
                              <CheckSquare className="w-5 h-5" />
                            ) : (
                              <Square className="w-5 h-5 text-stone-400" />
                            )}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="date"
                              value={editingPaymentDraft.date}
                              onChange={(e) =>
                                setEditingPaymentDraft({
                                  ...editingPaymentDraft,
                                  date: e.target.value,
                                })
                              }
                              className="border border-rose-300 rounded-lg px-2 py-1 text-xs bg-white text-stone-900"
                            />
                          ) : (
                            p.date
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          {isEditing ? (
                            <select
                              value={editingPaymentDraft.type}
                              onChange={(e) =>
                                setEditingPaymentDraft({
                                  ...editingPaymentDraft,
                                  type: e.target.value,
                                })
                              }
                              className="border border-rose-300 rounded-lg px-2 py-1 text-xs bg-white text-stone-900"
                            >
                              <option value="계약금">계약금</option>
                              <option value="중도금">중도금</option>
                              <option value="잔금">잔금</option>
                            </select>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-xs bg-stone-100 text-stone-700">
                              {p.type}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-stone-900">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editingPaymentDraft.vendor}
                              onChange={(e) =>
                                setEditingPaymentDraft({
                                  ...editingPaymentDraft,
                                  vendor: e.target.value,
                                })
                              }
                              className="w-36 border border-rose-300 rounded-lg px-2 py-1 text-xs bg-white text-stone-900"
                            />
                          ) : (
                            p.vendor
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={isEditing ? editingPaymentDraft.method : p.method || '계좌이체'}
                            onChange={(e) =>
                              isEditing
                                ? setEditingPaymentDraft({
                                    ...editingPaymentDraft,
                                    method: e.target.value,
                                  })
                                : handleUpdatePaymentField(p.id, 'method', e.target.value)
                            }
                            className="border border-stone-200 rounded-lg px-2 py-1 text-xs bg-white text-stone-700"
                          >
                            <option value="계좌이체">계좌이체</option>
                            <option value="카드">카드</option>
                            <option value="현금">현금</option>
                            <option value="기타">기타</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            value={
                              isEditing
                                ? editingPaymentDraft.institution
                                : p.institution || ''
                            }
                            onChange={(e) =>
                              isEditing
                                ? setEditingPaymentDraft({
                                    ...editingPaymentDraft,
                                    institution: e.target.value,
                                  })
                                : handleUpdatePaymentField(
                                    p.id,
                                    'institution',
                                    e.target.value
                                  )
                            }
                            placeholder="은행/카드사"
                            className="w-28 bg-white border border-stone-200 focus:border-rose-300 rounded px-1.5 py-1 text-xs text-stone-800"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold">
                          {isEditing ? (
                            <input
                              type="number"
                              value={editingPaymentDraft.amount}
                              onChange={(e) =>
                                setEditingPaymentDraft({
                                  ...editingPaymentDraft,
                                  amount: e.target.value,
                                })
                              }
                              className="w-28 border border-rose-300 rounded-lg px-2 py-1 text-xs text-right bg-white text-stone-900"
                            />
                          ) : (
                            `${Number(p.amount).toLocaleString()}원`
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-stone-500">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editingPaymentDraft.memo}
                              onChange={(e) =>
                                setEditingPaymentDraft({
                                  ...editingPaymentDraft,
                                  memo: e.target.value,
                                })
                              }
                              className="w-36 border border-rose-300 rounded-lg px-2 py-1 text-xs bg-white text-stone-900"
                            />
                          ) : (
                            p.memo || '-'
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSavePaymentEdit(p.id)}
                                className="text-emerald-600 hover:text-emerald-700 p-1"
                                title="저장"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPaymentId(null)}
                                className="text-stone-400 hover:text-stone-700 p-1"
                                title="취소"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditPayment(p)}
                                className="text-stone-400 hover:text-rose-600 p-1"
                                title="수정"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(p.id)}
                                className="text-stone-400 hover:text-red-600 p-1"
                                title="삭제"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =====================================================
            TAB 4: 당일 연락망 (비상 시트)
           ===================================================== */}
        {activeTab === 'contacts' && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddContact}
              className="bg-white border border-stone-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5"
            >
              <input
                type="text"
                value={newContact.role}
                onChange={(e) =>
                  setNewContact({ ...newContact, role: e.target.value })
                }
                placeholder="역할 (예: 축의대)"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newContact.name}
                onChange={(e) =>
                  setNewContact({ ...newContact, name: e.target.value })
                }
                placeholder="성함/업체명"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newContact.phone}
                onChange={(e) =>
                  setNewContact({ ...newContact, phone: e.target.value })
                }
                placeholder="연락처"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newContact.backup}
                onChange={(e) =>
                  setNewContact({ ...newContact, backup: e.target.value })
                }
                placeholder="비상 대안"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newContact.note}
                onChange={(e) =>
                  setNewContact({ ...newContact, note: e.target.value })
                }
                placeholder="당일 메모"
                className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="bg-rose-600 text-white rounded-xl px-3 py-2 text-sm font-semibold hover:bg-rose-700"
              >
                연락처 추가
              </button>
            </form>

            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-rose-50 text-rose-950 text-xs border-b border-rose-200">
                      <th className="py-3 px-4 w-44">역할</th>
                      <th className="py-3 px-4 w-40">담당자</th>
                      <th className="py-3 px-4 w-40">연락처</th>
                      <th className="py-3 px-4 w-48">비상 대안</th>
                      <th className="py-3 px-4">당일 메모</th>
                      <th className="py-3 px-3 w-12 text-center">삭제</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {contacts.map((c) => (
                      <tr key={c.id} className="hover:bg-stone-50">
                        <td className="py-2 px-3 font-semibold text-stone-900">
                          <input
                            type="text"
                            value={c.role}
                            onChange={(e) =>
                              handleUpdateContactField(c.id, 'role', e.target.value)
                            }
                            className="w-full bg-transparent border border-transparent focus:border-stone-300 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={c.name}
                            onChange={(e) =>
                              handleUpdateContactField(c.id, 'name', e.target.value)
                            }
                            className="w-full bg-transparent border border-transparent focus:border-stone-300 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="tel"
                              value={c.phone}
                              onChange={(e) =>
                                handleUpdateContactField(c.id, 'phone', e.target.value)
                              }
                              className="w-28 bg-transparent border border-transparent focus:border-stone-300 rounded px-1.5 py-1 text-rose-600 font-medium"
                            />
                            <a
                              href={`tel:${c.phone}`}
                              className="text-[11px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                              title="전화 걸기"
                            >
                              발신
                            </a>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-xs text-stone-600">
                          <input
                            type="text"
                            value={c.backup}
                            onChange={(e) =>
                              handleUpdateContactField(
                                c.id,
                                'backup',
                                e.target.value
                              )
                            }
                            className="w-full bg-transparent border border-transparent focus:border-stone-300 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="py-2 px-3 text-xs text-stone-600">
                          <input
                            type="text"
                            value={c.note}
                            onChange={(e) =>
                              handleUpdateContactField(c.id, 'note', e.target.value)
                            }
                            className="w-full bg-transparent border border-transparent focus:border-stone-300 rounded px-1.5 py-1"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteContact(c.id)}
                            className="text-stone-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================
            TAB 5: 주의사항 & 정산 규칙
           ===================================================== */}
        {activeTab === 'cautions' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cautions.map((rule) => {
                const isEditing = editingCautionId === rule.id;
                return (
                  <div
                    key={rule.id}
                    className="bg-white border border-stone-200 rounded-2xl p-5 shadow-sm space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editingCautionDraft.tag}
                            onChange={(e) =>
                              setEditingCautionDraft({
                                ...editingCautionDraft,
                                tag: e.target.value,
                              })
                            }
                            placeholder="태그"
                            className="border border-rose-300 rounded-xl px-3 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            value={editingCautionDraft.title}
                            onChange={(e) =>
                              setEditingCautionDraft({
                                ...editingCautionDraft,
                                title: e.target.value,
                              })
                            }
                            placeholder="제목"
                            className="border border-rose-300 rounded-xl px-3 py-1.5 text-sm font-bold"
                          />
                        </div>
                        <textarea
                          rows={4}
                          value={editingCautionDraft.detail}
                          onChange={(e) =>
                            setEditingCautionDraft({
                              ...editingCautionDraft,
                              detail: e.target.value,
                            })
                          }
                          className="w-full border border-rose-300 rounded-xl px-3 py-2 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCautionId(null)}
                            className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-600 hover:bg-stone-50"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveCautionEdit(rule.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                          >
                            저장
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {rule.tag}
                          </span>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditCaution(rule)}
                              className="text-stone-400 hover:text-rose-600 p-1"
                              title="수정"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCaution(rule.id)}
                              className="text-stone-400 hover:text-red-600 p-1"
                              title="삭제"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <h3 className="text-base font-bold text-stone-900">
                          {rule.title}
                        </h3>
                        <p className="text-sm text-stone-600 leading-relaxed">
                          {rule.detail}
                        </p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddCaution}
              className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-stone-900">
                양가 합의 주의사항 추가
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={newCaution.title}
                  onChange={(e) =>
                    setNewCaution({ ...newCaution, title: e.target.value })
                  }
                  placeholder="규칙 제목"
                  className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newCaution.tag}
                  onChange={(e) =>
                    setNewCaution({ ...newCaution, tag: e.target.value })
                  }
                  placeholder="태그 (예: 정산 기준)"
                  className="border border-stone-300 rounded-xl px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="bg-stone-900 text-white rounded-xl px-4 py-2 text-sm font-semibold hover:bg-stone-800"
                >
                  주의사항 추가
                </button>
              </div>
              <textarea
                rows={3}
                value={newCaution.detail}
                onChange={(e) =>
                  setNewCaution({ ...newCaution, detail: e.target.value })
                }
                placeholder="상세 합의 내용을 입력하세요..."
                className="w-full border border-stone-300 rounded-xl px-3 py-2 text-sm"
              />
            </form>
          </div>
        )}
      </main>
    </div>
  );
}