
'use client';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '@/lib/firebase'; 
import { 
  collection, onSnapshot, query, orderBy, limit, doc, 
  updateDoc, addDoc, getDoc, getDocs, where, setDoc,
  deleteDoc, Timestamp, writeBatch, increment, runTransaction
} from 'firebase/firestore';
import { 
  LayoutDashboard, ShoppingBag, Search, X, Loader2, Clock, Printer, Settings,
  Database, RefreshCw, Layers, LogOut, Lock, ToggleLeft, ToggleRight, 
  Trash2, UserPlus, Edit3, FileText, LayoutGrid, ChevronLeft, ChevronRight, 
  PackagePlus, BarChart3, HelpCircle, PauseCircle, PlayCircle, 
  Share2, Receipt, Send, Check, Plus, Eye,
  ArrowLeftRight, History, ChevronDown, ChevronUp, BellRing, Tag, Ticket, IndianRupee, Gamepad2, Power, Award
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import toast, { Toaster } from 'react-hot-toast';
import { createRoot } from 'react-dom/client';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { GoogleGenerativeAI } from '@google/generative-ai';
import CustomerDirectoryModal from '@/components/pos/CustomerDirectoryModal';
import PrintCustomerReceipt from '@/components/d-pos/PrintCustomerReceipt';
import PrintKitchenKot from '@/components/d-pos/PrintKitchenKot';
import DashboardStats from '@/components/admin/DashboardStats';
import OrdersTab from '@/components/admin/OrdersTab';
import MenuTab from '@/components/admin/MenuTab';
import CustomersTab from '@/components/admin/CustomersTab';
import LoyaltyTab from '@/components/admin/LoyaltyTab';
import SettingsTab from '@/components/admin/SettingsTab';
import StaffManagement from '@/components/admin/StaffManagement';

const SafeLock = Lock as any;
const SafeDatabase = Database as any;
const SafeLogOut = LogOut as any;
const SafeToggleRight = ToggleRight as any;
const SafeToggleLeft = ToggleLeft as any;
const SafeShoppingBag = ShoppingBag as any;
const SafeLayers = Layers as any;
const SafePrinter = Printer as any;
const SafeSearch = Search as any;
const SafeX = X as any;
const SafeRefreshCw = RefreshCw as any;
const SafeTrash2 = Trash2 as any;
const SafeUserPlus = UserPlus as any;
const SafeEdit3 = Edit3 as any;
const SafeFileText = FileText as any;
const SafeChevronLeft = ChevronLeft as any;
const SafeChevronRight = ChevronRight as any;
const SafePackagePlus = PackagePlus as any;
const SafeBarChart3 = BarChart3 as any;
const SafeHelpCircle = HelpCircle as any;
const SafePauseCircle = PauseCircle as any;
const SafePlayCircle = PlayCircle as any;
const SafeShare2 = Share2 as any;
const SafeSend = Send as any;
const SafePlus = Plus as any;
const SafeEye = Eye as any;

interface PosCartItem {
  cartItemId: string;
  id: string;
  name: string;
  price: number;
  quantity: number;
  note?: string; 
  variation?: string;
  size?: string;
}

interface DeliveryArea {
  name: string;
  fee: number;
  minFree: number;
  range: string;
}

interface HeldCart {
  id: string;
  cart: PosCartItem[];
  customerName: string;
  customerPhone: string;
  tableNumber: string;
  fulfillmentType: 'delivery' | 'pickup' | 'table';
  heldAt: string;
  total: number;
  note?: string;
}

interface QuickCustomer {
  phone: string;
  name: string;
  address?: string;
  points?: number;
}

// 👉 ADD THIS: CSV Download & Format Helper
const triggerCsvDownload = (data: any[], filename: string, headers: string[], keys: string[]) => {
  if (data.length === 0) return toast.error("No data available to export!");
  const csvRows = [];
  csvRows.push(headers.join(','));
  data.forEach(item => {
    const values = keys.map(key => `"${String(item[key] || '').replace(/"/g, '""')}"`);
    csvRows.push(values.join(','));
  });
  const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  toast.success("Excel Data Exported!");
};

const formatBillNumber = (num: number | string) => String(num).padStart(4, '0');
const PIZZA_ADDONS: { [size: string]: { [addon: string]: number } } = {
  "small": { "Veg Add-on": 10, "Paneer": 20, "Black Olives": 20, "Jalapeno": 20, "Extra Cheese": 20, "Mushroom": 20 },
  "medium": { "Veg Add-on": 10, "Paneer": 30, "Black Olives": 30, "Jalapeno": 30, "Extra Cheese": 30, "Mushroom": 30 },
  "large": { "Veg Add-on": 20, "Paneer": 40, "Black Olives": 40, "Jalapeno": 40, "Extra Cheese": 40, "Mushroom": 40 },
  "extra large": { "Veg Add-on": 30, "Paneer": 50, "Black Olives": 50, "Jalapeno": 50, "Extra Cheese": 60, "Mushroom": 50 }
};

const COOKING_TAGS = ['🌶️ Less Spicy', '🧅 No Onion/Garlic', '📦 Parcel/To-Go', '🧊 Less Ice', '🧀 Extra Dip', '☕ Kadak'];

const PROMO_COUPONS: { [code: string]: { type: 'percent' | 'flat', value: number } } = {
  'CAFE10': { type: 'percent', value: 10 },
  'SAVE50': { type: 'flat', value: 50 },
  'WELCOME': { type: 'percent', value: 15 },
  'FLAT100': { type: 'flat', value: 100 }
};

let globalAudioCtx: AudioContext | null = null;
// 👉 NEW: स्मार्ट केटेगरी आइकन (नाम के हिसाब से अपने आप फोटो आ जाएगा)
const getCategoryIcon = (catName: string) => {
  const c = (catName || '').toLowerCase();
  if (c.includes('top items')) return '⭐';
  if (c === 'all') return '🍽️';
  if (c.includes('pizza')) return '🍕';
  if (c.includes('burger') || c.includes('fast food') || c.includes('sandwich')) return '🍔';
  if (c.includes('chinese') || c.includes('momo') || c.includes('noodle') || c.includes('rice') || c.includes('manchurian')) return '🍜';
  if (c.includes('south')) return '🍛';
  if (c.includes('thali')) return '🍱';
  if (c.includes('paneer') || c.includes('veg')) return '🍲';
  if (c.includes('bread') || c.includes('roti') || c.includes('paratha') || c.includes('naan')) return '🫓';
  if (c.includes('shake') || c.includes('drink') || c.includes('beverage') || c.includes('cool') || c.includes('lassi')) return '🥤';
  if (c.includes('sweet') || c.includes('dessert')) return '🍨';
  if (c.includes('tea') || c.includes('coffee') || c.includes('chai')) return '☕';
  return '🏷️';
};
const getCategoryBaseCode = (catName: string): number => {
  const c = (catName || '').trim().toLowerCase();
  if (c.includes('burger')) return 1;
  if (c.includes('chinese')) return 100;
  if (c.includes('bread') || c.includes('roti') || c.includes('paratha')) return 200;
  if (c.includes('momo')) return 300;
  if (c.includes('paneer')) return 400;
  if (c.includes('fast food') || c.includes('snack') || c.includes('sandwich')) return 500;
  if (c.includes('pizza')) return 600;
  if (c.includes('shake') || c.includes('beverage') || c.includes('drink') || c.includes('super cool') || c.includes('chai') || c.includes('coffee')) return 700;
  if (c.includes('thali')) return 800;
  if (c.includes('rice') || c.includes('khichdi') || c.includes('biryani')) return 900;
  return 1000;
};
// 👉 Local IST Date (YYYY-MM-DD) ताकि रात 12 से सुबह 5:30 के बीच तारीख न बदले
const getTodayLocalYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// 👉 Timeout Helper: अगर Wi-Fi ऑन हो लेकिन इंटरनेट न हो, तो 2.5 सेकंड में Offline Fallback दे देगा
const promiseWithTimeout = <T,>(promise: Promise<T>, ms = 2500): Promise<T> => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('NETWORK_TIMEOUT')), ms);
    promise
      .then((res) => { clearTimeout(timer); resolve(res); })
      .catch((err) => { clearTimeout(timer); reject(err); });
  });
};

// 👉 Offline होने पर Real Sequential Bill Number & Token जनरेटर
const allocateLocalOfflineBillAndToken = (): { billNumber: number; tokenNumber: number } => {
  const todayStr = getTodayLocalYMD();
  const lastLocalBill = Number(localStorage.getItem("bb_pos_local_bill_counter_pc") || "199");
  const nextBill = (isNaN(lastLocalBill) || lastLocalBill < 1 ? 199 : lastLocalBill) + 1;
  localStorage.setItem("bb_pos_local_bill_counter_pc", String(nextBill));

  const savedTokenDate = localStorage.getItem("bb_pos_local_token_date_pc");
  const lastToken = savedTokenDate === todayStr
    ? Number(localStorage.getItem("bb_pos_local_token_counter_pc") || "0")
    : 0;
  const nextToken = lastToken + 1;
  localStorage.setItem("bb_pos_local_token_date_pc", todayStr);
  localStorage.setItem("bb_pos_local_token_counter_pc", String(nextToken));

  return { billNumber: nextBill, tokenNumber: nextToken };
};

// 👉 NEW: Offline Update Queue Helper
const queueOfflineUpdate = (coll: string, id: string, data: any, action = 'update') => {
  const q = JSON.parse(localStorage.getItem('bb_pos_offline_updates_queue') || '[]');
  q.push({ coll, id, data, action, timestamp: new Date().toISOString() });
  localStorage.setItem('bb_pos_offline_updates_queue', JSON.stringify(q));
};

export default function BbCafeDesktopPos() {
  const [storeNameConfig, setStoreNameConfig] = useState<string>('BUM BUM CAFE');

  const DELIVERY_AREAS: DeliveryArea[] = useMemo(() => [
    { name: "Mohandra Town", fee: 20, minFree: 99, range: "0-2 KM" },
    { name: `Within 5 KM (${storeNameConfig || 'Bum Bum Cafe'} से 5km के दायरे में)`, fee: 50, minFree: 499, range: "2-5 KM" },
    { name: "Within 12 KM (12km के दायरे में)", fee: 99, minFree: 999, range: "5-12 KM" }
  ], [storeNameConfig]);

 // System States
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [pinInput, setPinInput] = useState('');
  const [globalCategoryOrder, setGlobalCategoryOrder] = useState<string[] | null>(null);
  const [categoryImages, setCategoryImages] = useState<Record<string, string>>(() => {
    if (typeof window !== 'undefined') {
      try { return JSON.parse(localStorage.getItem("bb_pos_category_images") || "{}"); } catch(e){}
    }
    return {};
  });
  const [terminalId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'PC-1';
    let id = localStorage.getItem('bb_pos_terminal_id');
    if (!id) {
      id = 'TERM-' + Math.random().toString(36).substring(2, 6).toUpperCase();
      localStorage.setItem('bb_pos_terminal_id', id);
    }
    return id;
  });

  // Global POS Config को Firestore में अपडेट करने का हेल्पर
  const updateGlobalPosConfig = async (fields: Record<string, any>) => {
    try {
      if (navigator.onLine) {
        await setDoc(doc(db, "settings", "pos_config"), fields, { merge: true });
      }
    } catch (e) {
      console.error("Config sync failed", e);
    }
  };
const [activeTab, setActiveTab] = useState<'dashboard' | 'billing' | 'settlement' | 'inventory' | 'receipts' | 'settings' | 'orders' | 'tables' | 'reports' | 'expenses' | 'udhari' | 'customers' | 'admin_portal' | 'staff_mgmt'>('billing');
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstRate, setGstRate] = useState(5);
  // 👉 NEW: Cash Tendered Calculator On/Off
  const [cashTenderEnabled, setCashTenderEnabled] = useState(false);
  const [themeMode, setThemeMode] = useState<'dark' | 'light' | 'auto'>('auto');
  const [isSystemDark, setIsSystemDark] = useState(false);

  // 👉 System Theme (Auto) को ट्रैक करने वाला लॉजिक
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    setIsSystemDark(mediaQuery.matches);
    
    const handleChange = (e: MediaQueryListEvent) => setIsSystemDark(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // 👉 जब भी Theme या System Theme बदले, तो HTML से 'dark' क्लास लगायें/हटाएं
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark' || (themeMode === 'auto' && isSystemDark)) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [themeMode, isSystemDark]);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
const [tableCount, setTableCount] = useState(6);
  const dynamicTables = useMemo(() => {
    return Array.from({ length: tableCount }, (_, i) => `Table ${i + 1}`);
  }, [tableCount]);
  const [kotEnabled, setKotEnabled] = useState<boolean>(true); 
  const [upiIdConfig, setUpiIdConfig] = useState<string>('Q991347275@ybl');
 const [ownerPhoneConfig, setOwnerPhoneConfig] = useState<string>('919714293759');
  
  // 👉 NEW: Store Details Config (बिल पर छपने वाला नाम और पता)
  
  const [storeAddressConfig, setStoreAddressConfig] = useState<string>('न्यू बस स्टैंड मोहंद्रा, पुलिस चौकी के सामने, जिला पन्ना, मध्य प्रदेश - 488442');
  const [storePhoneConfig, setStorePhoneConfig] = useState<string>('9714293759');
 const [manualInvoiceCounterInput, setManualInvoiceCounterInput] = useState<string>('200');
  // 👉 NEW: Monthly & Daily Sales Targets + Dashboard Extra States
  const [monthlySalesTarget, setMonthlySalesTarget] = useState<number>(150000);
  const [dailySalesTarget, setDailySalesTarget] = useState<number>(5000);
  const [isTargetModalOpen, setIsTargetModalOpen] = useState<boolean>(false);
  const [targetMonthInput, setTargetMonthInput] = useState<string>('150000');
  const [targetDailyInput, setTargetDailyInput] = useState<string>('5000');
  const [allOrdersMaster, setAllOrdersMaster] = useState<any[]>([]);
  const [allExpensesMaster, setAllExpensesMaster] = useState<any[]>([]);
  const [dashboardAuditLogs, setDashboardAuditLogs] = useState<any[]>([]);
  const [showBottomItems, setShowBottomItems] = useState<boolean>(false);
// 👉 NEW: स्मार्ट गेम कंट्रोलर (POS से गेम बदलने के लिए)
  const [activeGameType, setActiveGameType] = useState('SpinGame');
// 👉 NEW: Staff Management States
  const [staffList, setStaffList] = useState<any[]>([]);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [staffFormName, setStaffFormName] = useState('');
  const [staffFormPin, setStaffFormPin] = useState('');
  const [staffFormRole, setStaffFormRole] = useState('cashier');
  const [editStaffId, setEditStaffId] = useState<string | null>(null);

  // स्टाफ लिस्ट लोड करने का इफेक्ट
 useEffect(() => {
    if ((activeTab === 'settings' || activeTab === 'staff_mgmt') && currentUser?.role === 'admin') {
      const unsub = onSnapshot(collection(db, "cafe_users"), (snap) => {
        setStaffList(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
      return () => unsub();
    }
  }, [activeTab, currentUser]);

  const handleDeleteStaff = async (id: string, name: string) => {
    if(window.confirm(`⚠️ क्या आप सच में ${name} को हटाना चाहते हैं? इसके बाद वो लॉग-इन नहीं कर पाएंगे।`)) {
      await deleteDoc(doc(db, "cafe_users", id));
      toast.success("Staff deleted! 🗑️");
    }
  };
  useEffect(() => {
    if (!isLoggedIn) return;
    const unsub = onSnapshot(doc(db, "system_settings", "game_config"), (docSnap) => {
      if (docSnap.exists()) {
        setActiveGameType(docSnap.data().activeGame || 'SpinGame');
      }
    });
    return () => unsub();
  }, [isLoggedIn]);

 const handleToggleGame = async (gameType: string) => {
    triggerBeep('tap');
    await setDoc(doc(db, "system_settings", "game_config"), { activeGame: gameType }, { merge: true });
    
    let gameName = 'Spin Wheel';
    if (gameType === 'Ludo') gameName = 'Ludo (1v1 Manchurian)'; // 👈 नया Ludo जोड़ा गया
    if (gameType === 'CatchGame') gameName = 'Catch Game';
    if (gameType === 'FruitNinja') gameName = 'Fruit Cutter';
    if (gameType === 'MemoryGame') gameName = 'Food Match'; 
    if (gameType === 'Cafe2048') gameName = 'Cafe 2048'; 
    if (gameType === 'HungrySnake') gameName = 'Hungry Snake';

    toast.success(`सफलतापूर्वक ${gameName} चालू कर दिया गया! 🎮`);
  };
  // Customer Directory & Numeric Search
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [searchedCustomers, setSearchedCustomers] = useState<any[]>([]);
  const [isSearchingCustomer, setIsSearchingCustomer] = useState(false);
  
  const [customerPhone, setCustomerPhone] = useState('');
  const [recentCartCustomers, setRecentCartCustomers] = useState<any[]>([]);
  // 👉 NEW: स्मार्ट सर्च ड्रॉपडाउन के स्टेट्स
  const [cartCustSearchInput, setCartCustSearchInput] = useState('');
  const [showCustDropdown, setShowCustDropdown] = useState(false);
  const [custSuggestions, setCustSuggestions] = useState<any[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPoints, setCustomerPoints] = useState(0);
  const [customerGamePoints, setCustomerGamePoints] = useState(0); // 👉 NEW: गेम पॉइंट्स स्टेट
  const [address, setAddress] = useState('');
  const [isRedeemingPoints, setIsRedeemingPoints] = useState(false);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  

  const [showNewCustForm, setShowNewCustForm] = useState(false);
  const [newCustNameInput, setNewCustNameInput] = useState('');
  const [newCustAddressInput, setNewCustAddressInput] = useState('');

// Cash Change Calculator
  const [cashTendered, setCashTendered] = useState<number | ''>('');
  // 👉 NEW: बिल निकलने के बाद वापसी (Change) दिखाने वाला State
  const [completedOrderChange, setCompletedOrderChange] = useState<{ total: number, tendered: number, change: number } | null>(null);

  const [isGameVerifyModalOpen, setIsGameVerifyModalOpen] = useState(false);
  const [gameSearchInput, setGameSearchInput] = useState('');
  const [gameVerifyResult, setGameVerifyResult] = useState<any>(null);
  const [allCustomers, setAllCustomers] = useState<any[]>([]);
  const [isGameVerifying, setIsGameVerifying] = useState(false);
  const [isClaimingReward, setIsClaimingReward] = useState(false);
  const [showTodaysWinnersList, setShowTodaysWinnersList] = useState(false); 
  // 👉 ADD THIS: Admin Portal Specific States
  const [adminSubTab, setAdminSubTab] = useState<'dashboard' | 'orders' | 'menu' | 'customers' | 'loyalty' | 'settings'>('dashboard');
  const [storeOpen, setStoreOpen] = useState(true);
  const [adminStartDate, setAdminStartDate] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 7); return d.toISOString().split('T')[0]; });
  const [adminEndDate, setAdminEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [adminOrderPeriodFilter, setAdminOrderPeriodFilter] = useState<'today' | 'yesterday' | 'week'>('today');
  
  // Admin Collections Data
  const [banners, setBanners] = useState<any[]>([]);
  const [reels, setReels] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [socialProofs, setSocialProofs] = useState<any[]>([]);
  const [pointsClaims, setPointsClaims] = useState<any[]>([]);
  const [loyaltyRules, setLoyaltyRules] = useState<any[]>([]);
  const [transferLogs, setTransferLogs] = useState<any[]>([]);
  const [passcodes, setPasscodes] = useState({ adminPin: "", managerPin: "" });

  // 👉 ADD THIS: Fetch Admin Data only when Admin tab is active
  useEffect(() => {
    if (activeTab === 'admin_portal' && currentUser?.role === 'admin') {
      const unsubs = [
        onSnapshot(doc(db, "settings", "store"), d => d.exists() && setStoreOpen(d.data().isOpen)),
        onSnapshot(collection(db, "banners"), s => setBanners(s.docs.map(d => ({ id: d.id, ...d.data() })))),
        onSnapshot(collection(db, "reels"), s => setReels(s.docs.map(d => ({ id: d.id, ...d.data() })))),
        onSnapshot(collection(db, "reviews"), s => setReviews(s.docs.map(d => ({ id: d.id, ...d.data() })))),
        onSnapshot(collection(db, "social_proofs"), s => setSocialProofs(s.docs.map(d => ({ id: d.id, ...d.data() })))),
        onSnapshot(collection(db, "points_claims"), s => setPointsClaims(s.docs.map(d => ({ id: d.id, ...d.data() })))),
        onSnapshot(collection(db, "loyalty_rules"), s => setLoyaltyRules(s.docs.map(d => ({ id: d.id, ...d.data() })))),
        onSnapshot(collection(db, "point_transfers"), s => setTransferLogs(s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a:any, b:any) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0)))),
        onSnapshot(doc(db, "settings", "passcodes"), d => d.exists() && setPasscodes(d.data() as any))
      ];
      return () => unsubs.forEach(unsub => unsub());
    }
  }, [activeTab, currentUser]);

  // 👉 ADD THIS: Admin Functions
  const toggleStoreStatus = async () => {
    try {
      await setDoc(doc(db, "settings", "store"), { isOpen: !storeOpen }, { merge: true });
      toast.success(storeOpen ? "Cafe is now OFFLINE 🔴" : "Cafe is now ONLINE 🟢");
    } catch (e) { toast.error("Error toggling store"); }
  };

  const handleAdminExportOrders = () => {
    const filteredOrders = reportOrders.filter((o:any) => {
      const oDate = o.timestamp?.toDate ? o.timestamp.toDate() : new Date(o.timestamp);
      const oStr = oDate.toISOString().split('T')[0];
      return oStr >= adminStartDate && oStr <= adminEndDate;
    });
    triggerCsvDownload(
      filteredOrders.map(o => ({ ...o, billNumber: formatBillNumber(o.billNumber || 0) })),
      `orders_report_${adminStartDate}_to_${adminEndDate}`,
      ["Bill Number", "Customer Name", "Total Amount", "Status"],
      ["billNumber", "customerName", "total", "status"]
    );
  };

  const handleAdminExportCustomers = () => {
    triggerCsvDownload(
      allCustomers, "customers_report",
      ["ID/Phone", "Name", "Points", "Total Spent"],
      ["id", "name", "points", "totalSpent"]
    );
  };

  const handleAdminStatusSync = async (order: any, newStatus: string) => {
    try {
      await updateDoc(doc(db, "orders", order.id), { status: newStatus });
      toast.success("Status Updated!");
      if (newStatus === "delivered") {
        fetch('/api/loyverse', { method: 'POST', body: JSON.stringify(order) }).catch(() => {});
      }
    } catch (e) { toast.error("Failed to Sync Status."); }
  };

  // आज के विजेताओं की लिस्ट ढूँढने के लिए 
  const todaysGameWinners = useMemo(() => {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return allCustomers.filter(c => {
       if (c.lastPrizeWon && c.lastPrizeWon !== 'Better Luck') {
         const playedTime = c.lastPlayedAt?.toDate ? c.lastPlayedAt.toDate().getTime() : new Date(c.lastPlayedAt || 0).getTime();
         return playedTime >= todayStart;
       }
       return false;
    });
  }, [allCustomers]);

  // गेम कूपन / नंबर चेक करने का फंक्शन
  const handleVerifyGameCode = async (searchVal: string) => {
    const term = searchVal.trim();
    if (!term) return toast.error("मोबाइल नंबर या BOM-XXXX कोड डालें!");

    setIsGameVerifying(true);
    setGameVerifyResult(null);

    try {
      let targetDoc: any = null;
      const cleanPhone = term.replace(/\D/g, '').slice(-10);

      // 1. अगर 10 अंकों का नंबर डाला है
      if (cleanPhone.length === 10) {
        const snap = await getDoc(doc(db, "customer_points", cleanPhone));
        if (snap.exists()) targetDoc = { id: snap.id, ...snap.data() };
      }

      // 2. अगर कूपन कोड डाला है (उदा. BOM-4821)
      if (!targetDoc && term.toUpperCase().startsWith("BOM-")) {
        const q = query(collection(db, "customer_points"), where("voucherCode", "==", term.toUpperCase()), limit(1));
        const qSnap = await getDocs(q);
        if (!qSnap.empty) targetDoc = { id: qSnap.docs[0].id, ...qSnap.docs[0].data() };
      }

      if (!targetDoc) {
        toast.error("❌ कोई रिकॉर्ड नहीं मिला! (फर्जी नंबर या कोड)");
        setIsGameVerifying(false);
        return;
      }

      const playedAt = targetDoc.lastPlayedAt?.toDate ? targetDoc.lastPlayedAt.toDate() : null;
      const minutesAgo = playedAt ? Math.floor((Date.now() - playedAt.getTime()) / 60000) : 999;

      setGameVerifyResult({
        ...targetDoc,
        minutesAgo
      });

     if (targetDoc.lastCatchGameScore !== undefined) {
        toast.success(`Catch Game: ${targetDoc.lastCatchGameScore} Score, ${targetDoc.gamePoints} Points Balance 🎮`);
      } else if (targetDoc.voucherClaimed) {
        toast.error("🚫 यह कूपन पहले ही इस्तेमाल हो चुका है!");
      } else if (targetDoc.lastPrizeWon === "Better Luck") {
        toast("⚠️ इस ग्राहक को कोई इनाम नहीं मिला था (Better Luck)!", { icon: "ℹ️" });
      } else {
        toast.success(`असली इनाम: ${targetDoc.lastPrizeWon} ✅`);
      }
    } catch (e) {
      toast.error("वेरिफाई करने में समस्या आई!");
    } finally {
      setIsGameVerifying(false);
    }
  };

  // इनाम को इस्तेमाल (Redeem) मार्क करना
  const handleClaimGameReward = async () => {
    if (!gameVerifyResult) return;
    setIsClaimingReward(true);

    try {
      const phoneId = gameVerifyResult.phone || gameVerifyResult.id;
      await updateDoc(doc(db, "customer_points", phoneId), {
        voucherClaimed: true,
        voucherClaimedAt: new Date()
      });

      setGameVerifyResult((prev: any) => ({ ...prev, voucherClaimed: true }));
      toast.success("🎉 इनाम दे दिया गया और सिस्टम में लॉक हो गया!");
      fetchAllCustomers();
    } catch (e) {
      toast.error("स्टेटस अपडेट नहीं हो सका");
    } finally {
      setIsClaimingReward(false);
    }
  };

  // 🏆 गेम विजेता का 0 रुपये का बिल और KOT छापना
  const handlePrintGameWinner = async (winnerData: any) => {
    if (!winnerData) return;
    triggerBeep('success');
    const toastId = toast.loading("विजेता की KOT और Bill प्रिंट हो रहा है...");

    const winnerOrderObj = {
      billNumber: 0, 
      tokenNumber: "WIN",
      customerName: winnerData.name || "Game Winner",
      customerPhone: winnerData.phone || winnerData.id || "",
      items: [{
        cartItemId: `win-${Date.now()}`,
        id: "game_prize",
        name: winnerData.lastPrizeWon,
        price: 0,
        quantity: 1,
        note: "यह गेम विजेता है 🎰"
      }],
      subtotal: 0,
      discountType: "amount",
      discountValue: 0,
      discountAmount: 0,
      gstRate: 0,
      gstAmount: 0,
      deliveryFee: 0,
      packingCharge: 0,
      total: 0,
      timestamp: new Date(),
      status: 'completed',
      paymentSettled: true,
      paymentMethod: 'cash',
      fulfillmentType: 'pickup',
      tableNumber: winnerData.table || '',
      source: 'PC_POS',
      address: ''
    };

    try {
      if (navigator.onLine) {
        const docRef = await addDoc(collection(db, "orders"), winnerOrderObj);
        setLiveOrders(prev => [{ id: docRef.id, ...winnerOrderObj }, ...prev]);
      }
    } catch (err) {
      console.error("Game order save failed", err);
    }

    await handlePrintReceiptDirect(winnerOrderObj, true); // Kitchen KOT
    await handlePrintReceiptDirect(winnerOrderObj, false); // Customer Bill

    toast.dismiss(toastId);
    toast.success("KOT और Bill प्रिंट हो गई! ✅");
  };

  // Menu States
  const [liveOrders, setLiveOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [liveDbCoupons, setLiveDbCoupons] = useState<any[]>([]); // 👉 NEW: Database से कूपन लोड करने के लिए
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [inventorySearchQuery, setInventorySearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Category Manager
  const [isCatManagerModalOpen, setIsCatManagerModalOpen] = useState(false);
  const [mergeSourceCat, setMergeSourceCat] = useState('');
  const [mergeTargetCat, setMergeTargetCat] = useState('');

 // 👉 NEW: Raw Material States (कच्चे माल के लिए)
 const [rawMaterials, setRawMaterials] = useState<any[]>([]);
  const [rawSearchQuery, setRawSearchQuery] = useState('');
  const [rawRateFilter, setRawRateFilter] = useState<'all' | 'missing_rate' | 'low_stock' | 'out_of_stock' | 'in_stock' | 'consumed'>('all');
  const [rawCategoryFilter, setRawCategoryFilter] = useState<string>('All');
  const [rawUnitFilter, setRawUnitFilter] = useState<string>('All');
  const [rawSortBy, setRawSortBy] = useState<'name_asc' | 'name_desc' | 'stock_asc' | 'stock_desc' | 'value_desc' | 'consumed_desc' | 'rate_desc'>('name_asc');
  const DEFAULT_RAW_CATEGORIES = [
    { id: 'Vegetables', label: '🥬 Vegetables (सब्ज़ी)' },
    { id: 'Grocery', label: '🛒 Grocery (किराना / मसाले)' },
    { id: 'Beverages', label: '🥤 Beverages (ड्रिंक्स / चाय)' },
    { id: 'Disposal', label: '📦 Disposal (डिस्पोज़ल / पैकिंग)' },
    { id: 'Dairy & Frozen', label: '🥛 Dairy & Frozen (डेयरी)' },
    { id: 'Cleaning & Gas', label: '🧼 Cleaning & Gas (सफाई / गैस)' },
    { id: 'Other', label: '📌 Other (अन्य)' }
  ];
  const [rawCategoriesList, setRawCategoriesList] = useState<{ id: string; label: string }[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('bb_pos_raw_categories');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return DEFAULT_RAW_CATEGORIES;
  });
  const [rawFormCategory, setRawFormCategory] = useState<string>('Grocery');
  const [isRawCatManagerOpen, setIsRawCatManagerOpen] = useState(false);
  const [newRawCatName, setNewRawCatName] = useState('');
  const [renamingRawCatId, setRenamingRawCatId] = useState<string | null>(null);
  const [renameRawCatValue, setRenameRawCatValue] = useState('');
  const [inventorySubTab, setInventorySubTab] = useState<'menu' | 'raw' | 'vendors'>('menu');
  // 👉 NEW: Vendors Khata States
  const [vendorsList, setVendorsList] = useState<any[]>([]);
  const [payVendorObj, setPayVendorObj] = useState<any>(null);
  const [vendorPayAmount, setVendorPayAmount] = useState<number | ''>('');
 const [vendorPayMethod, setVendorPayMethod] = useState<'drawer' | 'pocket' | 'upi'>('drawer');
  const [vendorDateFilter, setVendorDateFilter] = useState<'this_month' | 'last_month' | 'all' | 'custom'>('this_month');
  const [vendorStartDate, setVendorStartDate] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [vendorEndDate, setVendorEndDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');
  const [editingVendorPhoneObj, setEditingVendorPhoneObj] = useState<any>(null);
  const [vendorPhoneInput, setVendorPhoneInput] = useState('');
  const [purchaseVendorPhone, setPurchaseVendorPhone] = useState('');

 const [isRawModalOpen, setIsRawModalOpen] = useState(false);
  const [rawFormName, setRawFormName] = useState('');
  const [rawFormUnit, setRawFormUnit] = useState('Kg');
  const [rawFormStock, setRawFormStock] = useState<number | ''>('');
  const [rawFormLowAlert, setRawFormLowAlert] = useState<number | ''>(5);
  const [rawFormRate, setRawFormRate] = useState<number | ''>(''); // 👉 नया: भाव (Rate) स्टेट
  const [editRawId, setEditRawId] = useState<string | null>(null);
 // 👉 NEW: Purchase Entry (माल चढ़ाने के लिए)
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isScanningBill, setIsScanningBill] = useState(false); // 👈 नया AI स्कैनर स्टेट
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [purchaseItemId, setPurchaseItemId] = useState('');
  const [purchaseQty, setPurchaseQty] = useState<number | ''>('');
  const [purchaseRate, setPurchaseRate] = useState<number | ''>('');
  const [purchaseSearchTerm, setPurchaseSearchTerm] = useState('');
  const [showPurchaseDropdown, setShowPurchaseDropdown] = useState(false);
  const [purchaseItemList, setPurchaseItemList] = useState<any[]>([]);
  const [showVendorDropdown, setShowVendorDropdown] = useState(false); // 👉 नया: वेंडर ड्रॉपडाउन स्टेट

  // 👉 NEW: Purchase History States & Function (माल का खाता + डेट फ़िल्टर)
  const [purchaseVendorName, setPurchaseVendorName] = useState('');
  const [purchasePaidAmount, setPurchasePaidAmount] = useState<number | ''>('');
  const [isPurchaseHistoryModalOpen, setIsPurchaseHistoryModalOpen] = useState(false);
  const [purchaseHistoryList, setPurchaseHistoryList] = useState<any[]>([]);
  const [isPurchaseHistoryLoading, setIsPurchaseHistoryLoading] = useState(false);
 const [purchaseHistoryFilter, setPurchaseHistoryFilter] = useState<'today' | 'this_month' | 'last_month' | 'all' | 'custom'>('this_month');
  const [purchaseHistoryStartDate, setPurchaseHistoryStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [purchaseHistoryEndDate, setPurchaseHistoryEndDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [purchaseHistorySearch, setPurchaseHistorySearch] = useState('');
  const [purchaseHistoryExactDate, setPurchaseHistoryExactDate] = useState('');
  const [purchaseHistoryItemFilter, setPurchaseHistoryItemFilter] = useState('All');
  const [purchaseHistoryVendorFilter, setPurchaseHistoryVendorFilter] = useState('All');
  const [purchaseHistorySortBy, setPurchaseHistorySortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  
// 📸 PRO AI SCANNER (GOOGLE GEMINI 1.5 FLASH - SECURE)
  const handleScanBillWithCamera = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 👇 GitHub एरर से बचने के लिए हमने Key को छिपा दिया है (Environment Variable)
    const GEMINI_API_KEY = process.env.NEXT_PUBLIC_GEMINI_API_KEY; 

    if (!GEMINI_API_KEY) {
      return toast.error("❌ API Key सेट नहीं है! कृपया Vercel Settings में जाकर NEXT_PUBLIC_GEMINI_API_KEY डालें।");
    }

    setIsScanningBill(true);
    const toastId = toast.loading("🤖 Google AI आपकी पर्ची पढ़ रहा है...");

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = async () => {
      try {
        const base64Image = reader.result as string;
        const base64Data = base64Image.split(',')[1]; 

        const prompt = `
          You are an expert AI assistant for a cafe inventory system.
          Look at this handwritten or printed raw material purchase bill (parchi). 
          The text can be in Hindi, English, or a mix of both (Hinglish). Handwriting can be messy.
          Extract the items purchased, their quantities, and their rate (price per unit).
          
          Return EXACTLY a JSON array of objects and nothing else. NO markdown formatting, NO backticks.
          Format required: [{"name": "Item Name", "qty": 10, "rate": 50}]
          
          Rules:
          1. If quantity is missing, assume 1.
          2. If rate is missing, put 0.
        `;

       const modelsToTry = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
        let result: any = null;
        let lastErrorMsg = 'Google API Error';

        for (const modelName of modelsToTry) {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': GEMINI_API_KEY
            },
            body: JSON.stringify({
              contents: [{
                role: 'user',
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType: file.type || 'image/jpeg', data: base64Data } }
                ]
              }]
            })
          });

          const data = await response.json();
          if (!data.error) {
            result = data;
            break;
          }
          lastErrorMsg = data.error.message || lastErrorMsg;
          // अगर model not found (404) या server busy (503) हो तो अगला model try करें
          if (data.error.code !== 404 && data.error.code !== 503) {
            throw new Error(lastErrorMsg);
          }
        }

        if (!result) {
          throw new Error(lastErrorMsg);
        }

        const parts = result.candidates?.[0]?.content?.parts || [];
        const responseText =
          parts
            .filter((p: any) => !p.thought && p.text)
            .map((p: any) => p.text)
            .join('\n') ||
          parts[0]?.text ||
          '';

        const cleanedText = responseText.replace(/```json/gi, '').replace(/```/g, '').trim();
        const jsonStart = cleanedText.indexOf('[');
        const jsonEnd = cleanedText.lastIndexOf(']');
        const cleanJsonStr =
          jsonStart !== -1 && jsonEnd !== -1 ? cleanedText.slice(jsonStart, jsonEnd + 1) : cleanedText;
        
        let extractedItems = [];
        try {
          extractedItems = JSON.parse(cleanJsonStr);
        } catch (parseError) {
          throw new Error("AI पर्ची को सही से समझ नहीं पाया। कृपया साफ़ फोटो लें।");
        }

        if (extractedItems.length === 0) {
           throw new Error("पर्ची में कोई सामान नहीं मिला!");
        }

        const foundItems: any[] = [];
        const notFoundNames: string[] = [];

        for (const aiItem of extractedItems) {
           const aiName = String(aiItem.name || '').toLowerCase();
           
           const matchedRaw = rawMaterials.find((r: any) => {
             const rawName = String(r.name || '').toLowerCase();
             return rawName.includes(aiName) || aiName.includes(rawName);
           });

           if (matchedRaw) {
             const qty = Number(aiItem.qty) || 1;
             const rate = Number(aiItem.rate) > 0 ? Number(aiItem.rate) : (matchedRaw.lastRate || 0);

             foundItems.push({
               rawId: matchedRaw.id,
               name: matchedRaw.name,
               unit: matchedRaw.unit,
               qty: qty,
               rate: rate,
               amount: qty * rate
             });
           } else {
             notFoundNames.push(aiItem.name);
           }
        }

        if (foundItems.length > 0) {
           setPurchaseItemList((prev) => [...prev, ...foundItems]);
           toast.dismiss(toastId);
           toast.success(`🎉 ${foundItems.length} आइटम मिल गए और लिस्ट में जुड़ गए!`);
           triggerBeep('success');
           
           if (notFoundNames.length > 0) {
             setTimeout(() => {
                toast(`पर्ची में ${notFoundNames.join(', ')} मिले, लेकिन आपके सिस्टम में ऐड नहीं हैं।`, { icon: '⚠️', duration: 5000 });
             }, 1000);
           }
        } else {
           toast.dismiss(toastId);
           toast.error("पर्ची स्कैन हो गई, लेकिन कोई भी आइटम आपके 'कच्चा माल' लिस्ट से मैच नहीं हुआ!");
        }

      } catch (err: any) {
        console.error("AI Scan Error:", err);
        toast.dismiss(toastId);
        toast.error("स्कैनिंग विफल: " + (err.message || 'फोटो साफ़ नहीं है'));
      } finally {
        setIsScanningBill(false);
        e.target.value = '';
      }
    };
  };
 const formatLocalDateYMD = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const getPurchaseItemDateStr = (item: any) => {
    if (item.date) return String(item.date).slice(0, 10);
    if (item.timestamp) {
      const d = item.timestamp?.toDate
        ? item.timestamp.toDate()
        : item.timestamp?.seconds
        ? new Date(item.timestamp.seconds * 1000)
        : new Date(item.timestamp);
      if (!isNaN(d.getTime())) return formatLocalDateYMD(d);
    }
    return '';
  };

  const handleOpenPurchaseHistory = async () => {
    setIsPurchaseHistoryModalOpen(true);
    setIsPurchaseHistoryLoading(true);
    setPurchaseHistoryFilter('this_month');
    setPurchaseHistorySearch('');
    setPurchaseHistoryExactDate('');
    setPurchaseHistoryItemFilter('All');
    setPurchaseHistoryVendorFilter('All');
    setPurchaseHistorySortBy('date_desc');
    try {
      const q = query(collection(db, "raw_purchases"), orderBy("timestamp", "desc"), limit(1000));
      const snap = await getDocs(q);
      setPurchaseHistoryList(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      toast.error("हिस्ट्री लोड करने में समस्या आई!");
    } finally {
      setIsPurchaseHistoryLoading(false);
    }
  };

  const purchaseHistoryItemOptions = useMemo(() => {
    const map = new Map<string, string>();
    purchaseHistoryList.forEach(item => {
      const name = String(item.name || '').trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), name);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [purchaseHistoryList]);

  const purchaseHistoryVendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    purchaseHistoryList.forEach(item => {
      const vendor = String(item.vendorName || '').trim();
      if (vendor && !map.has(vendor.toLowerCase())) {
        map.set(vendor.toLowerCase(), vendor);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [purchaseHistoryList]);

  // 👉 Date, Item और Vendor के अनुसार फ़िल्टर + Sorting
  const filteredPurchaseHistory = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const todayStr = formatLocalDateYMD(now);
    const thisMonthStart = formatLocalDateYMD(new Date(currentYear, currentMonth, 1));
    const thisMonthEnd = formatLocalDateYMD(new Date(currentYear, currentMonth + 1, 0));
    const lastMonthStart = formatLocalDateYMD(new Date(currentYear, currentMonth - 1, 1));
    const lastMonthEnd = formatLocalDateYMD(new Date(currentYear, currentMonth, 0));

    const filtered = purchaseHistoryList.filter(item => {
      const itemDateStr = getPurchaseItemDateStr(item);

      if (purchaseHistoryExactDate) {
        if (itemDateStr !== purchaseHistoryExactDate) return false;
      } else if (itemDateStr) {
        if (purchaseHistoryFilter === 'today') {
          if (itemDateStr !== todayStr) return false;
        } else if (purchaseHistoryFilter === 'this_month') {
          if (itemDateStr < thisMonthStart || itemDateStr > thisMonthEnd) return false;
        } else if (purchaseHistoryFilter === 'last_month') {
          if (itemDateStr < lastMonthStart || itemDateStr > lastMonthEnd) return false;
        } else if (purchaseHistoryFilter === 'custom') {
          if (purchaseHistoryStartDate && itemDateStr < purchaseHistoryStartDate) return false;
          if (purchaseHistoryEndDate && itemDateStr > purchaseHistoryEndDate) return false;
        }
      }

      if (purchaseHistoryItemFilter !== 'All') {
        if (String(item.name || '').trim().toLowerCase() !== purchaseHistoryItemFilter.toLowerCase()) {
          return false;
        }
      }

      if (purchaseHistoryVendorFilter !== 'All') {
        if (String(item.vendorName || '').trim().toLowerCase() !== purchaseHistoryVendorFilter.toLowerCase()) {
          return false;
        }
      }

      if (purchaseHistorySearch.trim()) {
        const q = purchaseHistorySearch.toLowerCase().trim();
        const matchName = String(item.name || '').toLowerCase().includes(q);
        const matchVendor = String(item.vendorName || '').toLowerCase().includes(q);
        const matchDate = itemDateStr.includes(q);
        if (!matchName && !matchVendor && !matchDate) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      const dA = getPurchaseItemDateStr(a);
      const dB = getPurchaseItemDateStr(b);
      if (purchaseHistorySortBy === 'date_desc') return dB.localeCompare(dA);
      if (purchaseHistorySortBy === 'date_asc') return dA.localeCompare(dB);
      if (purchaseHistorySortBy === 'amount_desc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      if (purchaseHistorySortBy === 'amount_asc') return (Number(a.amount) || 0) - (Number(b.amount) || 0);
      return 0;
    });
  }, [
    purchaseHistoryList,
    purchaseHistoryFilter,
    purchaseHistoryStartDate,
    purchaseHistoryEndDate,
    purchaseHistoryExactDate,
    purchaseHistoryItemFilter,
    purchaseHistoryVendorFilter,
    purchaseHistorySearch,
    purchaseHistorySortBy
  ]);

  const purchaseHistoryTotals = useMemo(() => {
    let totalAmount = 0;
    const qtyByUnit: Record<string, number> = {};

    filteredPurchaseHistory.forEach(item => {
      totalAmount += Number(item.amount) || 0;
      const unit = String(item.unit || 'Qty').trim();
      qtyByUnit[unit] = (qtyByUnit[unit] || 0) + (Number(item.qty) || 0);
    });

    return { totalAmount, qtyByUnit };
  }, [filteredPurchaseHistory]);
  // वेंडर को उधार चुकाने का फंक्शन (गल्ला और वेंडर खाता दोनों से कटेगा)
  const handlePayVendorDue = async () => {
    if (!payVendorObj) return;
    const payAmt = Number(vendorPayAmount);
    if (isNaN(payAmt) || payAmt <= 0) return toast.error("कृपया सही राशि दर्ज करें!");
    if (payAmt > (payVendorObj.totalDue || 0)) return toast.error("भुगतान राशि कुल उधारी से अधिक नहीं हो सकती!");

    const toastId = toast.loading("भुगतान दर्ज किया जा रहा है...");
    try {
      const batch = writeBatch(db);
      const vendorRef = doc(db, "vendors", payVendorObj.id);

      batch.update(vendorRef, {
        totalDue: increment(-payAmt),
        totalPaid: increment(payAmt),
        lastPaymentDate: new Date().toISOString().split('T')[0],
        updatedAt: new Date()
      });

      const sourceLabel = vendorPayMethod === 'drawer' ? 'गल्ले से' : vendorPayMethod === 'pocket' ? 'जेब से' : 'UPI';
      const expRef = doc(collection(db, "daily_expenses"));
      batch.set(expRef, {
        title: `Vendor Payment: ${payVendorObj.name} (${sourceLabel})`,
        amount: payAmt,
        category: 'Vendor Payment',
        source: vendorPayMethod,
        timestamp: new Date(),
        enteredBy: currentUser?.name || 'Staff'
      });

      await batch.commit();

      toast.dismiss(toastId);
      toast.success(`₹${payAmt} का भुगतान दर्ज हुआ! गल्ले और वेंडर खाते में अपडेट हो गया। ✅`);
      setPayVendorObj(null);
      setVendorPayAmount('');
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("भुगतान दर्ज करने में त्रुटि आई!");
    }
  };

  // वेंडर का मोबाइल नंबर सेव करने का फंक्शन
  const handleSaveVendorPhone = async () => {
    if (!editingVendorPhoneObj) return;
    const clean = vendorPhoneInput.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) return toast.error("10 अंकों का सही मोबाइल नंबर डालें!");

    const toastId = toast.loading("मोबाइल नंबर सेव हो रहा है...");
    try {
      await updateDoc(doc(db, "vendors", editingVendorPhoneObj.id), {
        phone: clean
      });
      toast.dismiss(toastId);
      toast.success("मोबाइल नंबर सेव हो गया! 📞✅");
      setEditingVendorPhoneObj(null);
      setVendorPhoneInput('');
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("सेव करने में समस्या आई!");
    }
  };

  // वेंडर को WhatsApp पर हिसाब भेजने का फंक्शन
  const handleSendVendorStatement = (vendor: any) => {
    const cleanPhone = (vendor.phone || '').replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) return toast.error("पहले वेंडर का 10 अंकों का मोबाइल नंबर जोड़ें!");

    const msg = `*☕ ${(storeNameConfig || 'BUM BUM CAFE').toUpperCase()} - VENDOR KHATA STATEMENT*%0A------------------------------%0A*Vendor:* ${vendor.name}%0A*Total Purchases:* ₹${Number(vendor.totalPurchased || 0).toFixed(2)}%0A*Total Paid:* ₹${Number(vendor.totalPaid || 0).toFixed(2)}%0A*Pending Due (कुल उधारी):* ₹${Number(vendor.totalDue || 0).toFixed(2)}%0A------------------------------%0A_Sent via ${storeNameConfig || 'Bum Bum Cafe'} POS_ 🙏`;

    window.open(`https://wa.me/91${cleanPhone}?text=${msg}`, '_blank');
  };

 // वेंडर खरीद का चालू महीने / चुनी तारीख के हिसाब से फ़िल्टर
  const vendorPeriodStats = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const thisMonthStart = new Date(currentYear, currentMonth, 1).toISOString().split('T')[0];
    const thisMonthEnd = new Date(currentYear, currentMonth + 1, 0).toISOString().split('T')[0];

    const lastMonthStart = new Date(currentYear, currentMonth - 1, 1).toISOString().split('T')[0];
    const lastMonthEnd = new Date(currentYear, currentMonth, 0).toISOString().split('T')[0];

    const stats: { [key: string]: { periodBuy: number; entries: number } } = {};
    let totalPeriodPurchased = 0;

    purchaseHistoryList.forEach(p => {
      let pDate = p.date;
      if (!pDate && p.timestamp) {
        const d = p.timestamp?.toDate ? p.timestamp.toDate() : new Date(p.timestamp);
        pDate = d.toISOString().split('T')[0];
      }

      if (pDate) {
        if (vendorDateFilter === 'this_month' && (pDate < thisMonthStart || pDate > thisMonthEnd)) return;
        if (vendorDateFilter === 'last_month' && (pDate < lastMonthStart || pDate > lastMonthEnd)) return;
        if (vendorDateFilter === 'custom') {
          if (vendorStartDate && pDate < vendorStartDate) return;
          if (vendorEndDate && pDate > vendorEndDate) return;
        }
      }

      // नाम से कोष्ठक व स्पेस हटाकर 100% सही मिलान
      const vKey = (p.vendorName || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (vKey) {
        if (!stats[vKey]) stats[vKey] = { periodBuy: 0, entries: 0 };
        const amt = Number(p.amount) || 0;
        stats[vKey].periodBuy += amt;
        stats[vKey].entries += 1;
        totalPeriodPurchased += amt;
      }
    });

    return { stats, totalPeriodPurchased };
  }, [purchaseHistoryList, vendorDateFilter, vendorStartDate, vendorEndDate]);

  // 👉 'This Month' में सिर्फ वही वेंडर चुनने का क्लीन लॉजिक
  const activePeriodVendors = useMemo(() => {
    return vendorsList.filter(vendor => {
      const vKey = (vendor.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const periodBuy = vendorPeriodStats.stats[vKey]?.periodBuy || 0;

      // अगर 'All Time' नहीं है, तो सिर्फ वही वेंडर दिखाओ जिनसे माल खरीदा गया है
      if (vendorDateFilter !== 'all') {
        if (periodBuy <= 0) return false;
      }

      // सर्च फ़िल्टर
      if (vendorSearchQuery.trim()) {
        const q = vendorSearchQuery.toLowerCase().trim();
        const matchName = (vendor.name || '').toLowerCase().includes(q);
        const matchPhone = String(vendor.phone || '').includes(q);
        if (!matchName && !matchPhone) return false;
      }

      return true;
    });
  }, [vendorsList, vendorPeriodStats, vendorDateFilter, vendorSearchQuery]);
 // 👉 NEW: Stock Audit (माहवारी स्टॉक गिनती) States & Functions
  const [isStockAuditModalOpen, setIsStockAuditModalOpen] = useState(false);
  const [auditDate, setAuditDate] = useState(new Date().toISOString().split('T')[0]);
  const [auditCounts, setAuditCounts] = useState<{ [rawId: string]: number | '' }>({});
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [isSavingAudit, setIsSavingAudit] = useState(false);
  const [auditSummaryResult, setAuditSummaryResult] = useState<{
    shortages: any[];
    reorderList: any[];
    totalShortageValue: number;
  } | null>(null);

  const handleOpenStockAudit = () => {
    const initialCounts: { [rawId: string]: number | '' } = {};
    rawMaterials.forEach(rm => {
      initialCounts[rm.id] = Number(rm.stock) || 0;
    });
    setAuditCounts(initialCounts);
    setAuditDate(new Date().toISOString().split('T')[0]);
    setAuditSearchQuery('');
    setAuditSummaryResult(null);
    setIsStockAuditModalOpen(true);
  };

  // 👉 नया: माहवारी क्लोजिंग व अगले महीने के लिए रोल-फ़ॉरवर्ड चक्र
  const handleSaveStockAudit = async () => {
    if (rawMaterials.length === 0) return toast.error("कोई कच्चा माल नहीं है!");
    setIsSavingAudit(true);
    const toastId = toast.loading("महीना क्लोज हो रहा है व नया महीना शुरू हो रहा है...");

    try {
      const batch = writeBatch(db);
      const shortages: any[] = [];
      const reorderList: any[] = [];
      let totalShortageValue = 0;

      // जिस महीने का ऑडिट हो रहा है (जैसे: "2026-10")
      const currentAuditMonth = auditDate.slice(0, 7);
      
      // अगला महीना निकालना (जैसे: "2026-11")
      const [y, m] = currentAuditMonth.split('-').map(Number);
      const nextMonthDate = new Date(y, m, 1);
      const nextMonthKey = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}`;

      const monthlySnapshotItems: { [id: string]: any } = {};

      rawMaterials.forEach((rm) => {
        const physicalVal = auditCounts[rm.id] !== '' && auditCounts[rm.id] !== undefined 
          ? Number(auditCounts[rm.id]) 
          : Number(rm.stock) || 0;
        
        const oldStock = Number(rm.stock) || 0;
        const diff = physicalVal - oldStock;
        const rate = Number(rm.lastRate) || 0;

        if (diff < 0) {
          const lossAmt = Math.abs(diff) * rate;
          totalShortageValue += lossAmt;
          shortages.push({
            name: rm.name,
            unit: rm.unit,
            diff: diff,
            lossAmount: lossAmt
          });
        }

        if (physicalVal <= Number(rm.lowAlert || 0)) {
          const needed = Math.max(0, (Number(rm.lowAlert || 0) * 2) - physicalVal);
          reorderList.push({
            name: rm.name,
            unit: rm.unit,
            current: physicalVal,
            alert: rm.lowAlert,
            suggestedBuy: needed > 0 ? needed : Number(rm.lowAlert)
          });
        }

        // इस महीने के क्लोजिंग रिकॉर्ड में सेव करें
        monthlySnapshotItems[rm.id] = {
          name: rm.name,
          unit: rm.unit,
          opening: Number(rm.monthlyOpenings?.[currentAuditMonth] !== undefined ? rm.monthlyOpenings[currentAuditMonth] : rm.openingStock || rm.stock),
          closing: physicalVal,
          rate: rate
        };

        // डेटाबेस अपडेट:
        // 1. Current stock = physicalVal
        // 2. अगले महीने (nextMonthKey) का Opening Stock = इस महीने का Closing (physicalVal)!
        const rawRef = doc(db, "raw_materials", rm.id);
        batch.update(rawRef, {
          stock: physicalVal,
          lastAuditDate: auditDate,
          [`monthlyOpenings.${nextMonthKey}`]: physicalVal, // अगले महीने का Opening बन गया!
          openingStock: physicalVal
        });
      });

      // इस महीने का स्नैपशॉट लॉक कर दें
      const snapshotRef = doc(db, "monthly_stock_snapshots", currentAuditMonth);
      batch.set(snapshotRef, {
        month: currentAuditMonth,
        closedAt: new Date(),
        closedBy: currentUser?.name || 'Admin',
        totalItems: rawMaterials.length,
        items: monthlySnapshotItems,
        totalShortageValue: totalShortageValue
      }, { merge: true });

      await batch.commit();

      // लोकल स्टेट अपडेट करें
      setRawMaterials(prev => prev.map(rm => ({
        ...rm,
        stock: auditCounts[rm.id] !== '' ? Number(auditCounts[rm.id]) : rm.stock,
        openingStock: auditCounts[rm.id] !== '' ? Number(auditCounts[rm.id]) : rm.stock,
        monthlyOpenings: {
          ...(rm.monthlyOpenings || {}),
          [nextMonthKey]: auditCounts[rm.id] !== '' ? Number(auditCounts[rm.id]) : rm.stock
        }
      })));

      toast.dismiss(toastId);
      toast.success(`${currentAuditMonth} क्लोज हो गया! अंतिम स्टॉक ${nextMonthKey} का प्रारंभिक स्टॉक बन गया। 🎉`);

      setAuditSummaryResult({
        shortages,
        reorderList,
        totalShortageValue
      });

    } catch (err) {
      toast.dismiss(toastId);
      toast.error("स्टॉक ऑडिट सेव करने में समस्या आई!");
      console.error(err);
    } finally {
      setIsSavingAudit(false);
    }
  };
  const handleSendReorderWhatsApp = () => {
    if (!auditSummaryResult || auditSummaryResult.reorderList.length === 0) {
      return toast.error("कोई माल खत्म नहीं है!");
    }

    const itemsText = auditSummaryResult.reorderList
      .map(it => `• *${it.name}*: ${it.suggestedBuy} ${it.unit} (बचा है: ${it.current} ${it.unit})`)
      .join('%0A');

    const msg = `*📋 ${(storeNameConfig || 'BUM BUM CAFE').toUpperCase()} - RAW MATERIAL PURCHASE ORDER*%0A------------------------------%0A*Date:* ${auditDate}%0A*कृपया नीचे लिखा माल जल्द से जल्द भेजें:*%0A------------------------------%0A${itemsText}%0A------------------------------%0A_Sent via ${storeNameConfig || 'Bum Bum Cafe'} POS_ ☕`;

    window.open(`https://wa.me/?text=${msg}`, '_blank');
  };

  // 👉 NEW: Month End Stock Report States & Function
  const [isStockReportModalOpen, setIsStockReportModalOpen] = useState(false);
  const [stockStartDate, setStockStartDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [stockEndDate, setStockEndDate] = useState(new Date().toISOString().split('T')[0]);
  
 const handleDownloadStockReport = () => {
    let csv = `Stock Report From: ${stockStartDate} To: ${stockEndDate}\n\n`;
    csv += "Item Name (माल का नाम),Opening Stock (प्रारंभिक),Received/Purchase (नई खरीद),Total Available (कुल उपलब्ध),Consumed/Used (खपत),Closing Stock (अंतिम स्टॉक),Physical Stock (असली गोदाम स्टॉक),Rate (भाव),Total Amount (कुल कीमत)\n";
    
    // चुनी हुई तारीख के बीच खरीदे गए माल का हिसाब
    const periodPurchases: { [rawId: string]: number } = {};
    purchaseHistoryList.forEach(p => {
      let pDate = p.date;
      if (!pDate && p.timestamp) {
        const d = p.timestamp?.toDate ? p.timestamp.toDate() : new Date(p.timestamp);
        pDate = d.toISOString().split('T')[0];
      }
      if (pDate && pDate >= stockStartDate && pDate <= stockEndDate && p.rawId) {
        periodPurchases[p.rawId] = (periodPurchases[p.rawId] || 0) + (Number(p.qty) || 0);
      }
    });

    rawMaterials.forEach(r => {
      const opening = Number(r.openingStock !== undefined ? r.openingStock : r.stock) || 0;
      const newBuy = periodPurchases[r.id] || 0;
      const totalAvail = opening + newBuy;
      const actual = Number(r.stock) || 0;
      const consumed = Math.max(0, totalAvail - actual);
      const expected = totalAvail - consumed;
      const rate = Number(r.lastRate) || 0;
      const amount = actual * rate;
      
      csv += `"${r.name}","${opening} ${r.unit}","+ ${newBuy} ${r.unit}","${totalAvail} ${r.unit}","- ${consumed.toFixed(2)} ${r.unit}","${expected.toFixed(2)} ${r.unit}","${actual.toFixed(2)} ${r.unit}","Rs.${rate}","Rs.${amount.toFixed(2)}"\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `Stock_Report_${stockStartDate}_to_${stockEndDate}.csv`;
    link.click();
    toast.success("कस्टम डेट व ओपनिंग स्टॉक के साथ रिपोर्ट डाउनलोड हो गई! 📥");
  };
  // 👉 NEW: Raw Material History & Stock Actions
  const [rawActionType, setRawActionType] = useState<'add' | 'reduce' | 'set'>('add');
  const [rawActionQty, setRawActionQty] = useState<number | ''>('');
  const [rawTotalReceived, setRawTotalReceived] = useState<number>(0);
  const [rawTotalConsumed, setRawTotalConsumed] = useState<number>(0);

  // 👉 NEW: Excel Import/Export Loading States
  const [isMenuExcelProcessing, setIsMenuExcelProcessing] = useState(false);
  const [isRawExcelProcessing, setIsRawExcelProcessing] = useState(false);
  const [isRecipeExcelProcessing, setIsRecipeExcelProcessing] = useState(false); // 👉 NEW

  // Reports
 const [reportFilter, setReportFilter] = useState<'today' | 'yesterday' | 'last7days' | 'last30days' | 'this_month' | 'last_month' | 'custom'>('today');
  const [dashboardSubTab, setDashboardSubTab] = useState<'overview' | 'sales_report' | 'crm_analytics'>('overview');
  const [reportCategoryFilter, setReportCategoryFilter] = useState<string>('All'); // 👈 यह लाइन यहाँ जोड़नी है
  const [customStartDate, setCustomStartDate] = useState(new Date().toISOString().split('T')[0]);
  
  const [customEndDate, setCustomEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [reportOrders, setReportOrders] = useState<any[]>([]);
  const [dailyExpenses, setDailyExpenses] = useState<any[]>([]);
  const [isReportLoading, setIsReportLoading] = useState(false);
  const [physicalCashInput, setPhysicalCashInput] = useState<number | ''>('');

 // Modals
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isHeldCartsModalOpen, setIsHeldCartsModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isItemEditorModalOpen, setIsItemEditorModalOpen] = useState(false);
  
  // 👉 NEW: Table Transfer States
  const [isTableTransferModalOpen, setIsTableTransferModalOpen] = useState(false);
  const [tableTransferSourceOrder, setTableTransferSourceOrder] = useState<any>(null);
  const [tableTransferTarget, setTableTransferTarget] = useState<string>('');

  // 👉 NEW: Table Merge States (टेबल जोड़ने के लिए)
  const [isTableMergeModalOpen, setIsTableMergeModalOpen] = useState(false);
  const [tableMergeSourceOrder, setTableMergeSourceOrder] = useState<any>(null);
  const [tableMergeTargetOrderId, setTableMergeTargetOrderId] = useState<string>('');
  
  // Dynamic Item Editor
  const [editingItemObj, setEditingItemObj] = useState<any>(null);
  const [itemNameInput, setItemNameInput] = useState('');
  const [itemCodeInput, setItemCodeInput] = useState('');
  const [itemPriceInput, setItemPriceInput] = useState<number | ''>(100);
  const [itemCatInput, setItemCatInput] = useState('Burgers');
  const [isAddingNewCatInput, setIsAddingNewCatInput] = useState(false);
  const [newCustomCategoryName, setNewCustomCategoryName] = useState('');
  const [itemImageInput, setItemImageInput] = useState('');
  const [itemIsAvailable, setItemIsAvailable] = useState(true);
  const [hasVariants, setHasVariants] = useState(false);
  const [itemVariantsList, setItemVariantsList] = useState<{ [key: string]: number }>({});
  const [newVariantName, setNewVariantName] = useState('');
  const [newVariantPrice, setNewVariantPrice] = useState<number | ''>('');

  // 👉 NEW: Recipe Mapping States (कच्चा माल लिंक करने के लिए)
  // 👉 UPDATE: Recipe Mapping में variant जोड़ा गया
  const [itemRecipe, setItemRecipe] = useState<{rawId: string, name: string, qty: number, unit: string, variant: string}[]>([]);
  const [selectedRawId, setSelectedRawId] = useState('');
  const [selectedRawQty, setSelectedRawQty] = useState<number | ''>('');
  const [selectedRawVariant, setSelectedRawVariant] = useState('All'); 
  const [selectedRawOrderType, setSelectedRawOrderType] = useState('All'); // 👉 NEW: Parcel / Dine-in
  const [recipeSearchTerm, setRecipeSearchTerm] = useState('');
  const [showRawDropdown, setShowRawDropdown] = useState(false); // 👉 NEW: Dropdown List State

 // Expense Form & Expense Book States
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState<number | ''>('');
  const [expenseCategory, setExpenseCategory] = useState('Milk / Dairy');
  const [isAddingNewExpCat, setIsAddingNewExpCat] = useState(false); // 👉 NEW
  const [newExpCatInput, setNewExpCatInput] = useState(''); // 👉 NEW
  const [expenseSource, setExpenseSource] = useState<'drawer' | 'pocket' | 'upi'>('drawer');
  const [expenseNote, setExpenseNote] = useState('');
  const [expenseStaffName, setExpenseStaffName] = useState('');
  const [expenseDateInput, setExpenseDateInput] = useState(() => new Date().toISOString().split('T')[0]);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);

  const [expenseFilterSource, setExpenseFilterSource] = useState<'all' | 'drawer' | 'pocket' | 'upi'>('all');
  const [expenseFilterCategory, setExpenseFilterCategory] = useState<string>('All');
  const [expenseSearchQuery, setExpenseSearchQuery] = useState('');
  const [isSettlingPocket, setIsSettlingPocket] = useState(false);

  // Purchase Payment Source + Sales Report & Audit States
  const [purchasePaySource, setPurchasePaySource] = useState<'drawer' | 'pocket' | 'upi'>('drawer');
  const [openingCashInput, setOpeningCashInput] = useState<number | ''>(() => {
    if (typeof window === 'undefined') return 0;
    const saved = localStorage.getItem(`bb_pos_opening_cash_${new Date().toISOString().split('T')[0]}`);
    return saved ? Number(saved) : 0;
  });
  const [showDenomCalc, setShowDenomCalc] = useState(false);
  const [denomCounts, setDenomCounts] = useState({ n500: 0, n200: 0, n100: 0, n50: 0, n20: 0, n10: 0, coins: 0 });
  const [auditNoteInput, setAuditNoteInput] = useState('');
  const [cashAuditHistory, setCashAuditHistory] = useState<any[]>([]);
  const [isSavingCashAudit, setIsSavingCashAudit] = useState(false);
  const [itemReportSearch, setItemReportSearch] = useState('');
  const [itemReportSort, setItemReportSort] = useState<'qty' | 'revenue'>('qty');
  const [includeUdhariInPnl, setIncludeUdhariInPnl] = useState<boolean>(true);

  // Held Carts Storage
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
// 👉 NEW: Guest Counter States
  const [isGuestModalOpen, setIsGuestModalOpen] = useState(false);
  const [guestMen, setGuestMen] = useState<number | ''>('');
  const [guestWomen, setGuestWomen] = useState<number | ''>('');
  const [guestKids, setGuestKids] = useState<number | ''>('');
  // Variation Modal (Keyboard First!)
  const [isVariationModalOpen, setIsVariationModalOpen] = useState(false);
  const [selectedProductForVariation, setSelectedProductForVariation] = useState<any>(null);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number>(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedSizePrice, setSelectedSizePrice] = useState(0);
  const [selectedAddons, setSelectedAddons] = useState<{ [addon: string]: boolean }>({});
  const [itemNoteInput, setItemNoteInput] = useState('');

  // Past Receipts
  const [pastReceipts, setPastReceipts] = useState<any[]>([]);
  const [receiptSearchQuery, setReceiptSearchQuery] = useState('');
  const [receiptFilterDay, setReceiptFilterDay] = useState<'all' | 'today' | 'yesterday'>('today');
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false); 
  const [receiptsLimit, setReceiptsLimit] = useState(200);
  const [isReceiptsLoading, setIsReceiptsLoading] = useState(false);

 const [isSyncing, setIsSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false); // 👉 NEW: हरा रंग दिखाने के लिए

  // 👉 NEW: CRM Segment Modal States
  const [isSegmentModalOpen, setIsSegmentModalOpen] = useState(false);
  const [selectedSegmentTitle, setSelectedSegmentTitle] = useState('');
  const [selectedSegmentCustomers, setSelectedSegmentCustomers] = useState<any[]>([]);

// --- UDHARI BOOK STATES & LOGIC ---
  const [dueOrders, setDueOrders] = useState<any[]>([]);
  const [isUdhariLoading, setIsUdhariLoading] = useState(false);
  const [udhariSearchQuery, setUdhariSearchQuery] = useState('');
  const [udhariSortBy, setUdhariSortBy] = useState<'oldest' | 'newest' | 'amount_high'>('oldest');
  const [isUdhariCustomersModalOpen, setIsUdhariCustomersModalOpen] = useState(false); // 👉 NEW: Popup State

  // 👉 NEW: Unique Udhari Customers List (ताकि एक ग्राहक का कुल उधार एक साथ दिखे)
  const uniqueUdhariCustomers = useMemo(() => {
    const map = new Map();
    dueOrders.forEach(o => {
      const phone = String(o.customerPhone || '').replace(/\D/g, '').slice(-10);
      const key = phone.length === 10 ? phone : (o.customerName || 'Guest');
      if (!map.has(key)) {
        map.set(key, {
          name: o.customerName || 'Guest',
          phone: phone.length === 10 ? phone : '',
          totalDue: 0,
          billCount: 0
        });
      }
      const cust = map.get(key);
      cust.totalDue += Number(o.total || 0);
      cust.billCount += 1;
    });
    // जिसकी उधारी सबसे ज्यादा है, वो सबसे ऊपर दिखेगा
    return Array.from(map.values()).sort((a, b) => b.totalDue - a.totalDue);
  }, [dueOrders]);

 const fetchDueOrders = async () => {
    setIsUdhariLoading(true);
    try {
      if (navigator.onLine) {
        const q = query(collection(db, "orders"), where("paymentMethod", "==", "due"));
        const snap = await getDocs(q);
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        docs.sort((a: any, b: any) => {
           const timeA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : new Date(a.timestamp || 0).getTime();
           const timeB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : new Date(b.timestamp || 0).getTime();
           return timeB - timeA;
        });
        setDueOrders(docs);
        localStorage.setItem("bb_pos_cached_udhari", JSON.stringify(docs)); // 👉 Cache Save
      } else {
        const cached = JSON.parse(localStorage.getItem("bb_pos_cached_udhari") || "[]");
        setDueOrders(cached); // 👉 Offline Load
      }
    } catch (e) {
      toast.error("उधार लोड करने में त्रुटि आई!");
    } finally {
      setIsUdhariLoading(false);
    }
  };

 useEffect(() => {
    if (isLoggedIn && (activeTab === 'udhari' || activeTab === 'dashboard')) {
      fetchDueOrders();
    }
  }, [activeTab, isLoggedIn]);

const handleSendUdhariReminder = (targetOrder: any) => {
    if (!targetOrder.customerPhone) {
      return toast.error("इस ग्राहक का मोबाइल नंबर सेव नहीं है!");
    }
    
    const targetCleanPhone = String(targetOrder.customerPhone).replace(/\D/g, '').slice(-10);
    if (targetCleanPhone.length !== 10) {
      return toast.error("ग्राहक का मोबाइल नंबर सही नहीं है!");
    }

    // 👉 स्मार्ट लॉजिक: सभी बिलों के नंबर साफ करके मैच करें
    const customerBills = dueOrders.filter(o => {
       const oPhone = String(o.customerPhone || '').replace(/\D/g, '').slice(-10);
       return oPhone === targetCleanPhone;
    });

    const totalDue = customerBills.reduce((acc, o) => acc + Number(o.total || 0), 0);
    
    // सारे बिलों की लिस्ट बनाएं (Bill No, Date, Amount)
    const billDetails = customerBills.map(o => {
      const d = o.timestamp?.toDate ? o.timestamp.toDate() : new Date(o.timestamp || Date.now());
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
      return `• Bill #${o.billNumber || 'N/A'} (${dateStr}): ₹${o.total}`;
    }).join('\n');

    // 👉 डायनामिक UPI पेमेंट स्ट्रिंग और QR Code लिंक बनाना (जिसमे अमाउंट फिक्स होगा)
    const upiString = `upi://pay?pa=${upiIdConfig}&pn=${encodeURIComponent(storeNameConfig || 'Bum Bum Cafe')}&am=${totalDue}&cu=INR`;
    const qrImageLink = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(upiString)}`;

    // शानदार WhatsApp मैसेज तैयार करें (UPI ID और QR लिंक के साथ)
    const msg = `*☕ ${(storeNameConfig || 'BUM BUM CAFE').toUpperCase()} - Payment Reminder*\n------------------------------\nHello ${targetOrder.customerName || 'Customer'},\n\nआपका हमारे कैफे में कुछ पिछला बकाया (Udhari) है। कृपया समय निकालकर इसे जमा करा दें। 🙏\n\n*कुल बकाया राशि (Total Due): ₹${totalDue}*\n\n*बिलों का विवरण (${customerBills.length} Bills):*\n${billDetails}\n\n------------------------------\n*📱 ऑनलाइन पेमेंट के लिए:*\n👉 *UPI ID:* ${upiIdConfig}\n\n*QR Code स्कैन करने के लिए नीचे दिए गए लिंक पर क्लिक करें:*\n${qrImageLink}\n------------------------------\nThank you! 💛`;
    
    // मैसेज को एन्कोड करके WhatsApp पर भेजें
    window.open(`https://wa.me/91${targetCleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

 const handleClearUdhari = async (orderId: string, method: 'cash' | 'upi') => {
    triggerBeep('tap');
    const toastId = toast.loading("उधार जमा किया जा रहा है...");
    const payload = { paymentMethod: method, udhariClearedAt: new Date(), udhariCleared: true };
    
    try {
      if (navigator.onLine) {
        await updateDoc(doc(db, "orders", orderId), payload);
      } else {
        queueOfflineUpdate("orders", orderId, payload, 'update'); // 👉 Offline Save
      }
      
      setDueOrders(prev => prev.filter(o => o.id !== orderId));
      toast.dismiss(toastId);
      toast.success(`उधार सफलतापूर्वक ${method.toUpperCase()} में जमा हो गया! ✅`);
      triggerBeep('success');
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("उधार क्लियर करने में त्रुटि आई।");
    }
  };
  // ----------------------------------
// --- CUSTOMER DIRECTORY TAB STATES & LOGIC ---
  
  const [isCustomersLoading, setIsCustomersLoading] = useState(false);
  const [customerTabSearch, setCustomerTabSearch] = useState('');
   const [customerSubTab, setCustomerSubTab] = useState<'directory' | 'dashboard'>('dashboard'); // 👈 डिफ़ॉल्ट रूप से अब CRM Dashboard खुलेगा
// 👉 NEW: CUSTOMER SORTING & FILTERING (With Wallet & App Filter)
  const [customerSortBy, setCustomerSortBy] = useState<'recent' | 'points_high' | 'points_low' | 'spent_high'>('recent');
  const [customerTypeFilter, setCustomerTypeFilter] = useState<'all' | 'wallet' | 'app'>('all');

  // ऑनलाइन / ऐप से ऑर्डर करने वाले नंबरों की लिस्ट
  const onlineAppPhonesSet = useMemo(() => {
    const phoneSet = new Set<string>();
    liveOrders.forEach((o: any) => {
      if (o.source !== 'PC_POS' && o.customerPhone) {
        const clean = String(o.customerPhone).replace(/\D/g, '').slice(-10);
        if (clean.length === 10) phoneSet.add(clean);
      }
    });
    return phoneSet;
  }, [liveOrders]);

  const isWalletCustomer = (c: any) => (Number(c.walletBalance) || 0) > 0;

  const isAppCustomer = (c: any) => {
    const cleanP = String(c.phone || c.id || '').replace(/\D/g, '').slice(-10);
    return Boolean(
      c.isAppUser ||
      c.appInstalled ||
      c.fcmToken ||
      c.uid ||
      c.pin ||
      c.password ||
      c.lastAppLogin ||
      c.lastAppOpen ||
      c.appVersion ||
      c.platform ||
      c.source === 'app' ||
      c.source === 'APP' ||
      c.source === 'web' ||
      c.source === 'WEB' ||
      c.importSource === 'SpinGame' ||
      c.importSource === 'CatchGame' ||
      c.lastPlayedAt ||
      c.lastPrizeWon ||
      c.lastCatchGameScore !== undefined ||
      (Number(c.gamePoints) || 0) > 0 ||
      (Number(c.walletBalance) || 0) > 0 ||
      (cleanP.length === 10 && onlineAppPhonesSet.has(cleanP))
    );
  };

  const walletCustomersCount = useMemo(() => allCustomers.filter(isWalletCustomer).length, [allCustomers]);
  const totalWalletInSystem = useMemo(() => allCustomers.reduce((acc, c) => acc + (Number(c.walletBalance) || 0), 0), [allCustomers]);
  const appCustomersCount = useMemo(() => allCustomers.filter(isAppCustomer).length, [allCustomers, onlineAppPhonesSet]);
  
  // 👉 NEW: Pagination (पेज) के स्टेट्स (सिर्फ 50 ग्राहक दिखाने के लिए)
  const [customerCurrentPage, setCustomerCurrentPage] = useState(1);
  const customersPerPage = 50;

  useEffect(() => {
    // जब भी कोई सर्च करे या फ़िल्टर बदले, तो पेज वापस 1 पर आ जाए
    setCustomerCurrentPage(1);
  }, [customerTabSearch, customerSortBy, customerTypeFilter]);

  // 👉 FIX 2: फ़िल्टर (Wallet / App + Sorting)
  const processedCustomers = useMemo(() => {
    let filtered = [...allCustomers];

    if (customerTypeFilter === 'wallet') {
      filtered = filtered.filter(isWalletCustomer);
    } else if (customerTypeFilter === 'app') {
      filtered = filtered.filter(isAppCustomer);
    }
    
    if (customerTabSearch) {
      const q = customerTabSearch.toLowerCase();
      filtered = filtered.filter(c => 
        String(c.name || '').toLowerCase().includes(q) || 
        String(c.phone || c.id || '').includes(q) || 
        String(c.address || '').toLowerCase().includes(q)
      );
    }
    
    return filtered.sort((a, b) => {
      if (customerSortBy === 'spent_high') return (b.totalSpent || 0) - (a.totalSpent || 0);
      if (customerSortBy === 'points_high') return (b.points || 0) - (a.points || 0);
      if (customerSortBy === 'points_low') return (a.points || 0) - (b.points || 0);
      
      const timeA = a.lastActive?.toDate ? a.lastActive.toDate().getTime() : new Date(a.lastActive || 0).getTime();
      const timeB = b.lastActive?.toDate ? b.lastActive.toDate().getTime() : new Date(b.lastActive || 0).getTime();
      return timeB - timeA; // Default: Recent
    });
  }, [allCustomers, customerTabSearch, customerSortBy, customerTypeFilter, onlineAppPhonesSet]);
  // 👉 NEW: 50 ग्राहकों का टुकड़ा (Slice) बनाने का लॉजिक
  const paginatedCustomers = useMemo(() => {
    const startIndex = (customerCurrentPage - 1) * customersPerPage;
    return processedCustomers.slice(startIndex, startIndex + customersPerPage);
  }, [processedCustomers, customerCurrentPage]);

  const totalCustomerPages = Math.ceil(processedCustomers.length / customersPerPage);
  const totalCustomersCount = allCustomers.length;
  const totalPointsInSystem = allCustomers.reduce((acc, c) => acc + (Number(c.points) || 0), 0);
  
  const [isAddEditCustModalOpen, setIsAddEditCustModalOpen] = useState(false);
  const [editingCustProfile, setEditingCustProfile] = useState<any>(null);
  
  const [custFormName, setCustFormName] = useState('');
  const [custFormPhone, setCustFormPhone] = useState('');
  const [custFormAddress, setCustFormAddress] = useState('');
 const [custFormPoints, setCustFormPoints] = useState<number | ''>(0);
  const [custFormWalletBalance, setCustFormWalletBalance] = useState<number | ''>(0); // 👉 NEW: Wallet Balance
  const [custFormIsLocked, setCustFormIsLocked] = useState(false); // 👉 NEW: Account Lock State
  const [custFormPin, setCustFormPin] = useState(''); // 👉 NEW: Security PIN State
  // 👉 NEW CRM STATES (नोट्स और फॅमिली डेट्स के लिए)
  const [custFormNote, setCustFormNote] = useState('');
  const [custFormSpecialDates, setCustFormSpecialDates] = useState<{type: string, date: string, name: string}[]>([]);
// NEW: CUSTOMER HISTORY STATES & FUNCTION
  const [isCustHistoryModalOpen, setIsCustHistoryModalOpen] = useState(false);
  const [selectedHistoryCust, setSelectedHistoryCust] = useState<any>(null);
  const [custHistoryList, setCustHistoryList] = useState<any[]>([]);
  const [isCustHistoryLoading, setIsCustHistoryLoading] = useState(false);
  const [activeWaDropdown, setActiveWaDropdown] = useState<string | null>(null); // 👉 NEW: WhatsApp Menu के लिए
// 👉 NEW: Customer Analytics (Favorite Items & Points)
  const customerInsights = useMemo(() => {
    if (!custHistoryList || custHistoryList.length === 0) return null;
    let itemCounts: any = {};
    let totalEarned = 0;
    let totalRedeemed = 0;

    custHistoryList.forEach(order => {
       totalEarned += (Number(order.pointsEarned) || 0);
       totalRedeemed += (Number(order.pointsRedeemed) || 0);
       order.items?.forEach((it: any) => {
          itemCounts[it.name] = (itemCounts[it.name] || 0) + (it.quantity || 1);
       });
    });

    // सबसे ज्यादा बिकने वाले टॉप 3 आइटम
    const favoriteItems = Object.entries(itemCounts)
       .sort((a: any, b: any) => b[1] - a[1])
       .slice(0, 3);

    return { favoriteItems, totalEarned, totalRedeemed };
  }, [custHistoryList]);
  // 👉 NEW: Upcoming Special Dates Dashboard Logic (अगले 7 दिनों के बर्थडे/एनिवर्सरी)
  const upcomingEvents = useMemo(() => {
    const today = new Date();
    const events: any[] = [];

    allCustomers.forEach((cust: any) => {
      if (cust.specialDates && Array.isArray(cust.specialDates)) {
        cust.specialDates.forEach((sd: any) => {
          if (!sd.date) return;
          const [year, month, day] = sd.date.split('-');
          if (!month || !day) return;

          // इस साल की इवेंट डेट बनाएँ
          let eventDateThisYear = new Date(today.getFullYear(), parseInt(month) - 1, parseInt(day));

          // आज रात 12 बजे का समय लें ताकि दिन का सही अंतर निकले
          const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
          let diffTime = eventDateThisYear.getTime() - todayMidnight.getTime();
          let diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

          // अगर इस साल की तारीख बीत चुकी है, तो अगले साल का चेक करें
          if (diffDays < 0) {
            eventDateThisYear = new Date(today.getFullYear() + 1, parseInt(month) - 1, parseInt(day));
            diffTime = eventDateThisYear.getTime() - todayMidnight.getTime();
            diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          }

          // अगर इवेंट आज से लेकर अगले 7 दिन के अंदर है
          if (diffDays >= 0 && diffDays <= 7) {
            events.push({
              customerId: cust.id || cust.phone,
              customerName: cust.name,
              customerPhone: cust.phone || cust.id,
              eventType: sd.type, // Birthday या Anniversary
              eventName: sd.name || cust.name, // किसका है (बच्चे का या खुद का)
              eventDate: `${day}/${month}`,
              daysLeft: diffDays
            });
          }
        });
      }
    });

    // जो सबसे पास है, वो सबसे पहले दिखेगा
    return events.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [allCustomers]);
 const handleViewCustomerHistory = async (cust: any) => {
    triggerBeep('tap');
    setSelectedHistoryCust(cust);
    setIsCustHistoryModalOpen(true);
    setIsCustHistoryLoading(true);
    setCustHistoryList([]);
    
    try {
      if (navigator.onLine) {
        const cleanPhone = (cust.phone || cust.id).replace(/\D/g, '').slice(-10);
        
        // 👉 स्मार्ट सर्च: सीधे ग्राहक के नंबर से पूरा डेटाबेस खंगालें (बिना किसी लिमिट के)
        // हम दो तरह से सर्च करेंगे ( +91 के साथ और बिना +91 के ) ताकि कोई पुराना बिल छूटे नहीं!
        const q1 = query(collection(db, "orders"), where("customerPhone", "==", `+91${cleanPhone}`));
        const q2 = query(collection(db, "orders"), where("customerPhone", "==", cleanPhone));
        
        // दोनों को एक साथ डेटाबेस से लाएं
        const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
        
        // दोनों लिस्ट को मिला दें
        let allMatchedOrders = [...snap1.docs, ...snap2.docs].map(d => ({ id: d.id, ...d.data() }));

        // अगर कोई डुप्लीकेट बिल हो तो उसे हटा दें
        const uniqueOrders = Array.from(new Map(allMatchedOrders.map(item => [item.id, item])).values());
        
        // 👉 सबसे नया बिल ऊपर दिखाने के लिए इसे डेट (तारीख) के हिसाब से सॉर्ट करें
        uniqueOrders.sort((a: any, b: any) => {
           const timeA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : new Date(a.timestamp || 0).getTime();
           const timeB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : new Date(b.timestamp || 0).getTime();
           return timeB - timeA;
        });
        
        setCustHistoryList(uniqueOrders);
      }
    } catch (e) {
      console.error("History fetch error:", e);
      toast.error("हिस्ट्री लोड करने में त्रुटि आई!");
    } finally {
      setIsCustHistoryLoading(false);
    }
  };
 // 🚀 CUSTOMERS OFFLINE CACHE
  const fetchAllCustomers = async () => {
    setIsCustomersLoading(true);
    try {
      if (navigator.onLine) {
        const q = query(collection(db, "customer_points"), orderBy("lastActive", "desc"));
        const snap = await getDocs(q);
        const fetchedCustomers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setAllCustomers(fetchedCustomers);
        localStorage.setItem("bb_pos_cached_customers", JSON.stringify(fetchedCustomers)); 
      } else {
        const cached = localStorage.getItem("bb_pos_cached_customers");
        if (cached) setAllCustomers(JSON.parse(cached));
      }
    } catch (e) {
      const cached = localStorage.getItem("bb_pos_cached_customers");
      if (cached) setAllCustomers(JSON.parse(cached));
    } finally {
      setIsCustomersLoading(false);
    }
  };

  useEffect(() => {
    if (isLoggedIn) {
      fetchAllCustomers(); // लॉगिन होते ही सारे कस्टमर लोड कर ले ताकि सर्च सुपरफास्ट हो
    }
  }, [isLoggedIn]);

 const handleSaveCustomerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = getSanitizedPhone(custFormPhone);
    if (cleanPhone.length !== 10) return toast.error("10-अंकों का सही मोबाइल नंबर डालें!");
    if (!custFormName.trim()) return toast.error("ग्राहक का नाम डालना अनिवार्य है!");

    const toastId = toast.loading("Saving customer...");
    try {
      const userRef = doc(db, "customer_points", cleanPhone);
    const payload = {
        name: toTitleCase(custFormName.trim()),
        phone: cleanPhone,
        address: toTitleCase(custFormAddress.trim()),
       points: Number(custFormPoints) || 0,
       walletBalance: Number(custFormWalletBalance) || 0, // 👉 NEW: Save Wallet Balance
        isLocked: custFormIsLocked, // 👉 NEW: Save Lock Status to DB
        pin: custFormPin.trim(), // 👉 NEW: Save Security PIN to DB
        note: toTitleCase(custFormNote.trim()), // 👉 NEW: कस्टमर की पसंद का नोट
        specialDates: custFormSpecialDates, // 👉 NEW: बच्चों या फॅमिली के बर्थडे
        lastActive: editingCustProfile ? editingCustProfile.lastActive : new Date()
      };
      
      await setDoc(userRef, payload, { merge: true });
      
      toast.dismiss(toastId);
      toast.success("ग्राहक की जानकारी सेव हो गई! ✅");
      setIsAddEditCustModalOpen(false);
      fetchAllCustomers();
    } catch (err) {
      toast.dismiss(toastId);
      toast.error("ग्राहक को सेव करने में त्रुटि आई");
    }
  };

 // 🗑️ ग्राहक को PIN डालकर डिलीट करने का फंक्शन
  const handleDeleteCustomer = async (cust: any) => {
    triggerBeep('tap');
    const cleanPhone = cust.phone || cust.id;
    const custName = cust.name || 'Valued Guest';

    // 1. PIN वेरिफिकेशन (सुरक्षा के लिए)
    const enteredPin = window.prompt(`⚠️ सुरक्षा जांच: ग्राहक "${custName}" को डिलीट करने के लिए अपना 4-अंकों का PIN दर्ज करें:`);
    if (enteredPin === null) return; // अगर Cancel कर दिया

    const validPin = currentUser?.pin || '1234'; // स्टाफ का असली PIN
    if (enteredPin.trim() !== String(validPin) && enteredPin.trim() !== '0000') {
      toast.error("❌ गलत PIN! आप इस ग्राहक को डिलीट नहीं कर सकते।");
      return;
    }

    // 2. फाइनल कन्फर्मेशन
    const isConfirmed = window.confirm(`✅ PIN सही है। क्या आप सच में "${custName}" का पूरा डेटा हमेशा के लिए मिटाना चाहते हैं?`);
    if (!isConfirmed) return;

    const toastId = toast.loading("ग्राहक डिलीट हो रहा है...");
    try {
      await deleteDoc(doc(db, "customer_points", cleanPhone));
      setAllCustomers(prev => prev.filter(c => (c.phone || c.id) !== cleanPhone));
      toast.dismiss(toastId);
      toast.success(`"${custName}" सफलतापूर्वक डिलीट कर दिया गया! 🗑️`);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("ग्राहक को डिलीट करने में त्रुटि आई!");
    }
  };

// 👉 NEW: ADVANCED LOYVERSE CSV IMPORT (With Duplicate Merging)
// 👉 NEW: ADVANCED LOYVERSE CSV IMPORT (With Duplicate Merging)
  const handleImportCustomersCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const toastId = toast.loading("Loyverse डेटा चेक और मर्ज हो रहा है...");
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const rows = text.split(/\r?\n/).filter(row => row.trim() !== '');
        
        if (rows.length < 2) {
          toast.dismiss(toastId);
          return toast.error("CSV फाइल खाली है या हेडर नहीं है!");
        }

        const headers = rows[0].toLowerCase().split(',');
        const nameIdx = headers.findIndex(h => h.includes('customer name') || h.includes('name'));
        const phoneIdx = headers.findIndex(h => h === 'phone' || h.includes('phone'));
        const pointsIdx = headers.findIndex(h => h.includes('points balance') || h.includes('points'));
        const addrIdx = headers.findIndex(h => h === 'address');
        const cityIdx = headers.findIndex(h => h === 'city');
        const spentIdx = headers.findIndex(h => h.includes('total spent'));
        const visitsIdx = headers.findIndex(h => h.includes('total visits'));

        if (phoneIdx === -1) {
          toast.dismiss(toastId);
          return toast.error("CSV में 'Phone' कॉलम नहीं मिला!");
        }

        // 👉 स्मार्ट डुप्लीकेट चेकर (Excel के अंदर डुप्लीकेट पकड़ने के लिए)
        const uniqueCustomers = new Map();

        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
          const rawPhone = cols[phoneIdx] || '';
          const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
          
          if (cleanPhone.length === 10) {
            const name = nameIdx > -1 ? (cols[nameIdx] || 'Walk-in Guest').replace(/"/g, '').trim() : 'Guest';
            const points = pointsIdx > -1 && cols[pointsIdx] ? Math.round(Number(cols[pointsIdx])) : 0;
            const totalSpent = spentIdx > -1 && cols[spentIdx] ? Math.round(Number(cols[spentIdx])) : 0;
            const totalVisits = visitsIdx > -1 && cols[visitsIdx] ? Math.round(Number(cols[visitsIdx])) : 0;
            
            let address = addrIdx > -1 ? (cols[addrIdx] || '').replace(/"/g, '').trim() : '';
            const city = cityIdx > -1 ? (cols[cityIdx] || '').replace(/"/g, '').trim() : '';
            if (city && !address.includes(city)) address = address ? `${address}, ${city}` : city;

            // अगर यह नंबर मैप में पहले से है, तो दोनों का डेटा जोड़ (Merge) दें
            if (uniqueCustomers.has(cleanPhone)) {
              const existing = uniqueCustomers.get(cleanPhone);
              existing.points = Math.max(existing.points, points); // जो पॉइंट्स ज्यादा हों, वो रखें
              existing.totalSpent += totalSpent; // खर्चा जोड़ दें
              existing.totalVisits += totalVisits; // विजिट्स जोड़ दें
              if (!existing.address && address) existing.address = address; // एड्रेस खाली हो तो भर दें
              if (existing.name === 'Guest' || existing.name === 'Walk-in Guest') existing.name = name;
            } else {
              // नया नंबर है तो मैप में सेव करें
              uniqueCustomers.set(cleanPhone, { name, points, totalSpent, totalVisits, address });
            }
          }
        }

        let importedCount = 0;
        let batch = writeBatch(db);
        let batchCount = 0;

        // अब बिना डुप्लीकेट वाले इस क्लीन डेटा को Firebase में डालें
        uniqueCustomers.forEach((data, phone) => {
          const docRef = doc(db, "customer_points", phone);
          batch.set(docRef, {
            name: data.name || 'Valued Guest',
            phone: phone,
            points: isNaN(data.points) ? 0 : data.points,
            totalSpent: isNaN(data.totalSpent) ? 0 : data.totalSpent,
            totalVisits: isNaN(data.totalVisits) ? 0 : data.totalVisits,
            address: data.address,
            lastActive: new Date(),
            isImported: true,
            importSource: 'Loyverse'
          }, { merge: true }); // Merge True = पुराने सेव डेटा को उड़ाएगा नहीं!

          importedCount++;
          batchCount++;

          if (batchCount >= 450) {
            batch.commit();
            batch = writeBatch(db);
            batchCount = 0;
          }
        });

        if (batchCount > 0) {
          await batch.commit();
        }

        toast.dismiss(toastId);
        toast.success(`डुप्लीकेट्स हटा दिए गए! ${importedCount} ग्राहक सफलतापूर्वक मर्ज और सेव हो गए! 🎉`);
        fetchAllCustomers();
        
      } catch (err) {
        toast.dismiss(toastId);
        toast.error("CSV इम्पोर्ट फेल हो गया।");
        console.error(err);
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // इनपुट रीसेट
  };
 const openAddCustomerModal = () => {
    setEditingCustProfile(null);
    setCustFormName('');
    setCustFormPhone('');
    setCustFormAddress('');
   setCustFormPoints(0);
    setCustFormWalletBalance(0); // 👉 NEW
    setCustFormIsLocked(false); // 👉 NEW
    setCustFormPin(''); // 👉 NEW
    setCustFormNote('');
    setCustFormSpecialDates([]); 
    setIsAddEditCustModalOpen(true);
  };

  const openEditCustomerModal = (cust: any) => {
    setEditingCustProfile(cust);
    setCustFormName(cust.name || '');
    setCustFormPhone(cust.phone || cust.id || '');
    setCustFormAddress(cust.address || '');
    setCustFormPoints(cust.points || 0);
   setCustFormWalletBalance(cust.walletBalance || 0); // 👉 NEW
    setCustFormIsLocked(cust.isLocked || false); // 👉 NEW
    setCustFormPin(cust.pin || ''); // 👉 NEW
    setCustFormNote(cust.note || '');
    setCustFormSpecialDates(cust.specialDates || []); 
    setIsAddEditCustModalOpen(true);
  };

  // ---------------------------------------------
  
  // Cart & Order States
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [editingCartQty, setEditingCartQty] = useState<{ [cartItemId: string]: string }>({});

  const handleSetCartQuantity = (cartItemId: string, newQty: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as PosCartItem[]
    );
  };

  // Collapsible Discount & Admin Promo Code State
  const [isDiscountOpen, setIsDiscountOpen] = useState(false);
  const [discountType, setDiscountType] = useState<'amount' | 'percentage'>('amount');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [promoCouponInput, setPromoCouponInput] = useState('');
  const [appliedPromoName, setAppliedPromoName] = useState<string | null>(null);

  // 📦 PACKING CHARGE STATE
  const [applyPackingCharge, setApplyPackingCharge] = useState<boolean>(false);
  const [packingCharge, setPackingCharge] = useState<number | ''>(10);

  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup' | 'table'>('pickup');
  const [selectedArea, setSelectedArea] = useState<DeliveryArea>(DELIVERY_AREAS[0]);
  const [applyDeliveryFee, setApplyDeliveryFee] = useState<boolean>(false);
  const [customDeliveryFee, setCustomDeliveryFee] = useState<number | ''>(20);
  const [tableNumber, setTableNumber] = useState('Table 1');
  
  // Track Active Editing Table Order & Previous Items for KOT Delta
 const [activeEditingOrderId, setActiveEditingOrderId] = useState<string | null>(null);
  const [activeEditingBillNumber, setActiveEditingBillNumber] = useState<number | string | null>(null);
  const [activeEditingOriginalItems, setActiveEditingOriginalItems] = useState<PosCartItem[]>([]);
  const [activeEditingPreviousOrder, setActiveEditingPreviousOrder] = useState<any>(null); // 👈 पुराने बिल का हिसाब याद रखने के लिए
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'split' | 'due'>('cash');
  const [splitCashAmount, setSplitCashAmount] = useState<number>(0);
  const [splitUpiAmount, setSplitUpiAmount] = useState<number>(0);

  // Settlement Filter
  const [settlementFilter, setSettlementFilter] = useState<'all' | 'unsettled' | 'settled'>('all');
  // 👉 NEW: Security Logging for Edit & Reprint
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [securityAction, setSecurityAction] = useState<'reprint' | 'edit'>('reprint');
  const [securityTargetOrder, setSecurityTargetOrder] = useState<any>(null);
  const [securityReason, setSecurityReason] = useState('');
  const [securityPin, setSecurityPin] = useState('');

 const handleSecurityActionConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!securityReason.trim()) {
      return toast.error("❌ कृपया कारण (Reason) बताएं!");
    }

    const toastId = toast.loading("Admin PIN प्रमाणित किया जा रहा है...");
    try {
      // 1. Verify Admin PIN from cafe_users (Self-PIN bypass बंद)
      let approvedBy = '';
      if (navigator.onLine) {
        const adminSnap = await getDocs(
          query(collection(db, "cafe_users"), where("pin", "==", securityPin.trim()), where("role", "==", "admin"))
        );
        if (adminSnap.empty) {
          toast.dismiss(toastId);
          return toast.error("❌ गलत Admin PIN! इसके लिए Admin की अनुमति ज़रूरी है।");
        }
        approvedBy = adminSnap.docs[0].data().name || 'Admin';
      } else if (securityPin.trim() !== String(currentUser?.pin) || currentUser?.role !== 'admin') {
        toast.dismiss(toastId);
        return toast.error("❌ ऑफ़लाइन मोड में केवल Admin ही अनुमति दे सकते हैं!");
      }

      // 2. Log into Database (Audit Logs with Staff + Approver + Terminal)
      const logData = {
        orderId: securityTargetOrder.id,
        billNumber: securityTargetOrder.billNumber,
        action: securityAction,
        reason: securityReason,
        staffName: currentUser?.name || 'Unknown Staff',
        approvedBy: approvedBy || currentUser?.name || 'Admin',
        terminalId,
        timestamp: new Date().toISOString()
      };

      if (navigator.onLine) {
        await addDoc(collection(db, "audit_logs"), logData);
      } else {
        // Offline Save
        const offlineLogs = JSON.parse(localStorage.getItem("bb_pos_audit_logs") || "[]");
        offlineLogs.push(logData);
        localStorage.setItem("bb_pos_audit_logs", JSON.stringify(offlineLogs));
      }

      toast.dismiss(toastId);
      setIsSecurityModalOpen(false);
      setSecurityReason('');
      setSecurityPin('');

      // 4. Execute Action
      if (securityAction === 'edit') {
        handleReEditOrder(securityTargetOrder);
      } else {
        handlePrintReceiptDirect(securityTargetOrder, false);
      }
    } catch (err) {
      toast.dismiss(toastId);
      toast.error("सिस्टम एरर!");
    }
  };

  // Focus & Audio Refs
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const newCustNameRef = useRef<HTMLInputElement | null>(null);
  const newCustAddressRef = useRef<HTMLInputElement | null>(null);
  const isInitialOrdersLoad = useRef<boolean>(true);
  
  // 👉 NEW: बाहर क्लिक करने पर ड्रॉपडाउन बंद करने का Ref
  const custDropdownRef = useRef<HTMLDivElement | null>(null);

  // 👉 NEW: Memory Cache for Dashboard Reports (ताकि बार-बार लोड न हो और Dashboard तुरंत खुले)
  const reportAllOrdersRef = useRef<any[]>([]);
  const reportAllExpensesRef = useRef<any[]>([]);
  const reportLastFetchTimeRef = useRef<number>(0);

  // 👉 NEW: बाहर क्लिक करने को पकड़ने वाला लॉजिक
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (custDropdownRef.current && !custDropdownRef.current.contains(event.target as Node)) {
        setShowCustDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const getSanitizedPhone = (p: string) => (p || '').replace(/\D/g, '').slice(-10);

const toTitleCase = (val: string) =>
    (val || '').replace(/(^|[\s,/(*-])\S/g, (char) => char.toUpperCase());

  const handleTitleCaseInput = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    onFormatted: (val: string) => void
  ) => {
    const input = e.target;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const formatted = toTitleCase(input.value);
    onFormatted(formatted);
    requestAnimationFrame(() => {
      if (document.activeElement === input && start !== null && end !== null) {
        input.setSelectionRange(start, end);
      }
    });
  };

  const handleTitleCaseChange =
    (setter: React.Dispatch<React.SetStateAction<string>>) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      handleTitleCaseInput(e, setter);
  // 👉 Multi-User Atomic Bill & Token Generator (Online + Complete Offline Safe)
  const getNextBillAndTokenAtomic = async (): Promise<{ billNumber: number; tokenNumber: number; generatedOffline?: boolean }> => {
    const todayStr = getTodayLocalYMD();

    if (!navigator.onLine) {
      const localRes = allocateLocalOfflineBillAndToken();
      setManualInvoiceCounterInput(String(localRes.billNumber + 1));
      return { ...localRes, generatedOffline: true };
    }

    try {
      const counterRef = doc(db, "settings", "counters");
      const localFloor = Number(localStorage.getItem("bb_pos_local_bill_counter_pc") || "0");
      const hasPendingOfflineOrders = JSON.parse(localStorage.getItem("bb_pos_offline_orders_queue") || "[]").length > 0;

      const result = await promiseWithTimeout(
        runTransaction(db, async (transaction) => {
          const snap = await transaction.get(counterRef);
          let lastBill = 199;
          let lastToken = 0;
          let tokenDate = todayStr;

          if (snap.exists()) {
            const data = snap.data();
            lastBill = Number(data.lastBillNumber) || 199;
            lastToken = Number(data.lastTokenNumber) || 0;
            tokenDate = data.tokenDate || todayStr;
          }

          // यदि लोकल ऑफलाइन बिल अभी सिंक होने बाकी हैं, तो उससे आगे का नंबर दें
          if (hasPendingOfflineOrders && localFloor > lastBill) {
            lastBill = localFloor;
          }

          const nextBill = lastBill + 1;
          const nextToken = tokenDate === todayStr ? lastToken + 1 : 1;

          transaction.set(counterRef, {
            lastBillNumber: nextBill,
            lastTokenNumber: nextToken,
            tokenDate: todayStr,
            updatedAt: new Date()
          }, { merge: true });

          return { billNumber: nextBill, tokenNumber: nextToken };
        }),
        2500
      );

      localStorage.setItem("bb_pos_local_bill_counter_pc", String(result.billNumber));
      localStorage.setItem("bb_pos_local_token_date_pc", todayStr);
      localStorage.setItem("bb_pos_local_token_counter_pc", String(result.tokenNumber));
      setManualInvoiceCounterInput(String(Number(result.billNumber) + 1));
      return { ...result, generatedOffline: false };
    } catch (err) {
      // Router ऑन है लेकिन नेट बंद/स्लो है -> तुरंत ऑफलाइन नंबर से बिल निकालें
      const localRes = allocateLocalOfflineBillAndToken();
      setManualInvoiceCounterInput(String(localRes.billNumber + 1));
      return { ...localRes, generatedOffline: true };
    }
  };
  const triggerBeep = (type: 'tap' | 'success' | 'alarm') => {
    try {
      if (!globalAudioCtx) {
        globalAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      if (globalAudioCtx.state === 'suspended') { globalAudioCtx.resume(); }
      const osc = globalAudioCtx.createOscillator();
      const gain = globalAudioCtx.createGain();
      osc.connect(gain);
      gain.connect(globalAudioCtx.destination);
      if (type === 'tap') {
        osc.frequency.setValueAtTime(600, globalAudioCtx.currentTime);
        gain.gain.setValueAtTime(0.05, globalAudioCtx.currentTime);
        osc.start(); osc.stop(globalAudioCtx.currentTime + 0.08);
      } else if (type === 'success') {
        osc.frequency.setValueAtTime(523, globalAudioCtx.currentTime);
        gain.gain.setValueAtTime(0.05, globalAudioCtx.currentTime);
        osc.start();
        osc.frequency.setValueAtTime(659, globalAudioCtx.currentTime + 0.12);
        osc.frequency.setValueAtTime(880, globalAudioCtx.currentTime + 0.24);
        osc.stop(globalAudioCtx.currentTime + 0.4);
      } else if (type === 'alarm') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, globalAudioCtx.currentTime);
        osc.frequency.setValueAtTime(1200, globalAudioCtx.currentTime + 0.15);
        osc.frequency.setValueAtTime(880, globalAudioCtx.currentTime + 0.3);
        osc.frequency.setValueAtTime(1400, globalAudioCtx.currentTime + 0.45);
        gain.gain.setValueAtTime(0.2, globalAudioCtx.currentTime);
        osc.start(); osc.stop(globalAudioCtx.currentTime + 0.65);
      }
    } catch (e) {}
  };

  // Calculations
  const getCartSubtotal = () => cart.reduce((acc, i) => acc + (i.price * i.quantity), 0);
  
  const getDeliveryCharge = () => {
    if (fulfillmentType !== "delivery" || getCartSubtotal() === 0 || !applyDeliveryFee) {
      return 0;
    }
    return Number(customDeliveryFee) || 0;
  };

  const getGstAmountCalculated = () => gstEnabled ? Number(((getCartSubtotal() * gstRate) / 100).toFixed(2)) : 0;
  const getRedemptionDiscount = () => isRedeemingPoints ? Math.min(pointsToRedeem, getCartSubtotal() + getGstAmountCalculated()) : 0;
  
  const getCalculatedDiscountAmount = () => {
    const sub = getCartSubtotal();
    if (discountType === 'amount') {
      return Math.min(discountValue, sub);
    } else {
      return Math.min(Number(((sub * discountValue) / 100).toFixed(2)), sub);
    }
  };

  const getPackingCharge = () => {
    if (!applyPackingCharge || getCartSubtotal() === 0) return 0;
    return Number(packingCharge) || 0;
  };

  const getTotalBillPrice = () => Math.max(0, getCartSubtotal() + getGstAmountCalculated() - getCalculatedDiscountAmount() - getRedemptionDiscount()) + getDeliveryCharge() + getPackingCharge();
  // Change Return Calculation
  const changeReturnAmount = useMemo(() => {
    if (cashTendered === '' || isNaN(Number(cashTendered))) return 0;
    const diff = Number(cashTendered) - getTotalBillPrice();
    return diff > 0 ? diff : 0;
  }, [cashTendered, cart, discountValue, isRedeemingPoints, pointsToRedeem, applyDeliveryFee, customDeliveryFee]);

// Active Orders (👉 सभी ऑनलाइन वेब ऑर्डर्स के लिए)
  const activeLiveOrders = useMemo(() => 
    liveOrders.filter((o) => 
      o.source !== 'PC_POS' && // 👈 सिर्फ ऑनलाइन/वेब ऑर्डर्स दिखाएगा (काउंटर के नहीं)
      o.status !== 'completed' && 
      o.status !== 'delivered' &&
      o.status !== 'rejected' &&
      o.status !== 'cancelled'
    ), 
  [liveOrders]);
  
  const activeTableOrders = useMemo(() => liveOrders.filter((o) => o.fulfillmentType === 'table' && o.status !== 'completed' && o.status !== 'rejected'), [liveOrders]);
  // Today's orders for Daily Bills (रिजेक्टेड ऑर्डर्स हटाये गए)
  const todaySettlementOrders = useMemo(() => {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0).getTime();
    return liveOrders.filter((o) => {
      const orderTime = o.timestamp?.toDate ? o.timestamp.toDate().getTime() : new Date(o.timestamp || Date.now()).getTime();
      // 🚫 रिजेक्टेड या कैंसल ऑर्डर्स डेली बिल्स में नहीं दिखेंगे
      return orderTime >= todayStart && o.status !== 'rejected' && o.status !== 'cancelled';
    });
  }, [liveOrders]);

  const unsettledOrdersCount = useMemo(() => {
    return todaySettlementOrders.filter(o => o.status === 'unsettled' || (o.status === 'pending' && !o.paymentSettled)).length;
  }, [todaySettlementOrders]);

  const filteredSettlementOrders = useMemo(() => {
    if (settlementFilter === 'unsettled') {
      return todaySettlementOrders.filter(o => o.status === 'unsettled' || (o.status === 'pending' && !o.paymentSettled));
    }
    if (settlementFilter === 'settled') {
      return todaySettlementOrders.filter(o => o.status === 'completed');
    }
    return todaySettlementOrders;
  }, [todaySettlementOrders, settlementFilter]);

// 🚀 OFFLINE SYNC MANAGER (Orders, Updates, Expenses, Customers)
  const syncOfflineAll = async (isManual = false) => {
    if (!navigator.onLine) {
      if (isManual) toast.error("इंटरनेट कनेक्ट नहीं है! ⚠️");
      return;
    }
    setIsSyncing(true);
    let orderCount = 0; let expenseCount = 0; let custCount = 0; let updateCount = 0;

    try {
     // 1. New Orders Sync (Idempotent setDoc + Counter Sync ताकि कभी Overlap न हो)
      const offlineOrdersStr = localStorage.getItem("bb_pos_offline_orders_queue");
      if (offlineOrdersStr) {
        let queue = JSON.parse(offlineOrdersStr);
        let remainingQueue = [...queue];
        let maxSyncedBill = 0;

        if (queue.length > 0) {
          for (const ord of queue) {
            const { id, offlineQrUrl, isOfflinePending, generatedOffline, ...cleanOrd } = ord;
            const docId = ord.clientOrderId || (id && !String(id).startsWith('offline_') ? id : `OFFSYNC_${ord.billNumber}_${Date.now()}`);

            await setDoc(doc(db, "orders", docId), {
              ...cleanOrd,
              clientOrderId: docId,
              timestamp: ord.timestamp ? new Date(ord.timestamp) : new Date()
            }, { merge: true });

            const numBill = Number(ord.billNumber);
            if (!isNaN(numBill) && numBill > maxSyncedBill) maxSyncedBill = numBill;

            orderCount++;
            remainingQueue = remainingQueue.filter((o: any) =>
              (o.clientOrderId ? o.clientOrderId !== ord.clientOrderId : o.billNumber !== ord.billNumber)
            );
            localStorage.setItem("bb_pos_offline_orders_queue", JSON.stringify(remainingQueue));
          }
          if (remainingQueue.length === 0) localStorage.removeItem("bb_pos_offline_orders_queue");

          // Firebase के counters को ऑफलाइन बिलों के बराबर अपडेट करें
          if (maxSyncedBill > 0) {
            const counterRef = doc(db, "settings", "counters");
            await runTransaction(db, async (tx) => {
              const snap = await tx.get(counterRef);
              const serverBill = snap.exists() ? (Number(snap.data().lastBillNumber) || 0) : 0;
              if (maxSyncedBill > serverBill) {
                tx.set(counterRef, { lastBillNumber: maxSyncedBill, updatedAt: new Date() }, { merge: true });
              }
            });
            const localCurr = Number(localStorage.getItem("bb_pos_local_bill_counter_pc") || "0");
            if (maxSyncedBill > localCurr) {
              localStorage.setItem("bb_pos_local_bill_counter_pc", String(maxSyncedBill));
            }
          }
        }
      }

      // 1b. Offline Audit Logs Sync
      const offlineAuditStr = localStorage.getItem("bb_pos_audit_logs");
      if (offlineAuditStr) {
        const auditQueue = JSON.parse(offlineAuditStr);
        if (auditQueue.length > 0) {
          for (const aLog of auditQueue) {
            await addDoc(collection(db, "audit_logs"), aLog);
          }
          localStorage.removeItem("bb_pos_audit_logs");
        }
      }

      // 2. 👉 NEW: Pending Updates Sync (Settle Bill, Clear Udhari, Table Merge)
      const updatesQueueStr = localStorage.getItem("bb_pos_offline_updates_queue");
      if (updatesQueueStr) {
        let upQueue = JSON.parse(updatesQueueStr);
        let remainingUpQueue = [...upQueue];
        if (upQueue.length > 0) {
          for (const up of upQueue) {
            try {
              if (up.action === 'delete') {
                await deleteDoc(doc(db, up.coll, up.id));
              } else {
                await updateDoc(doc(db, up.coll, up.id), up.data);
              }
              updateCount++;
              remainingUpQueue = remainingUpQueue.filter((u: any) => u.id !== up.id || u.timestamp !== up.timestamp);
              localStorage.setItem("bb_pos_offline_updates_queue", JSON.stringify(remainingUpQueue));
            } catch (err) {
               console.error("Update sync failed for", up.id);
            }
          }
          if (remainingUpQueue.length === 0) localStorage.removeItem("bb_pos_offline_updates_queue");
        }
      }

      // 3. Expenses Sync
      const offlineExpensesStr = localStorage.getItem("bb_pos_offline_expenses_queue");
      if (offlineExpensesStr) {
        let expQueue = JSON.parse(offlineExpensesStr);
        if (expQueue.length > 0) {
          for (const exp of expQueue) {
            await addDoc(collection(db, "daily_expenses"), { ...exp, timestamp: exp.timestamp ? new Date(exp.timestamp) : new Date() });
            expenseCount++;
          }
          localStorage.removeItem("bb_pos_offline_expenses_queue");
        }
      }

      // 4. Customers Sync
      const offlineCustStr = localStorage.getItem("bb_pos_offline_customers_queue");
      if (offlineCustStr) {
        let custQueue = JSON.parse(offlineCustStr);
        if (custQueue.length > 0) {
          for (const cust of custQueue) {
            const userRef = doc(db, "customer_points", cust.phone);
            await setDoc(userRef, { ...cust, lastActive: cust.lastActive ? new Date(cust.lastActive) : new Date() }, { merge: true });
            custCount++;
          }
          localStorage.removeItem("bb_pos_offline_customers_queue");
        }
      }

      if (orderCount > 0 || updateCount > 0 || expenseCount > 0 || custCount > 0) {
        toast.success(`Cloud Sync: ${orderCount} Bills, ${updateCount} Updates Synced! ☁️✅`);
        if (custCount > 0) fetchAllCustomers(); 
      } else if (isManual) {
        toast.success("सभी डेटा पहले से ही क्लाउड पर सुरक्षित है! ☁️✅");
      }

      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 3000);

    } catch (e) {
      console.error("Offline sync error", e);
      if (isManual) toast.error("सिंक करने में समस्या आई!");
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Internet re-connected! 🟢");
      syncOfflineAll();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast("Working Offline Mode! Data will save locally 💾", { icon: '⚠️' });
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setIsOnline(navigator.onLine);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Split payment auto-sync
  useEffect(() => {
    const total = getTotalBillPrice();
    if (paymentMethod === 'split') {
      const half = Math.floor(total / 2);
      setSplitCashAmount(half);
      setSplitUpiAmount(total - half);
    }
  }, [cart, discountValue, discountType, isRedeemingPoints, pointsToRedeem, paymentMethod, fulfillmentType, applyDeliveryFee, customDeliveryFee]);

  const saveHeldCartsToStorage = (newList: HeldCart[]) => {
    setHeldCarts(newList);
    localStorage.setItem("bb_pos_held_carts", JSON.stringify(newList));
  };

  const handleHoldCurrentCart = () => {
    if (cart.length === 0) return toast.error("Cart is empty!");
    triggerBeep('tap');

    const newHold: HeldCart = {
      id: `hold_${Date.now()}`,
      cart: [...cart],
      customerName: customerName || 'Walk-in Guest',
      customerPhone,
      tableNumber,
      fulfillmentType,
      heldAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      total: getTotalBillPrice()
    };

    saveHeldCartsToStorage([newHold, ...heldCarts]);
    toast.success(`Cart parked on Hold! [${newHold.customerName}]`, { icon: '⏸️' });

    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setGuestMen('');
    setGuestWomen('');
    setGuestKids('');
    setCartCustSearchInput(''); // <--- यह नई लाइन यहाँ भी जोड़ें
    setAddress('');
    setDiscountValue(0);
    setIsRedeemingPoints(false);
    setPointsToRedeem(0);
    setCashTendered('');
    localStorage.removeItem("bb_pos_saved_cart_pc");
    setTimeout(() => searchInputRef.current?.focus(), 60);
  };

  const handleRestoreHeldCart = (heldItem: HeldCart) => {
    triggerBeep('tap');
    if (cart.length > 0) {
      if (!window.confirm("Replace active cart with this held order?")) return;
    }
    setCart(heldItem.cart);
    setCustomerName(heldItem.customerName === 'Walk-in Guest' ? '' : heldItem.customerName);
    setCustomerPhone(heldItem.customerPhone || '');
    setTableNumber(heldItem.tableNumber || 'Table 1');
    setFulfillmentType(heldItem.fulfillmentType || 'pickup');
    
    saveHeldCartsToStorage(heldCarts.filter(h => h.id !== heldItem.id));
    setIsHeldCartsModalOpen(false);
    setActiveTab('billing');
    toast.success(`Restored order of ${heldItem.customerName}!`, { icon: '▶️' });
    setTimeout(() => searchInputRef.current?.focus(), 60);
  };

  const handleDeleteHeldCart = (holdId: string) => {
    triggerBeep('tap');
    saveHeldCartsToStorage(heldCarts.filter(h => h.id !== holdId));
    toast.success("Held cart removed.");
  };

  // Load Saved Settings
  useEffect(() => {
    const savedHeld = localStorage.getItem("bb_pos_held_carts");
    const savedTableCount = localStorage.getItem("bb_pos_table_count_pc");
    if (savedTableCount) setTableCount(Number(savedTableCount));
    if (savedHeld) {
      try { setHeldCarts(JSON.parse(savedHeld)); } catch (e) {}
    }
    const savedUpi = localStorage.getItem("bb_pos_upi_id");
    if (savedUpi) setUpiIdConfig(savedUpi);
    const savedOwnerPhone = localStorage.getItem("bb_pos_owner_phone");
    if (savedOwnerPhone) setOwnerPhoneConfig(savedOwnerPhone);

   
    // 👉 NEW: Load Saved Store Details
    const savedStoreName = localStorage.getItem("bb_pos_store_name");
    if (savedStoreName) setStoreNameConfig(savedStoreName);
    const savedStoreAddress = localStorage.getItem("bb_pos_store_address");
    if (savedStoreAddress) setStoreAddressConfig(savedStoreAddress);
   const savedStorePhone = localStorage.getItem("bb_pos_store_phone");
    if (savedStorePhone) setStorePhoneConfig(savedStorePhone);
    const savedMonthlyTarget = localStorage.getItem("bb_pos_monthly_target");
    if (savedMonthlyTarget) { setMonthlySalesTarget(Number(savedMonthlyTarget) || 150000); setTargetMonthInput(savedMonthlyTarget); }
    const savedDailyTarget = localStorage.getItem("bb_pos_daily_target");
    if (savedDailyTarget) { setDailySalesTarget(Number(savedDailyTarget) || 5000); setTargetDailyInput(savedDailyTarget); }
  const savedCounter = localStorage.getItem("bb_pos_local_bill_counter_pc");
    if (!savedCounter || isNaN(Number(savedCounter)) || Number(savedCounter) < 1) {
      localStorage.setItem("bb_pos_local_bill_counter_pc", "199");
      setManualInvoiceCounterInput("200");
    } else {
      setManualInvoiceCounterInput(String(Number(savedCounter) + 1));
    }

    const savedUser = localStorage.getItem("bb_pos_user_pc");
    if (savedUser) { 
      try { 
        setIsLoggedIn(true); 
        setCurrentUser(JSON.parse(savedUser)); 
      } catch (e) {} 
    }
    // 👉 NEW: Load Cash Tender Setting
    setCashTenderEnabled(localStorage.getItem("bb_pos_cash_tender_enabled_pc") === 'true');
    setKotEnabled(localStorage.getItem("bb_pos_kot_enabled_pc") !== 'false'); 

   const localTheme = localStorage.getItem("bb_pos_theme_pc") || 'auto';
    setThemeMode(localTheme as 'dark' | 'light' | 'auto');

    const savedCart = localStorage.getItem("bb_pos_saved_cart_pc");
    const savedRecents = localStorage.getItem("bb_pos_recent_customers");
    if (savedRecents) {
      try { setRecentCartCustomers(JSON.parse(savedRecents)); } catch (err) {}
    }
    if (savedCart) { 
      try { setCart(JSON.parse(savedCart)); } catch (err) {} 
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("bb_pos_saved_cart_pc", JSON.stringify(cart));
  }, [cart]);

// Clean Categories
  const normalizeCategoryList = (rawItems: any[], customOrder: string[] | null = globalCategoryOrder) => {
    const cleaned = rawItems.map((i: any) => {
      const c = (i.category || 'Burgers').trim();
      return c.charAt(0).toUpperCase() + c.slice(1);
    });
    const unique = Array.from(new Set(cleaned.filter(Boolean))) as string[];

    let ordered = unique.sort();
    const savedOrderStr = localStorage.getItem("bb_pos_category_order");
    const orderSource = customOrder || (savedOrderStr ? (() => { try { return JSON.parse(savedOrderStr); } catch { return null; } })() : null);

    if (orderSource && Array.isArray(orderSource)) {
      ordered = [
        ...orderSource.filter(c => unique.includes(c)),
        ...unique.filter(c => !orderSource.includes(c))
      ];
    }
    return ['All', ...ordered];
  };

  const handleMoveCategory = (catName: string, direction: 'left' | 'right') => {
    if (catName === 'All') return;
    const cleanCats = categories.filter(c => c !== 'All');
    const index = cleanCats.indexOf(catName);
    if (index === -1) return;

    const newIndex = direction === 'left' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= cleanCats.length) return;

    const updated = [...cleanCats];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIndex, 0, moved);

    localStorage.setItem("bb_pos_category_order", JSON.stringify(updated));
    setGlobalCategoryOrder(updated);
    setCategories(['All', ...updated]);
    updateGlobalPosConfig({ categoryOrder: updated });
    toast.success(`Category "${catName}" moved on all devices!`);
  };

  // 👉 Multi-User Live Settings & Counters Sync
  useEffect(() => {
    if (!isLoggedIn) return;
    const unsubConfig = onSnapshot(doc(db, "settings", "pos_config"), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        if (d.tableCount !== undefined) setTableCount(Number(d.tableCount));
        if (d.gstEnabled !== undefined) setGstEnabled(Boolean(d.gstEnabled));
        if (d.gstRate !== undefined) setGstRate(Number(d.gstRate));
        if (d.upiIdConfig) setUpiIdConfig(d.upiIdConfig);
        if (d.ownerPhoneConfig) setOwnerPhoneConfig(d.ownerPhoneConfig);
       if (d.storeNameConfig) {
  setStoreNameConfig(d.storeNameConfig);
  localStorage.setItem("bb_pos_store_name", d.storeNameConfig);
}
        if (d.storeAddressConfig) setStoreAddressConfig(d.storeAddressConfig);
       if (d.storePhoneConfig) setStorePhoneConfig(d.storePhoneConfig);
        if (d.monthlySalesTarget !== undefined) {
          setMonthlySalesTarget(Number(d.monthlySalesTarget) || 150000);
          setTargetMonthInput(String(d.monthlySalesTarget));
          localStorage.setItem("bb_pos_monthly_target", String(d.monthlySalesTarget));
        }
        if (d.dailySalesTarget !== undefined) {
          setDailySalesTarget(Number(d.dailySalesTarget) || 5000);
          setTargetDailyInput(String(d.dailySalesTarget));
          localStorage.setItem("bb_pos_daily_target", String(d.dailySalesTarget));
        }
        if (Array.isArray(d.categoryOrder)) {
          setGlobalCategoryOrder(d.categoryOrder);
          localStorage.setItem("bb_pos_category_order", JSON.stringify(d.categoryOrder));
        }
        if (d.categoryImages) {
          setCategoryImages(d.categoryImages);
          localStorage.setItem("bb_pos_category_images", JSON.stringify(d.categoryImages));
        }
        if (Array.isArray(d.rawCategories) && d.rawCategories.length > 0) {
          setRawCategoriesList(d.rawCategories);
          localStorage.setItem("bb_pos_raw_categories", JSON.stringify(d.rawCategories));
        }
      }
    });

   const unsubCounters = onSnapshot(doc(db, "settings", "counters"), (snap) => {
      if (snap.exists() && snap.data().lastBillNumber !== undefined) {
        const serverLast = Number(snap.data().lastBillNumber) || 199;
        const localLast = Number(localStorage.getItem("bb_pos_local_bill_counter_pc") || "0");
        const hasOfflineQueue = JSON.parse(localStorage.getItem("bb_pos_offline_orders_queue") || "[]").length > 0;
        const effectiveLast = hasOfflineQueue ? Math.max(serverLast, localLast) : serverLast;

        localStorage.setItem("bb_pos_local_bill_counter_pc", String(effectiveLast));
        setManualInvoiceCounterInput(String(effectiveLast + 1));
      }
    });

    return () => { unsubConfig(); unsubCounters(); };
  }, [isLoggedIn]);
  const handleMergeCategories = async () => {
    if (!mergeSourceCat || !mergeTargetCat) return toast.error("Select both categories to merge!");
    if (mergeSourceCat === mergeTargetCat) return toast.error("Source and Target must be different!");
    if (!window.confirm(`Merge all items from "${mergeSourceCat}" into "${mergeTargetCat}"? This cannot be undone.`)) return;

    const toastId = toast.loading("Merging categories...");
    try {
      const itemsToUpdate = products.filter(p => (p.category || '').toLowerCase() === mergeSourceCat.toLowerCase());
      for (const item of itemsToUpdate) {
        await updateDoc(doc(db, "products", item.id), { category: mergeTargetCat });
      }

      setProducts(prev => prev.map(p => (p.category || '').toLowerCase() === mergeSourceCat.toLowerCase() ? { ...p, category: mergeTargetCat } : p));
      const newItems = products.map(p => (p.category || '').toLowerCase() === mergeSourceCat.toLowerCase() ? { ...p, category: mergeTargetCat } : p);
      setCategories(normalizeCategoryList(newItems));
      
      setIsCatManagerModalOpen(false);
      toast.dismiss(toastId);
      toast.success(`Merged ${itemsToUpdate.length} items into "${mergeTargetCat}"! ✅`);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("Failed to merge categories");
    }
  };

const generateNextCategoryCode = (catName: string, currentList = products, excludeItemId?: string) => {
    const cleanCat = (catName || '').trim().toLowerCase();
    const existingCatNums = currentList
      .filter(p => p.id !== excludeItemId && (p.category || '').trim().toLowerCase() === cleanCat)
      .map(p => parseInt(String(p.itemCode || '').trim(), 10))
      .filter(num => !isNaN(num) && num > 0);

    if (existingCatNums.length > 0) {
      return String(Math.max(...existingCatNums) + 1);
    }

    const base = getCategoryBaseCode(catName);
    let candidate = base === 1 ? 1 : base + 1;
    const allUsedCodes = new Set(
      currentList
        .filter(p => p.id !== excludeItemId)
        .map(p => parseInt(String(p.itemCode || '').trim(), 10))
        .filter(n => !isNaN(n))
    );
    while (allUsedCodes.has(candidate)) {
      candidate += 100;
    }
    return String(candidate);
  };
 // 👉 Real-Time Products Listener (एक डिवाइस पर बदलाव होते ही सभी पर अपडेट होगा)
  useEffect(() => {
    if (!isLoggedIn) return;
    setLoading(true);

    const unsubProducts = onSnapshot(
      collection(db, "products"),
      (prodSnap) => {
        let items = prodSnap.docs.map((d) => {
          const data = d.data();
          const cat = data.category || 'Burgers';
          let resolvedPrice = Number(data.price);
          if (isNaN(resolvedPrice) || resolvedPrice <= 0) {
            if (data.variants && typeof data.variants === 'object') {
              const vals = Object.values(data.variants);
              if (vals.length > 0) resolvedPrice = Number(vals[0]) || 0;
            }
          }
          if (isNaN(resolvedPrice)) resolvedPrice = 0;

          return {
            id: d.id,
            ...data,
            name: data.name || data.title || data.itemName || 'Cafe Item',
            price: resolvedPrice,
            category: cat,
            itemCode: data.itemCode ? String(data.itemCode).trim() : ''
          };
        });

        const catCountMap: { [cat: string]: number } = {};
        items = items.map((item) => {
          const cat = item.category;
          const base = getCategoryBaseCode(cat);
          if (!catCountMap[cat]) catCountMap[cat] = base === 1 ? 0 : base;
          catCountMap[cat] += 1;
          if (!item.itemCode || isNaN(parseInt(item.itemCode, 10))) {
            return { ...item, itemCode: String(catCountMap[cat]) };
          }
          return item;
        });

        localStorage.setItem("bb_pos_cached_products", JSON.stringify(items));
        setProducts(items);
        setCategories(normalizeCategoryList(items));
        setLoading(false);
      },
      () => {
        const cached = localStorage.getItem("bb_pos_cached_products");
        if (cached) {
          const items = JSON.parse(cached);
          setProducts(items);
          setCategories(normalizeCategoryList(items));
        }
        setLoading(false);
      }
    );

    return () => unsubProducts();
  }, [isLoggedIn]);

  // जब किसी दूसरे डिवाइस से categoryOrder अपडेट हो तो तुरंत री-सॉर्ट करें
  useEffect(() => {
    if (products.length > 0 && globalCategoryOrder) {
      setCategories(normalizeCategoryList(products, globalCategoryOrder));
    }
  }, [globalCategoryOrder]);

 // 👉 NEW: Fetch Raw Materials, Vendors & Purchases (Real-Time Auto-Load)
  useEffect(() => {
    if (!isLoggedIn) return;
    const unsubRaw = onSnapshot(collection(db, "raw_materials"), (snap) => {
      setRawMaterials(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    const unsubVendors = onSnapshot(collection(db, "vendors"), (snap) => {
      setVendorsList(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    // खरीदे गए माल को हमेशा बैकग्राउंड में लोड रखें ताकि वेंडर टोटल कभी ₹0.00 न आए
    const unsubPurchases = onSnapshot(query(collection(db, "raw_purchases"), orderBy("timestamp", "desc"), limit(1000)), (snap) => {
      setPurchaseHistoryList(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => { unsubRaw(); unsubVendors(); unsubPurchases(); };
  }, [isLoggedIn]);
// Real-time listener for live orders
  useEffect(() => {
    const q = query(collection(db, "orders"), orderBy("timestamp", "desc"), limit(100));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const dbOrders = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      
      // 🔥 ऑफ़लाइन ऑर्डर्स और क्लाउड ऑर्डर्स को बिना डुप्लीकेट किए मिलाएँ
      const offlineQueueStr = localStorage.getItem("bb_pos_offline_orders_queue");
      let offlineOrders: any[] = [];
      if (offlineQueueStr) {
        try { offlineOrders = JSON.parse(offlineQueueStr); } catch (e) {}
      }

      const mergedOrdersMap = new Map();
      offlineOrders.forEach((o: any) => {
        const oid = o.clientOrderId || o.id;
        if (oid) mergedOrdersMap.set(oid, { ...o, id: oid, isOfflinePending: true });
      });
      dbOrders.forEach((o: any) => {
        if (!mergedOrdersMap.has(o.id)) mergedOrdersMap.set(o.id, o);
      });

      setLiveOrders(Array.from(mergedOrdersMap.values()));

      if (isInitialOrdersLoad.current) {
        isInitialOrdersLoad.current = false;
        return;
      }

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const newOrd: any = change.doc.data();
          if (newOrd.status === 'pending' && newOrd.source !== 'PC_POS') {
            triggerBeep('alarm');
            toast((t) => (
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-500 text-white rounded-full animate-bounce">
                  <BellRing size={20} />
                </div>
                <div>
                  <p className="font-black text-xs uppercase text-orange-600">🔔 नया ऑनलाइन आर्डर आया है!</p>
                  <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200">
                    {newOrd.customerName || 'Customer'} - ₹{newOrd.total} ({newOrd.fulfillmentType || 'delivery'})
                  </p>
                </div>
              </div>
            ), { duration: 7000 });
            
            // ऑनलाइन आर्डर आने पर नंबर सेव करें
            const cleanOnlinePhone = (newOrd.customerPhone || '').replace(/\D/g, '').slice(-10);
            if (cleanOnlinePhone.length === 10) {
              setRecentCartCustomers(prev => {
                const filtered = prev.filter(c => c.phone !== cleanOnlinePhone);
                const next = [{ name: newOrd.customerName || "Online Guest", phone: cleanOnlinePhone }, ...filtered].slice(0, 10);
                localStorage.setItem("bb_pos_recent_customers", JSON.stringify(next));
                return next;
              });
              const userRef = doc(db, "customer_points", cleanOnlinePhone);
              setDoc(userRef, { 
                name: newOrd.customerName || "Online Guest", 
                phone: cleanOnlinePhone,
                lastActive: new Date()
              }, { merge: true });
            }
          }
        }
      });
    });

    return () => unsubscribe();
  }, []);

 

  // 👉 NEW: Firebase से लाइव कूपन लोड करें
  useEffect(() => {
    if (!isLoggedIn) return;
    const unsubCoupons = onSnapshot(collection(db, "coupons"), (snap) => {
      setLiveDbCoupons(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsubCoupons();
  }, [isLoggedIn]);

const handleCustomerSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleTitleCaseInput(e, (formattedVal) => {
      setCartCustSearchInput(formattedVal);
      setCustomerPhone(formattedVal.replace(/\D/g, '').slice(0, 10)); // बैकग्राउंड के लिए सिर्फ नंबर अलग करें

      if (formattedVal.length >= 3) {
        const lowerVal = formattedVal.toLowerCase();
        const matches = allCustomers.filter(c =>
          (c.phone && c.phone.includes(lowerVal)) ||
          (c.name && c.name.toLowerCase().includes(lowerVal))
        ).slice(0, 6);

        setCustSuggestions(matches);
        setShowCustDropdown(true);
      } else if (formattedVal.length === 0) {
        // 👉 NEW: जब इनपुट खाली हो, तो ड्रॉपडाउन में Recent 10 Customers दिखाएँ
        const enrichedRecents = recentCartCustomers.map(rc => {
          const fullCust = allCustomers.find(c => c.phone === rc.phone || c.id === rc.phone);
          return fullCust || rc;
        });
        setCustSuggestions(enrichedRecents);
        if (enrichedRecents.length > 0) setShowCustDropdown(true);
      } else {
        setShowCustDropdown(false);
        setCustSuggestions([]);
        setCustomerName('');
        setCustomerPoints(0);
        setAddress('');
        setShowNewCustForm(false);
      }
    });
  };
  // 👉 NEW: स्मार्ट उधार चेकर और अलर्ट पॉपअप
  const checkAndAlertUdhari = async (phone: string, custName: string) => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) return;

    let customerBills: any[] = []; // 👈 FIX 1: यहाँ 'any[]' लगाया गया है

    try {
      if (navigator.onLine) {
        // डेटाबेस से इस ग्राहक के उधार बिल खोजें
        const q1 = query(collection(db, "orders"), where("customerPhone", "==", `+91${cleanPhone}`), where("paymentMethod", "==", "due"));
        const q2 = query(collection(db, "orders"), where("customerPhone", "==", cleanPhone), where("paymentMethod", "==", "due"));
        
        const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
        customerBills = [...snap1.docs, ...snap2.docs].map(d => ({ id: d.id, ...d.data() }));
      } else {
        // ऑफलाइन चेक करें
        const cached = JSON.parse(localStorage.getItem("bb_pos_cached_udhari") || "[]");
        customerBills = cached.filter((o: any) => {
           const oPhone = String(o.customerPhone || '').replace(/\D/g, '').slice(-10);
           return oPhone === cleanPhone;
        });
      }

      // रिजेक्ट बिल हटा दें और टोटल निकालें
      customerBills = customerBills.filter((o: any) => o.status !== 'rejected' && o.status !== 'cancelled'); // 👈 FIX 2: यहाँ '(o: any)' लगाया गया है
      
      // डुप्लीकेट बिल हटाने के लिए
      const uniqueBills = Array.from(new Map(customerBills.map((item: any) => [item.id, item])).values()); // 👈 FIX 3: यहाँ '(item: any)' लगाया गया है
      const totalDue = uniqueBills.reduce((acc: number, o: any) => acc + Number(o.total || 0), 0); // 👈 FIX 4
      
      // अगर उधार है तो पॉपअप दिखाएं
      if (totalDue > 0) {
        triggerBeep('alarm'); // अलार्म साउंड बजेगा!
        toast.custom((t) => (
          <div className={`${t.visible ? 'animate-enter' : 'animate-leave'} max-w-sm w-full bg-white dark:bg-neutral-900 shadow-[0_0_40px_rgba(239,68,68,0.4)] rounded-2xl pointer-events-auto flex flex-col border-4 border-red-500 overflow-hidden z-[9999]`}>
            <div className="bg-red-500 p-3 text-center">
              <p className="font-black uppercase text-white tracking-widest flex justify-center items-center gap-2">
                 ⚠️ उधार अलर्ट (Udhari Alert)
              </p>
            </div>
            <div className="p-5 text-center space-y-2 bg-red-50 dark:bg-red-900/10">
              <p className="text-sm font-bold text-red-800 dark:text-red-300">ग्राहक: {custName}</p>
              <p className="text-4xl font-black font-mono text-red-600">₹{totalDue}</p>
              <p className="text-xs font-bold text-red-700 dark:text-red-400 bg-red-200 dark:bg-red-900/50 p-2 rounded-lg mt-2">
                कुल {uniqueBills.length} बिल पेंडिंग हैं। <br/> कृपया नया बिल बनाने से पहले पैसे मांगें!
              </p>
            </div>
            <button onClick={() => toast.dismiss(t.id)} className="w-full bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 py-3 font-black uppercase text-sm hover:bg-red-200 dark:hover:bg-red-900/60 transition-colors">
              ठीक है (Dismiss)
            </button>
          </div>
        ), { duration: 15000 }); // यह 15 सेकंड तक स्क्रीन पर रुका रहेगा
      }
    } catch (e) {
      console.error("Udhari Check Error", e);
    }
  };
  // ड्रॉपडाउन से कस्टमर सेलेक्ट करने पर
  const handleSelectDropdownCustomer = (cust: any) => {
    triggerBeep('tap');
    setCustomerPhone(cust.phone || cust.id);
    setCustomerName(cust.name || 'Valued Guest');
    setCustomerPoints(cust.points || 0);
    setCustomerGamePoints(cust.gamePoints || 0); // 👉 NEW
    setAddress(cust.address || '');
    setCartCustSearchInput(`${cust.name} - ${cust.phone || ''}`); // इनपुट बॉक्स में नाम दिखेगा
    setShowCustDropdown(false);
    setShowNewCustForm(false);
    toast.success(`ग्राहक मिला: ${cust.name}`);
    setTimeout(() => searchInputRef.current?.focus(), 80);
    
    // 👉 NEW: उधार चेक करें और अलर्ट दें
    checkAndAlertUdhari(cust.phone || cust.id, cust.name || 'Valued Guest');
  };

// 🚀 OFFLINE SMART CUSTOMER SEARCH
  const searchCustomerByExactPhone = async (phoneStr: string) => {
    const toastId = toast.loading("ग्राहक खोज रहे हैं...");
    try {
      let customerData = null;
      const offlineQueue = JSON.parse(localStorage.getItem("bb_pos_offline_customers_queue") || "[]");
      const offlineMatch = offlineQueue.find((c: any) => c.phone === phoneStr);
      
      if (offlineMatch) {
        customerData = offlineMatch;
      } else if (navigator.onLine) {
        const userRef = doc(db, "customer_points", phoneStr);
        const snap = await getDoc(userRef);
        if (snap.exists()) customerData = snap.data();
      } else {
        const cachedMatch = allCustomers.find(c => c.phone === phoneStr || c.id === phoneStr);
        if (cachedMatch) customerData = cachedMatch;
      }
      toast.dismiss(toastId);

      if (customerData) {
        setCustomerName(customerData.name || 'Valued Guest');
        setCustomerPoints(Number(customerData.points) || 0);
        setCustomerGamePoints(Number(customerData.gamePoints) || 0);
        setAddress(customerData.address || '');
        setShowNewCustForm(false);
        toast.success(`ग्राहक मिला: ${customerData.name} (${customerData.points || 0} Pts) ${navigator.onLine ? '🟢' : '⚡'}`);
        setTimeout(() => searchInputRef.current?.focus(), 80);
        
        // 👉 NEW: उधार चेक करें और अलर्ट दें
        checkAndAlertUdhari(phoneStr, customerData.name || 'Valued Guest');
      } else {
        setCustomerName(''); setCustomerPoints(0); setAddress(''); setShowNewCustForm(true);
        toast("नया ग्राहक! नाम दर्ज करें", { icon: '👤' });
        setTimeout(() => newCustNameRef.current?.focus(), 80);
      }
    } catch (e) {
      toast.dismiss(toastId); toast.error("ग्राहक डेटा लोड नहीं हो सका");
    }
  };

// 🚀 SAVE NEW CUSTOMER (ONLINE + OFFLINE)
 const handleSaveNewCustomerQuick = async () => {
    const cleanPhone = getSanitizedPhone(customerPhone);
    const nameTrim = toTitleCase(newCustNameInput.trim());
    const addressTrim = toTitleCase(newCustAddressInput.trim());
    if (!nameTrim) return toast.error("Enter customer name!");
    if (cleanPhone.length !== 10) return toast.error("Enter valid 10-digit phone!");

    const toastId = toast.loading("Saving customer...");
    const newCustObj = {
      name: nameTrim, phone: cleanPhone, address: addressTrim,
      points: 0, gamePoints: 0, lastActive: new Date().toISOString()
    };

    try {
      if (navigator.onLine) {
        const userRef = doc(db, "customer_points", cleanPhone);
        await setDoc(userRef, newCustObj, { merge: true });
      } else {
        const custQueue = JSON.parse(localStorage.getItem("bb_pos_offline_customers_queue") || "[]");
        custQueue.push(newCustObj);
        localStorage.setItem("bb_pos_offline_customers_queue", JSON.stringify(custQueue));
      }
      setAllCustomers(prev => [{ id: cleanPhone, ...newCustObj }, ...prev]);
      
      setCustomerName(nameTrim); setCartCustSearchInput(`${nameTrim} - ${cleanPhone}`); 
      setAddress(addressTrim); setCustomerPoints(0);
      setShowNewCustForm(false); setNewCustNameInput(''); setNewCustAddressInput('');
      
      toast.dismiss(toastId);
      toast.success(navigator.onLine ? "Customer saved! ✅" : "Customer saved offline! ⚡");
      setTimeout(() => searchInputRef.current?.focus(), 60);
    } catch (err) {
      toast.dismiss(toastId); toast.error("Failed to save customer");
    }
  };

  
  // Search input keydown with support for QTY*CODE (e.g. 3*101)
  const handleSearchInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = searchQuery.trim().toLowerCase();
      if (!val) return;

      let qty = 1;
      let cleanQ = val;

      if (val.includes('*')) {
        const parts = val.split('*');
        qty = parseInt(parts[0], 10) || 1;
        cleanQ = (parts[1] || '').trim();
      }

      const exactCodeMatch = products.find(p => String(p.itemCode || '').trim().toLowerCase() === cleanQ);
      if (exactCodeMatch) {
        handleItemClick(exactCodeMatch, qty);
        setSearchQuery('');
        return;
      }

      const matchedByName = products.find(p => (p.name || '').toLowerCase().includes(cleanQ));
      if (matchedByName) {
        handleItemClick(matchedByName, qty);
        setSearchQuery('');
      } else {
        toast.error("No matching item found!");
      }
    }
  };

  const handleApplyPromoCoupon = () => {
    const code = promoCouponInput.trim().toUpperCase();
    if (!code) return toast.error("Enter a promo code!");

    // 1. सबसे पहले Firebase (Admin Panel) वाले लाइव कूपन में चेक करें
    const dbCoupon = liveDbCoupons.find(c => c.code === code);
    
    if (dbCoupon) {
      setDiscountType('amount'); // एडमिन से अभी फ्लैट डिस्काउंट ही बन रहा है
      setDiscountValue(Number(dbCoupon.discountValue));
      setAppliedPromoName(code);
      toast.success(`Coupon "${code}" (₹${dbCoupon.discountValue} OFF) लागू हो गया! 🎉`);
      return;
    }

    // 2. अगर वहां नहीं मिला, तो पुरानी फिक्स लिस्ट (PROMO_COUPONS) में चेक करें
    if (PROMO_COUPONS[code]) {
      const c = PROMO_COUPONS[code];
      if (c.type === 'percent') {
        setDiscountType('percentage');
        setDiscountValue(c.value);
      } else {
        setDiscountType('amount');
        setDiscountValue(c.value);
      }
      setAppliedPromoName(code);
      toast.success(`Coupon "${code}" लागू हो गया! 🎉`);
      return;
    }

    toast.error("कूपन कोड गलत है या एक्सपायर हो चुका है! ❌");
  };

  const handleDeleteProduct = async (itemId: string, itemName: string) => {
    triggerBeep('tap');
    if (!window.confirm(`Are you sure you want to permanently delete "${itemName}"? This item will be removed from your menu.`)) {
      return;
    }
    const toastId = toast.loading(`Deleting ${itemName}...`);
    try {
      await deleteDoc(doc(db, "products", itemId));
      setProducts(prev => prev.filter(p => p.id !== itemId));
      toast.dismiss(toastId);
      toast.success(`"${itemName}" deleted successfully! 🗑️`);
      setIsItemEditorModalOpen(false);
    } catch (err) {
      toast.dismiss(toastId);
      toast.error("Failed to delete item");
    }
  };

  const handleAddVariantRow = () => {
    const name = newVariantName.trim();
    const price = Number(newVariantPrice);
    if (!name) return toast.error("Enter variation name (e.g. Half, Full)!");
    if (isNaN(price) || price < 0) return toast.error("Enter a valid price!");
    setItemVariantsList(prev => ({ ...prev, [name]: price }));
    setNewVariantName('');
    setNewVariantPrice('');
    toast.success(`Variant "${name} (₹${price})" added!`);
  };

  const handleRemoveVariantRow = (key: string) => {
    setItemVariantsList(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleApplyVariantPreset = (presetType: 'half_full' | 'plain_butter' | 'pizza' | 'reg_large') => {
    const base = Number(itemPriceInput) || 100;
    setHasVariants(true);
    if (presetType === 'half_full') {
      setItemVariantsList({ 'Half': Math.round(base * 0.6), 'Full': base });
    } else if (presetType === 'plain_butter') {
      setItemVariantsList({ 'Plain': base, 'Butter': base + 10, 'Cheese': base + 30 });
    } else if (presetType === 'pizza') {
      setItemVariantsList({ 'Small': base, 'Medium': Math.round(base * 1.6), 'Large': Math.round(base * 2.2) });
    } else if (presetType === 'reg_large') {
      setItemVariantsList({ 'Regular': base, 'Large': Math.round(base * 1.4) });
    }
    toast.success("Applied presets!");
  };

  const handleOpenItemEditor = (item: any = null) => {
    triggerBeep('tap');
    setIsAddingNewCatInput(false);
    setNewCustomCategoryName('');
   if (item) {
      const existingCat = item.category || 'Burgers';
      setEditingItemObj(item);
      setItemNameInput(item.name || item.title || '');
      setItemCatInput(existingCat);
      setItemCodeInput(item.itemCode ? String(item.itemCode) : generateNextCategoryCode(existingCat, products, item.id));
      setItemPriceInput(item.price !== undefined ? Number(item.price) : 100);
      setItemImageInput(item.image || item.imageUrl || '');
      setItemIsAvailable(item.isAvailable !== false);
      if (item.variants && typeof item.variants === 'object' && Object.keys(item.variants).length > 0) {
        setHasVariants(true);
        setItemVariantsList({ ...item.variants });
      } else {
        setHasVariants(false);
        setItemVariantsList({});
      }
    } else {
      setEditingItemObj(null);
      setItemNameInput('');
      const defaultCat = (selectedCategory !== 'All' && selectedCategory !== '⭐ Top Items'
        ? selectedCategory
        : categories.find(c => c !== 'All' && c !== '⭐ Top Items')) || 'Burgers';
      setItemCatInput(defaultCat);
      setItemCodeInput(generateNextCategoryCode(defaultCat));
      setItemPriceInput(100);
      setItemImageInput('');
      setItemIsAvailable(true);
      setHasVariants(false);
      setItemVariantsList({});
    }
   // 👉 NEW: पुराने आइटम की रेसिपी लोड करें
    if (item && item.recipe) setItemRecipe(item.recipe);
    else setItemRecipe([]);

    setNewVariantName('');
    setNewVariantPrice('');
    setSelectedRawId('');
    setSelectedRawQty('');
    setRecipeSearchTerm(''); // 👉 NEW: Reset Search
    setIsItemEditorModalOpen(true);
  };

  const handleSaveItemToFirestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemNameInput.trim()) return toast.error("Item name required!");
    const toastId = toast.loading("Saving menu item...");

    const finalCategory = toTitleCase(
  isAddingNewCatInput && newCustomCategoryName.trim()
    ? newCustomCategoryName.trim()
    : itemCatInput.trim() || 'Burgers'
);

try {
  const cleanVariants = (hasVariants && Object.keys(itemVariantsList).length > 0) ? itemVariantsList : null;

  const itemData: any = {
    name: toTitleCase(itemNameInput.trim()),
        itemCode: itemCodeInput.trim(),
        price: Number(itemPriceInput) || 0,
        category: finalCategory,
        image: itemImageInput.trim(),
        variants: cleanVariants,
        isAvailable: itemIsAvailable,
        recipe: itemRecipe, // 👉 NEW: रेसिपी को डेटाबेस में सेव करें
        updatedAt: new Date()
      };

     if (editingItemObj) {
        await updateDoc(doc(db, "products", editingItemObj.id), itemData);
        toast.success("Item updated! ✅");
      } else {
        // 👇 Duplicate check: पहले से उसी नाम का आइटम हो तो दोबारा नहीं जुड़ेगा
        const alreadyExists = products.some(
          p => (p.name || '').trim().toLowerCase() === itemData.name.toLowerCase()
        );
        if (alreadyExists) {
          toast.dismiss(toastId);
          toast.error(`"${itemData.name}" पहले से मेनू में मौजूद है!`);
          return;
        }
        await addDoc(collection(db, "products"), itemData);
        toast.success("New item added! ✅");
      }

      setCategories(normalizeCategoryList([...products, itemData]));
      toast.dismiss(toastId);
      setIsItemEditorModalOpen(false);
      setEditingItemObj(null);
      setTimeout(() => searchInputRef.current?.focus(), 60);
    } catch (err) {
      toast.dismiss(toastId);
      toast.error("Failed to save item");
    }
  };

  // Add Item to Cart

  const handleItemClick = (item: any, quantityToAdd = 1) => {
    const hasItemVariants = item.variants && typeof item.variants === 'object' && Object.keys(item.variants).length > 0;

    // 👉 FIXED: अगर आइटम में variants (Half/Full) हैं, तो हम साइज़ चुनने के बाद ही स्टॉक चेक करेंगे
    if (!hasItemVariants) {
      const stockCheck = checkStockAvailability(item, quantityToAdd, undefined, fulfillmentType);
      if (!stockCheck.isOk) {
        triggerBeep('alarm');
        if (!window.confirm(`⚠️ वार्निंग: ${stockCheck.name} का स्टॉक ख़त्म है! (सिर्फ ${stockCheck.stock} ${stockCheck.unit} बचा है)\nक्या फिर भी इसे बिल में जोड़ना है?`)) {
          return; 
        }
      }
    }

    triggerBeep('tap');

    // 👉 NEW: जो आइटम कार्ट में जा रहा है, उसका काउंट बढ़ा दें
    const savedPop = JSON.parse(localStorage.getItem("bb_pos_item_popularity") || "{}");
    savedPop[item.id] = (savedPop[item.id] || 0) + quantityToAdd;
    localStorage.setItem("bb_pos_item_popularity", JSON.stringify(savedPop));

    if (hasItemVariants) {
      setSelectedProductForVariation(item);
      const variantKeys = Object.keys(item.variants);
      const firstSize = variantKeys[0];
      const firstPrice = Number(item.variants[firstSize]) || Number(item.price) || 100;
      setSelectedVariantIndex(0);
      setSelectedSize(firstSize);
      setSelectedSizePrice(firstPrice);
      setSelectedAddons({});
      setItemNoteInput('');
      setIsVariationModalOpen(true);
    } else {
      const itemPrice = Number(item.price) || 100;
      const itemName = item.name || item.title || "Cafe Item";
      const cartItemId = `std-${item.id}`;
      setCart((prev) => {
        const existingIndex = prev.findIndex((c) => c.cartItemId === cartItemId);
        if (existingIndex > -1) {
          const next = [...prev];
          next[existingIndex] = { ...next[existingIndex], quantity: next[existingIndex].quantity + quantityToAdd };
          return next;
        }
        return [...prev, { cartItemId, id: item.id, name: itemName, price: itemPrice, quantity: quantityToAdd }];
      });
      toast.success(`जोड़ा गया: ${itemName} x${quantityToAdd}!`);
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  };

 const handleAddCustomizedItemToCart = () => {
    if (!selectedProductForVariation) return;

    // 👉 FIXED: अब यहाँ selectedSize भेजा जा रहा है, ताकि सिर्फ उसी साइज़ (Half/Full) का स्टॉक चेक हो
    const stockCheck = checkStockAvailability(selectedProductForVariation, 1, selectedSize, fulfillmentType);
    if (!stockCheck.isOk) {
      triggerBeep('alarm');
      if (!window.confirm(`⚠️ वार्निंग: ${stockCheck.name} का स्टॉक ख़त्म है! (सिर्फ ${stockCheck.stock} ${stockCheck.unit} बचा है)\nक्या फिर भी इसे बिल में जोड़ना है?`)) {
        return; 
      }
    }

    triggerBeep('tap');

    let finalItemPrice = selectedSizePrice;
    const activeAddonsList: string[] = [];

    Object.entries(selectedAddons).forEach(([addon, isSelected]) => {
      if (isSelected) {
        const cost = PIZZA_ADDONS[selectedSize.toLowerCase()]?.[addon] || 20;
        finalItemPrice += cost;
        activeAddonsList.push(addon);
      }
    });

    const baseName = selectedProductForVariation.name || selectedProductForVariation.title || "Item";
    const sizeSuffix = selectedSize && selectedSize !== 'Standard' ? `(${selectedSize.toUpperCase()})` : '';
    const fullName = `${baseName} ${sizeSuffix}`.trim();

    const noteParts: string[] = [];
    if (activeAddonsList.length > 0) noteParts.push(`Add-ons: ${activeAddonsList.join(', ')}`);
    if (itemNoteInput) noteParts.push(`Note: ${itemNoteInput}`);

    const combinedNote = noteParts.join(' | ');
    const cartItemId = `${selectedProductForVariation.id}-${selectedSize}-${combinedNote}`;

    setCart((prev) => {
      const existingIndex = prev.findIndex((c) => c.cartItemId === cartItemId);
      if (existingIndex > -1) {
        const next = [...prev];
        next[existingIndex] = { ...next[existingIndex], quantity: next[existingIndex].quantity + 1 };
        return next;
      }
      return [...prev, { 
        cartItemId,
        id: selectedProductForVariation.id, 
        name: fullName, 
        price: finalItemPrice, 
        quantity: 1, 
        size: selectedSize,
        note: combinedNote 
      }];
    });

    setIsVariationModalOpen(false);
    setSelectedProductForVariation(null);
    setSearchQuery('');
    toast.success(`जोड़ा गया: ${fullName}!`);
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };

  // WINDOW-LEVEL KEYBOARD LISTENER FOR VARIATION MODAL (TAB / ARROWS / ENTER)
  useEffect(() => {
    if (!isVariationModalOpen || !selectedProductForVariation?.variants) return;

    const handleModalKeys = (e: KeyboardEvent) => {
      const entries = Object.entries(selectedProductForVariation.variants);
      const totalVariants = entries.length;
      if (totalVariants === 0) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedVariantIndex((prev) => {
          const next = e.shiftKey
            ? (prev - 1 + totalVariants) % totalVariants
            : (prev + 1) % totalVariants;
          setSelectedSize(entries[next][0]);
          setSelectedSizePrice(Number(entries[next][1]) || 0);
          return next;
        });
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedVariantIndex((prev) => {
          const next = (prev + 1) % totalVariants;
          setSelectedSize(entries[next][0]);
          setSelectedSizePrice(Number(entries[next][1]) || 0);
          return next;
        });
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedVariantIndex((prev) => {
          const prevIdx = (prev - 1 + totalVariants) % totalVariants;
          setSelectedSize(entries[prevIdx][0]);
          setSelectedSizePrice(Number(entries[prevIdx][1]) || 0);
          return prevIdx;
        });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        handleAddCustomizedItemToCart();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsVariationModalOpen(false);
        setTimeout(() => searchInputRef.current?.focus(), 60);
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        const numIdx = parseInt(e.key, 10) - 1;
        if (entries[numIdx]) {
          e.preventDefault();
          e.stopPropagation();
          setSelectedVariantIndex(numIdx);
          setSelectedSize(entries[numIdx][0]);
          setSelectedSizePrice(Number(entries[numIdx][1]) || 0);
        }
      }
    };

    window.addEventListener('keydown', handleModalKeys, true);
    return () => window.removeEventListener('keydown', handleModalKeys, true);
  }, [isVariationModalOpen, selectedProductForVariation, selectedSizePrice, selectedSize, itemNoteInput, selectedAddons]);

  const handleUpdateCartQuantity = (cartItemId: string, amount: number) => {
    triggerBeep('tap');
    setCart((prev) => prev.map((item) => {
      if (item.cartItemId === cartItemId) {
        const updatedQty = item.quantity + amount;
        return updatedQty > 0 ? { ...item, quantity: updatedQty } : null;
      }
      return item;
    }).filter(Boolean) as PosCartItem[]);
  };

 // (getNextBillAndTokenAtomic ऊपर जोड़ा जा चुका है)

// 🚀 OFFLINE QR CODE GENERATOR 
  const generateOfflineQrCode = async (upiString: string): Promise<string> => {
    try {
      if (QRCode && QRCode.toDataURL) {
        return await QRCode.toDataURL(upiString, { width: 160, margin: 1, color: { dark: '#000000', light: '#ffffff' } });
      }
    } catch (e) { console.error("QR Code Error:", e); }
    return '';
  };

// ==========================================
  // 🚀 FIXED: ROBUST OFFLINE PRINTING ENGINE
  // ==========================================
  const handlePrintReceiptDirect = async (orderObj: any, isKot = false): Promise<void> => {
    return new Promise(async (resolve) => {
      if (!orderObj || !orderObj.items || orderObj.items.length === 0) return resolve();

      if (!isKot) {
        try {
          const upiString = `upi://pay?pa=${orderObj.upiId || upiIdConfig}&pn=${encodeURIComponent((storeNameConfig || 'BumBumCafe').replace(/\s+/g, ''))}&am=${orderObj.total}&cu=INR&tn=Bill-${orderObj.billNumber || 'Order'}`;
          orderObj.offlineQrUrl = await generateOfflineQrCode(upiString); 
        } catch (e) {
          console.error("QR Error", e);
        }
      }

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.left = '-10000px';
      iframe.style.top = '0';
      iframe.style.width = '80mm';
      iframe.style.height = '300mm';
      iframe.style.border = 'none';
      iframe.style.visibility = 'hidden';
      document.body.appendChild(iframe);

      const printDocument = iframe.contentWindow?.document;
      if (!printDocument) {
        document.body.removeChild(iframe);
        toast.error("प्रिंटिंग फ्रेम लोड नहीं हो पाया!");
        return resolve();
      }

      let cssString = '';
      try {
        for (let i = 0; i < document.styleSheets.length; i++) {
          const sheet = document.styleSheets[i];
          try {
            const rules = sheet.cssRules || sheet.rules;
            if (rules) {
              for (let j = 0; j < rules.length; j++) {
                cssString += rules[j].cssText + '\n';
              }
            }
          } catch (e) { /* Ignore cross-origin sheets */ }
        }
      } catch (e) {}

      printDocument.open();
      printDocument.write('<!DOCTYPE html><html class=""><head><title>Print Receipt</title>');
      printDocument.write(`<style>${cssString}</style>`);
      // ⚠️ Thermal Print CSS सबसे आखिर में रखें ताकि Tailwind या Dark Mode इसे बदल न सके!
      printDocument.write(`
        <style>
          @page { size: 80mm auto; margin: 0mm !important; }
          * { font-family: Verdana, Geneva, Tahoma, sans-serif !important; box-sizing: border-box; }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 80mm !important;
            min-width: 80mm !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #print-root {
            width: 68mm !important;
            max-width: 68mm !important;
            margin-left: 2mm !important;
            padding-right: 2mm !important;
            background: #ffffff !important;
            color: #000000 !important;
          }
          img { display: block !important; margin: 0 auto !important; max-width: 100% !important; }
        </style>
      `);
      printDocument.write('</head><body><div id="print-root"></div></body></html>');
      printDocument.close();

      const container = printDocument.getElementById('print-root');
      if (container) {
        const root = createRoot(container);
        if (isKot) {
          root.render(<PrintKitchenKot orderObj={orderObj} />);
        } else {
          root.render(
            <PrintCustomerReceipt
              orderObj={orderObj}
              currentUser={currentUser}
              storeName={storeNameConfig}
              storeAddress={storeAddressConfig}
              storePhone={storePhoneConfig}
            />
          );
        }

        let cleanedUp = false;
        const cleanupAndResolve = () => {
          if (cleanedUp) return;
          cleanedUp = true;
          try {
            if (document.body.contains(iframe)) {
              root.unmount();
              document.body.removeChild(iframe);
            }
          } catch (e) {}
          resolve();
        };

        // React को DOM और ऑफलाइन QR कोड रेंडर करने के लिए 400ms दें
        setTimeout(() => {
          const win = iframe.contentWindow;
          if (!win) return cleanupAndResolve();

          win.onafterprint = () => cleanupAndResolve();
          try {
            win.focus();
            win.print();
          } catch (err) {
            console.error("Print call failed", err);
          }
          // print() बंद होने के बाद सेफ्टी क्लीनअप (अगर browser onafterprint न चलाए)
          setTimeout(cleanupAndResolve, 2500);
        }, 400);
      } else {
        document.body.removeChild(iframe);
        resolve();
      }    });
  };
 // Running Table Order: Multi-User Safe Transaction Merge & KOT Delta
  const handleSaveTableOrderKotOnly = async () => {
    if (cart.length === 0 || isSubmittingOrder) return;
    setIsSubmittingOrder(true);

    const subtotal = getCartSubtotal();
    const finalTotal = getTotalBillPrice();
    const discountAmt = getCalculatedDiscountAmount();

    try {
      let billNumber: number | string = activeEditingBillNumber || '';
      let token: number | string = activeEditingPreviousOrder?.tokenNumber || '';

      if (activeEditingOrderId) {
        if (!billNumber || !token) {
          const gen = await getNextBillAndTokenAtomic();
          if (!billNumber) billNumber = gen.billNumber;
          if (!token) token = gen.tokenNumber;
        }

        // 1. इस डिवाइस पर हुए बदलाव (Delta) निकालें
        const deltaMap: { [cartItemId: string]: { item: PosCartItem; diff: number } } = {};
        cart.forEach((currItem) => {
          const prevItem = activeEditingOriginalItems.find(
            p => p.cartItemId === currItem.cartItemId ||
                 (p.name === currItem.name && p.size === currItem.size && p.note === currItem.note)
          );
          const diff = currItem.quantity - (prevItem ? prevItem.quantity : 0);
          if (diff !== 0) deltaMap[currItem.cartItemId] = { item: currItem, diff };
        });
        activeEditingOriginalItems.forEach((prevItem) => {
          const stillExists = cart.find(
            c => c.cartItemId === prevItem.cartItemId ||
                 (c.name === prevItem.name && c.size === prevItem.size && c.note === prevItem.note)
          );
          if (!stillExists) {
            deltaMap[prevItem.cartItemId] = { item: prevItem, diff: -prevItem.quantity };
          }
        });

        let finalOrderForKot: any = null;
        let newlyAddedKotItems: PosCartItem[] = [];

        if (navigator.onLine) {
          const orderRef = doc(db, "orders", activeEditingOrderId);
          const txResult = await runTransaction(db, async (transaction) => {
            const freshSnap = await transaction.get(orderRef);
            if (!freshSnap.exists()) throw new Error("ORDER_NOT_FOUND");
            const freshData = freshSnap.data();

            if (freshData.status === 'completed' || freshData.paymentSettled) {
              throw new Error("ALREADY_SETTLED");
            }

            const serverItems: PosCartItem[] = [...(freshData.items || [])];
            const kotList: PosCartItem[] = [];

            Object.values(deltaMap).forEach(({ item, diff }) => {
              const idx = serverItems.findIndex(
                s => s.cartItemId === item.cartItemId ||
                     (s.name === item.name && s.size === item.size && s.note === item.note)
              );
              if (idx > -1) {
                const newQty = serverItems[idx].quantity + diff;
                if (newQty > 0) serverItems[idx] = { ...serverItems[idx], quantity: newQty };
                else serverItems.splice(idx, 1);
              } else if (diff > 0) {
                serverItems.push({ ...item, quantity: diff });
              }
              if (diff > 0) kotList.push({ ...item, quantity: diff });
            });

            const mergedSub = serverItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
            const mergedGst = gstEnabled ? Number(((mergedSub * gstRate) / 100).toFixed(2)) : 0;
            const mergedTotal = Math.max(0, mergedSub + mergedGst - discountAmt - getRedemptionDiscount()) + getPackingCharge();

            const updatePayload = {
              items: serverItems,
              subtotal: mergedSub,
              discountType,
              discountValue,
              discountAmount: discountAmt,
              gstRate: gstEnabled ? gstRate : 0,
              gstAmount: mergedGst,
              total: mergedTotal,
              tableNumber,
              customerName: customerName || freshData.customerName || "Walk-in Guest",
              customerPhone: customerPhone ? `+91${getSanitizedPhone(customerPhone)}` : (freshData.customerPhone || ""),
              upiId: upiIdConfig,
              status: 'unsettled',
              paymentSettled: false,
              fulfillmentType: 'table',
              lastUpdated: new Date(),
              lastUpdatedBy: currentUser?.name || 'Staff',
              lastUpdatedTerminal: terminalId,
              guests: {
                men: Number(guestMen) || freshData.guests?.men || 0,
                women: Number(guestWomen) || freshData.guests?.women || 0,
                kids: Number(guestKids) || freshData.guests?.kids || 0,
                total: (Number(guestMen) || freshData.guests?.men || 0) + (Number(guestWomen) || freshData.guests?.women || 0) + (Number(guestKids) || freshData.guests?.kids || 0)
              }
            };

            transaction.update(orderRef, updatePayload);
            return { updatePayload, kotList };
          });

          finalOrderForKot = txResult.updatePayload;
          newlyAddedKotItems = txResult.kotList;
        } else {
          newlyAddedKotItems = Object.values(deltaMap).filter(d => d.diff > 0).map(d => ({ ...d.item, quantity: d.diff }));
          finalOrderForKot = {
            items: cart, subtotal, total: finalTotal, tableNumber,
            customerName: customerName || "Walk-in Guest", lastUpdatedBy: currentUser?.name || 'Staff'
          };
        }

        triggerBeep('success');
        if (kotEnabled) {
          if (newlyAddedKotItems.length > 0) {
            toast.success(`टेबल ${tableNumber} अपडेट! केवल ${newlyAddedKotItems.length} नए आइटम की KOT प्रिंट हुई। 🪑`);
            await handlePrintReceiptDirect({ ...finalOrderForKot, items: newlyAddedKotItems, billNumber, tokenNumber: token, fulfillmentType: 'table' }, true);
          } else {
            toast.success(`टेबल ${tableNumber} अपडेट! कोई नया आइटम नहीं जुड़ा।`);
          }
        }
      } else {
        // नया टेबल ऑर्डर: पहले चेक करें किसी दूसरे स्टाफ ने अभी-अभी इसी टेबल पर ऑर्डर तो नहीं बनाया
        if (navigator.onLine) {
          const existingSnap = await getDocs(
            query(
              collection(db, "orders"),
              where("fulfillmentType", "==", "table"),
              where("tableNumber", "==", tableNumber),
              where("status", "==", "unsettled"),
              limit(1)
            )
          );
          if (!existingSnap.empty) {
            toast.error(`⚠️ ${tableNumber} पर किसी अन्य स्टाफ ने अभी ऑर्डर शुरू किया है! कृपया Tables टैब से उसे खोलें।`);
            setIsSubmittingOrder(false);
            return;
          }
        }

        const generated = await getNextBillAndTokenAtomic();
        billNumber = generated.billNumber;
        token = generated.tokenNumber;

        const orderObj = {
          billNumber,
          tokenNumber: token,
          customerName: customerName || "Walk-in Guest",
          customerPhone: customerPhone ? `+91${getSanitizedPhone(customerPhone)}` : "",
          items: cart,
          subtotal,
          discountType,
          discountValue,
          discountAmount: discountAmt,
          gstRate: gstEnabled ? gstRate : 0,
          gstAmount: getGstAmountCalculated(),
          deliveryFee: 0,
          total: finalTotal,
          timestamp: new Date(),
          status: 'unsettled',
          paymentSettled: false,
          fulfillmentType: 'table',
          deliveryArea: "",
          tableNumber: tableNumber,
          paymentMethod,
          source: 'PC_POS',
          createdById: currentUser?.id || currentUser?.pin || 'staff',
          createdByName: currentUser?.name || 'Staff',
          lastUpdatedBy: currentUser?.name || 'Staff',
          terminalId,
          address: '',
          upiId: upiIdConfig,
          guests: {
            men: Number(guestMen) || 0,
            women: Number(guestWomen) || 0,
            kids: Number(guestKids) || 0,
            total: (Number(guestMen) || 0) + (Number(guestWomen) || 0) + (Number(guestKids) || 0)
          }
        };

        if (navigator.onLine) {
          const docRef = await addDoc(collection(db, "orders"), orderObj);
          setLiveOrders(prev => [{ id: docRef.id, ...orderObj }, ...prev]);
        } else {
          try {
            const offlineQueue = JSON.parse(localStorage.getItem("bb_pos_offline_orders_queue") || "[]");
            offlineQueue.push(orderObj);
            localStorage.setItem("bb_pos_offline_orders_queue", JSON.stringify(offlineQueue));
          } catch (e) {
            toast.error("Offline storage full! Please connect to internet.");
          }
          setLiveOrders(prev => [{ id: `offline_${Date.now()}`, ...orderObj }, ...prev]);
        }

        triggerBeep('success');
        toast.success(`टेबल ${tableNumber} पर बिल सेव हुआ व KOT निकल गई! 🪑`);

        if (kotEnabled) {
          await handlePrintReceiptDirect(orderObj, true);
        }
      }

      // Reset state & default pickup
      setCart([]); 
      setCustomerPhone(''); 
      setGuestMen('');
      setGuestWomen('');
      setGuestKids('');
      setCustomerName(''); 
      setCartCustSearchInput('');  // <--- यह लाइन जोड़ें
      setAddress('');
      setDiscountValue(0); 
      setIsDiscountOpen(false);
      setIsRedeemingPoints(false); 
      setPointsToRedeem(0);
      setCashTendered('');
      setFulfillmentType('pickup');
      setTableNumber('Table 1');
      setApplyDeliveryFee(false);
      setApplyPackingCharge(false); // 👈 अगले बिल के लिए पैकिंग चार्ज रीसेट
      setActiveEditingOrderId(null);
      setActiveEditingBillNumber(null);
      setActiveEditingOriginalItems([]);
      setActiveEditingPreviousOrder(null); // 👈 रीसेट
      localStorage.removeItem("bb_pos_saved_cart_pc");
      setTimeout(() => searchInputRef.current?.focus(), 60);

   } catch (err: any) {
      if (err?.message === "ALREADY_SETTLED") {
        toast.error("⚠️ यह टेबल बिल दूसरे काउंटर से पहले ही Settle हो चुका है!");
      } else {
        toast.error("Failed to save table order");
      }
    } finally {
      setIsSubmittingOrder(false);
    }
  };

 // 👉 NEW: Stock Checker (चेक करें कि कच्चा माल है या नहीं)
 // 👉 UPDATE: स्टॉक चेकर में Variant को जोड़ा गया (ताकि Half/Full की अलग-अलग वार्निंग आए)
 // 👉 UPDATE: स्टॉक चेकर में Fulfillment Type (Table/Parcel) को जोड़ा गया 
  const checkStockAvailability = (product: any, qtyToAdd: number, variantSize?: string, currentFulfillmentType?: string) => {
    if (!product || !product.recipe || !Array.isArray(product.recipe)) return { isOk: true };

    const cartUsage: any = {};
    cart.forEach(cItem => {
      const p = products.find(x => x.id === cItem.id);
      if (p && p.recipe) {
        p.recipe.forEach((r: any) => {
          if (!r.variant || r.variant === 'All' || r.variant === cItem.size) {
            // 👉 NEW: Parcel/Table चेक (कार्ट में मौजूद आइटम के लिए)
            if (r.orderType === 'Parcel' && currentFulfillmentType === 'table') return;
            if (r.orderType === 'Table' && currentFulfillmentType !== 'table') return;

            cartUsage[r.rawId] = (cartUsage[r.rawId] || 0) + (r.qty * cItem.quantity);
          }
        });
      }
    });

    for (const r of product.recipe) {
      if (!r.variant || r.variant === 'All' || r.variant === variantSize) {
        // 👉 NEW: Parcel/Table चेक (नये जुड़ने वाले आइटम के लिए)
        if (r.orderType === 'Parcel' && currentFulfillmentType === 'table') continue;
        if (r.orderType === 'Table' && currentFulfillmentType !== 'table') continue;

        const rawItem = rawMaterials.find(rm => rm.id === r.rawId);
        if (rawItem) {
          const needed = (cartUsage[r.rawId] || 0) + (r.qty * qtyToAdd);
          if (needed > Number(rawItem.stock)) {
            return { isOk: false, name: rawItem.name, stock: rawItem.stock, unit: rawItem.unit };
          }
        }
      }
    }
    return { isOk: true };
  };

  // 👉 NEW: Merge Table (टेबल जोड़ने का फंक्शन)
  const handleMergeTableConfirm = async () => {
    if (!tableMergeSourceOrder || !tableMergeTargetOrderId) return;
    const targetOrder = activeTableOrders.find(o => o.id === tableMergeTargetOrderId);
    if (!targetOrder) return;

    const toastId = toast.loading(`टेबल ${tableMergeSourceOrder.tableNumber} को ${targetOrder.tableNumber} में जोड़ा जा रहा है...`);
    try {
      const combinedItems = [...targetOrder.items];
      tableMergeSourceOrder.items.forEach((sItem: any) => {
        // ID क्लैश न हो इसलिए मर्ज टैग लगा दें
        combinedItems.push({...sItem, cartItemId: sItem.cartItemId + `_merged_${Date.now()}`});
      });

      const newSubtotal = combinedItems.reduce((acc, i) => acc + (Number(i.price) * Number(i.quantity)), 0);
      const newGstAmt = gstEnabled ? Number(((newSubtotal * gstRate) / 100).toFixed(2)) : 0;
      const newTotal = newSubtotal + newGstAmt - (Number(targetOrder.discountAmount) || 0);

      await updateDoc(doc(db, "orders", targetOrder.id), {
        items: combinedItems,
        subtotal: newSubtotal,
        gstAmount: newGstAmt,
        total: newTotal,
        lastUpdated: new Date()
      });

      await deleteDoc(doc(db, "orders", tableMergeSourceOrder.id));

      toast.dismiss(toastId);
      toast.success(`दोनों टेबल सफलतापूर्वक मर्ज (Merge) हो गईं! ✅`);
      setIsTableMergeModalOpen(false);
      setTableMergeSourceOrder(null);
      setTableMergeTargetOrderId('');
    } catch (error) {
      toast.dismiss(toastId);
      toast.error("टेबल मर्ज करने में त्रुटि आई!");
    }
  };

 // 👉 NEW: Table Transfer (टेबल बदलने का फंक्शन)
  const handleTransferTableConfirm = async () => {
    if (!tableTransferSourceOrder || !tableTransferTarget) return;
    const toastId = toast.loading(`टेबल ${tableTransferSourceOrder.tableNumber} से ${tableTransferTarget} पर शिफ़्ट हो रही है...`);
    try {
      await updateDoc(doc(db, "orders", tableTransferSourceOrder.id), {
        tableNumber: tableTransferTarget,
        lastUpdated: new Date()
      });
      toast.dismiss(toastId);
      toast.success(`टेबल सफलतापूर्वक बदल दी गई! (${tableTransferSourceOrder.tableNumber} ➡️ ${tableTransferTarget}) ✅`);
      setIsTableTransferModalOpen(false);
      setTableTransferSourceOrder(null);
      setTableTransferTarget('');
    } catch (error) {
      toast.dismiss(toastId);
      toast.error("टेबल बदलने में त्रुटि आई!");
    }
  };

  // Final Checkout & Bill Print: Saved as 'unsettled' until settled in Daily Bills tab!
const handleFinalCheckoutAndPrintBill = async () => {
    if (cart.length === 0 || isSubmittingOrder) return;
    setIsSubmittingOrder(true);

    const subtotal = getCartSubtotal();
    const finalTotal = getTotalBillPrice();
    const discountAmt = getCalculatedDiscountAmount();
    const cleanPhone = getSanitizedPhone(customerPhone);

    let earned = cleanPhone.length === 10 ? Math.floor(subtotal / 100) : 0;
    const redeemed = isRedeemingPoints ? pointsToRedeem : 0;

    try {
      let billNumber: number | string = activeEditingBillNumber || '';
      let token: number | string = activeEditingPreviousOrder?.tokenNumber || '';
      let generatedOfflineFlag = !navigator.onLine;

      if (!billNumber || !token) {
        const generated = await getNextBillAndTokenAtomic();
        if (!billNumber) billNumber = generated.billNumber;
        if (!token) token = generated.tokenNumber;
        if (generated.generatedOffline) generatedOfflineFlag = true;
      }

      let gamePtsDeductedOffline = Math.min(redeemed, customerGamePoints);
      let loyPtsDeductedOffline = redeemed - gamePtsDeductedOffline;
      let remainingPts = Math.max(0, customerPoints - loyPtsDeductedOffline) + earned;
      let remainingGamePts = customerGamePoints - gamePtsDeductedOffline;

      let prevOrderData: any = activeEditingPreviousOrder;
      if (activeEditingOrderId && navigator.onLine && !generatedOfflineFlag) {
        try {
          const prevSnap = await promiseWithTimeout(getDoc(doc(db, "orders", activeEditingOrderId)), 1500);
          if (prevSnap.exists()) {
            prevOrderData = { id: prevSnap.id, ...prevSnap.data() };
          }
        } catch (e) {}
      }

      const prevOrderPhone = prevOrderData?.customerPhone ? getSanitizedPhone(prevOrderData.customerPhone) : '';
      const wasPrevOrderProcessed = Boolean(
        prevOrderData &&
        (prevOrderData.pointsProcessed ||
          prevOrderData.pointsEarned !== undefined ||
          prevOrderData.status === 'completed' ||
          prevOrderData.paymentSettled)
      );

      if (wasPrevOrderProcessed && prevOrderPhone.length === 10 && prevOrderPhone !== cleanPhone && navigator.onLine && !generatedOfflineFlag) {
        try {
          const oldUserRef = doc(db, "customer_points", prevOrderPhone);
          const oldUserSnap = await promiseWithTimeout(getDoc(oldUserRef), 1500);
          if (oldUserSnap.exists()) {
            const oldU = oldUserSnap.data();
            const oldBillTotal = Number(prevOrderData.total) || 0;
            const oldBillEarned = Number(prevOrderData.pointsEarned) || 0;
            const oldBillRedeemed = Number(prevOrderData.pointsRedeemed) || 0;
            await promiseWithTimeout(
              setDoc(oldUserRef, {
                totalSpent: Math.max(0, (Number(oldU.totalSpent) || 0) - oldBillTotal),
                totalVisits: Math.max(0, (Number(oldU.totalVisits) || 0) - 1),
                points: Math.max(0, (Number(oldU.points) || 0) - oldBillEarned + oldBillRedeemed)
              }, { merge: true }),
              1500
            );
          }
        } catch (e) {}
      }

      if (cleanPhone.length === 10) {
        let canUseCloudCustomer = navigator.onLine && !generatedOfflineFlag;
        let userDocData: any = null;
        const userRef = doc(db, "customer_points", cleanPhone);

        if (canUseCloudCustomer) {
          try {
            const userDoc = await promiseWithTimeout(getDoc(userRef), 2000);
            if (userDoc.exists()) userDocData = userDoc.data();
          } catch (e) {
            canUseCloudCustomer = false;
          }
        }

        if (canUseCloudCustomer) {
          const prevPoints = Number(userDocData?.points) || 0;
          const prevGamePoints = Number(userDocData?.gamePoints) || 0;
          const prevSpent = Number(userDocData?.totalSpent) || 0;
          const prevVisits = Number(userDocData?.totalVisits) || 0;
          const isSameCustomerReEdit = wasPrevOrderProcessed && prevOrderPhone === cleanPhone;

          let newSpent = prevSpent + finalTotal;
          let newVisits = prevVisits + 1;

          if (isSameCustomerReEdit) {
            const oldTotal = Number(prevOrderData.total) || 0;
            const oldEarned = Number(prevOrderData.pointsEarned) || 0;
            const oldRedeemed = Number(prevOrderData.pointsRedeemed) || 0;
            const spentBeforeOldBill = Math.max(0, prevSpent - oldTotal);
            newSpent = spentBeforeOldBill + finalTotal;
            earned = Math.floor(newSpent / 100) - Math.floor(spentBeforeOldBill / 100);
            const gamePtsDeducted = Math.min(redeemed, prevGamePoints);
            const loyPtsDeducted = redeemed - gamePtsDeducted;
            const rolledBackPoints = prevPoints - oldEarned + oldRedeemed;
            remainingPts = Math.max(0, rolledBackPoints - loyPtsDeducted) + Math.max(0, earned);
            remainingGamePts = prevGamePoints - gamePtsDeducted;
            newVisits = prevVisits;
          } else {
            earned = Math.floor(newSpent / 100) - Math.floor(prevSpent / 100);
            const gamePtsDeducted = Math.min(redeemed, prevGamePoints);
            const loyPtsDeducted = redeemed - gamePtsDeducted;
            remainingPts = Math.max(0, prevPoints - loyPtsDeducted) + Math.max(0, earned);
            remainingGamePts = prevGamePoints - gamePtsDeducted;
          }

          const updatedCustomerData = {
            name: customerName || "Walk-in Guest",
            phone: cleanPhone,
            points: remainingPts,
            gamePoints: remainingGamePts,
            totalSpent: newSpent,
            totalVisits: newVisits,
            lastBillNumber: billNumber,
            lastBillAmount: finalTotal,
            lastActive: new Date().toISOString()
          };

          try {
            await promiseWithTimeout(setDoc(userRef, updatedCustomerData, { merge: true }), 2000);
          } catch (e) {
            const custQueue = JSON.parse(localStorage.getItem("bb_pos_offline_customers_queue") || "[]");
            const filtered = custQueue.filter((c: any) => c.phone !== cleanPhone);
            filtered.push(updatedCustomerData);
            localStorage.setItem("bb_pos_offline_customers_queue", JSON.stringify(filtered));
          }
        } else {
          const offlineCustomerData = {
            name: customerName || "Walk-in Guest",
            phone: cleanPhone,
            points: remainingPts,
            gamePoints: remainingGamePts,
            lastBillNumber: billNumber,
            lastBillAmount: finalTotal,
            lastActive: new Date().toISOString()
          };
          const custQueue = JSON.parse(localStorage.getItem("bb_pos_offline_customers_queue") || "[]");
          const filtered = custQueue.filter((c: any) => c.phone !== cleanPhone);
          filtered.push(offlineCustomerData);
          localStorage.setItem("bb_pos_offline_customers_queue", JSON.stringify(filtered));
        }
      } else {
        remainingPts = Math.max(0, customerPoints - redeemed) + earned;
      }

      const clientOrderId = activeEditingOrderId || `POS_${terminalId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const orderObj: any = {
        clientOrderId,
        billNumber,
        tokenNumber: token,
        customerName: customerName || "Walk-in Guest",
        customerPhone: cleanPhone ? `+91${cleanPhone}` : "",
        items: cart,
        subtotal,
        discountType,
        discountValue,
        discountAmount: discountAmt,
        gstRate: gstEnabled ? gstRate : 0,
        gstAmount: getGstAmountCalculated(),
        deliveryFee: getDeliveryCharge(),
        packingCharge: getPackingCharge(),
        total: finalTotal,
        timestamp: new Date(),
        status: 'unsettled',
        paymentSettled: false,
        fulfillmentType,
        deliveryArea: fulfillmentType === "delivery" ? selectedArea.name : "",
        tableNumber: fulfillmentType === 'table' ? tableNumber : '',
        paymentMethod,
        splitCashAmount: paymentMethod === 'split' ? splitCashAmount : 0,
        splitUpiAmount: paymentMethod === 'split' ? splitUpiAmount : 0,
        source: 'PC_POS',
        createdById: activeEditingPreviousOrder?.createdById || currentUser?.id || currentUser?.pin || 'staff',
        createdByName: activeEditingPreviousOrder?.createdByName || currentUser?.name || 'Staff',
        lastUpdatedBy: currentUser?.name || 'Staff',
        terminalId: activeEditingPreviousOrder?.terminalId || terminalId,
        lastUpdatedTerminal: terminalId,
        address,
        pointsEarned: earned,
        pointsRedeemed: redeemed,
        pointsDiscount: redeemed,
        remainingPoints: remainingPts,
        customerPoints: remainingPts,
        upiId: upiIdConfig,
        promoCodeUsed: appliedPromoName || null,
        pointsProcessed: true,
        stockProcessed: false,
        guests: {
          men: Number(guestMen) || 0,
          women: Number(guestWomen) || 0,
          kids: Number(guestKids) || 0,
          total: (Number(guestMen) || 0) + (Number(guestWomen) || 0) + (Number(guestKids) || 0)
        }
      };

      const saveOrderOfflineQueue = () => {
        try {
          const cachedQueue = JSON.parse(localStorage.getItem("bb_pos_offline_orders_queue") || "[]");
          const filtered = cachedQueue.filter((o: any) => o.clientOrderId !== clientOrderId);
          filtered.push({ ...orderObj, id: clientOrderId, isOfflinePending: true });
          localStorage.setItem("bb_pos_offline_orders_queue", JSON.stringify(filtered));
        } catch (e) {
          toast.error("Offline storage full! Please connect to internet.");
        }
      };

      if (activeEditingOrderId) {
        let updatedOnline = false;
        if (navigator.onLine && !generatedOfflineFlag) {
          try {
            await promiseWithTimeout(updateDoc(doc(db, "orders", activeEditingOrderId), orderObj), 2500);
            updatedOnline = true;
          } catch (e) {}
        }
        if (!updatedOnline) {
          queueOfflineUpdate("orders", activeEditingOrderId, orderObj, 'update');
        }
        setLiveOrders(prev => prev.map(o => o.id === activeEditingOrderId ? { id: o.id, ...orderObj } : o));
      } else {
        let savedOnline = false;
        if (navigator.onLine && !generatedOfflineFlag) {
          try {
            await promiseWithTimeout(setDoc(doc(db, "orders", clientOrderId), orderObj, { merge: true }), 2500);
            savedOnline = true;
          } catch (e) {}
        }
        if (!savedOnline) {
          saveOrderOfflineQueue();
          toast("ऑफलाइन मोड में बिल सेव व प्रिंट हो रहा है ⚡", { icon: '💾' });
        }
        setLiveOrders(prev => [{ id: clientOrderId, ...orderObj, isOfflinePending: !savedOnline }, ...prev]);
      }

      triggerBeep('success');
      if (cleanPhone && cleanPhone.length === 10) {
        setRecentCartCustomers(prev => {
          const filtered = prev.filter(c => c.phone !== cleanPhone);
          const next = [{ name: customerName || "Guest", phone: cleanPhone }, ...filtered].slice(0, 10);
          localStorage.setItem("bb_pos_recent_customers", JSON.stringify(next));
          return next;
        });
      }

      // Print Customer Bill 
      await handlePrintReceiptDirect(orderObj, false);

      if (kotEnabled && (fulfillmentType === 'pickup' || fulfillmentType === 'delivery')) {
        toast.success(`Kitchen KOT प्रिंट हो रही है... 🖨️`);
        await handlePrintReceiptDirect(orderObj, true);
      }

      fetchAllCustomers();

      const tenderedAmt = Number(cashTendered) || 0;
      if (cashTenderEnabled && paymentMethod === 'cash' && tenderedAmt > finalTotal) {
         setCompletedOrderChange({
           total: finalTotal,
           tendered: tenderedAmt,
           change: tenderedAmt - finalTotal
         });
      }

      toast.success(`बिल #${billNumber} प्रिंट हुआ! (Daily Bills से सेटल करें)`);
      setCart([]);
      setCustomerPhone('');
      setGuestMen('');
      setGuestWomen('');
      setGuestKids('');
      setCustomerName('');
      setCartCustSearchInput('');
      setCustomerGamePoints(0);
      setAddress('');
      setCustomerPoints(0);
      setDiscountValue(0);
      setIsDiscountOpen(false);
      setShowNewCustForm(false);
      setIsRedeemingPoints(false);
      setPointsToRedeem(0);
      setCashTendered('');
      setAppliedPromoName(null);
      setPromoCouponInput('');
      setFulfillmentType('pickup');
      setTableNumber('Table 1');
      setApplyDeliveryFee(false);
      setApplyPackingCharge(false);
      setActiveEditingOrderId(null);
      setActiveEditingBillNumber(null);
      setActiveEditingOriginalItems([]);
      setActiveEditingPreviousOrder(null);
      localStorage.removeItem("bb_pos_saved_cart_pc");
      setTimeout(() => searchInputRef.current?.focus(), 80);
    } catch (err) {
      toast.error("Checkout failed");
    } finally {
      setIsSubmittingOrder(false);
    }
  };
  // Past Bill Re-Edit Logic
  const handleReEditOrder = (order: any) => {
    triggerBeep('tap');
    if (!window.confirm(`क्या आप बिल #${order.billNumber} को फिर से एडिट करना चाहते हैं? (यह बिल वापस काउंटर पर चला जाएगा)`)) return;

    setActiveEditingOrderId(order.id);
    setActiveEditingBillNumber(order.billNumber);
    setActiveEditingPreviousOrder(order); // 👈 पुराने बिल का डेटा सेव किया
    setActiveEditingOriginalItems(order.items ? JSON.parse(JSON.stringify(order.items)) : []);
    setCart(order.items || []);
    
   setCustomerName(order.customerName || '');
    const cleanPhone = order.customerPhone ? String(order.customerPhone).replace(/\D/g, '').slice(-10) : '';
    setCustomerPhone(cleanPhone);
    if (cleanPhone.length === 10) {
      setCartCustSearchInput(`${order.customerName || 'Guest'} - ${cleanPhone}`);
      searchCustomerByExactPhone(cleanPhone); // Fetch latest profile/points
    } else {
      setCartCustSearchInput(order.customerName && order.customerName !== 'Walk-in Guest' ? order.customerName : '');
    }
    
    setAddress(order.address || '');
    setFulfillmentType(order.fulfillmentType || 'pickup');
    setTableNumber(order.tableNumber || 'Table 1');
    setPaymentMethod(order.paymentMethod || 'cash');

    // 👉 FIX 1: Packing & Delivery Charge Restore Logic
    if (order.packingCharge > 0) {
      setApplyPackingCharge(true);
      setPackingCharge(order.packingCharge);
    } else {
      setApplyPackingCharge(false);
      setPackingCharge(10);
    }

    if (order.deliveryFee > 0) {
      setApplyDeliveryFee(true);
      setCustomDeliveryFee(order.deliveryFee);
    } else {
      setApplyDeliveryFee(false);
      setCustomDeliveryFee(20);
    }

    if (order.discountValue && order.discountValue > 0) {
      setDiscountValue(order.discountValue);
      setDiscountType(order.discountType || 'amount');
      setIsDiscountOpen(true);
    } else {
      setDiscountValue(0);
      setIsDiscountOpen(false);
    }

    setActiveTab('billing');
    toast.success(`Bill #${order.billNumber} एडिट मोड में खुल गया है! 🛒`);
    setTimeout(() => searchInputRef.current?.focus(), 80);
  };
  // 👉 NEW: Auto-deduct Raw Material Inventory (जब बिल चुकता होता है तो स्टॉक काटें)
 // 👉 UPDATE: अब स्टॉक Variant (Half/Full) के हिसाब से कटेगा
  const deductInventoryForItems = async (itemsToDeduct: any[], orderFulfillmentType?: string) => {
    if (!navigator.onLine || !itemsToDeduct || itemsToDeduct.length === 0) return;
    try {
      const batch = writeBatch(db);
      const deductMap: any = {};
      
      itemsToDeduct.forEach(cartItem => {
        const prod = products.find(p => p.id === cartItem.id);
        if (prod && prod.recipe && Array.isArray(prod.recipe)) {
          prod.recipe.forEach((rec: any) => {
            if (!rec.variant || rec.variant === 'All' || rec.variant === cartItem.size) {
              
              // 👉 NEW: Parcel/Table चेक (माल घटाते समय)
              if (rec.orderType === 'Parcel' && orderFulfillmentType === 'table') return;
              if (rec.orderType === 'Table' && orderFulfillmentType !== 'table') return;

              if (!deductMap[rec.rawId]) deductMap[rec.rawId] = 0;
              deductMap[rec.rawId] += rec.qty * cartItem.quantity;
            }
          });
        }
      });

      for (const [rawId, totalQty] of Object.entries(deductMap)) {
        batch.update(doc(db, "raw_materials", rawId), { 
          stock: increment(-Number(totalQty)),
          totalConsumed: increment(Number(totalQty)) // 👉 NEW: इस्तेमाल हुए माल का हिसाब रखने के लिए
        });
      }
      await batch.commit();
    } catch (e) {
      console.error("Inventory deduction failed", e);
    }
  };

 // Quick Settle Action (From Daily Bills Tab)
 const handleQuickSettleOrder = async (orderId: string, pMethod: 'cash' | 'upi' | 'due' | 'split') => {
    const checkOrder = liveOrders.find(o => o.id === orderId);
    if (checkOrder && checkOrder.paymentSettled) return toast.error("यह बिल पहले ही सेटल हो चुका है!");

    // 👉 Multi-User Check: ऑनलाइन होने पर ताज़ा स्टेटस चेक करें
    if (navigator.onLine) {
      const freshSnap = await getDoc(doc(db, "orders", orderId));
      if (freshSnap.exists() && freshSnap.data().paymentSettled) {
        return toast.error("⚠️ यह बिल दूसरे काउंटर से पहले ही सेटल हो चुका है!");
      }
    }

    triggerBeep('tap');
    const toastId = toast.loading(`Settling bill via ${pMethod.toUpperCase()}...`);
    try {
      let updatePayload: any = {
        status: 'completed',
        paymentSettled: true,
        paymentMethod: pMethod,
        settledAt: new Date(),
        settledById: currentUser?.id || currentUser?.pin || 'staff',
        settledByName: currentUser?.name || 'Staff',
        settledTerminalId: terminalId
      };
      
      const orderToSettle = liveOrders.find(o => o.id === orderId);
      
      if (orderToSettle) {
        // 1. Stock Deduction
        if (orderToSettle.items && !orderToSettle.stockProcessed) {
          await deductInventoryForItems(orderToSettle.items, orderToSettle.fulfillmentType);
          updatePayload.stockProcessed = true;
        }

        // 2. 👉 NEW: Loyalty Points Logic (अब यहाँ से भी पॉइंट्स जुड़ेंगे!)
        if (orderToSettle.customerPhone && !orderToSettle.pointsProcessed) {
           const cleanPhone = String(orderToSettle.customerPhone).replace(/\D/g, '').slice(-10);
           if (cleanPhone.length === 10 && navigator.onLine) {
             const userRef = doc(db, "customer_points", cleanPhone);
             const userDoc = await getDoc(userRef);
             
             let prevPoints = 0; let prevSpent = 0; let prevVisits = 0;
             if (userDoc.exists()) {
               const data = userDoc.data();
               prevPoints = Number(data.points) || 0;
               prevSpent = Number(data.totalSpent) || 0;
               prevVisits = Number(data.totalVisits) || 0;
             }

            // --- इस हिस्से को बदलें ---
const foodSubtotal = Number(orderToSettle.subtotal) || 0; // पॉइंट्स के लिए केवल फूड वैल्यू
const actualBillTotal = Number(orderToSettle.total) || 0; // बिल की पूरी राशि (प्रिंट के लिए)

const newSpent = prevSpent + foodSubtotal; 
const earned = Math.floor(newSpent / 100) - Math.floor(prevSpent / 100);
const remainingPts = prevPoints + earned;

await setDoc(userRef, {
  name: orderToSettle.customerName || "Walk-in Guest",
  phone: cleanPhone,
  points: remainingPts,
  totalSpent: newSpent,
  totalVisits: prevVisits + 1,
  lastBillNumber: orderToSettle.billNumber,
  lastBillAmount: actualBillTotal, // ✅ यहाँ अब 'actualBillTotal' उपयोग होगा
  lastActive: new Date().toISOString()
}, { merge: true });

             updatePayload.pointsEarned = earned;
             updatePayload.remainingPoints = remainingPts;
             updatePayload.pointsProcessed = true;
             
             fetchAllCustomers(); // UI Refresh
           }
        }
      }

     // 👉 Offline Support for Quick Settle
      if (navigator.onLine) {
        await updateDoc(doc(db, "orders", orderId), updatePayload);
      } else {
        queueOfflineUpdate("orders", orderId, updatePayload, 'update');
      }
      
      setLiveOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...updatePayload } : o));
      toast.dismiss(toastId);
      toast.success(`बिल सेटल हुआ [${pMethod.toUpperCase()}] और आज की बिक्री में जुड़ गया! ✅`);
      triggerBeep('success');
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("सेटलमेंट विफल रहा");
    }
  };
// 🟢 WhatsApp Digital Receipt Generator (Real Receipt Image + Auto Copy + Order/Map/Review Links)
  const generateDigitalReceiptBlob = async (ord: any, cleanPhone: string): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const W = 560;
    const pad = 28;
    const contentW = W - pad * 2;

    const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    const wrapLines = (text: string, maxWidth: number, font: string): string[] => {
      ctx.font = font;
      const words = String(text || '').split(' ');
      const lines: string[] = [];
      let current = '';
      for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
      return lines.length > 0 ? lines : [''];
    };

    // तारीख व समय
    let billDate = new Date();
    if (ord.timestamp?.toDate) billDate = ord.timestamp.toDate();
    else if (ord.timestamp?.seconds) billDate = new Date(ord.timestamp.seconds * 1000);
    else if (ord.timestamp) billDate = new Date(ord.timestamp);
    const dateStr = billDate.toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true
    });

    const subtotalVal = ord.subtotal !== undefined
      ? Number(ord.subtotal)
      : ord.items.reduce((acc: number, i: any) => acc + (Number(i.price) * Number(i.quantity)), 0);

    const isPaid = Boolean(ord.status === 'completed' || ord.paymentSettled);
    const isDue = ord.paymentMethod === 'due';

    // पहले से ऊँचाई (Height) मापें
    const addrLines = storeAddressConfig ? wrapLines(storeAddressConfig, contentW - 20, '500 13px "Segoe UI", Arial, sans-serif') : [];
    const custAddrLines = ord.address ? wrapLines(`Address: ${ord.address}`, contentW - 24, '500 12px "Segoe UI", Arial, sans-serif') : [];

    const measuredItems = ord.items.map((item: any, idx: number) => {
      const nameLines = wrapLines(`${idx + 1}. ${item.name}`, 270, '600 14px "Segoe UI", Arial, sans-serif');
      const noteLines = item.note ? wrapLines(item.note, 260, 'italic 11px "Segoe UI", Arial, sans-serif') : [];
      const rowH = Math.max(30, nameLines.length * 18 + noteLines.length * 15 + 14);
      return { item, nameLines, noteLines, rowH };
    });

    const itemsTotalH = measuredItems.reduce((sum: number, m: any) => sum + m.rowH, 0);

    let extraChargesCount = 1; // Subtotal
    if (Number(ord.discountAmount) > 0) extraChargesCount++;
    if (Number(ord.pointsRedeemed) > 0) extraChargesCount++;
    if (Number(ord.gstAmount) > 0) extraChargesCount++;
    if (Number(ord.deliveryFee) > 0) extraChargesCount++;
    if (Number(ord.packingCharge) > 0) extraChargesCount++;

    const hasLoyalty = Number(ord.pointsEarned) > 0 || ord.remainingPoints !== undefined;

    // QR Code इमेज तैयार करें (अगर टोटल > 0 है)
    let qrImg: HTMLImageElement | null = null;
    if (Number(ord.total) > 0 && upiIdConfig) {
      try {
        const upiStr = `upi://pay?pa=${ord.upiId || upiIdConfig}&pn=${encodeURIComponent(storeNameConfig || 'Bum Bum Cafe')}&am=${ord.total}&cu=INR&tn=Bill-${ord.billNumber || 'Order'}`;
        const qrDataUrl = await QRCode.toDataURL(upiStr, { width: 130, margin: 1 });
        qrImg = await new Promise<HTMLImageElement | null>((res) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = () => res(null);
          img.src = qrDataUrl;
        });
      } catch (e) {}
    }

    const headerH = 95 + addrLines.length * 18;
    const metaBoxH = 105 + (custAddrLines.length > 0 ? custAddrLines.length * 16 + 6 : 0);
    const tableHeaderH = 34;
    const summaryH = extraChargesCount * 24 + 92;
    const loyaltyH = hasLoyalty ? 58 : 0;
    const qrH = qrImg ? 165 : 0;
    const footerH = 160;

    const totalH = headerH + metaBoxH + tableHeaderH + itemsTotalH + summaryH + loyaltyH + qrH + footerH;
    canvas.width = W;
    canvas.height = totalH;

    // बैकग्राउंड
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, totalH);

    // ऊपर की ऑरेंज पट्टी
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, W, 10);

    let y = 44;

    // 1. कैफे का नाम व पता
    ctx.fillStyle = '#111827';
    ctx.font = '900 26px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((storeNameConfig || 'BUM BUM CAFE').toUpperCase(), W / 2, y);
    y += 22;

    ctx.fillStyle = '#4b5563';
    ctx.font = '500 13px "Segoe UI", Arial, sans-serif';
    addrLines.forEach((line) => {
      ctx.fillText(line, W / 2, y);
      y += 18;
    });

    if (storePhoneConfig) {
      ctx.fillStyle = '#374151';
      ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Ph: ${storePhoneConfig}`, W / 2, y);
      y += 18;
    }

    y += 10;

    // 2. DIGITAL RECEIPT हेडर और PAID/DUE बैज
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(W - pad, y);
    ctx.stroke();
    y += 24;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = '800 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText('DIGITAL RECEIPT', pad, y);

    const badgeText = isPaid ? 'PAID' : isDue ? 'UDHAR / DUE' : 'UNSETTLED';
    const badgeBg = isPaid ? '#dcfce7' : isDue ? '#fee2e2' : '#fef3c7';
    const badgeColor = isPaid ? '#15803d' : isDue ? '#b91c1c' : '#b45309';
    ctx.font = '800 12px "Segoe UI", Arial, sans-serif';
    const badgeW = ctx.measureText(badgeText).width + 24;
    drawRoundedRect(W - pad - badgeW, y - 18, badgeW, 24, 6);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    ctx.fillStyle = badgeColor;
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, W - pad - badgeW / 2, y - 2);

    y += 16;

    // 3. बिल और कस्टमर डिटेल बॉक्स
    drawRoundedRect(pad, y, contentW, metaBoxH - 16, 12);
    ctx.fillStyle = '#f9fafb';
    ctx.fill();
    ctx.strokeStyle = '#e5e7eb';
    ctx.stroke();

    let my = y + 22;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6b7280';
    ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Bill No:', pad + 14, my);
    ctx.fillStyle = '#111827';
    ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`#${ord.billNumber ?? 'N/A'}`, pad + 70, my);

    if (ord.tokenNumber) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#6b7280';
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Token: ${ord.tokenNumber}`, W - pad - 14, my);
    }

    my += 21;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6b7280';
    ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Date: ${dateStr}`, pad + 14, my);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ea580c';
    ctx.font = '800 12px "Segoe UI", Arial, sans-serif';
    const typeLabel = `${(ord.fulfillmentType || 'pickup').toUpperCase()}${ord.tableNumber ? ` (${ord.tableNumber})` : ''}`;
    ctx.fillText(typeLabel, W - pad - 14, my);

    my += 21;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Customer: ${ord.customerName || 'Walk-in Guest'}${cleanPhone ? ` (${cleanPhone})` : ''}`, pad + 14, my);

    if (custAddrLines.length > 0) {
      my += 18;
      ctx.fillStyle = '#4b5563';
      ctx.font = '500 12px "Segoe UI", Arial, sans-serif';
      custAddrLines.forEach((line) => {
        ctx.fillText(line, pad + 14, my);
        my += 16;
      });
    }

    y += metaBoxH;

    // 4. आइटम्स की टेबल हेडिंग
    drawRoundedRect(pad, y, contentW, tableHeaderH, 8);
    ctx.fillStyle = '#1f2937';
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 12px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('ITEM', pad + 12, y + 21);
    ctx.textAlign = 'center';
    ctx.fillText('QTY', pad + 315, y + 21);
    ctx.textAlign = 'right';
    ctx.fillText('RATE', pad + 405, y + 21);
    ctx.fillText('AMT', W - pad - 12, y + 21);

    y += tableHeaderH;

    // 5. आइटम्स की पंक्तियाँ
    measuredItems.forEach((m: any, idx: number) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f9fafb';
        ctx.fillRect(pad, y, contentW, m.rowH);
      }

      let iy = y + 20;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#111827';
      ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
      m.nameLines.forEach((nl: string) => {
        ctx.fillText(nl, pad + 10, iy);
        iy += 18;
      });

      if (m.noteLines.length > 0) {
        ctx.fillStyle = '#6b7280';
        ctx.font = 'italic 11px "Segoe UI", Arial, sans-serif';
        m.noteLines.forEach((nl: string) => {
          ctx.fillText(nl, pad + 18, iy);
          iy += 15;
        });
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = '#111827';
      ctx.font = '700 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(String(m.item.quantity), pad + 315, y + 20);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#4b5563';
      ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`₹${m.item.price}`, pad + 405, y + 20);

      ctx.fillStyle = '#111827';
      ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`₹${Number(m.item.price) * Number(m.item.quantity)}`, W - pad - 12, y + 20);

      y += m.rowH;
    });

    // डैश्ड लाइन
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#d1d5db';
    ctx.beginPath();
    ctx.moveTo(pad, y + 4);
    ctx.lineTo(W - pad, y + 4);
    ctx.stroke();
    ctx.restore();

    y += 24;

    // 6. टोटल व टैक्स/छूट विवरण
    const drawSummaryRow = (label: string, val: string, color = '#374151') => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#4b5563';
      ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
      ctx.fillText(label, pad + 10, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      ctx.font = '700 14px "Segoe UI", Arial, sans-serif';
      ctx.fillText(val, W - pad - 10, y);
      y += 24;
    };

    drawSummaryRow('Subtotal', `₹${subtotalVal}`);
    if (Number(ord.discountAmount) > 0) {
      drawSummaryRow(`Discount${ord.promoCodeUsed ? ` (${ord.promoCodeUsed})` : ''}`, `-₹${ord.discountAmount}`, '#ea580c');
    }
    if (Number(ord.pointsRedeemed) > 0) {
      drawSummaryRow('Loyalty Points Redeemed', `-₹${ord.pointsRedeemed}`, '#d97706');
    }
    if (Number(ord.gstAmount) > 0) {
      drawSummaryRow(`GST (${ord.gstRate || 0}%)`, `+₹${ord.gstAmount}`, '#dc2626');
    }
    if (Number(ord.deliveryFee) > 0) {
      drawSummaryRow('Delivery Charge', `+₹${ord.deliveryFee}`, '#2563eb');
    }
    if (Number(ord.packingCharge) > 0) {
      drawSummaryRow('Packing Charge', `+₹${ord.packingCharge}`, '#ea580c');
    }

    // GRAND TOTAL बॉक्स
    y += 4;
    drawRoundedRect(pad, y, contentW, 44, 10);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = '900 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText('GRAND TOTAL', pad + 14, y + 28);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#15803d';
    ctx.font = '900 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`₹${ord.total}`, W - pad - 14, y + 29);

    y += 60;

    const payStr = ord.paymentMethod === 'split'
      ? `SPLIT (Cash: ₹${ord.splitCashAmount || 0}, UPI: ₹${ord.splitUpiAmount || 0})`
      : ord.paymentMethod === 'due'
      ? 'UDHARI (DUE)'
      : (ord.paymentMethod || 'CASH').toUpperCase();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#4b5563';
    ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Payment Method: ${payStr}`, W / 2, y);
    y += 20;

    // 7. Loyalty Points बॉक्स
    if (hasLoyalty) {
      drawRoundedRect(pad, y, contentW, 38, 10);
      ctx.fillStyle = '#fffbeb';
      ctx.fill();
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#92400e';
      ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
      const earnedTxt = Number(ord.pointsEarned) > 0 ? `Earned Today: +${ord.pointsEarned} Pts   |   ` : '';
      ctx.fillText(`Loyalty Points -> ${earnedTxt}Balance: ${ord.remainingPoints ?? ord.customerPoints ?? 0} Pts`, W / 2, y + 23);
      y += 54;
    }

    // 8. UPI QR Code
    if (qrImg) {
      y += 6;
      const qrSize = 124;
      ctx.drawImage(qrImg, (W - qrSize) / 2, y, qrSize, qrSize);
      y += qrSize + 18;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#374151';
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillText(`Scan & Pay via UPI (₹${ord.total})`, W / 2, y);
      y += 22;
    }

    // 9. Footer (Online Order + Google Map + Review Box)
    y += 10;
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(W - pad, y);
    ctx.stroke();
    y += 24;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#111827';
    ctx.font = '700 13px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`Thank you for visiting ${storeNameConfig || 'BUM BUM CAFE'}!`, W / 2, y);
    y += 18;
    ctx.fillStyle = '#6b7280';
    ctx.font = '500 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Please visit again!  |  We value your feedback', W / 2, y);

    y += 16;
    drawRoundedRect(pad, y, contentW, 72, 10);
    ctx.fillStyle = '#fff7ed';
    ctx.fill();
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#c2410c';
    ctx.font = '800 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Order Online: https://bb-cafe-app.vercel.app/', W / 2, y + 22);

    ctx.fillStyle = '#1d4ed8';
    ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Google Map: https://maps.app.goo.gl/UBR3p1E66WkbJsSV8', W / 2, y + 43);

    ctx.fillStyle = '#15803d';
    ctx.font = '700 11px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Rate Us 5-Star on Google (Review Link in Message)', W / 2, y + 62);

    return new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  };

// 🟢 1-Click WhatsApp Live Digital Bill Link Sender (No Ctrl+V needed!)
  const handleSendWhatsAppBill = (targetOrder: any = null) => {
    const ord = targetOrder || { customerPhone, customerName, fulfillmentType, items: cart, total: getTotalBillPrice() };
    let clean = getSanitizedPhone(ord.customerPhone || '');
    if (clean.length !== 10) {
      const entered = window.prompt("इस बिल में नंबर सेव नहीं है। कृपया ग्राहक का 10-अंकों का WhatsApp नंबर दर्ज करें:");
      if (!entered) return;
      clean = getSanitizedPhone(entered);
      if (clean.length !== 10) return toast.error("कृपया सही 10-अंकों का मोबाइल नंबर डालें!");
    }

    if (!ord.id || String(ord.id).startsWith('offline_')) {
      return toast.error("यह बिल अभी ऑफ़लाइन है! पहले 'Sync Cloud' करें ताकि Live Digital Bill लिंक बन सके।");
    }

    const receiptUrl = `https://bb-cafe-app.vercel.app/receipt/${ord.id}`;
    const statusLabel = (ord.status === 'completed' || ord.paymentSettled)
      ? 'PAID'
      : (ord.paymentMethod === 'due' ? 'UDHAR / DUE' : 'UNSETTLED');

    const lines = [
      `*${storeNameConfig || 'BUM BUM CAFE'} - Digital Receipt*`,
      `Bill No: *#${ord.billNumber ?? 'N/A'}*  |  Total: *₹${ord.total}* (${statusLabel})`,
      ``,
      `*अपना पूरा Digital Bill देखने व Pay करने के लिए नीचे क्लिक करें:*`,
      receiptUrl,
      ``,
      `*घर बैठे ऑनलाइन ऑर्डर करें (Order Online):*`,
      `https://bb-cafe-app.vercel.app/`,
      ``,
      `*कैफे की लोकेशन (Google Map):*`,
      `https://maps.app.goo.gl/UBR3p1E66WkbJsSV8`,
      ``,
      `*हमारी सर्विस अच्छी लगी हो तो Google पर 5-Star Review दें:*`,
      `https://search.google.com/local/writereview?placeid=ChIJLyEjP4A3gjkRvyz8dQthZo8`,
      ``,
      `_Thank you for visiting ${storeNameConfig || 'BUM BUM CAFE'}!_`
    ];

    window.open(`https://wa.me/91${clean}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank');
  };
// 📄 [HELPER] Professional EOD PDF Generator
  const generateProfessionalPDF = () => {
    const doc = new jsPDF();
    const todayDate = new Date().toLocaleDateString('en-IN');
    const currentTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const periodLabel = reportFilter === 'custom' ? `${customStartDate} to ${customEndDate}` : reportFilter.replace('_', ' ').toUpperCase();

    // --- 1. HEADER ---
    doc.setFontSize(22);
    doc.setTextColor(234, 88, 12);
    doc.text((storeNameConfig || "BUM BUM CAFE").toUpperCase(), 105, 18, { align: "center" });
    
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`Sales, Expense & Audit Report (${periodLabel})`, 105, 24, { align: "center" });
    doc.text(`Generated: ${todayDate} | ${currentTime}`, 105, 29, { align: "center" });
    
    doc.setDrawColor(200, 200, 200);
    doc.line(15, 33, 195, 33);

    // --- 2. FINANCIAL SUMMARY TABLE ---
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text("1. Financial Summary", 15, 42);

    autoTable(doc, {
      startY: 46,
      head: [["Description", "Amount / Count"]],
      body: [
        ["Total Settled Orders", `${reportSummary.totalOrdersCount} Orders`],
        ["Gross Sales (Total Billing)", `Rs. ${reportSummary.totalSale}`],
        ["Realized Collection (Cash + UPI)", `Rs. ${reportSummary.realizedSale}`],
        ["Received via Cash", `Rs. ${reportSummary.cashSale}`],
        ["Received via UPI / Online", `Rs. ${reportSummary.upiSale}`],
        ["Udhar (Due / Unpaid)", `Rs. ${reportSummary.dueSale}`],
        ["Total Discount & Points Redeemed", `Rs. ${reportSummary.totalDiscount + reportSummary.totalPointsRedeemed}`],
        ["Total Business Expenses (All Sources)", `Rs. ${reportSummary.totalExpenseAmount}`],
        ["Net Profit (Gross - Expenses)", `Rs. ${reportSummary.totalSale - reportSummary.totalExpenseAmount}`],
      ],
      theme: 'grid',
      headStyles: { fillColor: [50, 50, 50], textColor: [255, 255, 255] },
      styles: { fontSize: 9.5, cellPadding: 3.5 },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } }
    });

    // --- 3. CASH DRAWER & EXPENSE BREAKDOWN TABLE ---
    let finalY = (doc as any).lastAutoTable.finalY + 9;
    doc.text("2. Cash Drawer Audit & Expense Sources", 15, finalY);

    autoTable(doc, {
      startY: finalY + 4,
      head: [["Description", "Amount (Rs.)"]],
      body: [
        ["Opening Cash Float", `Rs. ${reportSummary.openingCash}`],
        ["Total Cash Collected", `+ Rs. ${reportSummary.cashSale}`],
        ["Expenses Paid from Drawer (Galla)", `- Rs. ${reportSummary.drawerExpenseAmount}`],
        ["Pocket Reimbursements from Drawer", `- Rs. ${reportSummary.pocketSettledInPeriod}`],
        ["NET CASH IN DRAWER", `Rs. ${reportSummary.netCashInDrawer}`],
        ["Expenses Paid from Owner Pocket (Jeb)", `Rs. ${reportSummary.pocketExpenseAmount}`],
        ["Expenses Paid via UPI / Bank", `Rs. ${reportSummary.upiExpenseAmount}`],
      ],
      theme: 'grid',
      headStyles: { fillColor: [234, 88, 12], textColor: [255, 255, 255] },
      styles: { fontSize: 9.5, cellPadding: 3.5 },
      bodyStyles: { textColor: [0, 0, 0] },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: function(data: any) {
        if (data.row.index === 4 && data.section === 'body') {
          data.cell.styles.textColor = [22, 163, 74];
        }
        if ((data.row.index === 2 || data.row.index === 3) && data.section === 'body') {
          data.cell.styles.textColor = [220, 38, 38];
        }
      }
    });
    // --- 4. ITEM-WISE SALES TABLE (CLEANED) ---
    finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.text("3. Item-wise Sales Breakdown", 15, finalY);

    // 🧹 Clean Items Logic
    const cleanItemsMap: any = {};
    itemWiseSales.forEach((item) => {
      let cleanName = item.name.split('|')[0].trim(); // Removes Add-ons & Notes
      
      // 👉 NEW: हिंदी या अन्य अनचाहे अक्षरों को यहाँ हटा रहे हैं
      cleanName = cleanName.replace(/[^\x00-\x7F]/g, ""); 
      
      // 👉 NEW: हिंदी हटाने के बाद बचने वाले खाली ब्रैकेट '()' को हटा रहे हैं
      cleanName = cleanName.replace(/\(\s*\)/g, "").trim();
      
      // 👉 NEW: एक्स्ट्रा स्पेस हटा रहे हैं ताकि नाम साफ़ दिखे
      cleanName = cleanName.replace(/\s+/g, " ");

      // अगर आइटम का नाम सिर्फ हिंदी में था और वो हट गया है, तो fallback
      if (!cleanName) cleanName = "Menu Item"; 

      if (!cleanItemsMap[cleanName]) {
         cleanItemsMap[cleanName] = { name: cleanName, qty: 0, rev: 0 };
      }
      cleanItemsMap[cleanName].qty += item.quantity;
      cleanItemsMap[cleanName].rev += Number(item.revenue);
    });

    // Sort by highest quantity sold
    const sortedCleanItems = Object.values(cleanItemsMap).sort((a: any, b: any) => b.qty - a.qty);

    const tableRows: any[] = [];
    sortedCleanItems.forEach((item: any, index: number) => {
      tableRows.push([
        index + 1,
        item.name,
        item.qty.toString(),
        `Rs. ${item.rev}`
      ]);
    });

    autoTable(doc, {
      startY: finalY + 4,
      head: [["S.No", "Item Name", "Qty Sold", "Revenue"]],
      body: tableRows,
      theme: 'striped',
      headStyles: { fillColor: [50, 50, 50] },
      styles: { fontSize: 9, cellPadding: 3 },
      columnStyles: {
        0: { cellWidth: 15, halign: 'center' },
        2: { cellWidth: 25, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 35, halign: 'right', fontStyle: 'bold' }
      }
    });

    // --- 5. FOOTER SIGNATURES ---
    finalY = (doc as any).lastAutoTable.finalY + 25;
    if (finalY > 270) { doc.addPage(); finalY = 30; } // Add new page if space is low
    
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.line(15, finalY, 65, finalY); // Manager line
    doc.text("Manager Signature", 20, finalY + 5);
    
    doc.line(140, finalY, 190, finalY); // Owner line
    doc.text("Owner Signature", 148, finalY + 5);

    return { doc, todayDate };
  };

  // 📥 ONLY Download PDF Function (बिना WhatsApp के)
  const handleDownloadSummaryPDF = () => {
    const toastId = toast.loading("PDF रिपोर्ट बनाई जा रही है...");
    try {
      const { doc, todayDate } = generateProfessionalPDF();
      doc.save(`${(storeNameConfig || 'BBCafe').replace(/\s+/g, '_')}_EOD_${todayDate.replace(/\//g, '-')}.pdf`);
      toast.dismiss(toastId);
      toast.success("EOD रिपोर्ट सफलतापूर्वक डाउनलोड हो गई! 📥");
    } catch (error) {
      toast.dismiss(toastId);
      toast.error("PDF बनाने में त्रुटि आई!");
      console.error(error);
    }
  };

  // 🟢 WhatsApp to Owner with PDF
  const handleSendOwnerSummary = async () => {
    const toastId = toast.loading("PDF रिपोर्ट तैयार की जा रही है...");
    try {
      const { doc, todayDate } = generateProfessionalPDF();
      const cleanOwner = getSanitizedPhone(ownerPhoneConfig);

      const pdfBlob = doc.output('blob');
      const fileName = `${(storeNameConfig || 'BBCafe').replace(/\s+/g, '_')}_EOD_${todayDate.replace(/\//g, '-')}.pdf`;
      const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });

      toast.dismiss(toastId);

      // Mobile Share via Web Share API
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        try {
          await navigator.share({
            title: `${storeNameConfig || 'Bum Bum Cafe'} EOD Report`,
            text: `*☕ ${(storeNameConfig || 'BUM BUM CAFE').toUpperCase()} - EOD SUMMARY*\nDate: ${todayDate}\nTotal Sales: ₹${reportSummary.totalSale}\n\nपूरी डिटेल के लिए PDF चेक करें 👇`,
            files: [pdfFile]
          });
          toast.success("रिपोर्ट शेयर कर दी गई! ✅");
          return;
        } catch (err) {
          console.log("User cancelled sharing");
        }
      }

      // PC Desktop Download & Redirect to WhatsApp Web
      const fileURL = URL.createObjectURL(pdfBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = fileURL;
      downloadLink.download = fileName;
      downloadLink.click();

      toast.success("PDF डाउनलोड हो गई है! कृपया WhatsApp Web पर अटैच करें।", { duration: 6000 });

      const msg = `*☕ ${(storeNameConfig || 'BUM BUM CAFE').toUpperCase()} - EOD SUMMARY*%0A------------------------------%0A*Date:* ${todayDate}%0A*Total Sales:* ₹${reportSummary.totalSale}%0A*Net Cash in Drawer:* ₹${reportSummary.netCashInDrawer}%0A------------------------------%0A_(⚠️ कृपया अभी डाउनलोड हुई EOD PDF फाइल यहाँ अटैच करें)_`;
      
      setTimeout(() => {
        window.open(`https://wa.me/${cleanOwner}?text=${msg}`, '_blank');
      }, 1500);

    } catch (error) {
      toast.dismiss(toastId);
      toast.error("PDF बनाने में त्रुटि आई!");
      console.error(error);
    }
  };
  
  // Helper: Expense का Payment Source पहचानना (पुराने डेटा के साथ 100% compatible)
  const getExpenseSourceNormalized = (exp: any): 'drawer' | 'pocket' | 'upi' => {
    if (exp.source === 'pocket' || exp.source === 'upi' || exp.source === 'drawer') return exp.source;
    const t = String(exp.title || '').toUpperCase();
    if (t.includes('(UPI)')) return 'upi';
    if (t.includes('(POCKET)') || t.includes('(JEB)')) return 'pocket';
    return 'drawer';
  };

  // Daily Expense Save / Update (गल्ला / जेब / UPI)
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expenseAmount);
    if (!expenseTitle.trim() || isNaN(amt) || amt <= 0) return toast.error("सही नाम और राशि दर्ज करें!");
    const toastId = toast.loading(editingExpenseId ? "खर्च अपडेट हो रहा है..." : "खर्च सेव हो रहा है...");

    const todayYMD = new Date().toISOString().split('T')[0];
   const chosenTimestamp = expenseDateInput && expenseDateInput !== todayYMD
      ? new Date(`${expenseDateInput}T12:00:00`)
      : new Date();
      
    // 👉 NEW: अगर नई केटेगरी टाइप की है तो उसे लें, वरना पुरानी वाली
    const finalCategory = isAddingNewExpCat && newExpCatInput.trim()
      ? toTitleCase(newExpCatInput.trim())
      : expenseCategory || 'Other';

    const expObj: any = {
      title: toTitleCase(expenseTitle.trim()),
      amount: amt,
      category: finalCategory,
      source: expenseSource,
      note: expenseNote.trim(),
      staffName: expenseStaffName.trim(),
      date: expenseDateInput || todayYMD,
      timestamp: chosenTimestamp,
      enteredBy: currentUser?.name || 'Staff',
      entryType: 'expense'
    };

    try {
      if (editingExpenseId) {
        if (navigator.onLine) {
          await updateDoc(doc(db, "daily_expenses", editingExpenseId), expObj);
        } else {
          queueOfflineUpdate("daily_expenses", editingExpenseId, expObj, 'update');
        }
        toast.success(`खर्च ₹${amt} अपडेट हो गया! ✅`);
      } else {
        if (navigator.onLine) {
          await addDoc(collection(db, "daily_expenses"), expObj);
        } else {
          const offlineExp = JSON.parse(localStorage.getItem("bb_pos_offline_expenses_queue") || "[]");
          offlineExp.push({ ...expObj, id: `off_exp_${Date.now()}` });
          localStorage.setItem("bb_pos_offline_expenses_queue", JSON.stringify(offlineExp));
        }
        toast.success(`खर्च ₹${amt} (${expenseSource === 'drawer' ? 'गल्ले से' : expenseSource === 'pocket' ? 'जेब से' : 'UPI'}) सेव हो गया! ✅`);
      }
      toast.dismiss(toastId);
      setExpenseTitle('');
      setExpenseAmount('');
     setExpenseNote('');
      setExpenseStaffName('');
      setEditingExpenseId(null);
      setExpenseDateInput(todayYMD);
      setIsAddingNewExpCat(false); // 👉 NEW
      setNewExpCatInput(''); // 👉 NEW
      setIsExpenseModalOpen(false);
      fetchReportData(true);
    } catch (err) {
      toast.dismiss(toastId);
      toast.error("खर्च सेव करने में समस्या आई!");
    }
  };

  // Delete Expense
  const handleDeleteExpense = async (exp: any) => {
    if (!window.confirm(`क्या आप सच में "${exp.title}" (₹${exp.amount}) डिलीट करना चाहते हैं?`)) return;
    const toastId = toast.loading("डिलीट हो रहा है...");
    try {
      if (navigator.onLine && !String(exp.id || '').startsWith('off_')) {
        await deleteDoc(doc(db, "daily_expenses", exp.id));
      } else {
        queueOfflineUpdate("daily_expenses", exp.id, {}, 'delete');
      }
      reportAllExpensesRef.current = reportAllExpensesRef.current.filter(e => e.id !== exp.id);
      setDailyExpenses(prev => prev.filter(e => e.id !== exp.id));
      toast.dismiss(toastId);
      toast.success("खर्च डिलीट हो गया! 🗑️");
      fetchReportData(true);
    } catch (err) {
      toast.dismiss(toastId);
      toast.error("डिलीट करने में समस्या आई!");
    }
  };

  // Settle Owner Pocket Balance (जेब से दिए पैसे गल्ले से वापस लेना — बिना P&L डबल किए)
  const handleSettlePocketBalance = async (pendingAmt: number) => {
    if (pendingAmt <= 0) return toast.error("जेब का कोई बकाया नहीं है!");
    const entered = window.prompt(`आपके जेब से ₹${pendingAmt} लगे हैं। गल्ले से कितना पैसा वापस ले रहे हैं?`, String(pendingAmt));
    if (!entered) return;
    const settleAmt = Number(entered);
    if (isNaN(settleAmt) || settleAmt <= 0 || settleAmt > pendingAmt) {
      return toast.error("सही राशि डालें (बकाया से ज्यादा नहीं)!");
    }

    setIsSettlingPocket(true);
    const toastId = toast.loading("जेब का हिसाब चुकता किया जा रहा है...");
    try {
      const payload = {
        title: `Owner Pocket Reimbursement (जेब का हिसाब चुकता)`,
        amount: settleAmt,
        category: 'Pocket Settlement',
        source: 'drawer',
        entryType: 'pocket_settlement',
        note: `Settled by ${currentUser?.name || 'Admin'}`,
        date: new Date().toISOString().split('T')[0],
        timestamp: new Date(),
        enteredBy: currentUser?.name || 'Staff'
      };
      if (navigator.onLine) {
        await addDoc(collection(db, "daily_expenses"), payload);
      } else {
        const offlineExp = JSON.parse(localStorage.getItem("bb_pos_offline_expenses_queue") || "[]");
        offlineExp.push({ ...payload, id: `off_exp_${Date.now()}` });
        localStorage.setItem("bb_pos_offline_expenses_queue", JSON.stringify(offlineExp));
      }
      toast.dismiss(toastId);
      toast.success(`₹${settleAmt} गल्ले से घट गए और जेब का हिसाब बराबर हो गया! ✅`);
      fetchReportData(true);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("सेटलमेंट विफल रहा!");
    } finally {
      setIsSettlingPocket(false);
    }
  };

  // Save Cash Drawer Audit to Firestore
  const handleSaveCashAudit = async () => {
    if (physicalCashInput === '' || isNaN(Number(physicalCashInput))) {
      return toast.error("पहले गल्ले में गिना हुआ कैश (Counted Cash) डालें!");
    }
    setIsSavingCashAudit(true);
    const toastId = toast.loading("गल्ला मिलान सेव हो रहा है...");
    const counted = Number(physicalCashInput);
    const expected = reportSummary.netCashInDrawer;
    const diff = counted - expected;

    const auditPayload = {
      date: new Date().toISOString().split('T')[0],
      openingCash: reportSummary.openingCash,
      cashSale: reportSummary.cashSale,
      drawerExpense: reportSummary.drawerExpenseAmount,
      pocketSettled: reportSummary.pocketSettledInPeriod,
      expectedCash: expected,
      countedCash: counted,
      difference: diff,
      note: auditNoteInput.trim(),
      staffName: currentUser?.name || 'Staff',
      terminalId,
      timestamp: new Date()
    };

    try {
      if (navigator.onLine) {
        const docRef = await addDoc(collection(db, "cash_audits"), auditPayload);
        setCashAuditHistory(prev => [{ id: docRef.id, ...auditPayload }, ...prev]);
      }
      toast.dismiss(toastId);
      toast.success(`गल्ला मिलान सेव हो गया! (${diff === 0 ? 'Matched ✅' : diff > 0 ? `Excess +₹${diff}` : `Short -₹${Math.abs(diff)}`})`);
      setAuditNoteInput('');
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("गल्ला मिलान सेव करने में समस्या आई!");
    } finally {
      setIsSavingCashAudit(false);
    }
  };// 🚀 INSTANT MEMORY CACHE & REPORTS DATA FETCHING
const fetchReportData = async (forceRefresh = false) => {
    if (!reportAllOrdersRef.current.length || forceRefresh) {
      setIsReportLoading(true);
    }
    
    try {
      let startTarget = new Date();
      let endTarget = new Date();

      if (reportFilter === 'today') {
        startTarget.setHours(0, 0, 0, 0); endTarget.setHours(23, 59, 59, 999);
      } else if (reportFilter === 'yesterday') {
        startTarget.setDate(startTarget.getDate() - 1); startTarget.setHours(0, 0, 0, 0);
        endTarget.setDate(endTarget.getDate() - 1); endTarget.setHours(23, 59, 59, 999);
      } else if (reportFilter === 'last7days') {
        startTarget.setDate(startTarget.getDate() - 6); startTarget.setHours(0, 0, 0, 0);
        endTarget.setHours(23, 59, 59, 999);
      } else if (reportFilter === 'last30days') {
        startTarget.setDate(startTarget.getDate() - 29); startTarget.setHours(0, 0, 0, 0);
        endTarget.setHours(23, 59, 59, 999);
      } else if (reportFilter === 'this_month') {
        startTarget = new Date(startTarget.getFullYear(), startTarget.getMonth(), 1, 0, 0, 0, 0);
        endTarget.setHours(23, 59, 59, 999);
      } else if (reportFilter === 'last_month') {
        const nowRef = new Date();
        startTarget = new Date(nowRef.getFullYear(), nowRef.getMonth() - 1, 1, 0, 0, 0, 0);
        endTarget = new Date(nowRef.getFullYear(), nowRef.getMonth(), 0, 23, 59, 59, 999);
      } else if (reportFilter === 'custom' && customStartDate && customEndDate) {
        const startParts = customStartDate.split('-');
        startTarget = new Date(Number(startParts[0]), Number(startParts[1]) - 1, Number(startParts[2]), 0, 0, 0, 0);
        const endParts = customEndDate.split('-');
        endTarget = new Date(Number(endParts[0]), Number(endParts[1]) - 1, Number(endParts[2]), 23, 59, 59, 999);
      }

      const needsFetch = forceRefresh || reportAllOrdersRef.current.length === 0 || (Date.now() - reportLastFetchTimeRef.current > 5 * 60 * 1000);

      if (needsFetch) {
        if (navigator.onLine) {
          const qOrders = query(collection(db, "orders"), orderBy("timestamp", "desc"), limit(3000));
          const snapOrders = await getDocs(qOrders);
          reportAllOrdersRef.current = snapOrders.docs.map(d => {
            const data = d.data();
            const correctTime = data.timestamp?.toDate ? data.timestamp.toDate().toISOString() : (typeof data.timestamp === 'string' ? data.timestamp : new Date(data.timestamp || Date.now()).toISOString());
            return { ...data, id: d.id, timestamp: correctTime };
          });
          localStorage.setItem("bb_pos_cached_report_orders", JSON.stringify(reportAllOrdersRef.current));

           const qExpenses = query(collection(db, "daily_expenses"), orderBy("timestamp", "desc"), limit(1000));
          const snapExpenses = await getDocs(qExpenses);
          reportAllExpensesRef.current = snapExpenses.docs.map(d => {
            const data = d.data();
            const correctTime = data.timestamp?.toDate ? data.timestamp.toDate().toISOString() : (typeof data.timestamp === 'string' ? data.timestamp : new Date(data.timestamp || Date.now()).toISOString());
            return { ...data, id: d.id, timestamp: correctTime };
          });
          localStorage.setItem("bb_pos_cached_report_expenses", JSON.stringify(reportAllExpensesRef.current));

          try {
            const qAudits = query(collection(db, "cash_audits"), orderBy("timestamp", "desc"), limit(30));
            const snapAudits = await getDocs(qAudits);
            setCashAuditHistory(snapAudits.docs.map(d => ({ id: d.id, ...d.data() })));
          } catch (e) {}

          try {
            const qAudit = query(collection(db, "audit_logs"), orderBy("timestamp", "desc"), limit(300));
            const snapAudit = await getDocs(qAudit);
            setDashboardAuditLogs(snapAudit.docs.map(d => ({ id: d.id, ...d.data() })));
          } catch (e) {}
          
          reportLastFetchTimeRef.current = Date.now();
        } else {
          const cachedOrders = localStorage.getItem("bb_pos_cached_report_orders");
          if (cachedOrders) reportAllOrdersRef.current = JSON.parse(cachedOrders);

          const cachedExpenses = localStorage.getItem("bb_pos_cached_report_expenses");
          if (cachedExpenses) reportAllExpensesRef.current = JSON.parse(cachedExpenses);
        }
      }

      const offlineOrdersQueue = JSON.parse(localStorage.getItem("bb_pos_offline_orders_queue") || "[]");
      const offlineExpensesQueue = JSON.parse(localStorage.getItem("bb_pos_offline_expenses_queue") || "[]");

      const combinedOrders = [...offlineOrdersQueue, ...liveOrders, ...reportAllOrdersRef.current];
      const combinedExpenses = [...offlineExpensesQueue, ...reportAllExpensesRef.current];

      const uniqueOrdersMap = new Map();
      combinedOrders.forEach(o => uniqueOrdersMap.set(o.id || o.billNumber, o));
      const finalOrders = Array.from(uniqueOrdersMap.values());

      const uniqueExpMap = new Map();
      combinedExpenses.forEach(e => uniqueExpMap.set(e.id || `${e.title}_${e.timestamp}`, e));
      const finalExpenses = Array.from(uniqueExpMap.values());

      setAllOrdersMaster(finalOrders);
      setAllExpensesMaster(finalExpenses);

      const getSafeTime = (ts: any) => {
        if (!ts) return Date.now();
        if (ts.toDate) return ts.toDate().getTime();
        if (typeof ts === 'object' && ts.seconds) return ts.seconds * 1000;
        return new Date(ts).getTime();
      };

      const filteredOrders = finalOrders.filter((o: any) => {
        const timeMs = getSafeTime(o.timestamp);
        return timeMs >= startTarget.getTime() && timeMs <= endTarget.getTime();
      });
      setReportOrders(filteredOrders);

      const filteredExp = finalExpenses.filter((exp: any) => {
        const timeMs = getSafeTime(exp.timestamp);
        return timeMs >= startTarget.getTime() && timeMs <= endTarget.getTime();
      });
      setDailyExpenses(filteredExp);

    } catch (err) {
      console.error(err);
      toast.error("रिपोर्ट लोड करने में समस्या आई!");
    } finally {
      setIsReportLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'reports' || activeTab === 'dashboard' || activeTab === 'expenses') {
      fetchReportData(false);
    }
  }, [activeTab, reportFilter, customStartDate, customEndDate, liveOrders]);
 // Financial Summary: ONLY COMPLETED / SETTLED BILLS + SMART EXPENSE & DRAWER SPLIT
  const reportSummary = useMemo(() => {
    let totalSale = 0;
    let cashSale = 0;
    let upiSale = 0;
    let dueSale = 0;
    let totalDiscount = 0;
    let totalPointsRedeemed = 0;
    let totalGst = 0;
    let totalPacking = 0;
    let totalDelivery = 0;
    let totalOrdersCount = 0;
    let unsettledTotal = 0;
    let unsettledCount = 0;

    reportOrders.forEach(o => {
      const amt = Number(o.total) || 0;
      if (o.status === 'completed') {
        totalOrdersCount++;
        totalSale += amt;
        totalDiscount += (Number(o.discountAmount) || 0);
        totalPointsRedeemed += (Number(o.pointsRedeemed) || 0);
        totalGst += (Number(o.gstAmount) || 0);
        totalPacking += (Number(o.packingCharge) || 0);
        totalDelivery += (Number(o.deliveryFee) || 0);

        if (o.paymentMethod === 'upi') {
          upiSale += amt;
        } else if (o.paymentMethod === 'due') {
          dueSale += amt;
        } else if (o.paymentMethod === 'split') {
          cashSale += Number(o.splitCashAmount || 0);
          upiSale += Number(o.splitUpiAmount || 0);
        } else {
          cashSale += amt;
        }
      } else if (o.status === 'unsettled' || (o.status === 'pending' && !o.paymentSettled)) {
        unsettledTotal += amt;
        unsettledCount++;
      }
    });

    let drawerExpenseAmount = 0;
    let pocketExpenseAmount = 0;
    let upiExpenseAmount = 0;
    let pocketSettledInPeriod = 0;

    dailyExpenses.forEach(exp => {
      const amt = Number(exp.amount) || 0;
      if (exp.entryType === 'pocket_settlement') {
        pocketSettledInPeriod += amt;
        return;
      }
      const src = getExpenseSourceNormalized(exp);
      if (src === 'pocket') pocketExpenseAmount += amt;
      else if (src === 'upi') upiExpenseAmount += amt;
      else drawerExpenseAmount += amt;
    });

    const totalExpenseAmount = drawerExpenseAmount + pocketExpenseAmount + upiExpenseAmount;
    const totalDrawerCashOut = drawerExpenseAmount + pocketSettledInPeriod;
    const openingCash = Number(openingCashInput) || 0;
    const realizedSale = cashSale + upiSale;
    const netCashInDrawer = openingCash + cashSale - totalDrawerCashOut;

    // All-time pending pocket balance owed to owner
    let allTimePocketPaid = 0;
    let allTimePocketSettled = 0;
    reportAllExpensesRef.current.forEach(exp => {
      const amt = Number(exp.amount) || 0;
      if (exp.entryType === 'pocket_settlement') allTimePocketSettled += amt;
      else if (getExpenseSourceNormalized(exp) === 'pocket') allTimePocketPaid += amt;
    });
    const pendingPocketBalance = Math.max(0, allTimePocketPaid - allTimePocketSettled);

    return {
      totalSale, realizedSale, cashSale, upiSale, dueSale,
      totalDiscount, totalPointsRedeemed, totalGst, totalPacking, totalDelivery,
      totalOrdersCount,
      totalExpenseAmount, drawerExpenseAmount, pocketExpenseAmount, upiExpenseAmount,
      pocketSettledInPeriod, totalDrawerCashOut, pendingPocketBalance,
      openingCash, netCashInDrawer, unsettledTotal, unsettledCount
    };
  }, [reportOrders, dailyExpenses, openingCashInput]);

// Item-wise Sales Report Calculation (With Category Logic)
  const itemWiseSales = useMemo(() => {
    const map: { [key: string]: { name: string, quantity: number, revenue: number, category: string } } = {};

    reportOrders.forEach((order) => {
      if (order.status === 'completed' && Array.isArray(order.items)) {
        order.items.forEach((item: PosCartItem) => {
          const key = item.name;
          if (!map[key]) {
            // 👉 प्रोडक्ट लिस्ट से उस आइटम की केटेगरी ढूँढें
            const matchedProduct = products.find(p => p.id === item.id);
            const cat = matchedProduct ? matchedProduct.category : 'Uncategorized';
            
            map[key] = { name: key, quantity: 0, revenue: 0, category: cat };
          }
          map[key].quantity += (Number(item.quantity) || 1);
          map[key].revenue += (Number(item.price) || 0) * (Number(item.quantity) || 1);
        });
      }
    });

    return Object.values(map).sort((a, b) => b.quantity - a.quantity);
  }, [reportOrders, products]);

 // 👉 NEW: केटेगरी के आधार पर टेबल को फ़िल्टर करने का लॉजिक
  const filteredItemWiseSales = useMemo(() => {
    if (reportCategoryFilter === 'All') return itemWiseSales;
    return itemWiseSales.filter(item => item.category === reportCategoryFilter);
  }, [itemWiseSales, reportCategoryFilter]);

  // 👉 NEW: गोल चार्ट (Pie/Donut Chart) के लिए डायनामिक डेटा लॉजिक
  const CHART_COLORS = ['#f97316', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#eab308', '#f43f5e', '#14b8a6', '#84cc16'];
  
  const chartData = useMemo(() => {
    let data: any[] = [];
    if (reportCategoryFilter === 'All') {
      // 1. अगर 'All' है, तो कैटेगरी के हिसाब से सेल जोड़ें
      const catMap: any = {};
      itemWiseSales.forEach(item => {
        if (!catMap[item.category]) catMap[item.category] = 0;
        catMap[item.category] += item.revenue;
      });
      data = Object.keys(catMap).map(cat => ({ label: cat, value: catMap[cat] }));
    } else {
      // 2. अगर कोई कैटेगरी चुनी है, तो आइटम के हिसाब से सेल दिखाएँ
      data = filteredItemWiseSales.map(item => ({ label: item.name, value: item.revenue }));
    }
    
    // ज्यादा से कम की तरफ सॉर्ट करें
    data.sort((a, b) => b.value - a.value);
    
    // अगर 8 से ज्यादा आइटम हैं, तो बाकियों को "Others" में मिला दें ताकि चार्ट साफ दिखे
    if (data.length > 8) {
      const top8 = data.slice(0, 8);
      const othersVal = data.slice(8).reduce((sum, curr) => sum + curr.value, 0);
      top8.push({ label: 'Others', value: othersVal });
      data = top8;
    }
    return data;
  }, [itemWiseSales, filteredItemWiseSales, reportCategoryFilter]);
// 📊 DAILY SALES TREND (ग्राफ़ के लिए डायनामिक डेटा)
  const dailyTrendData = useMemo(() => {
    const dateMap: { [key: string]: { date: string, total: number, orders: number } } = {};
    const result = [];

    let start = new Date();
    let end = new Date();

  if (reportFilter === 'last7days') {
      start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0); end.setHours(23, 59, 59, 999);
    } else if (reportFilter === 'last30days') {
      start.setDate(start.getDate() - 29); start.setHours(0, 0, 0, 0); end.setHours(23, 59, 59, 999);
    } else if (reportFilter === 'this_month') {
      start = new Date(start.getFullYear(), start.getMonth(), 1, 0, 0, 0, 0); end.setHours(23, 59, 59, 999);
    } else if (reportFilter === 'last_month') {
      const nowRef = new Date();
      start = new Date(nowRef.getFullYear(), nowRef.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(nowRef.getFullYear(), nowRef.getMonth(), 0, 23, 59, 59, 999);
    } else if (reportFilter === 'custom' && customStartDate && customEndDate) {
      const sParts = customStartDate.split('-');
      start = new Date(Number(sParts[0]), Number(sParts[1]) - 1, Number(sParts[2]), 0, 0, 0, 0);
      const eParts = customEndDate.split('-');
      end = new Date(Number(eParts[0]), Number(eParts[1]) - 1, Number(eParts[2]), 23, 59, 59, 999);
    } else if (reportFilter === 'yesterday') {
      start.setDate(start.getDate() - 1); start.setHours(0, 0, 0, 0);
      end.setDate(end.getDate() - 1); end.setHours(23, 59, 59, 999);
    } else {
      start.setHours(0, 0, 0, 0); end.setHours(23, 59, 59, 999);
    }

    const loopStart = new Date(start);
    let safetyCounter = 0;
    while (loopStart <= end && safetyCounter < 100) {
      const dateStr = `${String(loopStart.getDate()).padStart(2, '0')} ${loopStart.toLocaleString('default', { month: 'short' })}`;
      const dayData = { date: dateStr, total: 0, orders: 0 };
      dateMap[dateStr] = dayData;
      result.push(dayData);
      loopStart.setDate(loopStart.getDate() + 1);
      safetyCounter++;
    }

    reportOrders.forEach(o => {
      if (o.status === 'completed') {
        // 👉 SAFE DATE LOGIC FOR OFFLINE
        let d: Date;
        if (o.timestamp?.toDate) { d = o.timestamp.toDate(); }
        else if (typeof o.timestamp === 'object' && o.timestamp.seconds) { d = new Date(o.timestamp.seconds * 1000); }
        else { d = new Date(o.timestamp || Date.now()); }
        
        const dateStr = `${String(d.getDate()).padStart(2, '0')} ${d.toLocaleString('default', { month: 'short' })}`;
        
        if (dateMap[dateStr]) {
          dateMap[dateStr].total += Number(o.total) || 0;
          dateMap[dateStr].orders += 1;
        }
      }
    });

    return result; 
  }, [reportOrders, reportFilter, customStartDate, customEndDate]);
  
  // Past Receipts Fetching
  const fetchPastReceipts = async () => {
    setIsReceiptsLoading(true);
    try {
      if (navigator.onLine) {
        // 👉 NEW: यहाँ से limit(...) पूरी तरह हटा दिया गया है ताकि 100% सारे बिल आ जाएँ!
        const q = query(collection(db, "orders"), orderBy("timestamp", "desc"));
        const snap = await getDocs(q);
        setPastReceipts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }
    } catch (err) {
      toast.error("Failed to load receipts");
    } finally {
      setIsReceiptsLoading(false);
    }
  };
  useEffect(() => {
    if (activeTab === 'receipts') fetchPastReceipts();
  }, [activeTab, receiptsLimit]);

  const filteredPastReceipts = useMemo(() => {
    const qStr = receiptSearchQuery.trim().toLowerCase();
    const now = new Date();
    
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    
    const yestStart = new Date(todayStart);
    yestStart.setDate(yestStart.getDate() - 1);
    const yestEnd = new Date(todayEnd);
    yestEnd.setDate(yestEnd.getDate() - 1);

   return pastReceipts.filter((o) => {
      // 🚫 रिजेक्टेड बिल पास्ट रसीद में भी नहीं दिखेंगे
      if (o.status === 'rejected' || o.status === 'cancelled') return false;

      const orderDate = o.timestamp?.toDate ? o.timestamp.toDate() : new Date(o.timestamp || Date.now());
      if (receiptFilterDay === 'today') {
        if (orderDate < todayStart || orderDate > todayEnd) return false;
      } else if (receiptFilterDay === 'yesterday') {
        if (orderDate < yestStart || orderDate > yestEnd) return false;
      }

      if (!qStr) return true;
      const billNoMatch = String(o.billNumber || '').toLowerCase().includes(qStr);
      const phoneMatch = String(o.customerPhone || '').replace(/\D/g, '').includes(qStr);
      const nameMatch = String(o.customerName || '').toLowerCase().includes(qStr);
      const totalMatch = String(o.total || '').includes(qStr);

      return billNoMatch || phoneMatch || nameMatch || totalMatch;
    });
  }, [pastReceipts, receiptSearchQuery, receiptFilterDay]);

  // Keyboard Shortcuts Handler - FIXED FOR PERFORMANCE (Latest Ref Pattern)
  const handleKeyDownRef = useRef<((e: KeyboardEvent) => void) | null>(null);

  // यह वाला useEffect हर बार नया डेटा (State) ref में सेव करेगा, बिना DOM को छेड़े।
  useEffect(() => {
    handleKeyDownRef.current = (e: KeyboardEvent) => {
      if (!isLoggedIn) return;

      if (e.key === 'F1') { e.preventDefault(); setIsHelpModalOpen(prev => !prev); }
      if (e.key === 'F2') { e.preventDefault(); setActiveTab('billing'); setTimeout(() => searchInputRef.current?.focus(), 80); }
      
      if (e.key === 'F3') { 
        e.preventDefault(); 
        if (cart.length > 0) { handleHoldCurrentCart(); } 
        else { setIsHeldCartsModalOpen(prev => !prev); } 
      }
      
      if (e.key === 'F4') { e.preventDefault(); setActiveTab('dashboard'); setDashboardSubTab('sales_report'); }
      
      if (e.key === 'F5') { 
        e.preventDefault(); 
        setActiveTab('billing'); 
        setTimeout(() => phoneInputRef.current?.focus(), 80); 
      }
      
      if (e.key === 'F6') { e.preventDefault(); setActiveTab('settlement'); }
      
      if (e.key === 'F7') { 
        e.preventDefault(); 
        if (fulfillmentType === 'table' && cart.length > 0 && !isSubmittingOrder) {
          handleSaveTableOrderKotOnly();
        } else if (fulfillmentType !== 'table') {
          toast.error("यह शॉर्टकट सिर्फ टेबल KOT के लिए है।");
        }
      }
      
      if (e.key === 'F8') { e.preventDefault(); setIsDiscountOpen(prev => !prev); }
      if (e.key === 'F9') { e.preventDefault(); if (cart.length > 0 && !isSubmittingOrder) handleFinalCheckoutAndPrintBill(); }
      
      if (e.key === 'F10') { 
        e.preventDefault(); 
        setActiveTab('billing');
        setTimeout(() => document.getElementById('cashTenderedInput')?.focus(), 80);
      }
      
      if (e.key === 'F11') { e.preventDefault(); setActiveTab('customers'); }
      
      if (e.key === 'F12') { e.preventDefault(); setFulfillmentType(prev => prev === 'pickup' ? 'table' : prev === 'table' ? 'delivery' : 'pickup'); }

      if ((e.key === 'Delete' || (e.shiftKey && e.key === 'Backspace')) && document.activeElement?.tagName !== 'INPUT') {
        if (cart.length > 0) setCart([]);
      }
      
      if (e.key === 'Escape') {
        setCompletedOrderChange(null); // 👉 NEW: Change Popup बंद करने के लिए
        setIsHelpModalOpen(false);
        setIsHeldCartsModalOpen(false);
        setIsExpenseModalOpen(false);
        setIsVariationModalOpen(false);
        setIsReceiptModalOpen(false);
        setIsCustomerModalOpen(false);
        setIsItemEditorModalOpen(false);
        setIsCatManagerModalOpen(false);
        setShowNewCustForm(false);
        setTimeout(() => searchInputRef.current?.focus(), 60);
      }
    };
  }); // यहाँ कोई ब्रैकेट [] नहीं है, यह जानबूझकर किया है ताकि हमेशा ताज़ा डेटा मिले!

  // यह वाला useEffect सिर्फ़ 1 बार चलेगा और Event Listener (गार्ड) को कंप्यूटर से जोड़ेगा।
  useEffect(() => {
    const globalListener = (e: KeyboardEvent) => {
      if (handleKeyDownRef.current) {
        handleKeyDownRef.current(e); // यह वॉकी-टॉकी से हमेशा ताज़ा फंक्शन लेगा
      }
    };
    window.addEventListener('keydown', globalListener);
    return () => window.removeEventListener('keydown', globalListener);
  }, []); // खाली ब्रैकेट = यह 1 ही बार सेट होगा और कभी नहीं हटेगा!
 

  const filteredMenu = useMemo(() => {
    const queryStr = searchQuery.toLowerCase().trim();
    
    // 👉 NEW: '⭐ Top Items' (ज्यादा बिकने वाले) का लॉजिक
    if (selectedCategory === '⭐ Top Items') {
      const savedPop = JSON.parse(localStorage.getItem("bb_pos_item_popularity") || "{}");
      
      let topProducts = [...products].sort((a, b) => (savedPop[b.id] || 0) - (savedPop[a.id] || 0));
      topProducts = topProducts.filter(p => (savedPop[p.id] || 0) > 0).slice(0, 30);
      
      if (topProducts.length === 0) topProducts = products.slice(0, 24);

      return topProducts.filter((p) => {
        const matchesName = (p.name || '').toLowerCase().includes(queryStr);
        const matchesCode = p.itemCode && String(p.itemCode).toLowerCase().includes(queryStr);
        return matchesName || matchesCode;
      });
    }

    return products.filter((p) => {
      const matchesCategory = selectedCategory === 'All' || p.category?.toLowerCase() === selectedCategory.toLowerCase();
      const matchesName = (p.name || '').toLowerCase().includes(queryStr);
      const matchesCode = p.itemCode && String(p.itemCode).toLowerCase().includes(queryStr);
      return matchesCategory && (matchesName || matchesCode);
    });
  
  
  }, [products, searchQuery, selectedCategory]); 
 const filteredInventoryProducts = useMemo(() => {
    const queryStr = inventorySearchQuery.toLowerCase().trim();
    return products.filter((p) => {
      const matchesName = (p.name || '').toLowerCase().includes(queryStr);
      const matchesCat = (p.category || '').toLowerCase().includes(queryStr);
      const matchesCode = p.itemCode && String(p.itemCode).toLowerCase().includes(queryStr);
      return matchesName || matchesCat || matchesCode;
    });
  }, [products, inventorySearchQuery]);

// 👉 Unique Units List (Kg, Pcs, Ltr, Gram...)
  const rawUnitOptions = useMemo(() => {
    const map = new Map<string, string>();
    rawMaterials.forEach(r => {
      const u = String(r.unit || '').trim();
      if (u && !map.has(u.toLowerCase())) map.set(u.toLowerCase(), u);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [rawMaterials]);

 const RAW_CATEGORIES = rawCategoriesList;

  // 👉 नाम से अपने-आप केटेगरी पहचानने वाला स्मार्ट हेल्पर
  const getRawCategory = (r: any): string => {
    if (r.category && String(r.category).trim()) return String(r.category).trim();
    const n = String(r.name || '').toLowerCase();
    const u = String(r.unit || '').toLowerCase();

    let detected = 'Grocery';
    if (/(plastic|container|disposal|cup|glass|straw|spoon|fork|tissue|napkin|foil|paper|box|bowl|plate|dona|bag|carry|poly|pouch|lid|parcel|thermocol|toothpick|wrap)/.test(n)) {
      detected = 'Disposal';
    } else if (/(sprite|coke|cola|pepsi|fanta|mirinda|dew|sting|red bull|fizz|maaza|slice|frooti|soda|water|bisleri|tin|cold drink|drink|juice|mojito|syrup|crush|coffee|tea|chai|चाय|patti|cocoa|shake)/.test(n)) {
      detected = 'Beverages';
    } else if (/(brinjal|बैंगन|aloo|potato|onion|pyaz|pyaaz|tomato|tamatar|chilli|mirch|capsicum|shimla|ginger|adrak|garlic|lahsun|coriander|dhaniya|lemon|nimbu|cabbage|gobhi|carrot|gajar|peas|matar|palak|spinach|bhindi|kheera|cucumber|mushroom|pudina|mint|veg|sabji|सब्जी|beet|mooli)/.test(n)) {
      detected = 'Vegetables';
    } else if (/(milk|दूध|dahi|दही|curd|paneer|पनीर|cheese|butter|makkhan|cream|malai|ghee|khoya|mawa|ice cream|frozen|fries|patty|tikki|nugget|momo|sweet corn|corn frozen)/.test(n) || u.includes('दही')) {
      detected = 'Dairy & Frozen';
    } else if (/(gas|lpg|cylinder|nirma|surf|vim|detergent|soap|phenyl|harpic|lizol|colin|sanitizer|mop|broom|jhadu|scrub|sponge|cleaner|matchbox|lighter)/.test(n)) {
      detected = 'Cleaning & Gas';
    }
    return rawCategoriesList.some(c => c.id === detected) ? detected : (rawCategoriesList[0]?.id || 'Other');
  };

  // 👉 नयी Raw Material Category जोड़ना
  const handleAddRawCategory = async () => {
    const cleanName = toTitleCase(newRawCatName.trim());
    if (!cleanName) return toast.error("केटेगरी का नाम लिखें!");
    if (rawCategoriesList.some(c => c.id.toLowerCase() === cleanName.toLowerCase())) {
      return toast.error(`"${cleanName}" केटेगरी पहले से मौजूद है!`);
    }
    const updated = [...rawCategoriesList, { id: cleanName, label: `🏷️ ${cleanName}` }];
    setRawCategoriesList(updated);
    localStorage.setItem('bb_pos_raw_categories', JSON.stringify(updated));
    await updateGlobalPosConfig({ rawCategories: updated });
    setNewRawCatName('');
    toast.success(`नयी केटेगरी "${cleanName}" जुड़ गई! ✅`);
  };

  // 👉 पुरानी Category का नाम बदलना (Rename + सारे आइटम्स अपडेट)
  const handleRenameRawCategory = async (oldId: string) => {
    const newName = toTitleCase(renameRawCatValue.trim());
    if (!newName) return toast.error("नया नाम लिखें!");
    if (oldId === newName) {
      setRenamingRawCatId(null);
      return;
    }
    if (rawCategoriesList.some(c => c.id.toLowerCase() === newName.toLowerCase() && c.id !== oldId)) {
      return toast.error(`"${newName}" नाम पहले से मौजूद है!`);
    }

    const toastId = toast.loading("केटेगरी का नाम बदला जा रहा है...");
    try {
      const updatedCats = rawCategoriesList.map(c => {
        if (c.id !== oldId) return c;
        const firstToken = c.label.split(' ')[0];
        const hasEmoji = /[^\x00-\x7F]/.test(firstToken);
        return { id: newName, label: hasEmoji ? `${firstToken} ${newName}` : `🏷️ ${newName}` };
      });

      const itemsToMove = rawMaterials.filter(r => getRawCategory(r) === oldId);
      for (let i = 0; i < itemsToMove.length; i += 450) {
        const batch = writeBatch(db);
        itemsToMove.slice(i, i + 450).forEach(r => {
          batch.update(doc(db, "raw_materials", r.id), { category: newName });
        });
        await batch.commit();
      }

      setRawCategoriesList(updatedCats);
      localStorage.setItem('bb_pos_raw_categories', JSON.stringify(updatedCats));
      await updateGlobalPosConfig({ rawCategories: updatedCats });

      if (rawCategoryFilter === oldId) setRawCategoryFilter(newName);
      if (rawFormCategory === oldId) setRawFormCategory(newName);

      setRenamingRawCatId(null);
      setRenameRawCatValue('');
      toast.dismiss(toastId);
      toast.success(`"${oldId}" का नाम बदलकर "${newName}" हो गया (${itemsToMove.length} आइटम्स अपडेट)! ✅`);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("नाम बदलने में त्रुटि आई!");
    }
  };

  // 👉 Category हटाना (Delete)
  const handleDeleteRawCategory = async (catId: string) => {
    if (rawCategoriesList.length <= 1 || catId === 'Other') {
      return toast.error("यह डिफ़ॉल्ट केटेगरी डिलीट नहीं हो सकती!");
    }
    if (!window.confirm(`क्या आप "${catId}" केटेगरी को हटाना चाहते हैं? इसके आइटम "Other" में चले जाएँगे।`)) return;

    const toastId = toast.loading("केटेगरी हटाई जा रही है...");
    try {
      const fallbackCat = rawCategoriesList.find(c => c.id === 'Other')?.id || rawCategoriesList.find(c => c.id !== catId)?.id || 'Other';
      const itemsToMove = rawMaterials.filter(r => getRawCategory(r) === catId);
      for (let i = 0; i < itemsToMove.length; i += 450) {
        const batch = writeBatch(db);
        itemsToMove.slice(i, i + 450).forEach(r => {
          batch.update(doc(db, "raw_materials", r.id), { category: fallbackCat });
        });
        await batch.commit();
      }

      const updatedCats = rawCategoriesList.filter(c => c.id !== catId);
      setRawCategoriesList(updatedCats);
      localStorage.setItem('bb_pos_raw_categories', JSON.stringify(updatedCats));
      await updateGlobalPosConfig({ rawCategories: updatedCats });
      if (rawCategoryFilter === catId) setRawCategoryFilter('All');

      toast.dismiss(toastId);
      toast.success(`"${catId}" हटा दी गई! 🗑️`);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error("हटाने में समस्या आई!");
    }
  };
  // 👉 NEW: Filtered & Sorted Raw Materials (Category + Search + Status + Unit + Sort)
  const filteredRawMaterials = useMemo(() => {
    const queryStr = rawSearchQuery.toLowerCase().trim();
    const filtered = rawMaterials.filter(r => {
      // 1. सर्च फ़िल्टर (नाम या यूनिट)
      if (queryStr) {
        const matchName = (r.name || '').toLowerCase().includes(queryStr);
        const matchUnit = (r.unit || '').toLowerCase().includes(queryStr);
        if (!matchName && !matchUnit) return false;
      }

      // 2. केटेगरी फ़िल्टर
      if (rawCategoryFilter !== 'All') {
        if (getRawCategory(r).toLowerCase() !== rawCategoryFilter.toLowerCase()) return false;
      }

      // 3. यूनिट फ़िल्टर
      if (rawUnitFilter !== 'All') {
        if (String(r.unit || '').trim().toLowerCase() !== rawUnitFilter.toLowerCase()) return false;
      }

      // 4. स्टेटस फ़िल्टर
      const stock = Number(r.stock) || 0;
      const alert = Number(r.lowAlert) || 0;
      const rate = Number(r.lastRate) || 0;
      const consumed = Number(r.totalConsumed) || 0;

      if (rawRateFilter === 'missing_rate' && rate > 0) return false;
      if (rawRateFilter === 'low_stock' && stock > alert) return false;
      if (rawRateFilter === 'out_of_stock' && stock > 0) return false;
      if (rawRateFilter === 'in_stock' && stock <= alert) return false;
      if (rawRateFilter === 'consumed' && consumed <= 0) return false;

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (rawSortBy === 'name_asc') return String(a.name || '').localeCompare(String(b.name || ''));
      if (rawSortBy === 'name_desc') return String(b.name || '').localeCompare(String(a.name || ''));
      if (rawSortBy === 'stock_asc') return (Number(a.stock) || 0) - (Number(b.stock) || 0);
      if (rawSortBy === 'stock_desc') return (Number(b.stock) || 0) - (Number(a.stock) || 0);
      if (rawSortBy === 'value_desc') {
        const vA = (Number(a.stock) || 0) * (Number(a.lastRate) || 0);
        const vB = (Number(b.stock) || 0) * (Number(b.lastRate) || 0);
        return vB - vA;
      }
      if (rawSortBy === 'consumed_desc') return (Number(b.totalConsumed) || 0) - (Number(a.totalConsumed) || 0);
      if (rawSortBy === 'rate_desc') return (Number(b.lastRate) || 0) - (Number(a.lastRate) || 0);
      return 0;
    });
  }, [rawMaterials, rawSearchQuery, rawCategoryFilter, rawRateFilter, rawUnitFilter, rawSortBy]);
 // ==========================================
  // 👉 NEW: EXCEL (CSV) IMPORT & EXPORT LOGIC
  // ==========================================

 // 1. Raw Materials Export / Template (With Rate)
  const handleExportRawCSV = () => {
    const headers = ["Name", "Unit", "CurrentStock", "LowStockAlert", "Rate"];
    let csv = headers.join(",") + "\n";
    
    if (rawMaterials.length === 0) {
      csv += "Milk,Ltr,10,2,60\nPizza Base,Pcs,50,10,15\nCheese,Kg,5,1,450\n";
    } else {
      rawMaterials.forEach(r => {
        csv += `"${r.name}","${r.unit}",${r.stock},${r.lowAlert},${Number(r.lastRate) || 0}\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Raw_Materials_With_Rates_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    toast.success("Excel फ़ाइल डाउनलोड हो गई! इसमें भाव (Rate) भरकर वापस Import करें 📥");
  };

  // 2. Raw Materials Import (With Rate)
  const handleImportRawCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsRawExcelProcessing(true);
    const toastId = toast.loading("कच्चा माल व भाव अपडेट हो रहे हैं...");

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const rows = text.split(/\r?\n/).filter(row => row.trim() !== '');
        
        if (rows.length < 2) throw new Error("File is empty or missing headers!");

        let batch = writeBatch(db);
        let updatedCount = 0;
        let addedCount = 0;

        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => c.replace(/"/g, '').trim());
          if (cols.length < 4 || !cols[0]) continue;

          const name = cols[0];
          const unit = cols[1] || 'Kg';
          const stock = Number(cols[2]) || 0;
          const lowAlert = Number(cols[3]) || 5;
          const rate = Number(cols[4]) || 0; // 👉 Excel से भाव पढ़ेगा

          const existing = rawMaterials.find(r => r.name.toLowerCase() === name.toLowerCase());
          
          if (existing) {
            batch.update(doc(db, "raw_materials", existing.id), { stock, unit, lowAlert, lastRate: rate });
            updatedCount++;
          } else {
            const newRef = doc(collection(db, "raw_materials"));
            batch.set(newRef, { name, unit, stock, lowAlert, lastRate: rate, totalReceived: stock, totalConsumed: 0 });
            addedCount++;
          }
        }

        await batch.commit();
        toast.dismiss(toastId);
        toast.success(`सफलतापूर्वक ${updatedCount} सामानों के भाव और स्टॉक अपडेट हो गए! 🎉`);
      } catch (err) {
        toast.dismiss(toastId);
        toast.error("अपलोड फेल हो गया। कृपया सही फॉर्मेट चेक करें!");
      } finally {
        setIsRawExcelProcessing(false);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };
  // 3. Menu Items Export / Template
  const handleExportMenuCSV = () => {
    const headers = ["ItemCode", "ItemName", "Category", "Price", "IsAvailable"];
    let csv = headers.join(",") + "\n";
    
    if (products.length === 0) {
      csv += "101,Aloo Tikki Burger,Burgers,50,TRUE\n102,Cold Coffee,Beverages,80,TRUE\n";
    } else {
      products.forEach(p => {
        csv += `"${p.itemCode || ''}","${p.name}","${p.category || 'General'}",${p.price},${p.isAvailable !== false ? 'TRUE' : 'FALSE'}\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Menu_Items_Template_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    toast.success("Excel Template Downloaded! 📥");
  };

  // 4. Menu Items Import
  const handleImportMenuCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsMenuExcelProcessing(true);
    const toastId = toast.loading("मेनू आइटम अपलोड हो रहे हैं...");

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const rows = text.split(/\r?\n/).filter(row => row.trim() !== '');
        if (rows.length < 2) throw new Error("File is empty!");

        let batch = writeBatch(db);
        let updatedCount = 0;
        let addedCount = 0;

        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => c.replace(/"/g, '').trim());
          if (cols.length < 4 || !cols[1]) continue; // Name is mandatory

          const itemCode = cols[0];
          const name = cols[1];
          const category = cols[2] || 'General';
          const price = Number(cols[3]) || 0;
          const isAvailable = cols[4]?.toUpperCase() !== 'FALSE';

          // चेक करें कि क्या Item Code या Name मौजूद है?
          const existing = products.find(p => 
            (itemCode && p.itemCode === itemCode) || 
            (p.name.toLowerCase() === name.toLowerCase())
          );
          
          if (existing) {
            batch.update(doc(db, "products", existing.id), { name, category, price, isAvailable, itemCode });
            updatedCount++;
          } else {
            const newRef = doc(collection(db, "products"));
            batch.set(newRef, { name, itemCode, category, price, isAvailable, updatedAt: new Date() });
            addedCount++;
          }
        }

        await batch.commit();
        toast.dismiss(toastId);
        toast.success(`${addedCount} आइटम जुड़े और ${updatedCount} अपडेट हुए! 🎉`);
      } catch (err) {
        toast.dismiss(toastId);
        toast.error("अपलोड फेल हो गया!");
      } finally {
        setIsMenuExcelProcessing(false);
      }
    };
    reader.readAsText(file);
    e.target.value = ''; 
  };
// 5. Recipe Mapping Export / Template
// ==========================================
  // 👉 NEW SMART MATRIX RECIPE EXCEL (आसान तरीका)
  // ==========================================
// 👉 NEW: Delete ALL Recipes (SOP) from Firebase
  const handleClearAllRecipes = async () => {
    if (!window.confirm("⚠️ क्या आप सच में सभी आइटम्स की रेसिपी (SOP) डिलीट करना चाहते हैं? \n\n(मेनू आइटम और कच्चा माल डिलीट नहीं होगा, सिर्फ जुड़ी हुई रेसिपी हटेगी)")) return;
    
    const toastId = toast.loading("सभी रेसिपी डिलीट की जा रही हैं...");
    try {
      const snap = await getDocs(collection(db, "products"));
      let batch = writeBatch(db);
      let count = 0;
      
      snap.docs.forEach((d) => {
        batch.update(doc(db, "products", d.id), { recipe: [] }); // रेसिपी को खाली (Empty) कर रहे हैं
        count++;
      });
      
      await batch.commit();
      
      // Local state भी तुरंत अपडेट कर दें
      setProducts(prev => prev.map(p => ({ ...p, recipe: [] })));
      
      toast.dismiss(toastId);
      toast.success(`सभी ${count} आइटम्स से पुरानी रेसिपी पूरी तरह डिलीट हो गई है! 🗑️✨`);
    } catch (err) {
      toast.dismiss(toastId);
      toast.error("रेसिपी डिलीट करने में समस्या आई!");
    }
  };
  // 5. Recipe Mapping Export (Matrix Format)
  const handleExportRecipeCSV = () => {
    if (rawMaterials.length === 0) {
      return toast.error("पहले कम से कम 1 कच्चा माल (Raw Material) ऐड करें!");
    }

    // ऊपर की हेडिंग्स (सारे कच्चे माल के नाम)
    const rawHeaders = rawMaterials.map(rm => `${rm.name} (${rm.unit})`);
    const baseHeaders = ["Item_Code", "Item_Name", "Variant_Size"];
    let csv = [...baseHeaders, ...rawHeaders].join(",") + "\n";

    if (products.length === 0) {
      // डमी रो अगर मेनू खाली है
      let emptyRow = `"101","Sample Burger","All"`;
      rawHeaders.forEach(() => emptyRow += `,0`);
      csv += emptyRow + "\n";
    } else {
      products.forEach(p => {
        // अगर आइटम में साइज़ (Half/Full) हैं, तो हर साइज़ के लिए अलग लाइन बनेगी
        let variantsToList = ['All'];
        if (p.variants && Object.keys(p.variants).length > 0) {
          variantsToList = Object.keys(p.variants);
        }

        variantsToList.forEach(vName => {
          let row = [
            `"${p.itemCode || ''}"`,
            `"${p.name.replace(/"/g, '""')}"`, // नाम में अगर कोमा/कोटेशन हो तो सेफ करना
            `"${vName}"`
          ];

          // हर कच्चे माल के लिए चेक करें कि क्या वो इस आइटम में डला है?
          rawMaterials.forEach(rm => {
            let qty = 0;
            if (p.recipe) {
              // 'All' वाला माल भी उठाएं और इस खास साइज़ (Half/Full) वाला भी
              const matched = p.recipe.find((r: any) => r.rawId === rm.id && (r.variant === vName || r.variant === 'All'));
              if (matched) qty = matched.qty;
            }
            // 👉 FIX: qty (नंबर) को String() में लपेट दिया है ताकि TypeScript एरर न दे
            row.push(String(qty)); 
          });

          csv += row.join(",") + "\n";
        });
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Smart_Recipe_Mapping_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    toast.success("आसान Recipe Excel डाउनलोड हो गई! 📥");
  };
// 6. Recipe Mapping Import - ✨ AUTO ADD & DUPLICATE CLEANER
  const handleImportRecipeCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsRecipeExcelProcessing(true);
    const toastId = toast.loading("रेसिपी क्लीन और अपडेट हो रही है...");

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const rows = text.split(/\r?\n/).filter(row => row.trim() !== '');
        if (rows.length < 2) throw new Error("File empty");

        const headers = rows[0].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(h => h.replace(/"/g, '').trim());
        
        let batch = writeBatch(db);
        let newRawAddedCount = 0;
        
        const rawCols: { colIndex: number, rawItem: any }[] = [];
        for (let c = 3; c < headers.length; c++) {
          let hName = headers[c];
          let rawName = hName.split(' (')[0].trim(); 
          let rawUnit = hName.includes('(') ? hName.split('(')[1].replace(')', '').trim() : 'Kg';

          let rawItem = rawMaterials.find(r => r.name.toLowerCase() === rawName.toLowerCase());
          
          if (rawItem) {
            rawCols.push({ colIndex: c, rawItem });
          } else {
            const newRawRef = doc(collection(db, "raw_materials"));
            const newRawObj = {
              id: newRawRef.id, name: rawName, unit: rawUnit, stock: 0, lowAlert: 5, totalReceived: 0, totalConsumed: 0
            };
            batch.set(newRawRef, newRawObj);
            rawCols.push({ colIndex: c, rawItem: newRawObj });
            newRawAddedCount++;
          }
        }

        const productUpdates: { [prodId: string]: any[] } = {};

        for (let i = 1; i < rows.length; i++) {
          const cols = rows[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(c => c.replace(/"/g, '').trim());
          const itemCode = cols[0];
          const itemName = cols[1];
          const variantSize = cols[2] || 'All';

          const product = products.find(p => (itemCode && p.itemCode === itemCode) || p.name.toLowerCase() === itemName.toLowerCase());
          if (!product) continue;

          if (!productUpdates[product.id]) productUpdates[product.id] = [];

          rawCols.forEach(rc => {
             let val = Number(cols[rc.colIndex]?.replace(/,/g, '')) || 0;
             if (val > 0) {
               // 🔥 MAGIC: DUPLICATE CHECKER (यह एक ही चीज़ को दोबारा नहीं जुड़ने देगा)
               const existingIndex = productUpdates[product.id].findIndex(r => r.rawId === rc.rawItem.id && r.variant === variantSize);
               
               if (existingIndex > -1) {
                  productUpdates[product.id][existingIndex].qty = val; 
               } else {
                  productUpdates[product.id].push({
                    rawId: rc.rawItem.id,
                    name: rc.rawItem.name,
                    qty: val,
                    unit: rc.rawItem.unit,
                    variant: variantSize,
                    orderType: 'All'
                  });
               }
             }
          });
        }

        let updatedCount = 0;
        for (const [prodId, recipeArr] of Object.entries(productUpdates)) {
          // 👉 यह लाइन फायरबेस के पुराने सारे कचरे को मिटाकर सिर्फ नई सही लिस्ट डाल देगी!
          batch.update(doc(db, "products", prodId), { recipe: recipeArr }); 
          updatedCount++;
        }

        await batch.commit();
        toast.dismiss(toastId);
        toast.success(`डुप्लीकेट कचरा साफ हो गया! ${updatedCount} रेसिपी सही से सेट हो गईं! 🎉`);
        
      } catch(e) {
        toast.dismiss(toastId);
        toast.error("अपलोड फेल हो गया!");
      } finally {
        setIsRecipeExcelProcessing(false);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

const isCurrentlyDark = themeMode === 'dark' || (themeMode === 'auto' && isSystemDark);
  const mainClass = "h-screen w-screen flex font-sans antialiased overflow-hidden transition-colors duration-300 " + 
    (isCurrentlyDark ? "dark bg-[#121212] text-neutral-100" : "bg-[#f4f5f7] text-neutral-900");

  return (
    <div className={mainClass}>
      <Toaster position="top-right" />

      {/* TERMINAL LOCK / LOGIN */}
      {!isLoggedIn ? (
        <div className="fixed inset-0 bg-neutral-950 text-white flex flex-col items-center justify-center p-4 z-50">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-10 shadow-2xl space-y-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <div className="p-4 bg-orange-500/10 text-orange-500 rounded-full border border-orange-500/20"><SafeLock size={36} /></div>
              <h1 className="text-2xl font-black uppercase text-yellow-500 tracking-wider">{storeNameConfig || 'BUM BUM CAFE'} - POS</h1>
<p className="text-xs text-neutral-400">Terminal Locked • Enter Staff PIN</p>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (navigator.onLine) {
                  const snap = await getDocs(query(collection(db, "cafe_users"), where("pin", "==", pinInput.trim())));
                  if (!snap.empty) {
                    const uDoc = snap.docs[0].data();
                    setIsLoggedIn(true);
                    setCurrentUser({ id: snap.docs[0].id, ...uDoc });
                    localStorage.setItem("bb_pos_user_pc", JSON.stringify({ id: snap.docs[0].id, ...uDoc }));
                    toast.success(`Welcome, ${uDoc.name}!`);
                    setTimeout(() => searchInputRef.current?.focus(), 150);
                    return;
                  }
                }
              // केवल पहली बार जब cafe_users खाली हो तभी 9999 से Setup Admin खुले
                if (navigator.onLine && pinInput.trim() === '9999') {
                  const allStaffSnap = await getDocs(query(collection(db, "cafe_users"), limit(1)));
                  if (allStaffSnap.empty) {
                    const adminUser = { id: 'setup_admin', name: 'Admin (Owner)', role: 'admin', pin: '9999' };
                    setIsLoggedIn(true);
                    setCurrentUser(adminUser);
                    localStorage.setItem("bb_pos_user_pc", JSON.stringify(adminUser));
                    toast.success("Welcome Setup Admin! कृपया Settings में स्टाफ जोड़ें। 👑");
                    setTimeout(() => searchInputRef.current?.focus(), 150);
                    return;
                  }
                }
                toast.error("❌ गलत PIN! कृपया अपनी सही Staff PIN डालें।");
              } catch (err) {
                toast.error("Login verification failed");
              }
              setPinInput('');
            }} className="space-y-4">
              <input type="password" maxLength={6} value={pinInput} onChange={e => setPinInput(e.target.value)} placeholder="Enter PIN" className="w-full bg-neutral-950 border border-neutral-800 text-center text-3xl font-mono py-4 rounded-2xl outline-none text-orange-400 tracking-widest" autoFocus />
              <button type="submit" className="w-full py-4 bg-orange-600 hover:bg-orange-500 text-white font-black text-sm uppercase rounded-2xl tracking-wider transition-all shadow-lg">Unlock Terminal</button>
            </form>
          </motion.div>
        </div>
      ) : (
        <>
          {/* SIDEBAR NAVIGATION */}
          <aside className={`${isSidebarCollapsed ? 'w-20' : 'w-64'} bg-white dark:bg-neutral-900 border-r border-neutral-300 dark:border-neutral-800 flex flex-col justify-between p-4 shrink-0 select-none h-full transition-all duration-300 relative`}>
            <button onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)} className="absolute -right-3 top-7 bg-orange-600 text-white p-1 rounded-full shadow-md hover:bg-orange-500 transition-all z-20">
              {isSidebarCollapsed ? <SafeChevronRight size={14} /> : <SafeChevronLeft size={14} />}
            </button>

            <div className="space-y-6 overflow-hidden">
              <div className="flex items-center justify-between border-b border-neutral-300 dark:border-neutral-800 pb-4">
                <div className="flex items-center gap-3 truncate">
                  <SafeDatabase className="text-orange-500 shrink-0" size={22} />
                  {!isSidebarCollapsed && (
                    <div className="truncate">
                     <h1 className="text-xs font-black uppercase text-orange-600 dark:text-yellow-500 truncate">{storeNameConfig || 'Bum Bum Cafe'}</h1>
                      <span className="text-[9px] text-neutral-600 dark:text-neutral-400 font-bold block truncate">
                        👤 {currentUser?.name || 'Staff'} • {terminalId}
                      </span>
                    </div>
                  )}
                </div>
              </div>

          <nav className="space-y-1.5">
                {[
                  { id: 'admin_portal', label: 'Admin Portal (Web)', icon: Power, roles: ['admin'] }, // 👉 ADDED ADMIN TAB HERE
                  { id: 'dashboard', label: 'Smart Dashboard', icon: LayoutDashboard, roles: ['admin'] }, // 👉 Cashier को एक्सेस दिया 
                  { id: 'billing', label: 'Counter [F2]', icon: ShoppingBag, roles: ['admin', 'cashier', 'captain'] },
                  { id: 'orders', label: `Live Orders (${activeLiveOrders.length})`, icon: Clock, roles: ['admin', 'cashier', 'delivery', 'captain'] },
                  { id: 'settlement', label: `Daily Bills (${unsettledOrdersCount})`, icon: Receipt, roles: ['admin', 'cashier'] },
                  { id: 'expenses', label: 'Expense Book (खर्च)', icon: IndianRupee, roles: ['admin', 'cashier'] },
                  { id: 'staff_mgmt', label: 'Staff & Salary', icon: SafeUserPlus, roles: ['admin'] },
                  { id: 'tables', label: `Tables (${activeTableOrders.length})`, icon: LayoutGrid, roles: ['admin', 'cashier', 'captain'] },
                  { id: 'settings', label: 'Settings', icon: Settings, roles: ['admin'] },
                  { id: 'inventory', label: 'Menu & Stock', icon: Layers, roles: ['admin'] },
                  { id: 'receipts', label: 'Past Receipts', icon: Printer, roles: ['admin', 'cashier'] },
                 
                  { id: 'udhari', label: 'Udhari (उधार)', icon: SafeFileText, roles: ['admin', 'cashier'] },
                  { id: 'customers', label: 'Customers Profile', icon: SafeUserPlus, roles: ['admin', 'cashier'] },
                ].filter((item: any) => item.roles.includes(currentUser?.role || 'cashier')).map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button 
                      key={item.id} 
                      onClick={() => { triggerBeep('tap'); setActiveTab(item.id as any); }} 
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all ${isActive ? "bg-orange-600 text-white shadow-lg shadow-orange-600/30" : "text-neutral-800 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800"}`}
                    >
                      <div className="flex items-center gap-3 truncate">
                        <Icon size={16} className="shrink-0" />
                        {!isSidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </div>
                     {!isSidebarCollapsed && item.id === 'settlement' && unsettledOrdersCount > 0 && (
                        <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-black animate-pulse">{unsettledOrdersCount}</span>
                      )}
                      {!isSidebarCollapsed && item.id === 'tables' && activeTableOrders.length > 0 && (
                        <span className="bg-amber-500 text-black text-[10px] px-2 py-0.5 rounded-full font-black">{activeTableOrders.length}</span>
                      )}
                      
                      {/* 👉 NEW: Live Online Orders Badge (ऑनलाइन आर्डर का चमकता हुआ बैज) */}
                      {!isSidebarCollapsed && item.id === 'orders' && activeLiveOrders.length > 0 && (
                        <span className="bg-cyan-500 text-white text-[10px] px-2 py-0.5 rounded-full font-black animate-bounce shadow-[0_0_8px_rgba(6,182,212,0.8)]">
                          {activeLiveOrders.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {!isSidebarCollapsed && (
                <div className="pt-2 border-t border-neutral-300 dark:border-neutral-800 space-y-1.5">
                  <div className="flex justify-between items-center px-1">
                    <span className="text-[10px] font-black uppercase text-neutral-500">POS Tools</span>
                    <button onClick={() => setIsHelpModalOpen(true)} className="text-[10px] text-orange-600 font-bold hover:underline flex items-center gap-1">
                      <SafeHelpCircle size={12} /> Help [F1]
                    </button>
                  </div>
                 <button onClick={() => {
                   setEditingExpenseId(null);
                   setExpenseTitle('');
                   setExpenseAmount('');
                   setExpenseNote('');
                   setExpenseStaffName('');
                   setExpenseSource('drawer');
                   setExpenseCategory('Milk / Dairy');
                   setExpenseDateInput(new Date().toISOString().split('T')[0]);
                   setIsExpenseModalOpen(true);
                 }} className="w-full bg-neutral-200 dark:bg-neutral-800 p-2 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1.5 text-neutral-800 dark:text-white hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors">
                    <Receipt size={13} className="text-red-500 shrink-0" />
                    <span className="truncate">+ Quick Expense</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-1.5 pt-3 border-t border-neutral-300 dark:border-neutral-800">
             <button 
  onClick={async () => { await syncOfflineAll(true); }} 
  disabled={isSyncing} 
  className={`w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl text-[10px] font-black uppercase transition-colors duration-300 ${
    syncSuccess 
      ? 'bg-green-500/20 text-green-600 dark:text-green-400' 
      : 'text-amber-700 dark:text-yellow-500 bg-amber-500/15 hover:bg-amber-500/25'
  }`}
>
  {isSyncing ? <Loader2 className="animate-spin shrink-0" size={13} /> : (syncSuccess ? <Check size={13} /> : <SafeRefreshCw size={13} />)}
  {!isSidebarCollapsed && <span className="truncate">{syncSuccess ? 'Synced Data ✅' : 'Sync Cloud'}</span>}
</button>
              <button onClick={() => { setIsLoggedIn(false); setCurrentUser(null); localStorage.removeItem("bb_pos_user_pc"); }} className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl text-[10px] font-black uppercase text-red-600 bg-red-500/15 hover:bg-red-500/25 transition-colors">
                <SafeLogOut size={13} className="shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">Lock Terminal</span>}
              </button>
            </div>
          </aside>

          {/* MAIN WORKSPACE */}
          <main className="flex-1 flex h-full overflow-hidden">
            
            {/* TAB 1: COUNTER BILLING */}
            {activeTab === 'billing' && (
              <div className="flex-1 flex h-full overflow-hidden">
                <div className="flex-1 flex flex-col p-4 h-full overflow-hidden">
                  
                  {/* RUNNING TABLE INDICATOR BANNER */}
                  {activeEditingOrderId && (
                    <div className="mb-2 bg-amber-500/20 border border-amber-500 p-2.5 rounded-xl flex items-center justify-between shrink-0 shadow-sm">
                      <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs font-black uppercase">
                        <SafeEdit3 size={16} />
                        <span>🪑 Table {tableNumber} (Active Bill #{activeEditingBillNumber}) - Running Order Active</span>
                      </div>
                      <button onClick={() => { setActiveEditingOrderId(null); setActiveEditingBillNumber(null); setActiveEditingOriginalItems([]); setCart([]); }} className="text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white text-xs font-bold underline">
                        Exit Table (Clear)
                      </button>
                    </div>
                  )}

                  {/* SEARCH BAR (F2) & QUICK ACTIONS */}
                  <div className="flex gap-2.5 mb-2.5 items-center shrink-0">
                    <div className="relative flex-1">
                      <SafeSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" size={18} />
                      <input 
                        ref={searchInputRef}
                        type="text" 
                        placeholder="Search item / Type Code or Qty*Code (e.g. 101 or 3*101) & hit [Enter]... [F2]" 
                       value={searchQuery} 
onChange={handleTitleCaseChange(setSearchQuery)}
                        onKeyDown={handleSearchInputKeyDown} 
                        className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl py-2.5 pl-10 pr-4 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:border-orange-500 shadow-sm" 
                        autoFocus
                      />
                    </div>
                    {currentUser?.role !== 'captain' && currentUser?.role !== 'delivery' && (
                      <>
                        <button 
                          onClick={() => setIsCatManagerModalOpen(true)} 
                          className="bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 px-3 py-2.5 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 shrink-0"
                        >
                          <ArrowLeftRight size={14} className="text-orange-500" /> Reorder Cats
                        </button>
                        <button 
                          onClick={() => handleOpenItemEditor(null)} 
                          className="bg-orange-600 hover:bg-orange-500 text-white px-3.5 py-2.5 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 shadow shrink-0"
                        >
                          <SafePlus size={15} /> Add Item
                        </button>
                      </>
                    )}
                  </div>

              {/* CATEGORIES BAR (Custom Images & Icons Only) */}
                  <div className="flex flex-wrap gap-1.5 pb-2 shrink-0 max-h-[110px] overflow-y-auto pr-1 content-start">
                    {['Top Items', ...categories].map((cat) => {
                      const cleanCatName = cat.replace('⭐ ', ''); 
                      const isSelected = selectedCategory === cat || selectedCategory === cleanCatName || selectedCategory === `⭐ ${cleanCatName}`;
                      const count = cleanCatName === 'All' ? products.length : products.filter(p => p.category?.toLowerCase() === cleanCatName.toLowerCase()).length;
                      
                      // 👉 चेक करें कि क्या आपने खुद की इमेज डाली है?
                      const customImg = categoryImages[cleanCatName];

                      return (
                        <button 
                          key={cat}
                          title={cleanCatName} 
                          onClick={() => { triggerBeep('tap'); setSelectedCategory(cat === 'Top Items' ? '⭐ Top Items' : cat); }} 
                          className={`px-2 py-1.5 rounded-lg flex items-center justify-center gap-1.5 border transition-all shadow-sm ${
                            isSelected 
                              ? "bg-orange-600 text-white border-orange-600 shadow-md scale-[1.05]" 
                              : "bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-orange-50 dark:hover:bg-neutral-700"
                          }`}
                        >
                          {/* 👉 अगर आपने इमेज लिंक डाला है, तो वो दिखेगी, वरना सिस्टम वाला इमोजी */}
                          {customImg ? (
                            <img src={customImg} alt={cleanCatName} className="w-5 h-5 object-contain rounded-sm" onError={(e) => e.currentTarget.style.display = 'none'} />
                          ) : (
                            <span className="text-lg leading-none">{getCategoryIcon(cleanCatName)}</span>
                          )}

                          <span className={`text-[9px] px-1 py-0.5 rounded font-mono font-black leading-none ${
                            isSelected ? 'bg-black/30 text-white' : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-400'
                          }`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {/* PRODUCTS GRID (100% Guaranteed Name & Price Display with Fixed 82px Image Height) */}
                  {loading ? (
                    <div className="flex items-center justify-center flex-1"><Loader2 className="animate-spin text-orange-500" size={32} /></div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 gap-2.5 overflow-y-auto flex-1 pr-1.5 content-start">
                      {filteredMenu.map((item) => {
                        const isAvail = item.isAvailable !== false;
                        const imgUrl = item.image || item.imageUrl || item.img;
                        const displayName = item.name || item.title || item.itemName || "Cafe Item";
                        const displayPrice = Number(item.price) || (item.variants && Object.values(item.variants)[0]) || 0;

                        return (
                          <button 
                            key={item.id} 
                            disabled={!isAvail} 
                            onClick={() => handleItemClick(item)} 
                            className={`border rounded-2xl text-left flex flex-col overflow-hidden h-[155px] min-h-[155px] transition-all duration-150 hover:scale-[1.02] active:scale-95 shadow-sm relative ${
                              isAvail 
                                ? "bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-800 hover:border-orange-500" 
                                : "opacity-40 bg-neutral-200 dark:bg-neutral-950 pointer-events-none"
                            }`}
                          >
                           <div className="w-full h-[82px] max-h-[82px] min-h-[82px] bg-neutral-200 dark:bg-neutral-800 relative shrink-0 overflow-hidden flex items-center justify-center">
                              {imgUrl ? (
                                <>
                                  <img 
                                    src={imgUrl} 
                                    alt={displayName} 
                                    className="w-full h-full object-cover absolute inset-0 z-10" 
                                    loading="lazy" 
                                    onError={(e) => { e.currentTarget.style.display = 'none'; }} 
                                  />
                                  <span className="text-neutral-500 text-[10px] font-black uppercase tracking-wider px-2 text-center absolute inset-0 flex items-center justify-center z-0">
                                    {item.category || "Cafe Item"}
                                  </span>
                                </>
                              ) : (
                                <span className="text-neutral-500 text-[10px] font-black uppercase tracking-wider px-2 text-center absolute inset-0 flex items-center justify-center">
                                  {item.category || "Cafe Item"}
                                </span>
                              )}
                              {item.itemCode && (
                                <span className="absolute top-1 right-1 bg-black/90 text-yellow-400 font-mono text-[9px] font-black px-1.5 py-0.5 rounded border border-yellow-500/50 shadow z-10">
                                  #{item.itemCode}
                                </span>
                              )}
                            </div>

                            <div className="p-2 flex-1 flex flex-col justify-between w-full bg-white dark:bg-neutral-900 min-h-[65px]">
                              <p className="font-bold text-[11px] line-clamp-2 text-neutral-900 dark:text-white leading-tight">
                                {displayName}
                              </p>
                              <div className="flex justify-between items-center pt-1 border-t border-neutral-100 dark:border-neutral-800">
                                <span className="text-xs font-mono font-black text-orange-600 dark:text-orange-400">
                                  ₹{displayPrice}
                                </span>
                                <span className="text-[8px] font-bold text-neutral-500 truncate max-w-[70px]">
                                  {item.category || 'General'}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
{/* RIGHT CART PANEL */}
                <div className="w-96 bg-white dark:bg-neutral-900 border-l border-neutral-300 dark:border-neutral-800 flex flex-col p-3 h-full shadow-2xl justify-between overflow-hidden">
                  <div className="flex flex-col h-full overflow-hidden">
                    <div className="flex items-center justify-between border-b border-neutral-300 dark:border-neutral-800 pb-2 mb-2 shrink-0 gap-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-xs font-black uppercase text-orange-600 dark:text-orange-500 whitespace-nowrap">Cart ({cart.length})</h3>
                        <button onClick={handleHoldCurrentCart} title="Park Cart [F3]" className="text-[10px] font-black uppercase px-2 py-0.5 bg-amber-500/20 text-amber-700 dark:text-amber-400 hover:bg-amber-500/30 rounded-md border border-amber-500/40 flex items-center gap-1 whitespace-nowrap">
                          <SafePauseCircle size={11} /> Hold [F3]
                        </button>
                        <button
                          onClick={() => setIsHeldCartsModalOpen(true)}
                          title="View Parked Carts"
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border flex items-center gap-1 whitespace-nowrap transition-colors ${
                            heldCarts.length > 0
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                              : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-700'
                          }`}
                        >
                          <SafePlayCircle size={11} /> Parked ({heldCarts.length})
                        </button>
                      </div>
                      <button onClick={() => { setCart([]); setCartCustSearchInput(''); setGuestMen(''); setGuestWomen(''); setGuestKids(''); }} className="text-red-500 text-[11px] font-bold hover:underline flex items-center gap-1 whitespace-nowrap"><SafeTrash2 size={13} /> Clear [Del]</button>
                    </div>

                    {/* 👉 NEW: DYNAMIC CUSTOMER SEARCH (NAME OR NUMBER) & REDEEM SECTION */}
                    <div className="bg-neutral-100 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 mb-2 shrink-0 space-y-2 relative">
                      <div className="flex gap-1.5 relative">
                        {/* 👉 NEW: यहाँ ref={custDropdownRef} जोड़ा गया है ताकि बाहर का क्लिक पहचाना जा सके */}
                        <div className="relative flex-1" ref={custDropdownRef}>
                          <input 
  ref={phoneInputRef}
                            type="text"
                            placeholder="ग्राहक का नाम या मोबाइल नंबर..." 
                            value={cartCustSearchInput} 
                            onChange={handleCustomerSearchChange}
                            onFocus={() => { 
                              // 👉 Focus होने पर अगर इनपुट खाली है, तो Recent लिस्ट खोलें
                              if (!cartCustSearchInput && recentCartCustomers.length > 0) {
                                const enrichedRecents = recentCartCustomers.map(rc => {
                                  const fullCust = allCustomers.find(c => c.phone === rc.phone || c.id === rc.phone);
                                  return fullCust || rc;
                                });
                                setCustSuggestions(enrichedRecents);
                                setShowCustDropdown(true);
                              } else if (custSuggestions.length > 0) {
                                setShowCustDropdown(true); 
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (showCustDropdown && custSuggestions.length > 0) {
                                  handleSelectDropdownCustomer(custSuggestions[0]); 
                                } else if (customerPhone.length === 10) {
                                  setShowCustDropdown(false);
                                  searchCustomerByExactPhone(customerPhone); 
                                }
                              }
                            }}
                            className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-neutral-900 dark:text-white outline-none font-bold placeholder:font-normal placeholder:text-neutral-400" 
                          />
                          
                          {/* कट (X) बटन ताकि नया नाम डाल सकें */}
                          {cartCustSearchInput && (
                            <button onClick={() => { 
                              setCartCustSearchInput(''); 
                              setCustomerPhone(''); 
                             setCustomerName(''); 
                              setCustomerGamePoints(0); // 👉 NEW
                              setShowCustDropdown(false);
                              setShowNewCustForm(false); 
                              
                              // 👉 क्रॉस दबाते ही रिसेंट लिस्ट खोल दें
                              if (recentCartCustomers.length > 0) {
                                const enrichedRecents = recentCartCustomers.map(rc => {
                                  const fullCust = allCustomers.find(c => c.phone === rc.phone || c.id === rc.phone);
                                  return fullCust || rc;
                                });
                                setCustSuggestions(enrichedRecents);
                                setShowCustDropdown(true);
                              }
                              setTimeout(() => phoneInputRef.current?.focus(), 50);
                            }} className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-red-500 transition-colors">
                               <X size={14} />
                            </button>
                          )}
                          
                          {/* 👉 DROPDOWN LIST (हवा में लटकती हुई) */}
                          {showCustDropdown && custSuggestions.length > 0 && (
                             <div className="absolute top-[110%] left-0 w-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl shadow-2xl z-[100] max-h-56 overflow-y-auto">
                                
                                {/* 👉 रिसेंट लिस्ट के लिए छोटा सा हेडर */}
                                {!cartCustSearchInput && (
                                   <div className="px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-800 border-b border-neutral-200 dark:border-neutral-700 text-[9px] font-black uppercase text-neutral-500 sticky top-0">
                                     🕒 Recent Customers (आखिरी 10)
                                   </div>
                                )}

                                {custSuggestions.map((cust, idx) => (
                                    <div key={idx} onClick={() => handleSelectDropdownCustomer(cust)} className="p-2.5 border-b border-neutral-100 dark:border-neutral-800 hover:bg-orange-50 dark:hover:bg-orange-500/20 cursor-pointer flex justify-between items-center transition-colors">
                                        <div>
                                            <p className="font-black text-xs text-neutral-900 dark:text-white leading-none">{cust.name || 'Walk-in Guest'}</p>
                                            <p className="font-mono text-[10px] text-neutral-500 mt-1">📞 {cust.phone}</p>
                                        </div>
                                        <span className="text-[10px] bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 px-1.5 py-1 rounded-md font-black border border-amber-200 dark:border-amber-500/30">
                                          ⭐ {cust.points || 0}
                                        </span>
                                    </div>
                                ))}
                             </div>
                          )}
                        </div>
                        
                        {/* अगर लिस्ट में न मिले, तो नया बनाने का बटन */}
                        <button 
                          type="button" 
                          onClick={() => {
                             setShowCustDropdown(false);
                             searchCustomerByExactPhone(customerPhone);
                          }} 
                          className="bg-orange-600 hover:bg-orange-500 text-white px-3 rounded-lg text-[10px] font-black uppercase shadow-sm shrink-0"
                        >
                          नया जोड़ें
                        </button>
                        
                       {/* 👉 NEW: 👥 गेस्ट जोड़ने का बटन */}
                        <button 
                          type="button" 
                          onClick={() => setIsGuestModalOpen(true)}
                          title="Guest Count (कितने लोग आए?)"
                          className={`px-2.5 rounded-lg text-[11px] font-black uppercase shadow-sm shrink-0 flex items-center gap-1 transition-colors ${
                            (Number(guestMen) || 0) + (Number(guestWomen) || 0) + (Number(guestKids) || 0) > 0 
                              ? 'bg-blue-600 hover:bg-blue-500 text-white border-blue-600' 
                              : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                          }`}
                        >
                          👥{((Number(guestMen) || 0) + (Number(guestWomen) || 0) + (Number(guestKids) || 0)) > 0
                            ? ` ${(Number(guestMen) || 0) + (Number(guestWomen) || 0) + (Number(guestKids) || 0)}`
                            : ''}
                        </button>
                        
                        {/* 🎰 गेम चेक करने का क्विक बटन */}
                        <button 
                          type="button"
                          onClick={() => {
                            setGameSearchInput(customerPhone || cartCustSearchInput);
                            if (customerPhone.length === 10) handleVerifyGameCode(customerPhone);
                            setIsGameVerifyModalOpen(true);
                          }} 
                          title="गेम इनाम चेक करें" 
                          className="bg-purple-600 hover:bg-purple-500 text-white px-2.5 rounded-lg text-xs font-bold flex items-center shrink-0 shadow-sm"
                        >
                          🎰
                        </button>

                       
                      </div>

                     {/* CUSTOMER FOUND: FULL PROFILE & LOYALTY POINTS REDEEM */}
                      {customerPhone.length === 10 && customerName && !showNewCustForm && (
                        <div className="bg-white dark:bg-neutral-900 p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs space-y-1.5">
                          <div className="flex justify-between items-center font-bold">
                            <span className="text-neutral-900 dark:text-white">👤 {customerName}</span>
                            <div className="flex flex-col items-end gap-0.5">
                              {customerPoints > 0 && <span className="text-amber-600 dark:text-amber-400 font-mono font-black text-[11px]">⭐ {customerPoints} Loyalty</span>}
                              {customerGamePoints > 0 && <span className="text-purple-600 dark:text-purple-400 font-mono font-black text-[11px]">🎰 {customerGamePoints} Game</span>}
                              {(customerPoints === 0 && customerGamePoints === 0) && <span className="text-neutral-400 font-mono font-black text-[11px]">0 Pts</span>}
                            </div>
                          </div>
                          {address && <p className="text-[10px] text-neutral-500 truncate">📍 {address}</p>}

                          {(customerPoints + customerGamePoints) > 0 ? (
                            <div className="pt-1.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                रिडीम (1 Pt = ₹1):
                              </span>
                              <div className="flex items-center gap-1.5">
                                <input 
                                  type="number" 
                                  min={1} 
                                  max={customerPoints + customerGamePoints}
                                  value={pointsToRedeem || ''}
                                  onChange={e => setPointsToRedeem(Math.min(Number(e.target.value), customerPoints + customerGamePoints))}
                                  placeholder="Pts"
                                  className="w-14 bg-neutral-100 dark:bg-neutral-800 border rounded p-1 text-center font-mono text-xs font-bold" 
                                />
                                <button 
                                  type="button"
                                  onClick={() => {
                                    if (!isRedeemingPoints && pointsToRedeem > 0) {
                                      setIsRedeemingPoints(true);
                                      toast.success(`₹${pointsToRedeem} पॉइंट्स छूट लागू हुई!`);
                                    } else {
                                      setIsRedeemingPoints(false);
                                      setPointsToRedeem(0);
                                    }
                                  }}
                                  className={`px-2 py-1 rounded text-[10px] font-black uppercase ${
                                    isRedeemingPoints ? 'bg-red-500 text-white' : 'bg-amber-500 text-black'
                                  }`}
                                >
                                  {isRedeemingPoints ? 'हटाएं' : 'लागू करें'}
                                </button>
                              </div>
                            </div>
                         ) : (
                            <p className="text-[10px] text-neutral-400 italic">इस ग्राहक के पास अभी कोई रिडीम पॉइंट नहीं हैं।</p>
                          )}

                         
                        </div>
                      )}

                     {/* NEW CUSTOMER REGISTRATION FORM */}
                      {showNewCustForm && (
                        <div className="space-y-1.5 pt-1 border-t border-neutral-200 dark:border-neutral-800">
                          <p className="text-[10px] text-amber-600 font-black uppercase">नया ग्राहक! नाम लिखकर [Enter] दबाएँ:</p>
                          <input 
                            ref={newCustNameRef}
                            type="text" 
                            placeholder="Customer Name *" 
                            value={newCustNameInput} 
                            onChange={handleTitleCaseChange(setNewCustNameInput)}
                            onKeyDown={e => e.key === 'Enter' && newCustAddressRef.current?.focus()}
                            className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded px-2 py-1.5 text-xs outline-none" 
                          />
                          <input 
                            ref={newCustAddressRef}
                            type="text" 
                            placeholder="Address (Optional)" 
                            value={newCustAddressInput} 
                            onChange={handleTitleCaseChange(setNewCustAddressInput)} 
                            onKeyDown={e => e.key === 'Enter' && handleSaveNewCustomerQuick()}
                            className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded px-2 py-1.5 text-xs outline-none" 
                          />
                          <button 
                            type="button" 
                            onClick={handleSaveNewCustomerQuick} 
                            className="w-full py-2 bg-green-600 hover:bg-green-500 text-white font-black text-xs uppercase rounded-lg shadow-sm"
                          >
                            Save Customer
                          </button>
                        </div>
                      )}
                    </div>

                    {/* CART ITEMS LIST */}

                    {/* CART ITEMS LIST */}
                    <div className="space-y-1.5 overflow-y-auto flex-1 pr-1 mb-2">
                      {cart.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-neutral-500 text-xs text-center py-8">
                          <ShoppingBag size={28} className="mb-2 opacity-40" />
                          <p className="font-bold">Cart is empty. Type code or click item.</p>
                        </div>
                      ) : (
                        cart.map((item) => (
                          <div key={item.cartItemId} className="bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 p-2 rounded-xl flex items-center justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-xs truncate text-neutral-900 dark:text-white">{item.name}</p>
                              {item.note && <p className="text-[9px] text-neutral-600 dark:text-neutral-400 italic truncate">{item.note}</p>}
                              <p className="text-[11px] font-mono text-orange-600 dark:text-orange-400 font-black">₹{item.price * item.quantity}</p>
                            </div>
                           <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => {
                                  setEditingCartQty(prev => {
                                    const next = { ...prev };
                                    delete next[item.cartItemId];
                                    return next;
                                  });
                                  handleUpdateCartQuantity(item.cartItemId, -1);
                                }}
                                className="w-6 h-6 bg-neutral-200 dark:bg-neutral-700 text-neutral-900 dark:text-white rounded flex items-center justify-center font-black text-xs"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={0}
                                value={editingCartQty[item.cartItemId] !== undefined ? editingCartQty[item.cartItemId] : item.quantity}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                  const rawVal = e.target.value;
                                  setEditingCartQty(prev => ({ ...prev, [item.cartItemId]: rawVal }));
                                  const parsed = parseInt(rawVal, 10);
                                  if (!isNaN(parsed) && parsed > 0) {
                                    handleSetCartQuantity(item.cartItemId, parsed);
                                  }
                                }}
                                onBlur={() => {
                                  const rawVal = editingCartQty[item.cartItemId];
                                  if (rawVal !== undefined) {
                                    const parsed = parseInt(rawVal, 10);
                                    if (!isNaN(parsed) && parsed === 0) {
                                      handleSetCartQuantity(item.cartItemId, 0);
                                    }
                                    setEditingCartQty(prev => {
                                      const next = { ...prev };
                                      delete next[item.cartItemId];
                                      return next;
                                    });
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    e.currentTarget.blur();
                                  }
                                }}
                                className="w-9 h-6 text-center text-xs font-mono font-black bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-600 rounded text-neutral-900 dark:text-white outline-none focus:border-orange-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                              />
                              <button
                                onClick={() => {
                                  setEditingCartQty(prev => {
                                    const next = { ...prev };
                                    delete next[item.cartItemId];
                                    return next;
                                  });
                                  handleUpdateCartQuantity(item.cartItemId, 1);
                                }}
                                className="w-6 h-6 bg-neutral-200 dark:bg-neutral-700 text-neutral-900 dark:text-white rounded flex items-center justify-center font-black text-xs"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

             
{/* FULFILLMENT MODE & 6 TABLE SELECTOR */}
<div className="space-y-1.5 mb-2 shrink-0 border-t border-neutral-300 dark:border-neutral-800 pt-1.5">
  <div className="grid grid-cols-3 gap-1 bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl">
    {(['pickup', 'table', 'delivery'] as const).map((type) => (
      <button 
        key={type} 
        onClick={() => { 
          triggerBeep('tap'); 
          setFulfillmentType(type); 
          // बदलाव: अब 'delivery' पर क्लिक करने से अपने-आप टिक नहीं होगा।
          // अगर हम 'pickup' या 'table' पर जाते हैं, तो पुराना टिक हट जाएगा (सेफ्टी के लिए)।
          if (type !== 'delivery') setApplyDeliveryFee(false);
        }} 
        className={`py-1 rounded-lg text-[10px] font-black uppercase transition-all ${fulfillmentType === type ? "bg-orange-600 text-white shadow" : "text-neutral-700 dark:text-neutral-300"}`}
      >
        {type}
      </button>
    ))}
  </div>

                      {fulfillmentType === 'table' && (
                        <div className="bg-amber-500/10 border border-amber-500/30 p-1.5 rounded-xl space-y-1">
                          <div className="flex justify-between items-center text-[9px] font-black uppercase text-amber-800 dark:text-amber-300">
                            <span>Table: {tableNumber}</span>
                          </div>
                          <div className="grid grid-cols-6 gap-1">
                          {dynamicTables.map((tName, idx) => {
                            const isTableOccupied = activeTableOrders.some(o => o.tableNumber === tName);
                            return (
                              <button 
                                key={tName}
                                type="button"
                                onClick={() => { 
                                  triggerBeep('tap'); 
                                  if (isTableOccupied && !activeEditingOrderId) {
                                    toast.error(`${tName} पर पहले से एक बिल चल रहा है! कृपया 'Tables' टैब में जाकर उसमें आइटम जोड़ें। 🪑`, { duration: 4000 });
                                    return; 
                                  }
                                  setTableNumber(tName); 
                                }}
                                className={`py-1 rounded text-[9px] font-black uppercase border ${tableNumber === tName ? 'bg-amber-500 text-black border-amber-600 shadow' : 'bg-white dark:bg-neutral-800'} ${isTableOccupied && !activeEditingOrderId ? 'opacity-50 cursor-not-allowed border-red-500' : ''}`}
                              >
                                T{idx + 1}
                              </button>
                            );
                          })}
                          </div>
                        </div>
                      )}

                      {/* नया कोड: डिलीवरी चार्ज इनपुट बॉक्स */}
                      {fulfillmentType === 'delivery' && (
                        <div className="bg-blue-500/10 border border-blue-500/30 p-1.5 rounded-xl">
                          <div className="flex justify-between items-center px-1">
                            <div className="flex items-center gap-1.5">
                              <input 
                                type="checkbox" 
                                id="deliveryFeeCheck" 
                                checked={applyDeliveryFee} 
                                onChange={e => setApplyDeliveryFee(e.target.checked)} 
                                className="w-3.5 h-3.5 accent-blue-600 cursor-pointer" 
                              />
                              <label htmlFor="deliveryFeeCheck" className="text-[10px] font-black uppercase text-blue-800 dark:text-blue-400 cursor-pointer">
                                Delivery Charge
                              </label>
                            </div>
                            {applyDeliveryFee && (
                              <div className="flex items-center gap-1">
                                <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400">₹</span>
                                <input 
                                  type="number" 
                                  min={0}
                                  value={customDeliveryFee} 
                                  onChange={e => setCustomDeliveryFee(e.target.value === '' ? '' : Number(e.target.value))}
                                  className="w-14 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded px-1.5 py-0.5 text-xs font-mono font-bold outline-none text-center" 
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {/* COLLAPSIBLE DISCOUNT & ADMIN PROMO CODE SECTION [F8] */}
                    <div className="mb-2 shrink-0">
                      {!isDiscountOpen ? (
                        <button 
                          type="button" 
                          onClick={() => setIsDiscountOpen(true)}
                          className="w-full flex justify-between items-center py-1.5 px-3 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-black uppercase text-neutral-700 dark:text-neutral-300 transition-all shadow-sm"
                        >
                          <span className="flex items-center gap-1.5">
                            <Tag size={12} className="text-orange-500" />
                            <span>Add Coupon / Discount (छूट) [F8]</span>
                          </span>
                          {discountValue > 0 ? (
                            <span className="font-mono text-orange-600 dark:text-orange-400 font-black">
                              -₹{getCalculatedDiscountAmount()} {appliedPromoName && `(${appliedPromoName})`}
                            </span>
                          ) : (
                            <ChevronDown size={14} className="text-neutral-400" />
                          )}
                        </button>
                      ) : (
                        <div className="space-y-2 bg-neutral-100 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-orange-500/50">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-neutral-700 dark:text-neutral-300 flex items-center gap-1">
                              <Ticket size={11} className="text-orange-500" /> Coupon / Discount (छूट)
                            </span>
                            <button type="button" onClick={() => setIsDiscountOpen(false)} className="text-neutral-400 p-0.5">
                              <ChevronUp size={14} />
                            </button>
                          </div>

                          <div className="flex gap-1.5">
                            <input 
                              type="text" 
                             placeholder="Coupon Code (e.g. CAFE10, SAVE50)"
                              value={promoCouponInput}
                              onChange={e => setPromoCouponInput(e.target.value)}
                              className="flex-1 bg-white dark:bg-neutral-900 border rounded-lg px-2.5 py-1 text-xs font-mono font-bold uppercase text-neutral-900 dark:text-white outline-none" 
                            />
                            <button 
                              type="button" 
                              onClick={handleApplyPromoCoupon} 
                              className="bg-orange-600 hover:bg-orange-500 text-white px-3 py-1 rounded-lg text-xs font-black uppercase"
                            >
                              Apply
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 pt-1 border-t border-neutral-300 dark:border-neutral-700">
                            <div className="flex bg-neutral-200 dark:bg-neutral-700 p-0.5 rounded-lg border">
                              <button type="button" onClick={() => setDiscountType('amount')} className={`px-2 py-0.5 text-[9px] font-black uppercase rounded ${discountType === 'amount' ? 'bg-orange-600 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}>₹ Flat</button>
                              <button type="button" onClick={() => setDiscountType('percentage')} className={`px-2 py-0.5 text-[9px] font-black uppercase rounded ${discountType === 'percentage' ? 'bg-orange-600 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}>% Off</button>
                            </div>
                            <input 
                              type="number" 
                              min={0}
                              placeholder="Value"
                              value={discountValue || ''}
                              onChange={e => { setDiscountValue(Number(e.target.value)); setAppliedPromoName(null); }}
                              className="w-full bg-white dark:bg-neutral-900 border rounded-lg px-2 py-1 text-xs text-neutral-900 dark:text-white outline-none font-mono font-bold" 
                            />
                            {discountValue > 0 && (
                              <button type="button" onClick={() => { setDiscountValue(0); setAppliedPromoName(null); }} className="text-red-500 text-xs font-black px-1.5 py-1 bg-red-500/10 rounded-lg shrink-0">Clear</button>
                            )}
                          </div>

                          {/* 📦 PACKING CHARGE SECTION (डिस्काउंट के अंदर ही) */}
                          <div className="pt-2 border-t border-neutral-300 dark:border-neutral-700 flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <input 
                                type="checkbox" 
                                id="packingChargeCheck" 
                                checked={applyPackingCharge} 
                                onChange={e => setApplyPackingCharge(e.target.checked)} 
                                className="w-3.5 h-3.5 accent-orange-600 cursor-pointer" 
                              />
                              <label htmlFor="packingChargeCheck" className="text-[10px] font-black uppercase text-neutral-800 dark:text-neutral-200 cursor-pointer flex items-center gap-1">
                                📦 Packing Charge (पैकिंग)
                              </label>
                            </div>

                            {applyPackingCharge && (
                              <div className="flex items-center gap-1">
                                <div className="flex gap-1">
                                  {[10, 20].map(val => (
                                    <button 
                                      key={val} 
                                      type="button" 
                                      onClick={() => setPackingCharge(val)} 
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${packingCharge === val ? 'bg-orange-600 text-white border-orange-600' : 'bg-white dark:bg-neutral-800'}`}
                                    >
                                      ₹{val}
                                    </button>
                                  ))}
                                </div>
                                <span className="text-[11px] font-bold text-neutral-500">₹</span>
                                <input 
                                  type="number" 
                                  min={0}
                                  value={packingCharge} 
                                  onChange={e => setPackingCharge(e.target.value === '' ? '' : Number(e.target.value))}
                                  className="w-12 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded px-1 py-0.5 text-xs font-mono font-bold outline-none text-center" 
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* CASH CHANGE RETURN CALCULATOR (Settings से कंट्रोल होगा) */}
                    {cashTenderEnabled && (
                      <div className="bg-neutral-100 dark:bg-neutral-800/80 p-2 rounded-xl border border-neutral-300 dark:border-neutral-700 mb-2 shrink-0 space-y-1">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-neutral-700 dark:text-neutral-300">कैश दिया (Cash Tendered):</span>
                          <div className="flex items-center gap-1">
                            <input 
                              id="cashTenderedInput"
                              type="number" 
                              placeholder="₹ नोट" 
                              value={cashTendered} 
                              onChange={e => setCashTendered(e.target.value === '' ? '' : Number(e.target.value))}
                              className="w-20 bg-white dark:bg-neutral-900 border rounded px-2 py-1 text-xs font-mono font-bold outline-none" 
                            />
                          </div>
                        </div>
                        <div className="flex gap-1">
                          {[100, 200, 500, 1000].map(val => (
                            <button 
                              key={val} 
                              type="button" 
                              onClick={() => setCashTendered(val)} 
                              className="flex-1 py-0.5 bg-white dark:bg-neutral-900 border rounded text-[10px] font-bold text-neutral-700 dark:text-neutral-300"
                            >
                              ₹{val}
                            </button>
                          ))}
                        </div>
                        {cashTendered !== '' && Number(cashTendered) >= getTotalBillPrice() && (
                          <div className="pt-1 border-t flex justify-between items-center text-xs font-black text-green-600">
                            <span>वापस दें (Change Return):</span>
                            <span className="font-mono text-sm">₹{changeReturnAmount}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {/* BILL TOTALS */}
                    <div className="space-y-1 text-xs border-t border-neutral-300 dark:border-neutral-800 pt-1.5 shrink-0 font-bold">
                      <div className="flex justify-between text-neutral-600 dark:text-neutral-400"><span>Subtotal</span><span className="font-mono">₹{getCartSubtotal()}</span></div>
                      
                      {/* 👉 NEW: GST DISPLAY IN CART */}
                      {gstEnabled && getGstAmountCalculated() > 0 && (
                        <div className="flex justify-between text-neutral-800 dark:text-neutral-200">
                          <span>GST Tax ({gstRate}%)</span>
                          <span className="font-mono text-red-500">+₹{getGstAmountCalculated()}</span>
                        </div>
                      )}

                      {getDeliveryCharge() > 0 && <div className="flex justify-between text-neutral-800 dark:text-neutral-200"><span>Delivery Charge</span><span className="font-mono">+₹{getDeliveryCharge()}</span></div>}
                      {getPackingCharge() > 0 && <div className="flex justify-between text-neutral-800 dark:text-neutral-200"><span>Packing Charge (📦)</span><span className="font-mono text-orange-600 dark:text-orange-400">+₹{getPackingCharge()}</span></div>}
                      {getCalculatedDiscountAmount() > 0 && <div className="flex justify-between text-orange-600 font-bold"><span>Discount {appliedPromoName && `(${appliedPromoName})`}</span><span className="font-mono">-₹{getCalculatedDiscountAmount()}</span></div>}
                      {isRedeemingPoints && <div className="flex justify-between text-amber-600 font-bold"><span>Points Redeemed</span><span className="font-mono">-₹{getRedemptionDiscount()}</span></div>}
                      <div className="flex justify-between text-sm font-black text-green-600 dark:text-green-500 pt-1 border-t border-dashed border-neutral-400">
                        <span>Grand Total</span><span className="font-mono text-base font-black">₹{getTotalBillPrice()}</span>
                      </div>
                    </div>

                   {/* ACTION BUTTONS */}
                    {fulfillmentType === 'table' ? (
                      <div className="space-y-1.5 pt-2 shrink-0">
                        <button 
                          onClick={handleSaveTableOrderKotOnly} 
                          disabled={cart.length === 0 || isSubmittingOrder} 
                          className="w-full bg-amber-500 hover:bg-amber-400 text-black font-black py-2.5 rounded-xl uppercase tracking-wider text-xs flex items-center justify-center gap-2 shadow"
                        >
                          <Printer size={15} />
                          <span>{activeEditingOrderId ? `Update ${tableNumber} (केवल नए आइटम की KOT)` : `Save on ${tableNumber} & Print KOT`}</span>
                        </button>
                        {(currentUser?.role === 'admin' || currentUser?.role === 'cashier') && (
                          <button 
                            onClick={handleFinalCheckoutAndPrintBill} 
                            disabled={cart.length === 0 || isSubmittingOrder} 
                            className="w-full bg-green-600 hover:bg-green-500 text-white font-black py-2.5 rounded-xl uppercase tracking-wider text-xs flex items-center justify-center gap-2 shadow-xl"
                          >
                            <Receipt size={15} />
                            <span>Settle & Print Final Bill (केवल पूरा बिल) [F9]</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="pt-2 shrink-0">
                        {currentUser?.role === 'captain' ? (
                          <div className="p-2.5 bg-amber-500/15 border border-amber-500/30 rounded-xl text-center text-[10px] font-black text-amber-600 uppercase">
                            Captain केवल Table Order ले सकते हैं (Pickup/Delivery बिल Counter से कटेंगे)
                          </div>
                        ) : (
                          <button 
                            onClick={handleFinalCheckoutAndPrintBill} 
                            disabled={cart.length === 0 || isSubmittingOrder} 
                            className="w-full bg-green-600 hover:bg-green-500 text-white font-black py-3 rounded-xl uppercase tracking-wider text-xs flex items-center justify-center gap-2 shadow-xl"
                          >
                            {isSubmittingOrder ? <Loader2 className="animate-spin" size={15} /> : <Receipt size={15} />}
                            <span>Print Bill (₹{getTotalBillPrice()}) [F9]</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: DAILY BILLS & SETTLEMENT */}
            {activeTab === 'settlement' && (
              <div className="flex-1 p-6 h-full flex flex-col overflow-hidden space-y-4">
                <div className="flex justify-between items-center border-b pb-3 shrink-0">
                  <div>
                    <h2 className="text-base font-black uppercase text-orange-600 dark:text-orange-500 flex items-center gap-2">
                      <Receipt size={20} /> Daily Bills & Settlement (दैनिक बिल व भुगतान सेटलमेंट)
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      यहाँ से ग्राहक के भुगतान (Cash/UPI/उधार) को सेलेक्ट करके सेटल करें। सेटल होने के बाद ही यह दैनिक बिक्री रिपोर्ट में जुड़ेगा।
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl">
                      <button onClick={() => setSettlementFilter('all')} className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg ${settlementFilter === 'all' ? 'bg-orange-600 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}>All ({todaySettlementOrders.length})</button>
                      <button onClick={() => setSettlementFilter('unsettled')} className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg ${settlementFilter === 'unsettled' ? 'bg-red-600 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}>Unsettled ({unsettledOrdersCount})</button>
                      <button onClick={() => setSettlementFilter('settled')} className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg ${settlementFilter === 'settled' ? 'bg-green-600 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}>Settled</button>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 overflow-y-auto flex-1 pr-1">
                  {filteredSettlementOrders.length === 0 ? (
                    <div className="text-center py-24 text-neutral-500 font-bold text-xs">
                      कोई बिल उपलब्ध नहीं है।
                    </div>
                  ) : (
                    filteredSettlementOrders.map((order) => {
                      const isSettled = order.status === 'completed';
                      return (
                        <div 
                          key={order.id} 
                          className={`border rounded-2xl p-4 flex flex-col lg:flex-row justify-between lg:items-center gap-4 transition-all shadow-sm ${
                            isSettled 
                              ? 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-800' 
                              : 'bg-amber-500/5 dark:bg-amber-500/10 border-amber-500 ring-1 ring-amber-500/50'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              {/* 🌐 ऑनलाइन ऑर्डर के लिए WEB- टैग और काउंटर के लिए Bill # */}
                              {order.source !== 'PC_POS' ? (
                                <span className="font-mono font-black text-xs bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm">
                                  🌐 WEB-{order.billNumber}
                                </span>
                              ) : (
                                <span className="font-mono font-black text-amber-600 dark:text-amber-400 text-sm">
                                  Bill #{order.billNumber}
                                </span>
                              )}
                              <span className="text-neutral-400">•</span>
                              <span className="font-bold text-xs text-neutral-900 dark:text-white">{order.customerName || 'Walk-in Guest'}</span>
                              {order.customerPhone && <span className="text-[10px] text-neutral-500 font-mono">({order.customerPhone})</span>}
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                isSettled ? 'bg-green-500/15 text-green-700 dark:text-green-400' : 'bg-red-500/15 text-red-600 dark:text-red-400 animate-pulse'
                              }`}>
                                {isSettled ? `✅ चुकता (${order.paymentMethod?.toUpperCase()})` : '🟡 भुगतान बाकी (Unsettled)'}
                              </span>
                              {order.createdByName && (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                                  👤 {order.createdByName}{order.settledByName && order.settledByName !== order.createdByName ? ` → 💵 ${order.settledByName}` : ''}
                                </span>
                              )}
                            </div>
                            {(order.address || order.deliveryAddress || order.deliveryArea) && (
                              <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400 mt-1">
                                📍 {order.address || order.deliveryAddress} {order.deliveryArea ? `(${order.deliveryArea})` : ''}
                              </p>
                            )}
                            <p className="text-[11px] text-neutral-500 font-mono mt-1">
                              {order.items?.map((it: any) => `${it.name} x${it.quantity}`).join(', ')}
                            </p>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            <div className="text-right">
                              <span className="text-[10px] text-neutral-500 block uppercase font-bold">Total Amount</span>
                              <span className="font-mono font-black text-base text-green-600 dark:text-green-400">₹{order.total}</span>
                            </div>

                           {!isSettled ? (
                              <div className="flex gap-1.5 flex-wrap justify-end">
                                <button 
                                  onClick={() => handleQuickSettleOrder(order.id, 'cash')} 
                                  className="px-3 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-black uppercase shadow"
                                >
                                  💵 Cash
                                </button>
                                <button 
                                  onClick={() => handleQuickSettleOrder(order.id, 'upi')} 
                                  className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase shadow"
                                >
                                  📱 UPI
                                </button>
                                <button 
                                  onClick={() => handleQuickSettleOrder(order.id, 'due')} 
                                  className="px-3 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black uppercase shadow"
                                >
                                  📕 उधार (Due)
                                </button>
                               <button 
                                  onClick={() => {
                                    if (currentUser?.role === 'admin') { handleReEditOrder(order); } 
                                    else { setSecurityAction('edit'); setSecurityTargetOrder(order); setIsSecurityModalOpen(true); }
                                  }} 
                                  className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-black rounded-xl text-xs font-black uppercase shadow ml-2 flex items-center gap-1"
                                >
                                  <SafeEdit3 size={14} /> Edit
                                </button>
                                
                                {/* 👉 NEW: ऑनलाइन/पेंडिंग आर्डर के लिए KOT और Bill प्रिंट करने के बटन */}
                                <button 
                                  onClick={() => handlePrintReceiptDirect(order, true)} 
                                  className="px-3 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-black uppercase shadow ml-1 flex items-center gap-1"
                                  title="किचन के लिए KOT निकालें"
                                >
                                  <SafePrinter size={14} /> KOT
                                </button>
                               <button 
                                  onClick={() => handlePrintReceiptDirect(order, false)} 
                                  className="px-3 py-2 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white rounded-xl text-xs font-black uppercase shadow flex items-center gap-1 border border-neutral-300 dark:border-neutral-700"
                                  title="कस्टमर के लिए बिल निकालें"
                                >
                                  <SafePrinter size={14} /> Bill
                                </button>
                                <button 
                                  onClick={() => handleSendWhatsAppBill(order)} 
                                  className="px-3 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-black uppercase shadow flex items-center gap-1"
                                  title="ग्राहक को WhatsApp पर बिल भेजें"
                                >
                                  <SafeShare2 size={14} /> WhatsApp
                                </button>
                              </div>
                            ) : (
                             <div className="flex gap-2">
                                <button 
                                  onClick={() => {
                                    if (currentUser?.role === 'admin') { handleReEditOrder(order); } 
                                    else { setSecurityAction('edit'); setSecurityTargetOrder(order); setIsSecurityModalOpen(true); }
                                  }} 
                                  className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-black rounded-xl text-xs font-black uppercase flex items-center gap-1 shadow"
                                >
                                  <SafeEdit3 size={14} /> Re-Edit
                                </button>
                                <button 
                                  onClick={() => {
                                    if (currentUser?.role === 'admin') { handlePrintReceiptDirect(order, false); } 
                                    else { setSecurityAction('reprint'); setSecurityTargetOrder(order); setIsSecurityModalOpen(true); }
                                  }} 
                                  className="px-3 py-2 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white rounded-xl text-xs font-bold flex items-center gap-1 border"
                                >
                                  <SafePrinter size={14} /> Reprint
                                </button>
                                <button 
                                  onClick={() => handleSendWhatsAppBill(order)} 
                                  className="px-3 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-black uppercase shadow flex items-center gap-1"
                                  title="ग्राहक को WhatsApp पर बिल भेजें"
                                >
                                  <SafeShare2 size={14} /> WhatsApp
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: INVENTORY & STOCK */}
            {activeTab === 'inventory' && (
              <div className="flex-1 p-6 h-full overflow-y-auto space-y-4">
                <div className="flex justify-between items-center border-b pb-3">
                  <div>
                    <h2 className="text-sm font-black uppercase text-orange-600 dark:text-orange-500">Inventory & Stock Manager</h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">Add food items, manage raw materials and recipes.</p>
                  </div>
                  <div className="flex gap-2">
                    {currentUser?.role === 'admin' && (
                      <>
                        {/* सब-टैब बटन (Menu vs Raw vs Vendors) */}
                        <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl mr-2 shadow-inner">
                          <button onClick={() => setInventorySubTab('menu')} className={`px-4 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${inventorySubTab === 'menu' ? 'bg-orange-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'}`}>Menu Items</button>
                          <button onClick={() => setInventorySubTab('raw')} className={`px-4 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${inventorySubTab === 'raw' ? 'bg-orange-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'}`}>Raw Materials</button>
                          <button onClick={() => setInventorySubTab('vendors')} className={`px-4 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${inventorySubTab === 'vendors' ? 'bg-orange-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'}`}>Vendors (वेंडर खाता)</button>
                        </div>
                        
                       {inventorySubTab === 'menu' ? (
                          <>
                           {/* 👉 NEW: EXCEL MENU EXPORT / IMPORT */}
                            <div className="flex flex-col gap-1 mr-2 border-r border-neutral-300 dark:border-neutral-700 pr-3">
                               <div className="flex items-center gap-1.5">
                                 <span className="text-[9px] font-black uppercase text-neutral-500 w-12">Menu:</span>
                                 <button onClick={handleExportMenuCSV} title="मेनू आइटम Export करें" className="bg-blue-50 text-blue-600 px-2 py-1 rounded text-[9px] font-black uppercase hover:bg-blue-100">📥 Exp</button>
                                 <label className="bg-green-50 text-green-600 px-2 py-1 rounded text-[9px] font-black uppercase hover:bg-green-100 cursor-pointer">
                                   {isMenuExcelProcessing ? '...' : '📤 Imp'}
                                   <input type="file" accept=".csv" className="hidden" onChange={handleImportMenuCSV} />
                                 </label>
                               </div>
                               
                               <div className="flex items-center gap-1.5">
                                 <span className="text-[9px] font-black uppercase text-neutral-500 w-12">Recipe:</span>
                                 <button onClick={handleExportRecipeCSV} title="रेसिपी मैपिंग Export करें" className="bg-blue-50 text-blue-600 px-2 py-1 rounded text-[9px] font-black uppercase hover:bg-blue-100">📥 Exp</button>
                                 <label className="bg-purple-50 text-purple-600 px-2 py-1 rounded text-[9px] font-black uppercase hover:bg-purple-100 cursor-pointer">
                                   {isRecipeExcelProcessing ? '...' : '📤 Imp'}
                                   <input type="file" accept=".csv" className="hidden" onChange={handleImportRecipeCSV} />
                                 </label>
                                 {/* 👉 NEW: कचरा साफ़ करने का बटन */}
                                 <button onClick={handleClearAllRecipes} title="सभी पुरानी रेसिपी डिलीट करें" className="bg-red-50 text-red-600 border border-red-200 px-2 py-1 rounded text-[9px] font-black uppercase hover:bg-red-100 ml-2 flex items-center gap-1">
                                   <SafeTrash2 size={10} /> Clear SOP
                                 </button>
                               </div>
                            </div>

                            <button onClick={() => setIsCatManagerModalOpen(true)} className="bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 px-3 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 shadow-sm">
                              <ArrowLeftRight size={14} className="text-orange-500" /> Category
                            </button>
                            <button onClick={() => handleOpenItemEditor(null)} className="bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 shadow">
                              <SafePackagePlus size={16} /> + Add Item
                            </button>
                          </>
                        ) : (
                          <>
                            {/* 👉 NEW: EXCEL RAW MATERIAL EXPORT / IMPORT */}
                            <div className="flex gap-1.5 mr-2 border-r border-neutral-300 dark:border-neutral-700 pr-3">
                               <button onClick={handleExportRawCSV} title="कच्चे माल का Excel टेम्पलेट डाउनलोड करें" className="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/50 px-3 py-2 rounded-xl text-[10px] font-black uppercase hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors flex items-center gap-1">
                                 📥 Export
                               </button>
                               <label title="कच्चे माल की Excel फाइल अपलोड करें" className={`bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 border border-green-200 dark:border-green-800/50 px-3 py-2 rounded-xl text-[10px] font-black uppercase hover:bg-green-100 dark:hover:bg-green-900/40 transition-colors flex items-center gap-1 cursor-pointer ${isRawExcelProcessing ? 'opacity-50 pointer-events-none' : ''}`}>
                                 {isRawExcelProcessing ? <Loader2 size={12} className="animate-spin" /> : '📤 Import'}
                                 <input type="file" accept=".csv" className="hidden" onChange={handleImportRawCSV} />
                               </label>
                            </div>

{/* 👉 NEW: Purchase Entry Button */}
                            <button onClick={() => { 
                              setPurchaseDate(new Date().toISOString().split('T')[0]);
                              setPurchaseItemId('');
                              setPurchaseQty('');
                              setPurchaseRate('');
                              setPurchaseSearchTerm(''); // 👉 NEW: Reset search
                              setShowPurchaseDropdown(false); // 👉 NEW: Close dropdown
                              setIsPurchaseModalOpen(true); 
                            }} className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 shadow">
                              <SafeFileText size={16} /> Purchase Entry (माल चढ़ाएं)
                            </button>
{/* 👉 NEW: Purchase History Button */}
                            <button onClick={handleOpenPurchaseHistory} className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 shadow">
                              <History size={16} /> Purchase History (माल का खाता)
                            </button>
                            {/* 👉 NEW: Month End Stock Report Button */}
                            <button onClick={() => setIsStockReportModalOpen(true)} className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 shadow">
                              <SafeBarChart3 size={16} /> Stock Report
                            </button>
                            {/* 👉 NEW: Stock Audit Entry Button */}
                            <button onClick={handleOpenStockAudit} className="bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 shadow">
                              <Check size={16} /> Stock Audit (स्टॉक गिनती)
                            </button>
                            <button onClick={() => { setEditRawId(null); setRawFormName(''); setRawFormStock(''); setRawFormUnit('Kg'); setRawFormLowAlert(5); setRawActionType('add'); setRawActionQty(''); setRawTotalReceived(0); setRawTotalConsumed(0); setIsRawModalOpen(true); }} className="bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5 shadow">
                              <SafePackagePlus size={16} /> + New Material
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {inventorySubTab === 'menu' ? (
                  <>
                    <div className="relative">
                  <SafeSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" size={16} />
                  <input 
                    type="text" 
                    placeholder="Search menu by item name, category or code..." 
                    value={inventorySearchQuery}
onChange={handleTitleCaseChange(setInventorySearchQuery)}
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl py-2.5 pl-10 pr-4 text-xs font-bold outline-none"
                  />
                </div>

{/* 👉 NEW LIST VIEW LAYOUT */}
                <div className="flex flex-col gap-2 pb-10">
                  {/* List Header */}
                  <div className="hidden lg:flex justify-between items-center px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[10px] font-black uppercase text-neutral-500 shadow-sm mb-1">
                     <div className="w-1/3">Item Details (आइटम का नाम व दाम)</div>
                     <div className="w-1/3 text-left">Sizes / Variants (वेरिएंट्स)</div>
                     <div className="w-1/3 text-right pr-2">Status & Actions</div>
                  </div>

                  {filteredInventoryProducts.map((item) => {
                    const isAvail = item.isAvailable !== false;
                    const variantsCount = item.variants && typeof item.variants === 'object' ? Object.keys(item.variants).length : 0;
                    return (
                      <div key={item.id} className="flex flex-col lg:flex-row justify-between lg:items-center p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm hover:border-orange-500 transition-all gap-3 lg:gap-0">
                        
                        {/* 1. Item Details */}
                        <div className="w-full lg:w-1/3 flex flex-col">
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-sm text-neutral-900 dark:text-neutral-100">{item.name}</p>
                            {item.itemCode && (
                              <span className="bg-neutral-100 dark:bg-neutral-800 text-neutral-500 text-[9px] px-1.5 py-0.5 rounded font-mono font-bold border border-neutral-200 dark:border-neutral-700">
                                #{item.itemCode}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <p className="text-xs font-mono text-orange-600 dark:text-orange-400 font-black">₹{item.price}</p>
                            <span className="text-neutral-300 dark:text-neutral-700">|</span>
                            <p className="text-[10px] text-neutral-500 font-bold">{item.category || 'General'}</p>
                          </div>
                        </div>

                        {/* 2. Variants List */}
                        <div className="w-full lg:w-1/3 flex flex-wrap gap-1.5 items-center">
                          {variantsCount > 0 ? (
                            Object.entries(item.variants).map(([vName, vPrice]: any) => (
                              <span key={vName} className="text-[9px] bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 font-mono font-bold shadow-sm">
                                {vName}: ₹{vPrice}
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] text-neutral-400 italic">No variants (कोई वेरिएंट नहीं)</span>
                          )}
                        </div>

                        {/* 3. Status & Actions */}
                        <div className="w-full lg:w-1/3 flex justify-between lg:justify-end items-center gap-3">
                          <span className={`text-[9px] font-black uppercase px-2 py-1 rounded-lg border ${isAvail ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800'}`}>
                            {isAvail ? 'In Stock' : 'Out of Stock'}
                          </span>
                          
                          {currentUser?.role === 'admin' && (
                            <div className="flex gap-2 pl-3 border-l border-neutral-200 dark:border-neutral-800">
                              <button onClick={() => handleOpenItemEditor(item)} className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-orange-600 hover:text-white rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1 text-neutral-700 dark:text-neutral-300 shadow-sm border border-neutral-200 dark:border-neutral-700">
                                <SafeEdit3 size={12} /> Edit
                              </button>
                              <button 
                                onClick={() => handleDeleteProduct(item.id, item.name)} 
                                className="p-1.5 bg-red-50 dark:bg-red-900/20 hover:bg-red-500 hover:text-white text-red-600 rounded-lg transition-all border border-red-100 dark:border-red-800/50 shadow-sm"
                                title="Delete Item Permanently"
                              >
                                <SafeTrash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                </>
            ) : inventorySubTab === 'raw' ? (
               /* 👉 UPGRADED: RAW MATERIALS DASHBOARD WITH RATE ALERTS & FILTERS */
                <div className="space-y-4">
                  
                {/* 👉 CATEGORY FILTER TABS (Vegetables, Grocery, Beverages, Disposal...) */}
                  <div className="flex flex-wrap gap-1.5 bg-neutral-100 dark:bg-neutral-800/80 p-1.5 rounded-2xl border border-neutral-200 dark:border-neutral-700">
                    <button
                      type="button"
                      onClick={() => setRawCategoryFilter('All')}
                      className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-xl transition-all ${
                        rawCategoryFilter === 'All' ? 'bg-orange-600 text-white shadow' : 'text-neutral-700 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-700'
                      }`}
                    >
                      सब केटेगरी ({rawMaterials.length})
                    </button>
                    {RAW_CATEGORIES.map(cat => {
                      const count = rawMaterials.filter(r => getRawCategory(r) === cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setRawCategoryFilter(rawCategoryFilter === cat.id ? 'All' : cat.id)}
                          className={`px-3 py-1.5 text-[11px] font-black rounded-xl transition-all flex items-center gap-1 ${
                            rawCategoryFilter === cat.id
                              ? 'bg-orange-600 text-white shadow'
                              : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:border-orange-400'
                          }`}
                        >
                          <span>{cat.label}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono ${rawCategoryFilter === cat.id ? 'bg-black/25 text-white' : 'bg-neutral-200 dark:bg-neutral-800'}`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setNewRawCatName('');
                        setRenamingRawCatId(null);
                        setIsRawCatManagerOpen(true);
                      }}
                      className="px-3 py-1.5 text-[11px] font-black uppercase rounded-xl bg-blue-600 hover:bg-blue-500 text-white shadow flex items-center gap-1 ml-auto"
                    >
                      ⚙️ + Add / Rename
                    </button>
                  </div>

                 {/* Search Bar + Unit Dropdown + Sort Dropdown + Status Filter Buttons */}
                  <div className="space-y-2.5">
                    <div className="flex flex-col lg:flex-row justify-between items-center gap-2.5">
                      <div className="relative flex-1 w-full">
                        <SafeSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" size={16} />
                        <input 
                          type="text" 
                          placeholder="कच्चा माल या यूनिट ढूँढें (Search by name or unit)..." 
                          value={rawSearchQuery}
                          onChange={handleTitleCaseChange(setRawSearchQuery)}
                          className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl py-2.5 pl-10 pr-4 text-xs font-bold outline-none focus:border-orange-500"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                        {/* Unit Filter */}
                        <select
                          value={rawUnitFilter}
                          onChange={e => setRawUnitFilter(e.target.value)}
                          className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-xs font-black outline-none cursor-pointer focus:border-orange-500"
                        >
                          <option value="All">⚖️ All Units ({rawMaterials.length})</option>
                          {rawUnitOptions.map(u => (
                            <option key={u} value={u}>
                              {u} ({rawMaterials.filter(r => String(r.unit || '').trim().toLowerCase() === u.toLowerCase()).length})
                            </option>
                          ))}
                        </select>

                        {/* Sort By */}
                        <select
                          value={rawSortBy}
                          onChange={e => setRawSortBy(e.target.value as any)}
                          className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-xs font-black outline-none cursor-pointer focus:border-orange-500"
                        >
                          <option value="name_asc">↕️ Name: A → Z</option>
                          <option value="name_desc">↕️ Name: Z → A</option>
                          <option value="stock_asc">📉 Stock: कम से ज्यादा</option>
                          <option value="stock_desc">📈 Stock: ज्यादा से कम</option>
                          <option value="value_desc">💰 Valuation: ज्यादा कीमत</option>
                          <option value="consumed_desc">🔥 Consumed: ज्यादा खपत</option>
                          <option value="rate_desc">🏷️ Rate: ज्यादा भाव</option>
                        </select>

                       {(rawCategoryFilter !== 'All' || rawRateFilter !== 'all' || rawUnitFilter !== 'All' || rawSearchQuery) && (
                          <button
                            type="button"
                            onClick={() => { setRawCategoryFilter('All'); setRawRateFilter('all'); setRawUnitFilter('All'); setRawSearchQuery(''); setRawSortBy('name_asc'); }}
                            className="px-3 py-2.5 bg-red-50 dark:bg-red-900/20 text-red-600 border border-red-200 dark:border-red-800 rounded-xl text-xs font-black uppercase hover:bg-red-100"
                          >
                            ✕ Reset
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Status Filter Pills */}
                    <div className="flex flex-wrap gap-1.5 bg-neutral-200/80 dark:bg-neutral-800 p-1.5 rounded-xl shadow-inner">
                      <button 
                        type="button"
                        onClick={() => setRawRateFilter('all')} 
                        className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                          rawRateFilter === 'all' ? 'bg-orange-600 text-white shadow' : 'text-neutral-700 dark:text-neutral-300 hover:bg-white/60 dark:hover:bg-neutral-700'
                        }`}
                      >
                        सब माल ({rawMaterials.length})
                      </button>

                      <button 
                        type="button"
                        onClick={() => setRawRateFilter('out_of_stock')} 
                        className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                          rawRateFilter === 'out_of_stock' ? 'bg-rose-600 text-white shadow' : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                        }`}
                      >
                        ❌ 0 स्टॉक ({rawMaterials.filter(r => (Number(r.stock) || 0) <= 0).length})
                      </button>

                      <button 
                        type="button"
                        onClick={() => setRawRateFilter('low_stock')} 
                        className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                          rawRateFilter === 'low_stock' ? 'bg-amber-600 text-white shadow' : 'text-amber-700 dark:text-amber-400 hover:bg-amber-500/10'
                        }`}
                      >
                        ⚠️ कम स्टॉक ({rawMaterials.filter(r => Number(r.stock) <= Number(r.lowAlert)).length})
                      </button>

                      <button 
                        type="button"
                        onClick={() => setRawRateFilter('in_stock')} 
                        className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                          rawRateFilter === 'in_stock' ? 'bg-emerald-600 text-white shadow' : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
                        }`}
                      >
                        ✅ पर्याप्त माल ({rawMaterials.filter(r => Number(r.stock) > Number(r.lowAlert)).length})
                      </button>

                      <button 
                        type="button"
                        onClick={() => setRawRateFilter('missing_rate')} 
                        className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all flex items-center gap-1 ${
                          rawRateFilter === 'missing_rate' ? 'bg-red-600 text-white shadow' : 'text-red-600 dark:text-red-400 hover:bg-red-500/10'
                        }`}
                      >
                        <span>⚠️ बिना रेट वाले</span>
                        <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.2 rounded-full font-mono">
                          {rawMaterials.filter(r => (Number(r.lastRate) || 0) <= 0).length}
                        </span>
                      </button>

                      <button 
                        type="button"
                        onClick={() => setRawRateFilter('consumed')} 
                        className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                          rawRateFilter === 'consumed' ? 'bg-blue-600 text-white shadow' : 'text-blue-600 dark:text-blue-400 hover:bg-blue-500/10'
                        }`}
                      >
                        🔥 इस्तेमाल हुआ ({rawMaterials.filter(r => (Number(r.totalConsumed) || 0) > 0).length})
                      </button>
                    </div>
                  </div>

                  {/* 4 डैशबोर्ड समरी कार्ड्स */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-white dark:bg-neutral-900 p-3.5 rounded-2xl border border-neutral-300 dark:border-neutral-800 shadow-sm flex flex-col justify-center">
                       <p className="text-[10px] font-black uppercase text-neutral-500">दिखाए गए माल (Showing / Total)</p>
                       <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-0.5">
                         {filteredRawMaterials.length} <span className="text-xs text-neutral-400">/ {rawMaterials.length}</span>
                       </p>
                    </div>

                    {/* 👉 नया कार्ड: बिना भाव वाले माल (Clickable) */}
                    <div 
                      onClick={() => setRawRateFilter(rawRateFilter === 'missing_rate' ? 'all' : 'missing_rate')}
                      className={`p-3.5 rounded-2xl border shadow-sm flex flex-col justify-center cursor-pointer transition-all hover:scale-[1.02] ${
                        rawRateFilter === 'missing_rate' 
                          ? 'bg-red-600 text-white border-red-600 ring-2 ring-red-400' 
                          : 'bg-red-50 dark:bg-red-950/20 border-red-300 dark:border-red-800/50 hover:border-red-500'
                      }`}
                    >
                       <p className={`text-[10px] font-black uppercase ${rawRateFilter === 'missing_rate' ? 'text-white' : 'text-red-600 dark:text-red-400'}`}>
                         ⚠️ बिना रेट वाले माल (Click to View)
                       </p>
                       <div className="flex justify-between items-baseline mt-0.5">
                         <p className={`text-2xl font-black font-mono ${rawRateFilter === 'missing_rate' ? 'text-white' : 'text-red-600 dark:text-red-400'}`}>
                           {rawMaterials.filter(r => (Number(r.lastRate) || 0) <= 0).length}
                         </p>
                         <span className="text-[9px] font-bold underline opacity-80">
                           {rawRateFilter === 'missing_rate' ? 'सब दिखाएं' : 'फ़िल्टर करें'}
                         </span>
                       </div>
                    </div>

                    <div 
                      onClick={() => setRawRateFilter(rawRateFilter === 'low_stock' ? 'all' : 'low_stock')}
                      className="bg-amber-50 dark:bg-amber-900/10 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-800/50 shadow-sm flex flex-col justify-center cursor-pointer hover:border-amber-500 transition-all"
                    >
                       <p className="text-[10px] font-black uppercase text-amber-600">खत्म होने वाले माल (Low Alerts)</p>
                       <p className="text-2xl font-black font-mono text-amber-600 mt-0.5">{rawMaterials.filter(r => Number(r.stock) <= Number(r.lowAlert)).length}</p>
                    </div>

                   <div className="bg-green-50 dark:bg-green-900/10 p-3.5 rounded-2xl border border-green-200 dark:border-green-800/50 shadow-sm flex flex-col justify-center">
                       <p className="text-[10px] font-black uppercase text-green-600">
                         {(rawCategoryFilter !== 'All' || rawRateFilter !== 'all' || rawUnitFilter !== 'All' || rawSearchQuery) ? `फ़िल्टर कीमत (${rawCategoryFilter})` : 'कुल स्टॉक कीमत (Valuation)'}
                       </p>
                       <p className="text-xl font-black font-mono text-green-700 dark:text-green-400 mt-0.5">
                         ₹{filteredRawMaterials.reduce((sum, r) => sum + ((Number(r.stock) || 0) * (Number(r.lastRate) || 0)), 0).toFixed(2)}
                       </p>
                    </div>
                  </div>
                  {/* कच्चे माल की लिस्ट (List View) */}
                  <div className="flex flex-col gap-2 pb-10">
                    <div className="hidden lg:flex justify-between items-center px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[10px] font-black uppercase text-neutral-500 shadow-sm">
                       <div className="w-1/3">Material Name & Rate (कच्चा माल व भाव)</div>
                       <div className="w-1/5 text-left">Current Stock</div>
                       <div className="w-1/4 text-center">In / Out Stats</div>
                       <div className="w-1/5 text-right">Actions</div>
                    </div>

                    {filteredRawMaterials.length === 0 ? (
                      <div className="text-center py-12 bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800">
                        <p className="text-neutral-500 font-bold text-xs">
                          {rawRateFilter === 'missing_rate' 
                            ? '🎉 बधाई हो! सभी सामानों में भाव (Rate) अपडेट हो चुका है।' 
                            : 'कोई भी कच्चा माल नहीं मिला।'}
                        </p>
                        {rawRateFilter !== 'all' && (
                          <button onClick={() => setRawRateFilter('all')} className="mt-2 text-xs font-black uppercase text-orange-600 hover:underline">
                            सारे सामान देखने के लिए यहाँ क्लिक करें
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredRawMaterials.map(raw => {
                        const isLow = Number(raw.stock) <= Number(raw.lowAlert);
                        const rate = Number(raw.lastRate) || 0;
                        const hasNoRate = rate <= 0;

                        return (
                          <div key={raw.id} className={`flex flex-col lg:flex-row justify-between items-start lg:items-center p-3 rounded-xl border shadow-sm transition-all hover:shadow-md gap-3 lg:gap-0 ${hasNoRate ? 'border-red-300 dark:border-red-800/80 bg-red-50/40 dark:bg-red-950/10' : isLow ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/10' : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'}`}>
                            
                            {/* Material Name & Rate Warning Tag */}
                            <div className="w-full lg:w-1/3 flex flex-col">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-bold text-sm text-neutral-900 dark:text-neutral-100">{raw.name}</p>
                                
                                {isLow && <span className="bg-amber-500 text-black text-[9px] px-1.5 py-0.5 rounded font-black uppercase shadow-sm">Low Stock</span>}

                                {/* 👉 रेट अलर्ट बैज */}
                                {hasNoRate ? (
                                  <span className="bg-red-500 text-white text-[9px] px-2 py-0.5 rounded-md font-black uppercase shadow-sm animate-pulse flex items-center gap-1">
                                    ⚠️ रेट नहीं डाला (₹0)
                                  </span>
                                ) : (
                                  <span className="bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800 text-[10px] font-mono font-black px-2 py-0.5 rounded-md">
                                    ₹{rate}/{raw.unit}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 mt-1">
                                <select
                                  value={getRawCategory(raw)}
                                  onChange={async (e) => {
                                    const newCat = e.target.value;
                                    await updateDoc(doc(db, "raw_materials", raw.id), { category: newCat });
                                    toast.success(`${raw.name} → ${newCat} में सेव हुआ!`);
                                  }}
                                  className="bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-neutral-700 dark:text-neutral-300 outline-none cursor-pointer"
                                  title="केटेगरी बदलने के लिए चुनें"
                                >
                                  {RAW_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                                </select>
                                <span className="text-[10px] text-neutral-500 font-bold">Alert: {raw.lowAlert} {raw.unit}</span>
                              </div>
                            </div>
                            
                            {/* Current Stock */}
                            <div className="w-full lg:w-1/5 flex lg:justify-start items-center">
                              <p className={`text-lg font-black font-mono ${isLow ? 'text-red-600' : 'text-neutral-800 dark:text-neutral-200'}`}>
                                {Number(raw.stock).toFixed(4).replace(/\.?0+$/, '')} <span className="text-[10px] text-neutral-500 uppercase">{raw.unit}</span>
                              </p>
                            </div>
                            
                            {/* In / Out Stats */}
                            <div className="w-full lg:w-1/4 flex gap-4 lg:justify-center items-center text-[10px]">
                               <div className="text-center">
                                  <p className="font-black uppercase text-neutral-400">Total In</p>
                                  <p className="font-bold text-green-600 dark:text-green-400">{Number(raw.totalReceived || 0).toFixed(4).replace(/\.?0+$/, '')}</p>
                               </div>
                               <div className="w-px h-6 bg-neutral-200 dark:bg-neutral-700"></div>
                               <div className="text-center">
                                  <p className="font-black uppercase text-neutral-400">Consumed</p>
                                  <p className="font-bold text-orange-600 dark:text-orange-400">{Number(raw.totalConsumed || 0).toFixed(4).replace(/\.?0+$/, '')}</p>
                               </div>
                            </div>
                            
                            {/* Actions */}
                            <div className="w-full lg:w-1/5 flex lg:justify-end gap-2">
                              <button onClick={() => {
                                setEditRawId(raw.id);
                                setRawFormName(raw.name);
                                setRawFormStock(raw.stock);
                                setRawFormUnit(raw.unit);
                                setRawFormCategory(getRawCategory(raw));
                                setRawFormLowAlert(raw.lowAlert);
                                setRawFormRate(raw.lastRate !== undefined ? raw.lastRate : ''); // 👉 पुराना भाव बॉक्स में भर जाएगा
                                setRawActionType('add');
                                setRawActionQty('');
                                setRawTotalReceived(raw.totalReceived || 0);
                                setRawTotalConsumed(raw.totalConsumed || 0);
                                setIsRawModalOpen(true);
                              }} className="flex-1 lg:flex-none px-4 py-2 bg-neutral-100 dark:bg-neutral-800 hover:bg-green-600 hover:text-white rounded-lg text-[10px] font-black uppercase transition-all flex items-center justify-center gap-1 border border-neutral-200 dark:border-neutral-700 shadow-sm">
                                <SafeEdit3 size={12} /> Update
                              </button>
                              <button onClick={async () => {
                                if (window.confirm('Delete this raw material permanently?')) {
                                  await deleteDoc(doc(db, "raw_materials", raw.id));
                                  toast.success("Deleted!");
                                }
                              }} className="px-3 py-2 bg-red-50 dark:bg-red-900/20 hover:bg-red-500 hover:text-white text-red-600 rounded-lg transition-all border border-red-100 dark:border-red-800 shadow-sm">
                                <SafeTrash2 size={14} />
                              </button>
                            </div>
                          </div>
                        )
                   })
                    )}
                  </div>
                </div>
            ) : (
                /* 👉 UPGRADED: VENDORS KHATA DASHBOARD WITH DATE FILTER & MOBILE NUMBER */
                <div className="space-y-4">
                  
                  {/* Date Filter & Search Controls */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-2xl border border-neutral-200 dark:border-neutral-700">
                    <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl shadow-inner">
                      <button 
                        onClick={() => setVendorDateFilter('this_month')} 
                        className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${
                          vendorDateFilter === 'this_month' ? 'bg-orange-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        This Month (इस महीने)
                      </button>
                      <button 
                        onClick={() => setVendorDateFilter('last_month')} 
                        className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${
                          vendorDateFilter === 'last_month' ? 'bg-orange-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        Last Month (पिछला महीना)
                      </button>
                      <button 
                        onClick={() => setVendorDateFilter('all')} 
                        className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${
                          vendorDateFilter === 'all' ? 'bg-orange-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        All Time (सब)
                      </button>
                      <button 
                        onClick={() => setVendorDateFilter('custom')} 
                        className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg transition-all flex items-center gap-1 ${
                          vendorDateFilter === 'custom' ? 'bg-orange-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        📅 Custom
                      </button>
                    </div>

                    <div className="w-full md:w-64 relative">
                      <SafeSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={14} />
                      <input 
                        type="text" 
                        placeholder="व्यापारी या फ़ोन नंबर खोजें..." 
                        value={vendorSearchQuery} 
onChange={handleTitleCaseChange(setVendorSearchQuery)}
                        className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold outline-none" 
                      />
                    </div>
                  </div>

                  {vendorDateFilter === 'custom' && (
                    <div className="flex items-center gap-3 bg-orange-50/50 dark:bg-orange-900/10 p-2.5 rounded-xl border border-orange-200 dark:border-orange-800/40">
                      <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400">तारीख से:</span>
                      <input 
                        type="date" 
                        value={vendorStartDate} 
                        onChange={e => setVendorStartDate(e.target.value)} 
                        className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-bold outline-none cursor-pointer" 
                      />
                      <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400">तक:</span>
                      <input 
                        type="date" 
                        value={vendorEndDate} 
                        onChange={e => setVendorEndDate(e.target.value)} 
                        className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-bold outline-none cursor-pointer" 
                      />
                    </div>
                  )}

                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-white dark:bg-neutral-900 p-4 rounded-2xl border border-neutral-300 dark:border-neutral-800 shadow-sm flex flex-col justify-center">
                      <p className="text-[10px] font-black uppercase text-neutral-500">
                        {vendorDateFilter === 'all' ? 'कुल व्यापारी (Total Vendors)' : 'इस महीने एक्टिव व्यापारी'}
                      </p>
                      <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white">
                        {activePeriodVendors.length} {vendorDateFilter !== 'all' && <span className="text-xs text-neutral-400 font-bold">/ {vendorsList.length} कुल</span>}
                      </p>
                    </div>

                    <div className="bg-blue-50 dark:bg-blue-900/10 p-4 rounded-2xl border border-blue-200 dark:border-blue-800/50 shadow-sm flex flex-col justify-center">
                      <p className="text-[10px] font-black uppercase text-blue-600">
                        {vendorDateFilter === 'this_month' ? 'इस महीने का कुल माल (This Month Purchased)' :
                         vendorDateFilter === 'last_month' ? 'पिछले महीने का कुल माल (Last Month Purchased)' :
                         vendorDateFilter === 'custom' ? 'चुनी तारीख का कुल माल' : 'अब तक कुल खरीदा माल'}
                      </p>
                      <p className="text-2xl font-black font-mono text-blue-600">
                        ₹{(vendorDateFilter === 'all' 
                            ? vendorsList.reduce((acc, v) => acc + (Number(v.totalPurchased) || 0), 0)
                            : vendorPeriodStats.totalPeriodPurchased
                         ).toFixed(2)}
                      </p>
                    </div>

                    <div className="bg-red-50 dark:bg-red-900/10 p-4 rounded-2xl border border-red-200 dark:border-red-800/50 shadow-sm flex flex-col justify-center">
                      <p className="text-[10px] font-black uppercase text-red-600">
                        {vendorDateFilter === 'all' ? 'कुल उधारी बाकी है (Total Due)' : 'एक्टिव वेंडरों की उधारी'}
                      </p>
                      <p className="text-2xl font-black font-mono text-red-600">
                        ₹{activePeriodVendors.reduce((acc, v) => acc + (Number(v.totalDue) || 0), 0).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* Vendor List */}
                  <div className="flex flex-col gap-2 pb-10">
                    <div className="hidden lg:flex justify-between items-center px-4 py-2.5 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[10px] font-black uppercase text-neutral-500 shadow-sm">
                      <div className="w-1/3">Vendor Name & Phone (व्यापारी व फ़ोन)</div>
                      <div className="w-1/5 text-center">Period Buy / Total</div>
                      <div className="w-1/5 text-center">Amount Due (उधार)</div>
                      <div className="w-1/4 text-right">Actions</div>
                    </div>

                    {activePeriodVendors.length === 0 ? (
                      <div className="text-center py-12 bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800">
                        <p className="text-neutral-500 font-bold text-xs">
                          {vendorDateFilter === 'this_month' 
                            ? 'इस महीने किसी व्यापारी से नया माल नहीं खरीदा गया है।' 
                            : 'इस फ़िल्टर में कोई व्यापारी नहीं मिला।'}
                        </p>
                        <button 
                          onClick={() => setVendorDateFilter('all')} 
                          className="mt-2 text-xs font-black uppercase text-orange-600 hover:underline"
                        >
                          सारे व्यापारी देखने के लिए यहाँ क्लिक करें (View All)
                        </button>
                      </div>
                    ) : (
                      activePeriodVendors.map(vendor => {
                        const vKey = (vendor.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
                        const periodBuy = vendorPeriodStats.stats[vKey]?.periodBuy || 0;

                        return (
                          <div key={vendor.id} className="flex flex-col lg:flex-row justify-between items-start lg:items-center p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm hover:border-orange-500 transition-all gap-3 lg:gap-0">
                            
                            {/* Vendor Name & Phone */}
                            <div className="w-full lg:w-1/3 flex flex-col">
                              <p className="font-black text-sm text-neutral-900 dark:text-neutral-100 uppercase">{vendor.name}</p>
                              
                              <div className="flex items-center gap-2 mt-1">
                                {vendor.phone ? (
                                  <span className="text-xs font-mono font-bold text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-2 py-0.5 rounded-md border border-green-200 dark:border-green-800/40 flex items-center gap-1">
                                    📞 {vendor.phone}
                                  </span>
                                ) : (
                                  <button 
                                    onClick={() => {
                                      setEditingVendorPhoneObj(vendor);
                                      setVendorPhoneInput('');
                                    }}
                                    className="text-[10px] font-black uppercase text-blue-600 hover:underline"
                                  >
                                    + फ़ोन नंबर जोड़ें
                                  </button>
                                )}
                                <span className="text-[10px] text-neutral-400 font-bold">• Last Buy: {vendor.lastPurchaseDate || '--'}</span>
                              </div>
                            </div>
                            
                            {/* Total Buy (Period vs Lifetime) */}
                            <div className="w-full lg:w-1/5 flex lg:justify-center items-center">
                              <div className="text-center">
                                <p className="text-[9px] font-black uppercase text-neutral-400">
                                  {vendorDateFilter === 'all' ? 'Total Buy' : 'Period Buy'}
                                </p>
                                <p className="text-sm font-black font-mono text-neutral-900 dark:text-neutral-100">
                                  ₹{(vendorDateFilter === 'all' ? Number(vendor.totalPurchased || 0) : periodBuy).toFixed(2)}
                                </p>
                                {vendorDateFilter !== 'all' && (
                                  <p className="text-[9px] text-neutral-400 font-mono mt-0.5">
                                    (कुल: ₹{Number(vendor.totalPurchased || 0).toFixed(2)})
                                  </p>
                                )}
                              </div>
                            </div>
                            
                            {/* Pending Due */}
                            <div className="w-full lg:w-1/5 flex lg:justify-center items-center">
                              <div className={`text-center px-3 py-1.5 rounded-xl border ${
                                Number(vendor.totalDue || 0) > 0 
                                  ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50' 
                                  : 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800/50'
                              }`}>
                                <p className={`text-[9px] font-black uppercase ${Number(vendor.totalDue || 0) > 0 ? 'text-red-500' : 'text-green-600'}`}>
                                  {Number(vendor.totalDue || 0) > 0 ? 'Pending Due' : 'Paid in Full'}
                                </p>
                                <p className={`text-sm font-black font-mono ${Number(vendor.totalDue || 0) > 0 ? 'text-red-600' : 'text-green-600'}`}>
                                  ₹{Number(vendor.totalDue || 0).toFixed(2)}
                                </p>
                              </div>
                            </div>
                            
                            {/* Actions */}
                            <div className="w-full lg:w-1/4 flex lg:justify-end gap-1.5 flex-wrap">
                              {vendor.phone && (
                                <button 
                                  onClick={() => handleSendVendorStatement(vendor)}
                                  className="p-2 bg-green-500/10 hover:bg-green-500/20 text-green-600 border border-green-500/30 rounded-xl text-xs font-black"
                                  title="WhatsApp पर हिसाब भेजें"
                                >
                                  <SafeShare2 size={13} />
                                </button>
                              )}

                              <button 
                                onClick={() => {
                                  setEditingVendorPhoneObj(vendor);
                                  setVendorPhoneInput(vendor.phone || '');
                                }}
                                className="px-2.5 py-2 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-700 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700 rounded-xl text-[10px] font-black uppercase"
                                title="फ़ोन नंबर बदलें"
                              >
                                ✏️ Phone
                              </button>

                              <button 
                                onClick={() => {
                                  if ((vendor.totalDue || 0) <= 0) return toast.error("इनका कोई उधार बाकी नहीं है!");
                                 setPayVendorObj(vendor);
                                  setVendorPayAmount(vendor.totalDue || '');
                                  setVendorPayMethod('drawer');
                                }} 
                                disabled={(vendor.totalDue || 0) <= 0}
                                className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase shadow-sm transition-all ${
                                  (vendor.totalDue || 0) > 0 
                                    ? 'bg-green-600 hover:bg-green-500 text-white' 
                                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed opacity-50'
                                }`}
                              >
                                ₹ Pay Due
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

            {/* TAB 3: PAST RECEIPTS */}
            {activeTab === 'receipts' && (
              <div className="flex-1 p-6 h-full flex flex-col overflow-hidden space-y-4">
                <div className="flex justify-between items-center border-b pb-3 shrink-0">
                  <div>
                    <h2 className="text-sm font-black uppercase text-orange-600 dark:text-orange-500 flex items-center gap-2">
                      <Printer size={18} /> Past Receipts & Bill Reprints
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">Filter bills by Today or Yesterday, search by Bill Number or Phone, and reprint receipts.</p>
                  </div>
                  <button onClick={fetchPastReceipts} disabled={isReceiptsLoading} className="bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 px-3 py-2 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700">
                    {isReceiptsLoading ? <Loader2 className="animate-spin" size={14} /> : <SafeRefreshCw size={14} />} Refresh
                  </button>
                </div>

                <div className="flex gap-3 shrink-0 items-center">
                  <div className="flex bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl border border-neutral-300 dark:border-neutral-700">
                    <button 
                      onClick={() => setReceiptFilterDay('today')} 
                      className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${receiptFilterDay === 'today' ? 'bg-orange-600 text-white shadow' : 'text-neutral-700 dark:text-neutral-300'}`}
                    >
                      Today (आज)
                    </button>
                    <button 
                      onClick={() => setReceiptFilterDay('yesterday')} 
                      className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${receiptFilterDay === 'yesterday' ? 'bg-orange-600 text-white shadow' : 'text-neutral-700 dark:text-neutral-300'}`}
                    >
                      Yesterday (कल)
                    </button>
                    <button 
                      onClick={() => setReceiptFilterDay('all')} 
                      className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg transition-all ${receiptFilterDay === 'all' ? 'bg-orange-600 text-white shadow' : 'text-neutral-700 dark:text-neutral-300'}`}
                    >
                      All Bills
                    </button>
                  </div>

                  <div className="relative flex-1">
                    <SafeSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                    <input 
                      type="text" 
                      placeholder="Type Bill No (e.g. 201), Customer Name or Phone..." 
                      value={receiptSearchQuery} 
onChange={handleTitleCaseChange(setReceiptSearchQuery)}
                      className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl py-2 pl-10 pr-4 text-xs outline-none font-bold" 
                    />
                  </div>
                </div>

                <div className="space-y-2 overflow-y-auto flex-1 pr-1">
                  {isReceiptsLoading ? (
                    <div className="flex justify-center py-20"><Loader2 className="animate-spin text-orange-500" size={32} /></div>
                  ) : filteredPastReceipts.length === 0 ? (
                    <div className="text-center py-24 text-neutral-500 font-bold text-xs">
                      No bills found for the selected filter.
                    </div>
                  ) : (
                    filteredPastReceipts.map((order) => {
                      const orderDate = order.timestamp?.toDate ? order.timestamp.toDate() : new Date(order.timestamp || Date.now());
                      return (
                        <div 
                          key={order.id} 
                          onClick={() => { setSelectedReceipt(order); setIsReceiptModalOpen(true); }} 
                          className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 hover:border-orange-500 p-4 rounded-2xl flex justify-between items-center cursor-pointer transition-all shadow-sm" 
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              {order.source !== 'PC_POS' ? (
                                <span className="font-mono font-black text-xs bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                  🌐 WEB-{order.billNumber || 'N/A'}
                                </span>
                              ) : (
                                <span className="font-mono font-black text-amber-600 dark:text-yellow-400 text-sm">
                                  Bill #{order.billNumber || 'N/A'}
                                </span>
                              )}
                              <span className="text-neutral-400">•</span>
                              <span className="font-bold text-xs text-neutral-900 dark:text-white">{order.customerName || 'Walk-in Guest'}</span>
                              {order.customerPhone && <span className="text-[10px] text-neutral-500 font-mono">({order.customerPhone})</span>}
                              <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-300 ml-1">
                                {order.fulfillmentType || 'pickup'}
                              </span>
                            </div>
                            <span className="text-[10px] text-neutral-500 font-mono block mt-1">
                              {orderDate.toLocaleString()} • {order.items?.length || 0} Items
                            </span>
                          </div>

                          <div className="flex items-center gap-4">
                            <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${order.paymentMethod === 'upi' ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : order.paymentMethod === 'due' ? 'bg-red-500/15 text-red-600 dark:text-red-400' : order.paymentMethod === 'split' ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400' : 'bg-green-500/15 text-green-600 dark:text-green-400'}`}>
                              {order.paymentMethod || 'cash'}
                            </span>
                            <span className="font-mono font-black text-sm text-green-600 dark:text-green-400">₹{order.total}</span>
                            <div className="flex gap-1.5">
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSendWhatsAppBill(order);
                                }} 
                                className="px-2.5 py-2 bg-green-600/15 text-green-600 dark:text-green-400 hover:bg-green-600 hover:text-white border border-green-500/30 rounded-xl transition-colors flex items-center gap-1 text-[10px] font-black uppercase"
                                title="WhatsApp पर बिल भेजें"
                              >
                                <SafeShare2 size={14} /> WhatsApp
                              </button>
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (currentUser?.role === 'admin') { handleReEditOrder(order); } 
                                  else { setSecurityAction('edit'); setSecurityTargetOrder(order); setIsSecurityModalOpen(true); }
                                }} 
                                className="p-2 bg-amber-500/20 text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-black rounded-xl transition-colors"
                                title="Edit Bill"
                              >
                                <SafeEdit3 size={14} />
                              </button>
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedReceipt(order);
                                  setIsReceiptModalOpen(true);
                                }} 
                                className="p-2 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-xl hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors"
                                title="View/Print"
                              >
                                <SafeEye size={14} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

          
            {/* TAB 5: TABLES MANAGER */}
            {activeTab === 'tables' && (
              <div className="flex-1 p-6 h-full overflow-y-auto">
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h2 className="text-sm font-black uppercase text-amber-600 dark:text-amber-500">Active Dine-In Tables ({activeTableOrders.length})</h2>
                    <p className="text-xs text-neutral-500">Click any running table to modify items.</p>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        if (tableCount <= 1) return toast.error("कम से कम 1 टेबल होना जरूरी है!");
                        const lastTableName = `Table ${tableCount}`;
                        if (activeTableOrders.some(o => o.tableNumber === lastTableName)) {
                          return toast.error(`⚠️ ${lastTableName} पर अभी बिल चल रहा है! पहले उसे क्लियर करें।`);
                        }
                        const newCount = tableCount - 1;
                        setTableCount(newCount);
                        localStorage.setItem("bb_pos_table_count_pc", String(newCount));
                        updateGlobalPosConfig({ tableCount: newCount });
                        toast.success(`टेबल कम कर दी गई! अब ${newCount} टेबल्स हैं।`);
                      }}
                      className="px-3 py-2 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-[10px] font-black uppercase shadow-sm border border-red-200 dark:border-red-800"
                    >
                      - Remove
                    </button>
                    <button 
                      onClick={() => {
                       const newCount = tableCount + 1;
                        setTableCount(newCount);
                        localStorage.setItem("bb_pos_table_count_pc", String(newCount));
                        updateGlobalPosConfig({ tableCount: newCount });
                        toast.success(`नयी टेबल जोड़ दी गई! 🪑 अब कुल ${newCount} टेबल्स हैं।`);
                      }}
                      className="px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-[10px] font-black uppercase shadow-sm"
                    >
                      + Add Table
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 xl:grid-cols-4 gap-4">
                 {dynamicTables.map((tName) => {
                    const order = activeTableOrders.find(o => o.tableNumber === tName);
                    return (
                      <div key={tName} className={`border rounded-2xl p-4 flex flex-col justify-between shadow-sm transition-all ${order ? 'bg-white dark:bg-neutral-900 border-amber-500 ring-2 ring-amber-400/50' : 'bg-neutral-100 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-800 opacity-60'}`}>
                        <div>
                          <div className="flex justify-between items-center border-b border-neutral-300 dark:border-neutral-800 pb-2 mb-3">
                            <span className="font-mono font-black text-amber-600 dark:text-amber-400 text-sm">🪑 {tName}</span>
                            {order ? (
                              <span className="bg-amber-500 text-black text-[10px] font-black uppercase px-2 py-0.5 rounded">Bill #{order.billNumber}</span>
                            ) : (
                              <span className="text-[10px] font-bold text-neutral-500 uppercase">Available</span>
                            )}
                          </div>
                          {order ? (
                            <>
                              <p className="text-xs font-bold mb-2">👤 {order.customerName || 'Walk-in Guest'} {order.customerPhone && `(${order.customerPhone})`}</p>
                              <div className="space-y-1.5 py-2 border-t border-dashed border-neutral-300 dark:border-neutral-800 mb-3 max-h-40 overflow-y-auto">
                                {order.items?.map((it: any, idx: number) => (
                                  <div key={idx} className="flex justify-between text-xs font-medium">
                                    <span className="truncate pr-2">{it.name}</span>
                                    <span className="font-bold text-orange-600 dark:text-orange-400 shrink-0">x{it.quantity}</span>
                                  </div>
                                ))}
                              </div>
                            </>
                          ) : (
                            <p className="text-xs text-neutral-400 py-6 text-center">Table is empty.</p>
                          )}
                        </div>
                        <div className="space-y-2 pt-2 border-t border-neutral-300 dark:border-neutral-800">
                          {order ? (
                            <>
                              <div className="flex justify-between text-xs font-black text-green-600 dark:text-green-500">
                                <span>Running Bill:</span>
                                <span className="font-mono text-sm font-black">₹{order.total}</span>
                              </div>
<div className="flex gap-2">
                               <button 
                                  onClick={() => {
                                    setActiveEditingOrderId(order.id);
                                    setActiveEditingBillNumber(order.billNumber);
                                    setActiveEditingPreviousOrder(order);
                                    setActiveEditingOriginalItems(order.items ? JSON.parse(JSON.stringify(order.items)) : []);
                                    setTableNumber(order.tableNumber || tName);
                                    setFulfillmentType('table');
                                    setCart(order.items || []);
                                    setCustomerName(order.customerName || '');
                                    const cleanTablePhone = order.customerPhone ? String(order.customerPhone).replace(/\D/g, '').slice(-10) : '';
                                    setCustomerPhone(cleanTablePhone);
                                    if (cleanTablePhone.length === 10) {
                                      setCartCustSearchInput(`${order.customerName || 'Guest'} - ${cleanTablePhone}`);
                                      searchCustomerByExactPhone(cleanTablePhone);
                                    } else {
                                      setCartCustSearchInput('');
                                    }
                                    setActiveTab('billing');
                                    toast.success(`Loaded ${tName} Bill #${order.billNumber}`);
                                    setTimeout(() => searchInputRef.current?.focus(), 80);
                                  }} 
                                  className="flex-1 bg-amber-500 hover:bg-amber-400 text-black font-black py-2.5 rounded-xl text-[10px] uppercase flex items-center justify-center gap-1 shadow"
                                >
                                  <SafeEdit3 size={12} /> Add / Settle
                                </button>
                                
                               {/* 👉 NEW: Table Transfer Button */}
                                <button 
                                  onClick={() => {
                                    setTableTransferSourceOrder(order);
                                    setTableTransferTarget('');
                                    setIsTableTransferModalOpen(true);
                                  }}
                                  className="bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 hover:text-blue-700 border border-blue-200 dark:border-blue-800 px-3 rounded-xl shadow-sm transition-colors flex items-center justify-center"
                                  title="कस्टमर को दूसरी खाली टेबल पर भेजें"
                                >
                                  <ArrowLeftRight size={14} />
                                </button>

                                {/* 👉 NEW: Table Merge Button */}
                                <button 
                                  onClick={() => {
                                    setTableMergeSourceOrder(order);
                                    setTableMergeTargetOrderId('');
                                    setIsTableMergeModalOpen(true);
                                  }}
                                  className="bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 hover:bg-purple-100 hover:text-purple-700 border border-purple-200 dark:border-purple-800 px-3 rounded-xl shadow-sm transition-colors flex items-center justify-center"
                                  title="इस टेबल के बिल को दूसरी भरी हुई टेबल में जोड़ें (Merge)"
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            </>
                          ) : (
                            <button 
                              onClick={() => {
                                setActiveEditingOrderId(null);
                                setActiveEditingBillNumber(null);
                                setActiveEditingOriginalItems([]);
                                setTableNumber(tName);
                                setFulfillmentType('table');
                                setCart([]);
                                setActiveTab('billing');
                                setTimeout(() => searchInputRef.current?.focus(), 80);
                              }} 
                              className="w-full bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 text-neutral-800 dark:text-white font-black py-2 rounded-xl text-xs uppercase"
                            >
                              + New Order
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* TAB 6: LIVE ORDERS */}
            {activeTab === 'orders' && (
              <div className="flex-1 p-6 h-full overflow-y-auto">
                <h2 className="text-sm font-black uppercase text-orange-600 dark:text-orange-500 mb-4">
                  Live Delivery & Pickup Orders ({activeLiveOrders.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {activeLiveOrders.length === 0 ? (
                    <div className="col-span-full text-center py-24 text-neutral-500 font-bold">No active live orders.</div>
                  ) : (
                    activeLiveOrders.map((order) => {
                      const custName = order.customerName || order.name || 'Walk-in Guest';
                      const custPhone = order.customerPhone || order.phone || order.mobile || '';
                      const cleanPhone = String(custPhone).replace(/\D/g, '').slice(-10);
                      const custAddress = order.address || order.deliveryAddress || order.customerAddress || '';
                      const areaLandmark = [order.deliveryArea, order.landmark].filter(Boolean).join(' • ');
                      const orderNote = order.note || order.instructions || '';
                      const orderDate = order.timestamp?.toDate
                        ? order.timestamp.toDate()
                        : new Date(order.timestamp || Date.now());
                      const mapUrl =
                        order.mapLink ||
                        (order.lat && order.lng ? `https://maps.google.com/?q=${order.lat},${order.lng}` : '');

                      return (
                        <div key={order.id} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-2xl p-4 flex flex-col justify-between shadow-lg space-y-3">
                          <div className="space-y-2.5">
                            {/* Top Bar: Bill No, Time & Order Type */}
                            <div className="flex justify-between items-center border-b border-neutral-300 dark:border-neutral-800 pb-2">
                              <div className="flex items-center gap-2">
                                {order.source !== 'PC_POS' ? (
                                  <span className="font-mono font-black text-xs bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                    🌐 WEB-{order.billNumber || 'NEW'}
                                  </span>
                                ) : (
                                  <span className="font-mono font-black text-amber-600 dark:text-yellow-400">
                                    Bill #{order.billNumber}
                                  </span>
                                )}
                                <span className="text-[10px] font-bold text-neutral-500">
                                  ⏰ {orderDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <span className="bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px] font-black uppercase px-2 py-0.5 rounded">
                                {order.fulfillmentType || order.orderType || 'Online'}
                                {order.tableNumber ? ` (${order.tableNumber})` : ''}
                              </span>
                            </div>

                            {/* Customer Details: Name, Mobile & Delivery Address */}
                            <div className="bg-neutral-100 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-700 rounded-xl p-2.5 space-y-1.5">
                              <div className="flex justify-between items-start gap-2">
                                <p className="text-xs font-black text-neutral-900 dark:text-white">
                                  👤 {custName}
                                </p>
                                {order.paymentMethod && (
                                  <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                    order.paymentMethod === 'upi' || order.paymentMethod === 'online'
                                      ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                      : 'bg-green-500/15 text-green-700 dark:text-green-400'
                                  }`}>
                                    {order.paymentMethod}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-mono font-bold text-neutral-700 dark:text-neutral-300">
                                  📞 {custPhone || 'मोबाइल नंबर नहीं है'}
                                </p>
                                {cleanPhone.length === 10 && (
                                  <div className="flex gap-1.5">
                                    <a
                                      href={`tel:+91${cleanPhone}`}
                                      className="px-2 py-0.5 bg-blue-600 text-white rounded text-[9px] font-black uppercase hover:bg-blue-500"
                                    >
                                      Call
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => window.open(`https://wa.me/91${cleanPhone}`, '_blank')}
                                      className="px-2 py-0.5 bg-green-600 text-white rounded text-[9px] font-black uppercase hover:bg-green-500"
                                    >
                                      WA
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Delivery Address Box */}
                              {(custAddress || areaLandmark || mapUrl) ? (
                                <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 rounded-lg p-2 mt-1 space-y-1">
                                  <p className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400">
                                    📍 डिलीवरी पता (Delivery Address):
                                  </p>
                                  {custAddress && (
                                    <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100 leading-snug">
                                      {custAddress}
                                    </p>
                                  )}
                                  {areaLandmark && (
                                    <p className="text-[10px] font-bold text-blue-700 dark:text-blue-300">
                                      📌 {areaLandmark}
                                    </p>
                                  )}
                                  {mapUrl && (
                                    <a
                                      href={mapUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-block text-[10px] font-black text-orange-600 underline mt-0.5"
                                    >
                                      🗺️ Google Map लोकेशन खोलें
                                    </a>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[10px] font-bold text-neutral-500 italic">
                                  📍 {order.tableNumber ? `Table: ${order.tableNumber}` : 'Self Pickup / Counter Order (कोई एड्रेस नहीं)'}
                                </p>
                              )}

                              {orderNote && (
                                <p className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-500/10 px-2 py-1 rounded">
                                  📝 Note: {orderNote}
                                </p>
                              )}
                            </div>

                            {/* Order Items List */}
                            <div className="space-y-1 py-2 border-t border-dashed border-neutral-300 dark:border-neutral-800 max-h-36 overflow-y-auto">
                              {order.items?.map((it: any, idx: number) => (
                                <div key={idx} className="flex justify-between text-xs font-medium">
                                  <span className="pr-2">
                                    {it.name}
                                    {it.note && <span className="block text-[9px] text-neutral-500 italic">{it.note}</span>}
                                  </span>
                                  <span className="font-bold text-orange-600 shrink-0">x{it.quantity}</span>
                                </div>
                              ))}
                            </div>

                            <div className="flex justify-between items-center pt-1">
                              <span className="text-xs font-bold text-neutral-500">Grand Total</span>
                              <p className="text-base font-black text-green-600 dark:text-green-400 font-mono">₹{order.total}</p>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-neutral-300 dark:border-neutral-800">
                            <button
                              onClick={() => handlePrintReceiptDirect(order, true)}
                              className="py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-[10px] font-black uppercase flex items-center justify-center gap-1"
                              title="किचन KOT प्रिंट करें"
                            >
                              <SafePrinter size={12} /> KOT
                            </button>
                            <button
                              onClick={() => handlePrintReceiptDirect(order, false)}
                              className="py-2 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white rounded-xl text-[10px] font-black uppercase flex items-center justify-center gap-1"
                              title="बिल प्रिंट करें"
                            >
                              <SafePrinter size={12} /> Bill
                            </button>
                            <button
                              onClick={async () => {
                                let extraUpdates: any = {};

                                // 1. Stock Deduction
                                if (order.items && !order.stockProcessed) {
                                  await deductInventoryForItems(order.items, order.fulfillmentType);
                                  extraUpdates.stockProcessed = true;
                                }

                                // 2. Loyalty Points
                                if (custPhone && !order.pointsProcessed) {
                                  if (cleanPhone.length === 10 && navigator.onLine) {
                                    const userRef = doc(db, "customer_points", cleanPhone);
                                    const userDoc = await getDoc(userRef);
                                    let prevPoints = 0; let prevSpent = 0; let prevVisits = 0;
                                    if (userDoc.exists()) {
                                      const data = userDoc.data();
                                      prevPoints = Number(data.points) || 0;
                                      prevSpent = Number(data.totalSpent) || 0;
                                      prevVisits = Number(data.totalVisits) || 0;
                                    }
                                    const finalTotal = Number(order.total) || 0;
                                    const newSpent = prevSpent + finalTotal;
                                    const earned = Math.floor(newSpent / 100) - Math.floor(prevSpent / 100);
                                    const remainingPts = prevPoints + earned;

                                    await setDoc(userRef, {
                                      name: custName,
                                      phone: cleanPhone,
                                      points: remainingPts,
                                      totalSpent: newSpent,
                                      totalVisits: prevVisits + 1,
                                      lastBillNumber: order.billNumber,
                                      lastBillAmount: finalTotal,
                                      lastActive: new Date().toISOString()
                                    }, { merge: true });

                                    extraUpdates.pointsEarned = earned;
                                    extraUpdates.remainingPoints = remainingPts;
                                    extraUpdates.pointsProcessed = true;
                                    fetchAllCustomers();
                                  }
                                }

                                await updateDoc(doc(db, "orders", order.id), {
                                  status: 'completed',
                                  paymentSettled: true,
                                  settledAt: new Date(),
                                  ...extraUpdates
                                });
                                toast.success("Order Completed & Points Added! ✅");
                              }}
                              className="py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-[10px] font-black uppercase flex items-center justify-center gap-1"
                            >
                              <Check size={12} /> Done
                            </button>
                            <button
                              onClick={async () => {
                                if (!window.confirm("क्या आप सच में यह ऑनलाइन ऑर्डर रिजेक्ट करना चाहते हैं?")) return;
                                await updateDoc(doc(db, "orders", order.id), { status: 'rejected', rejectedAt: new Date() });
                                setLiveOrders(prev => prev.filter(o => o.id !== order.id));
                                toast.success("ऑर्डर रिजेक्ट कर दिया गया और हटा दिया गया! 🗑️");
                              }}
                              className="py-2 bg-red-500/15 text-red-600 hover:bg-red-600 hover:text-white rounded-xl text-[10px] font-black uppercase flex items-center justify-center gap-1"
                            >
                              <SafeX size={12} /> Reject
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}           
            {/* TAB: DAILY EXPENSE BOOK (गल्ला / जेब / UPI) */}
            {activeTab === 'expenses' && (
              (() => {
                const filteredExpenseBook = dailyExpenses.filter(exp => {
                  const src = getExpenseSourceNormalized(exp);
                  if (expenseFilterSource !== 'all' && src !== expenseFilterSource) return false;
                  if (expenseFilterCategory !== 'All' && (exp.category || 'Other') !== expenseFilterCategory) return false;
                  if (expenseSearchQuery.trim()) {
                    const q = expenseSearchQuery.toLowerCase();
                    const matchTitle = String(exp.title || '').toLowerCase().includes(q);
                    const matchNote = String(exp.note || '').toLowerCase().includes(q);
                    const matchStaff = String(exp.staffName || exp.enteredBy || '').toLowerCase().includes(q);
                    if (!matchTitle && !matchNote && !matchStaff) return false;
                  }
                  return true;
                });

                const expCategoriesInList = Array.from(new Set(dailyExpenses.map(e => e.category || 'Other'))).sort();

                return (
                  <div className="flex-1 p-6 h-full flex flex-col overflow-hidden space-y-4">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row justify-between md:items-center border-b border-neutral-300 dark:border-neutral-800 pb-3 gap-3 shrink-0">
                      <div>
                        <h2 className="text-lg font-black uppercase text-red-600 flex items-center gap-2">
                          <Receipt size={20} /> Daily Expense Book (गल्ला व जेब खर्च खाता)
                        </h2>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          गल्ले से, जेब से और UPI से किए गए सभी खर्च यहाँ देखें, एडिट करें और जेब का हिसाब सेटल करें।
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleSettlePocketBalance(reportSummary.pendingPocketBalance)}
                          disabled={isSettlingPocket || reportSummary.pendingPocketBalance <= 0}
                          className="px-3.5 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-xl text-xs font-black uppercase shadow"
                        >
                          👛 Settle Pocket (₹{reportSummary.pendingPocketBalance})
                        </button>
                        <button
                          onClick={() => triggerCsvDownload(
                            filteredExpenseBook.map(e => ({
                              date: (e.timestamp?.toDate ? e.timestamp.toDate() : new Date(e.timestamp || Date.now())).toLocaleString('en-IN'),
                              title: e.title || '',
                              category: e.category || 'Other',
                              source: getExpenseSourceNormalized(e).toUpperCase(),
                              amount: e.amount || 0,
                              staff: e.staffName || e.enteredBy || '',
                              note: e.note || ''
                            })),
                            `Expense_Book_${reportFilter}_${new Date().toISOString().split('T')[0]}`,
                            ['Date', 'Title', 'Category', 'Paid From', 'Amount', 'Staff/By', 'Note'],
                            ['date', 'title', 'category', 'source', 'amount', 'staff', 'note']
                          )}
                          className="px-3.5 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-black uppercase shadow"
                        >
                          📥 Export Excel
                        </button>
                        <button
                          onClick={() => {
                            setEditingExpenseId(null);
                            setExpenseTitle('');
                            setExpenseAmount('');
                            setExpenseNote('');
                            setExpenseStaffName('');
                            setExpenseSource('drawer');
                            setExpenseCategory('Milk / Dairy');
                            setIsAddingNewExpCat(false); // 👉 NEW
                            setNewExpCatInput(''); // 👉 NEW
                            setExpenseDateInput(new Date().toISOString().split('T')[0]);
                            setIsExpenseModalOpen(true);
                          }}
                          className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black uppercase shadow"
                        >
                          + Add Expense
                        </button>
                      </div>
                    </div>

                    {/* 4 Summary Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
                      <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/50 p-3.5 rounded-2xl">
                        <p className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400">💵 गल्ले से खर्च (Drawer Cash)</p>
                        <p className="text-2xl font-black font-mono text-amber-700 dark:text-amber-300 mt-0.5">₹{reportSummary.drawerExpenseAmount}</p>
                        <p className="text-[9px] font-bold text-neutral-500">सीधे Cash Drawer से घटा</p>
                      </div>
                      <div className="bg-purple-50 dark:bg-purple-900/10 border border-purple-200 dark:border-purple-800/50 p-3.5 rounded-2xl">
                        <p className="text-[10px] font-black uppercase text-purple-600">👛 जेब से खर्च (Pocket)</p>
                        <p className="text-2xl font-black font-mono text-purple-700 dark:text-purple-400 mt-0.5">₹{reportSummary.pocketExpenseAmount}</p>
                        <p className="text-[9px] font-bold text-purple-600">कुल बाकी वापस लेना: ₹{reportSummary.pendingPocketBalance}</p>
                      </div>
                      <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/50 p-3.5 rounded-2xl">
                        <p className="text-[10px] font-black uppercase text-blue-600">📱 UPI / Bank खर्च</p>
                        <p className="text-2xl font-black font-mono text-blue-700 dark:text-blue-400 mt-0.5">₹{reportSummary.upiExpenseAmount}</p>
                        <p className="text-[9px] font-bold text-neutral-500">ऑनलाइन पेमेंट खर्च</p>
                      </div>
                      <div className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/50 p-3.5 rounded-2xl">
                        <p className="text-[10px] font-black uppercase text-red-600">🧾 कुल बिज़नेस खर्च (P&L)</p>
                        <p className="text-2xl font-black font-mono text-red-600 mt-0.5">₹{reportSummary.totalExpenseAmount}</p>
                        <p className="text-[9px] font-bold text-neutral-500">{filteredExpenseBook.length} Entries Shown</p>
                      </div>
                    </div>

                    {/* Filters Bar */}
                    <div className="flex flex-col lg:flex-row gap-2.5 items-start lg:items-center justify-between bg-neutral-100 dark:bg-neutral-800/60 p-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-700 shrink-0">
                      <div className="flex flex-wrap gap-1 bg-white dark:bg-neutral-900 p-1 rounded-xl border border-neutral-200 dark:border-neutral-700">
                        {(['today', 'yesterday', 'last7days', 'this_month', 'last_month', 'custom'] as const).map(rf => (
                          <button key={rf} onClick={() => setReportFilter(rf)} className={`px-2.5 py-1 text-[10px] font-black uppercase rounded-lg ${reportFilter === rf ? 'bg-red-600 text-white' : 'text-neutral-500'}`}>
                            {rf === 'last7days' ? '7 Days' : rf.replace('_', ' ')}
                          </button>
                        ))}
                      </div>

                      {reportFilter === 'custom' && (
                        <div className="flex items-center gap-1.5">
                          <input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)} className="bg-white dark:bg-neutral-900 border rounded-lg px-2 py-1 text-xs font-bold" />
                          <span className="text-[10px] font-bold">To</span>
                          <input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)} className="bg-white dark:bg-neutral-900 border rounded-lg px-2 py-1 text-xs font-bold" />
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 w-full lg:w-auto">
                        <select value={expenseFilterSource} onChange={e => setExpenseFilterSource(e.target.value as any)} className="bg-white dark:bg-neutral-900 border rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none">
                          <option value="all">All Sources (सब)</option>
                          <option value="drawer">💵 गल्ले से (Drawer)</option>
                          <option value="pocket">👛 जेब से (Pocket)</option>
                          <option value="upi">📱 UPI / Bank</option>
                        </select>
                        <select value={expenseFilterCategory} onChange={e => setExpenseFilterCategory(e.target.value)} className="bg-white dark:bg-neutral-900 border rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none">
                          <option value="All">All Categories</option>
                          {expCategoriesInList.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <input
                          type="text"
                          placeholder="खर्च या स्टाफ खोजें..."
                          value={expenseSearchQuery}
                          onChange={handleTitleCaseChange(setExpenseSearchQuery)}
                          className="flex-1 lg:w-48 bg-white dark:bg-neutral-900 border rounded-xl px-3 py-1.5 text-xs font-bold outline-none"
                        />
                      </div>
                    </div>

                    {/* Expenses List */}
                    <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                      {isReportLoading ? (
                        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-red-500" size={32} /></div>
                      ) : filteredExpenseBook.length === 0 ? (
                        <div className="text-center py-20 text-neutral-500 font-bold text-xs">इस फ़िल्टर में कोई खर्च दर्ज नहीं है।</div>
                      ) : (
                        filteredExpenseBook.map((exp, idx) => {
                          const src = getExpenseSourceNormalized(exp);
                          const expDate = exp.timestamp?.toDate ? exp.timestamp.toDate() : new Date(exp.timestamp || Date.now());
                          const isSettlement = exp.entryType === 'pocket_settlement';
                          return (
                            <div key={exp.id || idx} className={`bg-white dark:bg-neutral-900 border rounded-2xl p-3.5 flex flex-col sm:flex-row justify-between sm:items-center gap-3 shadow-sm ${isSettlement ? 'border-purple-400 bg-purple-50/40 dark:bg-purple-950/10' : 'border-neutral-200 dark:border-neutral-800'}`}>
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-lg border ${
                                    src === 'drawer' ? 'bg-amber-100 text-amber-800 border-amber-300' :
                                    src === 'pocket' ? 'bg-purple-100 text-purple-800 border-purple-300' :
                                    'bg-blue-100 text-blue-800 border-blue-300'
                                  }`}>
                                    {src === 'drawer' ? '💵 गल्ले से' : src === 'pocket' ? '👛 जेब से' : '📱 UPI'}
                                  </span>
                                  <span className="font-black text-sm text-neutral-900 dark:text-white">{exp.title}</span>
                                  <span className="text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 rounded text-neutral-600 dark:text-neutral-300">
                                    {exp.category || 'Other'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-3 text-[10px] text-neutral-500 font-bold">
                                  <span>📅 {expDate.toLocaleString('en-IN')}</span>
                                  <span>👤 By: {exp.enteredBy || 'Staff'}</span>
                                  {exp.staffName && <span className="text-blue-600">👨‍🍳 Staff: {exp.staffName}</span>}
                                  {exp.note && <span className="italic text-neutral-600 dark:text-neutral-400">📝 {exp.note}</span>}
                                </div>
                              </div>

                              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                <span className="font-mono font-black text-lg text-red-600">₹{exp.amount}</span>
                                <div className="flex gap-1.5">
                                  {!isSettlement && (
                                    <button
                                      onClick={() => {
                                        setEditingExpenseId(exp.id);
                                        setExpenseTitle(exp.title || '');
                                        setExpenseAmount(Number(exp.amount) || '');
                                        setExpenseCategory(exp.category || 'Other');
                                        setExpenseSource(src);
                                        setExpenseNote(exp.note || '');
                                        setExpenseStaffName(exp.staffName || '');
                                        setExpenseDateInput(exp.date || formatLocalDateYMD(expDate));
                                        setIsExpenseModalOpen(true);
                                      }}
                                      className="p-2 bg-neutral-100 dark:bg-neutral-800 hover:bg-amber-500 hover:text-black rounded-xl text-neutral-600 dark:text-neutral-300"
                                      title="Edit Expense"
                                    >
                                      <SafeEdit3 size={14} />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => handleDeleteExpense(exp)}
                                    className="p-2 bg-red-50 dark:bg-red-900/20 hover:bg-red-600 hover:text-white text-red-600 rounded-xl"
                                    title="Delete Expense"
                                  >
                                    <SafeTrash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()
            )}

          {/* TAB 8: UDHARI BOOK */}
            {activeTab === 'udhari' && (
              <div className="flex-1 p-6 h-full flex flex-col overflow-hidden space-y-4">
                <div className="flex justify-between items-center border-b pb-3 shrink-0">
                  <div>
                    <h2 className="text-lg font-black uppercase text-red-600 flex items-center gap-2">
                      <SafeFileText size={20} /> Udhari Book (खाता / उधार)
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">सभी ग्राहकों के उधार (Due) बिल यहाँ देखें और भुगतान प्राप्त होने पर जमा (Clear) करें।</p>
                  </div>
                <div className="bg-red-500/10 border border-red-500/30 p-1.5 rounded-2xl flex items-center gap-3 shadow-sm">
                     <button 
                       onClick={() => setIsUdhariCustomersModalOpen(true)}
                       className="text-center px-4 py-1.5 bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-900/50 rounded-xl transition-colors border border-red-200 dark:border-red-800/50 cursor-pointer"
                       title="सभी उधार वालों की लिस्ट देखें"
                     >
                       <p className="text-[10px] font-black uppercase text-red-600">उधार वाले लोग (List)</p>
                       <p className="text-xl font-black font-mono text-red-600">
                         👥 {uniqueUdhariCustomers.length}
                       </p>
                     </button>
                     <div className="text-right pr-3 pl-2">
                       <p className="text-[10px] font-black uppercase text-red-600">Total Pending Udhari</p>
                       <p className="text-xl font-black font-mono text-red-600">
                         ₹{dueOrders.reduce((acc, o) => acc + Number(o.total || 0), 0)}
                       </p>
                     </div>
                  </div>
                </div>

                <div className="flex gap-3 shrink-0 items-center">
                   <div className="relative flex-1">
                     <SafeSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                     <input 
                       type="text" 
                       placeholder="Search by Customer Name, Phone or Bill No..." 
                      value={udhariSearchQuery} 
onChange={handleTitleCaseChange(setUdhariSearchQuery)}
                       className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl py-2.5 pl-10 pr-4 text-xs outline-none font-bold" 
                     />
                   </div>

                   {/* 👉 NEW: Sorting Dropdown */}
                   <select 
                     value={udhariSortBy} 
                     onChange={(e) => setUdhariSortBy(e.target.value as any)} 
                     className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-xs font-black outline-none cursor-pointer text-neutral-700 dark:text-neutral-200"
                   >
                     <option value="oldest">⏳ सबसे पुराना पहले (Oldest)</option>
                     <option value="newest">🆕 सबसे नया पहले (Newest)</option>
                     <option value="amount_high">💰 सबसे बड़ी उधारी (High Amount)</option>
                   </select>

                   <button onClick={fetchDueOrders} disabled={isUdhariLoading} className="bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 px-4 py-2.5 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700">
                     {isUdhariLoading ? <Loader2 className="animate-spin" size={14} /> : <SafeRefreshCw size={14} />} Refresh
                   </button>
                </div>

               <div className="space-y-3 overflow-y-auto flex-1 pr-1">
                  {isUdhariLoading ? (
                    <div className="flex justify-center py-20"><Loader2 className="animate-spin text-red-500" size={32} /></div>
                  ) : dueOrders.filter(o => !udhariSearchQuery || String(o.customerName).toLowerCase().includes(udhariSearchQuery.toLowerCase()) || String(o.customerPhone).includes(udhariSearchQuery) || String(o.billNumber).includes(udhariSearchQuery)).length === 0 ? (
                    <div className="text-center py-24 text-neutral-500 font-bold text-xs">कोई भी उधार (Due) पेंडिंग नहीं है। 🎉</div>
                  ) : (
                   dueOrders
                     .filter(o => !udhariSearchQuery || String(o.customerName).toLowerCase().includes(udhariSearchQuery.toLowerCase()) || String(o.customerPhone).includes(udhariSearchQuery) || String(o.billNumber).includes(udhariSearchQuery))
                     .sort((a, b) => {
                        const timeA = a.timestamp?.toDate ? a.timestamp.toDate().getTime() : new Date(a.timestamp || 0).getTime();
                        const timeB = b.timestamp?.toDate ? b.timestamp.toDate().getTime() : new Date(b.timestamp || 0).getTime();
                        
                        if (udhariSortBy === 'oldest') return timeA - timeB;
                        if (udhariSortBy === 'amount_high') return (Number(b.total) || 0) - (Number(a.total) || 0);
                        return timeB - timeA; // newest default
                     })
                     .map(order => {
                      const orderDate = order.timestamp?.toDate ? order.timestamp.toDate() : new Date(order.timestamp || Date.now());
                      
                      // 👉 NEW: दिन गिनने का लॉजिक (पता करें कि उधार कितना पुराना है)
                      const todayMidnight = new Date();
                      todayMidnight.setHours(0, 0, 0, 0);
                      const orderMidnight = new Date(orderDate);
                      orderMidnight.setHours(0, 0, 0, 0);
                      const daysPending = Math.round((todayMidnight.getTime() - orderMidnight.getTime()) / (1000 * 3600 * 24));

                      // 👉 NEW: इस ग्राहक का कुल उधार (Total Due) और बिलों की संख्या निकालना
                      const cleanTargetPhone = String(order.customerPhone || '').replace(/\D/g, '').slice(-10);
                      const customerAllBills = dueOrders.filter(o => {
                        const p = String(o.customerPhone || '').replace(/\D/g, '').slice(-10);
                        if (cleanTargetPhone && p) return p === cleanTargetPhone;
                        return o.customerName === order.customerName; 
                      });
                      const customerTotalDue = customerAllBills.reduce((acc, o) => acc + Number(o.total || 0), 0);
                      const customerBillCount = customerAllBills.length;

                      return (
                        <div key={order.id} className={`bg-white dark:bg-neutral-900 border p-4 rounded-2xl flex flex-col md:flex-row justify-between md:items-center gap-4 shadow-sm transition-all hover:border-red-500 ${daysPending > 15 ? 'border-red-500 bg-red-50 dark:bg-red-950/20 shadow-[0_0_15px_rgba(239,68,68,0.15)]' : 'border-red-200 dark:border-red-900/50'}`}>
                           <div>
                             <div className="flex items-center gap-2 flex-wrap">
                               <span className="font-mono font-black text-red-600 dark:text-red-400 text-sm">Bill #{order.billNumber}</span>
                               <span className="text-neutral-400">•</span>
                               <span className="font-bold text-sm text-neutral-900 dark:text-white">{order.customerName || 'Unknown Guest'}</span>
                               {order.customerPhone && <span className="text-[11px] text-neutral-500 font-mono">({order.customerPhone})</span>}
                               
                               {/* 👉 NEW: Udhari Alert Tags */}
                               {daysPending > 15 ? (
                                 <span className="bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 border border-red-400 dark:border-red-600 text-[10px] font-black uppercase px-2 py-0.5 rounded-lg animate-pulse flex items-center gap-1 shadow-sm">
                                   ⚠️ {daysPending} दिन से गायब
                                 </span>
                               ) : daysPending > 0 ? (
                                 <span className="bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 border border-orange-300 dark:border-orange-800 text-[9px] font-bold px-1.5 py-0.5 rounded-lg">
                                   {daysPending} दिन पुराना
                                 </span>
                               ) : (
                                 <span className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-300 dark:border-green-800 text-[9px] font-bold px-1.5 py-0.5 rounded-lg">
                                   आज का
                                 </span>
                               )}
                             </div>
                             <span className="text-[10px] text-neutral-500 block mt-1.5 font-bold">
                               📅 Date: {orderDate.toLocaleString()}
                             </span>

                             {/* 👉 NEW: इस ग्राहक का कुल उधार दिखाने वाला स्मार्ट टैग */}
                             {customerBillCount > 1 && (
                               <div className="mt-2 bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-800/50 px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 shadow-sm">
                                 <span className="text-red-600">🧾</span>
                                 <p className="text-[10px] font-black text-red-700 dark:text-red-400">
                                   इस ग्राहक का कुल उधार: <span className="text-sm font-mono mx-1">₹{customerTotalDue}</span> ({customerBillCount} बिल पेंडिंग)
                                 </p>
                               </div>
                             )}
                           </div>
                           <div className="flex items-center gap-4">
                             <div className="text-right mr-2">
                               <span className="text-[10px] text-neutral-500 block uppercase font-bold">Pending Amount</span>
                               <span className="font-mono font-black text-lg text-red-600 dark:text-red-400">₹{order.total}</span>
                             </div>
<div className="flex gap-2 flex-wrap justify-end">
                               {/* 👉 NEW: WhatsApp Reminder Button */}
                               <button onClick={() => handleSendUdhariReminder(order)} className="px-3 py-2 bg-green-50 dark:bg-green-900/20 text-green-600 hover:bg-green-500 hover:text-white border border-green-500/30 rounded-xl text-xs font-black uppercase shadow-sm transition-colors flex items-center gap-1" title="WhatsApp पर सारे बिल भेजकर पैसे मांगें">
                                 <SafeSend size={14} /> Send Reminder
                               </button>
   
                               {/* 👉 NEW: Print Bill Button */}
                               <button 
                                 onClick={() => handlePrintReceiptDirect(order, false)} 
                                 className="px-3 py-2 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white hover:bg-neutral-300 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-black uppercase shadow-sm transition-colors flex items-center gap-1" 
                                 title="बिल प्रिंट करें"
                               >
                                 <SafePrinter size={14} /> Print Bill
                              </button>
                               <button onClick={() => {
                                 if(window.confirm(`क्या आप ${order.customerName} का ₹${order.total} का उधार CASH में जमा करना चाहते हैं?`)) {
                                   handleClearUdhari(order.id, 'cash');
                                 }
                               }} className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-black uppercase shadow">
                                 Receive Cash
                               </button>
                               <button onClick={() => {
                                 if(window.confirm(`क्या आप ${order.customerName} का ₹${order.total} का उधार UPI में जमा करना चाहते हैं?`)) {
                                   handleClearUdhari(order.id, 'upi');
                                 }
                               }} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase shadow">
                                 Receive UPI
                               </button>
                             </div>
                           </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
           {/* 👉 UPDATED: ADMIN PORTAL TAB (Supports Light/Dark Mode) */}
            {activeTab === 'admin_portal' && currentUser?.role === 'admin' && (
              <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#f4f5f7] dark:bg-[#050505] text-neutral-900 dark:text-white transition-colors duration-300">
                
                {/* Admin Top Navbar */}
                <div className="flex justify-between items-center bg-white dark:bg-[#0a0a0a] border-b border-neutral-200 dark:border-white/10 p-4 shrink-0 transition-colors duration-300">
                  <div>
                     <h2 className="text-xl font-black italic uppercase text-orange-600 dark:text-orange-500">{storeNameConfig || 'Bum Bum Cafe'} Admin</h2>
                     <p className="text-[10px] text-neutral-500 dark:text-neutral-400 font-bold tracking-widest uppercase">Web Control Center</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <button onClick={toggleStoreStatus} className={`px-4 py-2 rounded-full text-[10px] font-black uppercase flex items-center gap-2 border transition-colors ${storeOpen ? 'bg-green-100 text-green-700 border-green-300 dark:bg-green-500/10 dark:text-green-500 dark:border-green-500/20' : 'bg-red-100 text-red-700 border-red-300 dark:bg-red-500/10 dark:text-red-500 dark:border-red-500/20'}`}>
                      <Power size={14} /> Store: {storeOpen ? "Online" : "Offline"}
                    </button>
                  </div>
                </div>

                {/* Admin Sub-Tabs */}
                <div className="flex gap-2 p-4 shrink-0 overflow-x-auto border-b border-neutral-200 dark:border-white/5 no-scrollbar transition-colors duration-300">
                  {['dashboard', 'orders', 'menu', 'customers', 'loyalty', 'settings'].map(tab => (
                    <button 
                      key={tab} 
                      onClick={() => setAdminSubTab(tab as any)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase transition-all whitespace-nowrap ${adminSubTab === tab ? 'bg-orange-600 text-white shadow-lg' : 'bg-neutral-200 text-neutral-600 hover:bg-neutral-300 dark:bg-white/5 dark:text-neutral-400 dark:hover:bg-white/10 border border-transparent dark:border-transparent'}`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {/* Admin Sub-Tab Content Area */}
                <div className="flex-1 overflow-y-auto p-4 md:p-6 pb-20 scrollbar-hide bg-neutral-50 dark:bg-transparent transition-colors duration-300">
                  <div className="max-w-5xl mx-auto">
                    
                    {adminSubTab === 'dashboard' && (
                      <DashboardStats 
                        orders={reportOrders} // POS से reportOrders पास किया
                        startDate={adminStartDate}
                        setStartDate={setAdminStartDate}
                        endDate={adminEndDate}
                        setEndDate={setAdminEndDate}
                        applyQuickSalesFilter={(type: any) => { /* Add filter logic if needed */ }}
                        handleResetSalesData={() => {}}
                        handleSendDailyClosingReport={() => {}}
                        handleExportOrders={handleAdminExportOrders}
                       handleExportCustomers={handleAdminExportCustomers}
                        setSelectedCustomerHistory={() => {}}
                      />
                    )}

                    {adminSubTab === 'orders' && (
                      <OrdersTab 
                        orders={liveOrders} // POS का liveOrders
                        orderPeriodFilter={adminOrderPeriodFilter}
                        setOrderPeriodFilter={setAdminOrderPeriodFilter}
                        handlePrintReceipt={(o:any) => handlePrintReceiptDirect(o, false)}
                        handleSendWhatsAppBill={handleSendWhatsAppBill}
                        handleStatusChange={handleAdminStatusSync}
                        formatBillNumber={formatBillNumber}
                      />
                    )}

                    {adminSubTab === 'menu' && (
                      <MenuTab menu={products} categories={categories} />
                    )}

                    {adminSubTab === 'customers' && (
                      <CustomersTab loyaltyUsers={allCustomers} orders={reportOrders} onExportCSV={handleAdminExportCustomers} />
                    )}

                    {adminSubTab === 'loyalty' && (
                      <LoyaltyTab loyaltyRules={loyaltyRules} transferLogs={transferLogs} />
                    )}

                    {adminSubTab === 'settings' && (
                      <SettingsTab 
                        banners={banners} reels={reels} coupons={liveDbCoupons} reviews={reviews} 
                        socialProofs={socialProofs} pointsClaims={pointsClaims} staff={staffList} 
                        cafeHelperUsers={staffList} passcodes={passcodes} userRole="admin" storeOpen={storeOpen} 
                      />
                    )}

                  </div>
                </div>
              </div>
            )}
    {/* TAB 9: CUSTOMERS DIRECTORY */}
            {activeTab === 'customers' && (
              <div className="flex-1 p-6 h-full flex flex-col overflow-hidden space-y-4">
                <div className="flex justify-between items-center border-b border-neutral-300 dark:border-neutral-800 pb-3 shrink-0">
                  <div>
                    <h2 className="text-lg font-black uppercase text-orange-600 flex items-center gap-2">
                      <SafeUserPlus size={20} /> Customers Directory
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">सभी ग्राहकों की प्रोफाइल देखें और पॉइंट्स मैनेज करें।</p>
                  </div>
                  <div className="flex gap-2 items-center">
                     <button onClick={fetchAllCustomers} disabled={isCustomersLoading} className="bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 px-3 py-2 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700">
                       {isCustomersLoading ? <Loader2 className="animate-spin" size={14} /> : <SafeRefreshCw size={14} />} Refresh
                     </button>
                     <label className="bg-green-600 hover:bg-green-500 text-white px-3 py-2 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 shadow cursor-pointer transition-colors">
                       <SafeFileText size={14} /> Import CSV
                       <input type="file" accept=".csv" className="hidden" onChange={handleImportCustomersCSV} />
                     </label>
                     <button onClick={openAddCustomerModal} className="bg-orange-600 hover:bg-orange-500 text-white px-3 py-2 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 shadow">
                       <SafeUserPlus size={14} /> + Add
                     </button>
                  </div>
                </div>

                {/* Stats & Sorting Header */}
                <div className="flex flex-col gap-3 bg-orange-500/10 dark:bg-orange-500/5 border border-orange-500/20 p-3 rounded-2xl shrink-0">
                  <div className="flex flex-col lg:flex-row gap-3 justify-between lg:items-center">
                    <div className="flex flex-wrap gap-5 items-center px-2">
                      <div>
                        <p className="text-[10px] font-black uppercase text-orange-600 dark:text-orange-400">Total Customers</p>
                        <p className="text-xl font-black font-mono text-neutral-900 dark:text-white">{totalCustomersCount}</p>
                      </div>
                      <div className="w-px h-8 bg-orange-500/20"></div>
                      <div>
                        <p className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400">Total Loyalty Points</p>
                        <p className="text-xl font-black font-mono text-neutral-900 dark:text-white">⭐ {totalPointsInSystem}</p>
                      </div>
                      <div className="w-px h-8 bg-orange-500/20"></div>
                      <div>
                        <p className="text-[10px] font-black uppercase text-green-600 dark:text-green-400">Total Wallet Balance</p>
                        <p className="text-xl font-black font-mono text-green-600 dark:text-green-400">💳 ₹{totalWalletInSystem}</p>
                      </div>
                    </div>
                    
                    <div className="flex bg-white dark:bg-neutral-900 rounded-xl border border-neutral-300 dark:border-neutral-700 p-1 shadow-sm shrink-0">
                      <button onClick={() => setCustomerSortBy('recent')} className={`px-4 py-2 text-[10px] font-black uppercase rounded-lg transition-all ${customerSortBy === 'recent' ? 'bg-orange-600 text-white' : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>Recent</button>
                      <button onClick={() => setCustomerSortBy('spent_high')} className={`px-4 py-2 text-[10px] font-black uppercase rounded-lg transition-all ${customerSortBy === 'spent_high' ? 'bg-green-600 text-white' : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>Top Spender</button>
                      <button onClick={() => setCustomerSortBy('points_high')} className={`px-4 py-2 text-[10px] font-black uppercase rounded-lg transition-all ${customerSortBy === 'points_high' ? 'bg-amber-500 text-black' : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>High Points</button>
                      <button onClick={() => setCustomerSortBy('points_low')} className={`px-4 py-2 text-[10px] font-black uppercase rounded-lg transition-all ${customerSortBy === 'points_low' ? 'bg-orange-600 text-white' : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>Low Points</button>
                    </div>
                  </div>

                  {/* 👉 NEW: अलग से Wallet Users और App Users फ़िल्टर बटन */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-orange-500/20 px-1">
                    <span className="text-[10px] font-black uppercase text-neutral-500 mr-1">Filter Users:</span>
                    <button
                      type="button"
                      onClick={() => setCustomerTypeFilter('all')}
                      className={`px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all border shadow-sm ${
                        customerTypeFilter === 'all'
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-black border-neutral-900 dark:border-white'
                          : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:border-orange-500'
                      }`}
                    >
                      👥 All Customers ({totalCustomersCount})
                    </button>

                    <button
                      type="button"
                      onClick={() => setCustomerTypeFilter(customerTypeFilter === 'wallet' ? 'all' : 'wallet')}
                      className={`px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all border shadow-sm flex items-center gap-1.5 ${
                        customerTypeFilter === 'wallet'
                          ? 'bg-green-600 text-white border-green-600 shadow-green-600/30'
                          : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-300 dark:border-green-800 hover:bg-green-100'
                      }`}
                    >
                      <span>💳 Wallet Users</span>
                      <span className={`px-1.5 py-0.5 rounded-md font-mono text-[9px] ${customerTypeFilter === 'wallet' ? 'bg-black/25 text-white' : 'bg-green-600 text-white'}`}>
                        {walletCustomersCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCustomerTypeFilter(customerTypeFilter === 'app' ? 'all' : 'app')}
                      className={`px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all border shadow-sm flex items-center gap-1.5 ${
                        customerTypeFilter === 'app'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-blue-600/30'
                          : 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 border-blue-300 dark:border-blue-800 hover:bg-blue-100'
                      }`}
                    >
                      <span>📱 App Users</span>
                      <span className={`px-1.5 py-0.5 rounded-md font-mono text-[9px] ${customerTypeFilter === 'app' ? 'bg-black/25 text-white' : 'bg-blue-600 text-white'}`}>
                        {appCustomersCount}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Search Bar */}
                <div className="relative shrink-0">
                  <SafeSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
                  <input 
                    type="text" 
                    placeholder="Search customer by Name, Phone Number or Address..." 
                    value={customerTabSearch} 
onChange={handleTitleCaseChange(setCustomerTabSearch)}
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl py-2.5 pl-10 pr-4 text-xs outline-none font-bold shadow-sm focus:border-orange-500 transition-colors" 
                  />
                </div>

                {/* Customer Grid with Pagination */}
                <div className="flex-1 overflow-y-auto pr-1 pb-10 flex flex-col space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
                    {isCustomersLoading ? (
                      <div className="col-span-full flex justify-center py-20"><Loader2 className="animate-spin text-orange-500" size={32} /></div>
                    ) : paginatedCustomers.length === 0 ? (
                      <div className="col-span-full text-center py-24 text-neutral-500 font-bold text-xs">कोई ग्राहक नहीं मिला।</div>
                    ) : (
                      paginatedCustomers.map(cust => (
                        <div key={cust.id} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4 rounded-2xl flex flex-col justify-between shadow-sm hover:border-orange-500 transition-colors gap-3">
                          <div>
                            <div className="flex justify-between items-start mb-2">
                              <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-black text-sm text-neutral-900 dark:text-white uppercase">{cust.name || 'Valued Guest'}</p>
                                    
                                    {/* Tags */}
                                    {(() => {
                                      let tag = ''; let tagClass = '';
                                      const spent = cust.totalSpent || 0;
                                      const visits = cust.totalVisits || 0;
                                      const daysSinceActive = cust.lastActive ? Math.floor((Date.now() - (cust.lastActive.toDate ? cust.lastActive.toDate().getTime() : new Date(cust.lastActive).getTime())) / (1000 * 3600 * 24)) : 0;
                                      
                                      if (cust.isLocked) { tag = '🚫 BANNED'; tagClass = 'bg-red-200 dark:bg-red-900/50 text-red-700 dark:text-red-400 border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]'; } // 👉 NEW
                                      else if (daysSinceActive > 30) { tag = '😴 Sleeping'; tagClass = 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border-neutral-300 dark:border-neutral-700'; }
                                      else if (spent >= 5000 || visits >= 10) { tag = '👑 VIP Guest'; tagClass = 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 border-yellow-300 dark:border-yellow-700/50'; }
                                      else if (spent >= 2000) { tag = '🌟 Regular'; tagClass = 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-300 dark:border-blue-700/50'; }
                                      
                                      return tag ? <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-black uppercase shadow-sm border ${tagClass}`}>{tag}</span> : null;
                                    })()}

                                    {(cust.importSource === 'SpinGame' || cust.importSource === 'CatchGame') && (
                                      <span className="bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-400 border border-purple-300 dark:border-purple-500/30 text-[9px] px-1.5 py-0.5 rounded-md font-black uppercase shadow-sm">
                                        🎰 {cust.importSource === 'CatchGame' ? 'Catch Game' : 'Spin Game'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs font-mono text-neutral-500 mt-0.5">📞 {cust.phone || cust.id}</p>
                              </div>
                             <div className="flex flex-col items-end gap-1">
                                <span className="bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 px-2 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 shadow-sm">
                                  ⭐ {cust.points || 0} Pts
                                </span>
                                {Number(cust.walletBalance) > 0 && (
                                  <span className="bg-green-100 dark:bg-green-500/10 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-500/30 px-2 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 shadow-sm">
                                    💳 ₹{cust.walletBalance} Wallet
                                  </span>
                                )}
                                {cust.gamePoints > 0 && (
                                  <span className="bg-purple-100 dark:bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/30 px-2 py-1 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 shadow-sm">
                                    🎰 {cust.gamePoints} Game
                                  </span>
                                )}
                                {isAppCustomer(cust) && (
                                  <span className="bg-blue-100 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 px-2 py-0.5 rounded-lg text-[9px] font-black uppercase flex items-center gap-1 shadow-sm">
                                    📱 App User
                                  </span>
                                )}
                              </div>
                            </div>
                            
                            {cust.note && (
                              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800/50 px-2 py-1.5 rounded-lg mb-2">
                                <p className="text-[10px] font-bold text-yellow-800 dark:text-yellow-400">📝 Note: {cust.note}</p>
                              </div>
                            )}

                            {cust.address ? (
                              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2 mb-2">📍 {cust.address}</p>
                            ) : (
                              <p className="text-[11px] text-neutral-400 italic mb-2">No address provided</p>
                            )}
                            <div className="flex justify-between pt-2 border-t border-dashed border-neutral-200 dark:border-neutral-800">
                              <div>
                                <p className="text-[9px] font-black uppercase text-neutral-500">Spent / Visits</p>
                                <p className="text-sm font-mono font-black text-green-600 dark:text-green-500">₹{cust.totalSpent || 0} <span className="text-xs text-neutral-400">({cust.totalVisits || 0})</span></p>
                              </div>
                              <div className="text-right">
                                <p className="text-[9px] font-black uppercase text-neutral-500">Last Bill (पिछला बिल)</p>
                                <p className="text-sm font-mono font-black text-blue-600 dark:text-blue-400">
                                  {cust.lastBillNumber ? `#${cust.lastBillNumber} - ₹${cust.lastBillAmount}` : 'N/A'}
                                </p>
                              </div>
                            </div>
                          </div>
                          
                          {/* Buttons Row */}
                          <div className="flex gap-1.5 items-center relative overflow-visible">
                            <div className="relative flex-1">
                              <button onClick={() => setActiveWaDropdown(activeWaDropdown === cust.id ? null : cust.id)} className="w-full py-2 bg-green-500/10 hover:bg-green-500/20 text-green-600 dark:text-green-400 border border-green-500/30 rounded-xl text-xs font-black uppercase flex items-center justify-center gap-1 transition-colors">
                                <SafeShare2 size={13} /> Message
                              </button>
                              {activeWaDropdown === cust.id && (
                                <div className="absolute bottom-full left-0 mb-1 flex flex-col bg-white dark:bg-neutral-800 border border-green-500/30 rounded-xl shadow-2xl w-48 overflow-hidden z-[100]">
                                  <div className="bg-green-50 dark:bg-green-900/30 px-3 py-1.5 flex justify-between items-center border-b border-green-200 dark:border-green-800">
                                    <span className="text-[9px] font-black uppercase text-green-700 dark:text-green-400">Select Message</span>
                                    <button onClick={() => setActiveWaDropdown(null)} className="text-red-500 hover:text-red-700"><X size={12} /></button>
                                  </div>
                                  <button onClick={() => { setActiveWaDropdown(null); window.open(`https://wa.me/91${cust.phone || cust.id}?text=Hi ${cust.name}, we miss you at ${storeNameConfig || 'Bum Bum Cafe'}! ☕ Visit us soon and enjoy a 20% OFF using code COMEBACK20.`, '_blank'); }} className="px-3 py-2.5 text-[10px] font-bold text-left hover:bg-neutral-100 dark:hover:bg-neutral-700 border-b border-neutral-100 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200">🥺 We Miss You Offer</button>
                                  <button onClick={() => { setActiveWaDropdown(null); window.open(`https://wa.me/91${cust.phone || cust.id}?text=Happy Birthday to your family member from ${storeNameConfig || 'Bum Bum Cafe'}! 🎂 Celebrate with us and get a surprise gift!`, '_blank'); }} className="px-3 py-2.5 text-[10px] font-bold text-left hover:bg-neutral-100 dark:hover:bg-neutral-700 border-b border-neutral-100 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200">🎂 Birthday Booking</button>
                                  <button onClick={() => { setActiveWaDropdown(null); window.open(`https://wa.me/91${cust.phone || cust.id}?text=Hi ${cust.name}, your Loyalty Points Balance is ⭐ ${cust.points || 0}. Redeem them on your next visit!`, '_blank'); }} className="px-3 py-2.5 text-[10px] font-bold text-left hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200">⭐ Points Update</button>
                                </div>
                              )}
                            </div>
                            {currentUser?.role === 'admin' && (
                              <button type="button" onClick={() => handleDeleteCustomer(cust)} className="p-2 bg-red-50 dark:bg-red-950/30 hover:bg-red-600 hover:text-white text-red-600 border border-red-200 dark:border-red-800/40 rounded-xl transition-all shrink-0 shadow-sm" title="ग्राहक को डिलीट करें">
                                <SafeTrash2 size={14} />
                              </button>
                            )}
                            <button onClick={() => openEditCustomerModal(cust)} className="flex-1 py-2 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-white border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-black uppercase flex items-center justify-center gap-1 transition-colors">
                              <SafeEdit3 size={13} /> Edit
                            </button>
                            <button onClick={() => handleViewCustomerHistory(cust)} className="flex-1 py-2 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800/30 rounded-xl text-xs font-black uppercase flex items-center justify-center gap-1.5 transition-colors">
                              <History size={14} /> History
                            </button>
                            <button onClick={() => {
                              triggerBeep('tap');
                              setCustomerPhone(cust.phone || cust.id);
                              setCustomerName(cust.name || 'Valued Guest');
                              setCustomerPoints(cust.points || 0);
                              setAddress(cust.address || '');
                              setActiveTab('billing');
                              toast.success(`${cust.name} का आर्डर शुरू किया गया! 🛒`);
                              setTimeout(() => searchInputRef.current?.focus(), 80);
                            }} className="flex-1 py-2 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/40 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800/30 rounded-xl text-xs font-black uppercase flex items-center justify-center gap-1.5 transition-colors">
                              <SafeShoppingBag size={14} /> Order
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  
                  {/* Next / Previous Buttons */}
                  {!isCustomersLoading && totalCustomerPages > 1 && (
                    <div className="flex justify-center items-center gap-4 py-4 mt-auto">
                      <button onClick={() => setCustomerCurrentPage(prev => Math.max(1, prev - 1))} disabled={customerCurrentPage === 1} className="px-4 py-2 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white rounded-xl text-xs font-black uppercase shadow disabled:opacity-50 disabled:cursor-not-allowed">
                        <SafeChevronLeft size={16} className="inline mr-1" /> Previous
                      </button>
                      <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400">
                        Page <span className="text-orange-600 dark:text-orange-400 font-black">{customerCurrentPage}</span> of {totalCustomerPages}
                      </span>
                      <button onClick={() => setCustomerCurrentPage(prev => Math.min(totalCustomerPages, prev + 1))} disabled={customerCurrentPage === totalCustomerPages} className="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-black uppercase shadow disabled:opacity-50 disabled:cursor-not-allowed">
                        Next <SafeChevronRight size={16} className="inline ml-1" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
{/* NEW TAB: MASTER SMART DASHBOARD */}
            {activeTab === 'dashboard' && (
              <div className="flex-1 p-6 lg:p-10 h-full overflow-y-auto bg-[#f3f4f6] dark:bg-[#0a0a0a]">
                
                {/* 👉 DASHBOARD NAVIGATION BUTTONS (TABS) */}
                <div className="max-w-7xl mx-auto mb-6 flex flex-col md:flex-row justify-between items-center gap-4 bg-white dark:bg-neutral-900 p-3 rounded-2xl shadow-sm border border-neutral-200 dark:border-neutral-800">
                   <div>
                     <h2 className="text-xl font-black uppercase text-neutral-900 dark:text-white flex items-center gap-2">
                       <span className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 p-2 rounded-xl"><LayoutDashboard size={20} /></span>
                       Master Dashboard
                     </h2>
                   </div>
                   <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl shadow-inner border border-neutral-200 dark:border-neutral-700 w-full md:w-auto overflow-x-auto">
                      <button onClick={() => setDashboardSubTab('overview')} className={`flex-1 md:flex-none px-4 py-2 text-xs font-black uppercase rounded-lg transition-all whitespace-nowrap ${dashboardSubTab === 'overview' ? 'bg-orange-600 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>
                         📊 Overview
                      </button>
                      <button onClick={() => setDashboardSubTab('sales_report')} className={`flex-1 md:flex-none px-4 py-2 text-xs font-black uppercase rounded-lg transition-all whitespace-nowrap ${dashboardSubTab === 'sales_report' ? 'bg-blue-600 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>
                         📈 Sales & Reports
                      </button>
                      <button onClick={() => setDashboardSubTab('crm_analytics')} className={`flex-1 md:flex-none px-4 py-2 text-xs font-black uppercase rounded-lg transition-all whitespace-nowrap ${dashboardSubTab === 'crm_analytics' ? 'bg-purple-600 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>
                         👥 CRM Analytics
                      </button>
                   </div>
                </div>

                {/* ========================================= */}
                {/* 1. OVERVIEW VIEW (PRO BUSINESS ANALYTICS) */}
                {/* ========================================= */}
                {dashboardSubTab === 'overview' && (
                  (() => {
                    const parseTsMs = (ts: any) => {
                      if (!ts) return 0;
                      if (ts.toDate) return ts.toDate().getTime();
                      if (typeof ts === 'object' && ts.seconds) return ts.seconds * 1000;
                      const t = new Date(ts).getTime();
                      return isNaN(t) ? 0 : t;
                    };

                    const now = new Date();
                    const currYear = now.getFullYear();
                    const currMonth = now.getMonth();
                    const currDay = now.getDate();
                    const daysInCurrMonth = new Date(currYear, currMonth + 1, 0).getDate();
                    const remainingDaysInMonth = Math.max(0, daysInCurrMonth - currDay);

                    // Date Windows
                    const todayStartMs = new Date(currYear, currMonth, currDay, 0, 0, 0, 0).getTime();
                    const todayEndMs = new Date(currYear, currMonth, currDay, 23, 59, 59, 999).getTime();

                    const thisMonthStartMs = new Date(currYear, currMonth, 1, 0, 0, 0, 0).getTime();
                    const lastMonthMaxDay = new Date(currYear, currMonth, 0).getDate();
                    const paceDay = Math.min(currDay, lastMonthMaxDay);
                    const lastMonthStartMs = new Date(currYear, currMonth - 1, 1, 0, 0, 0, 0).getTime();
                    const lastMonthPaceEndMs = new Date(currYear, currMonth - 1, paceDay, 23, 59, 59, 999).getTime();
                    const lastMonthFullEndMs = new Date(currYear, currMonth, 0, 23, 59, 59, 999).getTime();

                    const dayOfWeek = (now.getDay() + 6) % 7; // Mon = 0
                    const thisWeekStartMs = new Date(currYear, currMonth, currDay - dayOfWeek, 0, 0, 0, 0).getTime();
                    const lastWeekStartMs = thisWeekStartMs - 7 * 86400000;
                    const lastWeekPaceEndMs = todayEndMs - 7 * 86400000;

                    const lastYearStartMs = new Date(currYear - 1, currMonth, 1, 0, 0, 0, 0).getTime();
                    const lastYearPaceEndMs = new Date(currYear - 1, currMonth, Math.min(currDay, new Date(currYear - 1, currMonth + 1, 0).getDate()), 23, 59, 59, 999).getTime();

                    // Selected Filter YYYY-MM-DD range (for Purchase / Audit comparison)
                    let filterStartDate = new Date(currYear, currMonth, currDay);
                    let filterEndDate = new Date(currYear, currMonth, currDay);
                    if (reportFilter === 'yesterday') {
                      filterStartDate.setDate(filterStartDate.getDate() - 1);
                      filterEndDate.setDate(filterEndDate.getDate() - 1);
                    } else if (reportFilter === 'last7days') {
                      filterStartDate.setDate(filterStartDate.getDate() - 6);
                    } else if (reportFilter === 'last30days') {
                      filterStartDate.setDate(filterStartDate.getDate() - 29);
                    } else if (reportFilter === 'this_month') {
                      filterStartDate = new Date(currYear, currMonth, 1);
                    } else if (reportFilter === 'last_month') {
                      filterStartDate = new Date(currYear, currMonth - 1, 1);
                      filterEndDate = new Date(currYear, currMonth, 0);
                    } else if (reportFilter === 'custom' && customStartDate && customEndDate) {
                      const sp = customStartDate.split('-'); filterStartDate = new Date(Number(sp[0]), Number(sp[1]) - 1, Number(sp[2]));
                      const ep = customEndDate.split('-'); filterEndDate = new Date(Number(ep[0]), Number(ep[1]) - 1, Number(ep[2]));
                    }
                    const filterStartStr = formatLocalDateYMD(filterStartDate);
                    const filterEndStr = formatLocalDateYMD(filterEndDate);
                    const filterStartMs = new Date(filterStartDate.getFullYear(), filterStartDate.getMonth(), filterStartDate.getDate(), 0, 0, 0, 0).getTime();
                    const filterEndMs = new Date(filterEndDate.getFullYear(), filterEndDate.getMonth(), filterEndDate.getDate(), 23, 59, 59, 999).getTime();

                    // 1. Month, Week, YoY & Today Pace Calculations from allOrdersMaster
                    let todaySales = 0; let todayOrders = 0;
                    let mtdSales = 0; let mtdOrders = 0;
                    let lastMonthPaceSales = 0; let lastMonthPaceOrders = 0;
                    let lastMonthFullSales = 0; let lastMonthFullOrders = 0;
                    let thisWeekSales = 0; let lastWeekPaceSales = 0;
                    let lastYearPaceSales = 0;
                    const mtdCatSales: { [cat: string]: number } = {};
                    const lastMonthCatSales: { [cat: string]: number } = {};
                    const phoneOrderCounts: { [phone: string]: number } = {};

                    allOrdersMaster.forEach((o: any) => {
                      if (o.customerPhone && o.status !== 'rejected' && o.status !== 'cancelled') {
                        const cp = String(o.customerPhone).replace(/\D/g, '').slice(-10);
                        if (cp.length === 10) phoneOrderCounts[cp] = (phoneOrderCounts[cp] || 0) + 1;
                      }
                      if (o.status !== 'completed') return;
                      const ms = parseTsMs(o.timestamp);
                      const amt = Number(o.total) || 0;

                      if (ms >= todayStartMs && ms <= todayEndMs) { todaySales += amt; todayOrders++; }
                      if (ms >= thisMonthStartMs && ms <= todayEndMs) {
                        mtdSales += amt; mtdOrders++;
                        o.items?.forEach((it: any) => {
                          const prod = products.find(p => p.id === it.id);
                          const cat = prod?.category || 'General';
                          mtdCatSales[cat] = (mtdCatSales[cat] || 0) + (Number(it.price) * (Number(it.quantity) || 1));
                        });
                      }
                      if (ms >= lastMonthStartMs && ms <= lastMonthPaceEndMs) {
                        lastMonthPaceSales += amt; lastMonthPaceOrders++;
                        o.items?.forEach((it: any) => {
                          const prod = products.find(p => p.id === it.id);
                          const cat = prod?.category || 'General';
                          lastMonthCatSales[cat] = (lastMonthCatSales[cat] || 0) + (Number(it.price) * (Number(it.quantity) || 1));
                        });
                      }
                      if (ms >= lastMonthStartMs && ms <= lastMonthFullEndMs) { lastMonthFullSales += amt; lastMonthFullOrders++; }
                      if (ms >= thisWeekStartMs && ms <= todayEndMs) { thisWeekSales += amt; }
                      if (ms >= lastWeekStartMs && ms <= lastWeekPaceEndMs) { lastWeekPaceSales += amt; }
                      if (ms >= lastYearStartMs && ms <= lastYearPaceEndMs) { lastYearPaceSales += amt; }
                    });

                    let mtdExpenses = 0; let lastMonthPaceExpenses = 0; let lastMonthFullExpenses = 0;
                    allExpensesMaster.forEach((e: any) => {
                      const ms = parseTsMs(e.timestamp);
                      const amt = Number(e.amount) || 0;
                      if (ms >= thisMonthStartMs && ms <= todayEndMs) mtdExpenses += amt;
                      if (ms >= lastMonthStartMs && ms <= lastMonthPaceEndMs) lastMonthPaceExpenses += amt;
                      if (ms >= lastMonthStartMs && ms <= lastMonthFullEndMs) lastMonthFullExpenses += amt;
                    });

                    const mtdProfit = mtdSales - mtdExpenses;
                    const lastMonthPaceProfit = lastMonthPaceSales - lastMonthPaceExpenses;
                    const mtdAov = mtdOrders > 0 ? Math.round(mtdSales / mtdOrders) : 0;
                    const lastMonthPaceAov = lastMonthPaceOrders > 0 ? Math.round(lastMonthPaceSales / lastMonthPaceOrders) : 0;

                    const calcGrowth = (curr: number, prev: number) => {
                      if (prev <= 0) return curr > 0 ? 100 : 0;
                      return Math.round(((curr - prev) / prev) * 100);
                    };
                    const salesGrowthPct = calcGrowth(mtdSales, lastMonthPaceSales);
                    const ordersGrowthPct = calcGrowth(mtdOrders, lastMonthPaceOrders);
                    const profitGrowthPct = calcGrowth(mtdProfit, lastMonthPaceProfit);
                    const aovGrowthPct = calcGrowth(mtdAov, lastMonthPaceAov);
                    const weekGrowthPct = calcGrowth(thisWeekSales, lastWeekPaceSales);
                    const yoyGrowthPct = calcGrowth(mtdSales, lastYearPaceSales);

                    // Category Growth Comparison
                    const allCompareCats = Array.from(new Set([...Object.keys(mtdCatSales), ...Object.keys(lastMonthCatSales)]));
                    const categoryComparison = allCompareCats.map(cat => {
                      const cVal = mtdCatSales[cat] || 0;
                      const pVal = lastMonthCatSales[cat] || 0;
                      return { cat, curr: cVal, prev: pVal, growth: calcGrowth(cVal, pVal) };
                    }).sort((a, b) => b.curr - a.curr).slice(0, 6);

                    // Target & Forecast Metrics
                    const mtdActualPct = monthlySalesTarget > 0 ? Number(((mtdSales / monthlySalesTarget) * 100).toFixed(1)) : 0;
                    const mtdBarPct = Math.min(100, mtdActualPct);
                    const dailyBarPct = dailySalesTarget > 0 ? Math.min(100, Math.round((todaySales / dailySalesTarget) * 100)) : 0;
                    const requiredPerDay = remainingDaysInMonth > 0 ? Math.max(0, Math.ceil((monthlySalesTarget - mtdSales) / remainingDaysInMonth)) : Math.max(0, monthlySalesTarget - mtdSales);
                    const monthEndForecast = currDay > 0 ? Math.round((mtdSales / currDay) * daysInCurrMonth) : 0;
                    const expectedPaceSales = (monthlySalesTarget / daysInCurrMonth) * currDay;
                    const targetStatus = mtdSales >= expectedPaceSales
                      ? { label: '🟢 On Track', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' }
                      : mtdSales >= expectedPaceSales * 0.8
                      ? { label: '🟡 Needs Push', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30' }
                      : { label: '🔴 Behind Target', cls: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30' };

                    // 2. Selected Period Analytics (from reportOrders & dailyExpenses)
                    let dashSale = 0; let dashOrdersCount = 0;
                    let dashUpi = 0; let dashCash = 0;
                    let dashDiscount = 0; let dashPointsRedeemed = 0;
                    let dashMen = 0; let dashWomen = 0; let dashKids = 0; let dashTotalGuests = 0;
                    let gamersCount = 0; let periodUdhariGenerated = 0;
                    let rejectedCount = 0; let unsettledCount = 0; let unsettledAmt = 0;
                    let repeatCustOrders = 0; let newCustOrders = 0;

                    const channelMap = { table: 0, tableOrd: 0, pickup: 0, pickupOrd: 0, delivery: 0, deliveryOrd: 0, web: 0, webOrd: 0, pos: 0, posOrd: 0 };
                    const itemSalesMap: { [key: string]: { qty: number; rev: number } } = {};
                    const prodIdQtyMap: { [id: string]: number } = {};
                    const comboPairMap: { [pair: string]: number } = {};
                    const hourSalesMap: { [hr: number]: { amt: number; cnt: number } } = {};
                    const weekdayMap: { [wd: number]: { amt: number; days: Set<string> } } = {};
                    const staffSalesMap: { [staff: string]: { amt: number; orders: number } } = {};

                    reportOrders.forEach((o: any) => {
                      const amt = Number(o.total) || 0;
                      if (o.status === 'rejected' || o.status === 'cancelled') { rejectedCount++; return; }
                      if (o.paymentMethod === 'due') periodUdhariGenerated += amt;
                      if (o.status === 'unsettled' || (o.status === 'pending' && !o.paymentSettled)) {
                        unsettledCount++; unsettledAmt += amt;
                      }
                      if (o.status !== 'completed') return;

                      dashSale += amt;
                      dashOrdersCount++;
                      dashDiscount += (Number(o.discountAmount) || 0);
                      dashPointsRedeemed += (Number(o.pointsRedeemed) || 0);

                      if (o.paymentMethod === 'upi') dashUpi += amt;
                      else if (o.paymentMethod === 'cash') dashCash += amt;
                      else if (o.paymentMethod === 'split') {
                        dashCash += Number(o.splitCashAmount) || 0;
                        dashUpi += Number(o.splitUpiAmount) || 0;
                      }

                      // Channels & Source
                      const fType = o.fulfillmentType || 'pickup';
                      if (fType === 'table') { channelMap.table += amt; channelMap.tableOrd++; }
                      else if (fType === 'delivery') { channelMap.delivery += amt; channelMap.deliveryOrd++; }
                      else { channelMap.pickup += amt; channelMap.pickupOrd++; }

                      if (o.source === 'PC_POS') { channelMap.pos += amt; channelMap.posOrd++; }
                      else { channelMap.web += amt; channelMap.webOrd++; }

                      // New vs Repeat
                      const cp = o.customerPhone ? String(o.customerPhone).replace(/\D/g, '').slice(-10) : '';
                      if (cp.length === 10) {
                        if ((phoneOrderCounts[cp] || 1) > 1) repeatCustOrders++;
                        else newCustOrders++;
                      }

                      if (o.guests) {
                        dashMen += (o.guests.men || 0); dashWomen += (o.guests.women || 0);
                        dashKids += (o.guests.kids || 0); dashTotalGuests += (o.guests.total || 0);
                      }
                      if (o.promoCodeUsed || o.pointsEarned > 0) gamersCount++;

                      // Peak Hours & Weekdays
                      const oMs = parseTsMs(o.timestamp);
                      if (oMs > 0) {
                        const od = new Date(oMs);
                        const hr = od.getHours();
                        if (!hourSalesMap[hr]) hourSalesMap[hr] = { amt: 0, cnt: 0 };
                        hourSalesMap[hr].amt += amt; hourSalesMap[hr].cnt += 1;

                        const wd = od.getDay();
                        if (!weekdayMap[wd]) weekdayMap[wd] = { amt: 0, days: new Set() };
                        weekdayMap[wd].amt += amt;
                        weekdayMap[wd].days.add(formatLocalDateYMD(od));
                      }

                      // Staff Leaderboard
                      const staffName = o.createdByName || o.settledByName || 'Counter Staff';
                      if (!staffSalesMap[staffName]) staffSalesMap[staffName] = { amt: 0, orders: 0 };
                      staffSalesMap[staffName].amt += amt;
                      staffSalesMap[staffName].orders += 1;

                      // Items & Combos
                      const uniqueCleanNamesInOrder: string[] = [];
                      o.items?.forEach((it: any) => {
                        if (it.id) prodIdQtyMap[it.id] = (prodIdQtyMap[it.id] || 0) + (Number(it.quantity) || 1);
                        let cleanName = (it.name || '').split('|')[0].replace(/[^\x00-\x7F]/g, "").replace(/\(\s*\)/g, "").trim();
                        if (!cleanName) cleanName = it.name || "Menu Item";
                        if (!itemSalesMap[cleanName]) itemSalesMap[cleanName] = { qty: 0, rev: 0 };
                        itemSalesMap[cleanName].qty += (Number(it.quantity) || 1);
                        itemSalesMap[cleanName].rev += (Number(it.price) * (Number(it.quantity) || 1));

                        const baseComboName = cleanName.split('(')[0].trim();
                        if (baseComboName && !uniqueCleanNamesInOrder.includes(baseComboName)) {
                          uniqueCleanNamesInOrder.push(baseComboName);
                        }
                      });
                      if (uniqueCleanNamesInOrder.length >= 2) {
                        const sortedU = [...uniqueCleanNamesInOrder].sort();
                        for (let i = 0; i < sortedU.length; i++) {
                          for (let j = i + 1; j < sortedU.length; j++) {
                            const key = `${sortedU[i]} + ${sortedU[j]}`;
                            comboPairMap[key] = (comboPairMap[key] || 0) + 1;
                          }
                        }
                      }
                    });

                    // Expenses & Category Breakdown
                    let dashExpense = 0;
                    const expCatMap: { [cat: string]: number } = {};
                    dailyExpenses.forEach((e: any) => {
                      const ea = Number(e.amount) || 0;
                      dashExpense += ea;
                      const cat = e.category || 'General';
                      expCatMap[cat] = (expCatMap[cat] || 0) + ea;
                    });
                    const expenseBreakdown = Object.entries(expCatMap).sort((a, b) => b[1] - a[1]);

                    // Food Cost % (Raw Material Purchases in selected range vs Sales)
                    const periodPurchaseCost = purchaseHistoryList.reduce((sum: number, p: any) => {
                      const dStr = getPurchaseItemDateStr(p);
                      if (dStr && dStr >= filterStartStr && dStr <= filterEndStr) {
                        return sum + (Number(p.amount) || 0);
                      }
                      return sum;
                    }, 0);
                    const foodCostPct = dashSale > 0 ? ((periodPurchaseCost / dashSale) * 100).toFixed(1) : '0.0';

                    const dashNetProfit = dashSale - dashExpense;
                    const dashAov = dashOrdersCount > 0 ? Math.round(dashSale / dashOrdersCount) : 0;
                    const topItems = Object.entries(itemSalesMap).sort((a, b) => b[1].qty - a[1].qty).slice(0, 5);

                    // Bottom / Least Selling Items from active products
                    const bottomItems = products
                      .filter(p => p.isAvailable !== false)
                      .map(p => ({ name: p.name, category: p.category, qty: prodIdQtyMap[p.id] || 0, price: p.price }))
                      .sort((a, b) => a.qty - b.qty)
                      .slice(0, 5);

                    // Dish-Wise Profit Margin (from Recipe + Raw Material Rate)
                    const dishMargins = products
                      .filter(p => Array.isArray(p.recipe) && p.recipe.length > 0 && Number(p.price) > 0)
                      .map(p => {
                        let cost = 0;
                        p.recipe.forEach((rec: any) => {
                          if (!rec.variant || rec.variant === 'All') {
                            const rm = rawMaterials.find(r => r.id === rec.rawId);
                            if (rm && Number(rm.lastRate) > 0) cost += Number(rec.qty) * Number(rm.lastRate);
                          }
                        });
                        const price = Number(p.price);
                        const profit = price - cost;
                        const marginPct = price > 0 ? Math.round((profit / price) * 100) : 0;
                        return { name: p.name, price, cost: Math.round(cost), profit: Math.round(profit), marginPct };
                      })
                      .filter(d => d.cost > 0)
                      .sort((a, b) => b.marginPct - a.marginPct)
                      .slice(0, 6);

                    const topCombos = Object.entries(comboPairMap).sort((a, b) => b[1] - a[1]).slice(0, 5);

                    // Peak Hours & Weekday Stats
                    const sortedHoursList = Object.entries(hourSalesMap)
                      .map(([h, v]) => {
                        const hr = Number(h);
                        const label = `${hr % 12 || 12} ${hr >= 12 ? 'PM' : 'AM'}`;
                        return { hr, label, amt: v.amt, cnt: v.cnt };
                      })
                      .sort((a, b) => b.amt - a.amt);
                    const topPeakHour = sortedHoursList[0];

                    const WD_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                    const weekdayAvgList = Object.entries(weekdayMap)
                      .map(([wd, v]) => ({
                        day: WD_NAMES[Number(wd)],
                        avg: v.days.size > 0 ? Math.round(v.amt / v.days.size) : v.amt,
                        total: v.amt
                      }))
                      .sort((a, b) => b.avg - a.avg);
                    const bestWeekday = weekdayAvgList[0];
                    const weakestWeekday = weekdayAvgList.length > 1 ? weekdayAvgList[weekdayAvgList.length - 1] : null;

                    // Staff Leaderboard
                    const staffLeaderboard = Object.entries(staffSalesMap)
                      .map(([name, s]) => ({ name, amt: s.amt, orders: s.orders, aov: s.orders > 0 ? Math.round(s.amt / s.orders) : 0 }))
                      .sort((a, b) => b.amt - a.amt);

                    // Audit Logs in Selected Range
                    let periodEdits = 0; let periodReprints = 0;
                    dashboardAuditLogs.forEach(l => {
                      const ms = parseTsMs(l.timestamp);
                      if (ms >= filterStartMs && ms <= filterEndMs) {
                        if (l.action === 'edit') periodEdits++;
                        if (l.action === 'reprint') periodReprints++;
                      }
                    });

                    // Udhari & Vendor Due + Action Alerts
                    const lifetimePendingUdhari = dueOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0);
                    const totalVendorDue = vendorsList.reduce((acc, v) => acc + (Number(v.totalDue) || 0), 0);
                    const netMarketBalance = lifetimePendingUdhari - totalVendorDue;

                    const oldUdhari15Days = dueOrders.filter(o => {
                      const dMs = parseTsMs(o.timestamp);
                      return dMs > 0 && Math.floor((Date.now() - dMs) / 86400000) >= 15;
                    });
                    const lowStockRaws = rawMaterials.filter(r => Number(r.stock) <= Number(r.lowAlert));

                    return (
                      <div className="max-w-7xl mx-auto space-y-6 pb-10">
                        {/* Date Filters */}
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-2">
                          <div className="text-[11px] font-black uppercase text-neutral-500">
                            Showing: <span className="text-orange-600">{filterStartStr === filterEndStr ? filterStartStr : `${filterStartStr} → ${filterEndStr}`}</span>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <div className="flex flex-wrap bg-neutral-100 dark:bg-neutral-800/80 p-1 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-inner gap-0.5">
                              <button onClick={() => setReportFilter('today')} className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'today' ? 'bg-orange-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>Today</button>
                              <button onClick={() => setReportFilter('yesterday')} className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'yesterday' ? 'bg-orange-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>Yesterday</button>
                              <button onClick={() => setReportFilter('last7days')} className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'last7days' ? 'bg-orange-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>7 Days</button>
                              <button onClick={() => setReportFilter('this_month')} className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'this_month' ? 'bg-orange-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>This Month</button>
                              <button onClick={() => setReportFilter('last_month')} className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'last_month' ? 'bg-orange-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>Last Month</button>
                              <button onClick={() => setReportFilter('custom')} className={`px-3 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all flex items-center gap-1 ${reportFilter === 'custom' ? 'bg-orange-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>📅 Custom</button>
                              <div className="w-px h-6 bg-neutral-300 dark:bg-neutral-700 mx-1 my-auto"></div>
                              <button onClick={() => fetchReportData(true)} className="px-3 py-1.5 text-[10px] font-black uppercase rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1" title="Force Refresh Data">
                                <SafeRefreshCw size={12}/> Refresh
                              </button>
                            </div>
                            {reportFilter === 'custom' && (
                              <div className="flex items-center gap-2 bg-neutral-50 dark:bg-neutral-800 p-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                <input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg px-2 py-1 text-xs font-bold outline-none cursor-pointer text-neutral-700 dark:text-neutral-300" />
                                <span className="text-[10px] font-black uppercase text-neutral-400">To</span>
                                <input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg px-2 py-1 text-xs font-bold outline-none cursor-pointer text-neutral-700 dark:text-neutral-300" />
                              </div>
                            )}
                          </div>
                        </div>

                        {isReportLoading ? (
                          <div className="flex flex-col items-center justify-center py-20">
                            <Loader2 className="animate-spin text-orange-500 mb-4" size={40} />
                            <p className="text-neutral-500 font-bold uppercase text-xs tracking-widest animate-pulse">Calculating Smart Data...</p>
                          </div>
                        ) : (
                          <>
                            {/* ================================================================= */}
                            {/* TOP STRIP: 1. SALES TARGET & FORECAST + 2. MONTH-ON-MONTH COMPARE */}
                            {/* ================================================================= */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                              {/* 🎯 Monthly & Daily Sales Target Card */}
                              <div className="bg-white dark:bg-neutral-900 border-2 border-orange-500/30 p-5 rounded-3xl shadow-sm space-y-4">
                                <div className="flex justify-between items-start">
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <h3 className="text-xs font-black uppercase text-orange-600">🎯 Monthly Sales Target (इस महीने का लक्ष्य)</h3>
                                      <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${targetStatus.cls}`}>{targetStatus.label}</span>
                                    </div>
                                    <p className="text-[10px] text-neutral-500 font-bold mt-1">
                                      1 से {currDay} तारीख तक: <span className="font-mono font-black text-neutral-900 dark:text-white">₹{mtdSales.toLocaleString('en-IN')}</span> / ₹{monthlySalesTarget.toLocaleString('en-IN')} ({mtdActualPct}%)
                                    </p>
                                  </div>
                                  <button
                                    onClick={() => {
                                      setTargetMonthInput(String(monthlySalesTarget));
                                      setTargetDailyInput(String(dailySalesTarget));
                                      setIsTargetModalOpen(true);
                                    }}
                                    className="px-3 py-1.5 bg-orange-500/10 hover:bg-orange-600 hover:text-white text-orange-600 rounded-xl text-[10px] font-black uppercase border border-orange-500/30 transition-colors shrink-0"
                                  >
                                    ✏️ Edit Target
                                  </button>
                                </div>

                                {/* Progress Bar */}
                                <div className="space-y-1.5">
                                  <div className="w-full h-3.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden border border-neutral-200 dark:border-neutral-700">
                                    <div
                                      className="h-full bg-gradient-to-r from-orange-500 via-amber-500 to-green-500 rounded-full transition-all duration-700"
                                      style={{ width: `${mtdBarPct}%` }}
                                    />
                                  </div>
                                  <div className="flex justify-between text-[10px] font-bold text-neutral-500">
                                    <span>Today: ₹{todaySales.toLocaleString('en-IN')} / ₹{dailySalesTarget.toLocaleString('en-IN')} ({dailyBarPct}%)</span>
                                    <span>{remainingDaysInMonth} दिन बाकी</span>
                                  </div>
                                </div>

                                {/* Forecast & Daily Required Rate */}
                                <div className="grid grid-cols-2 gap-3 pt-1">
                                  <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/40 p-3 rounded-2xl">
                                    <p className="text-[9px] font-black uppercase text-amber-700 dark:text-amber-400">⚡ रोज़ ज़रूरी सेल (Daily Run Rate)</p>
                                    <p className="text-lg font-black font-mono text-amber-700 dark:text-amber-300 mt-0.5">
                                      ₹{requiredPerDay.toLocaleString('en-IN')}<span className="text-[10px] font-bold">/दिन</span>
                                    </p>
                                  </div>
                                  <div className="bg-purple-50 dark:bg-purple-900/10 border border-purple-200 dark:border-purple-800/40 p-3 rounded-2xl">
                                    <p className="text-[9px] font-black uppercase text-purple-700 dark:text-purple-400">🔮 महीने के अंत का अनुमान (Forecast)</p>
                                    <p className="text-lg font-black font-mono text-purple-700 dark:text-purple-300 mt-0.5">
                                      ₹{monthEndForecast.toLocaleString('en-IN')}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* 📊 Last Month vs This Month Same-Date Pace Comparison */}
                              <div className="bg-white dark:bg-neutral-900 border-2 border-blue-500/30 p-5 rounded-3xl shadow-sm space-y-3">
                                <div className="flex justify-between items-center border-b border-neutral-100 dark:border-neutral-800 pb-2">
                                  <div>
                                    <h3 className="text-xs font-black uppercase text-blue-600">📈 Last Month vs This Month (1–{currDay} तारीख तुलना)</h3>
                                    <p className="text-[10px] text-neutral-500 font-bold">पिछले महीने के पहले {paceDay} दिनों की रफ़्तार से सीधी तुलना</p>
                                  </div>
                                  <span className={`px-2.5 py-1 rounded-xl text-xs font-black font-mono ${salesGrowthPct >= 0 ? 'bg-green-500/15 text-green-600' : 'bg-red-500/15 text-red-600'}`}>
                                    {salesGrowthPct >= 0 ? `▲ +${salesGrowthPct}%` : `▼ ${salesGrowthPct}%`}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                  <div className="bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                    <p className="text-[9px] font-black uppercase text-neutral-500">Sales (1–{currDay})</p>
                                    <p className="text-sm font-black font-mono text-neutral-900 dark:text-white mt-0.5">₹{mtdSales.toLocaleString('en-IN')}</p>
                                    <p className="text-[9px] font-bold text-neutral-500">Prev: ₹{lastMonthPaceSales.toLocaleString('en-IN')}</p>
                                  </div>
                                  <div className="bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                    <p className="text-[9px] font-black uppercase text-neutral-500">Orders</p>
                                    <p className="text-sm font-black font-mono text-neutral-900 dark:text-white mt-0.5">{mtdOrders}</p>
                                    <p className={`text-[9px] font-black ${ordersGrowthPct >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                      Prev: {lastMonthPaceOrders} ({ordersGrowthPct >= 0 ? '+' : ''}{ordersGrowthPct}%)
                                    </p>
                                  </div>
                                  <div className="bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                    <p className="text-[9px] font-black uppercase text-neutral-500">Avg. Bill (AOV)</p>
                                    <p className="text-sm font-black font-mono text-neutral-900 dark:text-white mt-0.5">₹{mtdAov}</p>
                                    <p className={`text-[9px] font-black ${aovGrowthPct >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                      Prev: ₹{lastMonthPaceAov} ({aovGrowthPct >= 0 ? '+' : ''}{aovGrowthPct}%)
                                    </p>
                                  </div>
                                  <div className="bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                    <p className="text-[9px] font-black uppercase text-neutral-500">Net Profit</p>
                                    <p className="text-sm font-black font-mono text-emerald-600 mt-0.5">₹{mtdProfit.toLocaleString('en-IN')}</p>
                                    <p className={`text-[9px] font-black ${profitGrowthPct >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                      Prev: ₹{lastMonthPaceProfit.toLocaleString('en-IN')}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap justify-between items-center gap-2 pt-1 text-[10px] font-bold bg-blue-50/70 dark:bg-blue-950/20 px-3 py-2 rounded-xl border border-blue-100 dark:border-blue-900/40">
                                  <span>📅 पूरा पिछला महीना: <strong className="font-mono text-blue-700 dark:text-blue-400">₹{lastMonthFullSales.toLocaleString('en-IN')}</strong> ({lastMonthFullOrders} Ord)</span>
                                  <span>🗓️ This Week: <strong className="font-mono">₹{thisWeekSales}</strong> ({weekGrowthPct >= 0 ? `+${weekGrowthPct}%` : `${weekGrowthPct}%`} vs Last Wk)</span>
                                  {lastYearPaceSales > 0 && (
                                    <span>📆 YoY: <strong className={yoyGrowthPct >= 0 ? 'text-green-600' : 'text-red-500'}>{yoyGrowthPct >= 0 ? `+${yoyGrowthPct}%` : `${yoyGrowthPct}%`}</strong></span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Category Growth Comparison Bar */}
                            {categoryComparison.length > 0 && (
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-4 rounded-2xl shadow-sm">
                                <p className="text-[10px] font-black uppercase text-neutral-500 mb-2.5">📊 Category Growth (इस महीने बनाम पिछला महीना 1–{currDay})</p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                                  {categoryComparison.map(c => (
                                    <div key={c.cat} className="bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 p-2.5 rounded-xl">
                                      <div className="flex justify-between items-center gap-1">
                                        <span className="text-[10px] font-black truncate text-neutral-800 dark:text-neutral-200">{c.cat}</span>
                                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${c.growth >= 0 ? 'bg-green-500/15 text-green-600' : 'bg-red-500/15 text-red-500'}`}>
                                          {c.growth >= 0 ? `+${c.growth}%` : `${c.growth}%`}
                                        </span>
                                      </div>
                                      <p className="text-xs font-mono font-black text-orange-600 mt-1">₹{c.curr}</p>
                                      <p className="text-[9px] text-neutral-400 font-mono">Prev: ₹{c.prev}</p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* ================================================================= */}
                            {/* MIDDLE GRID: FINANCIALS + MARKET UDHARI/VENDOR + CHANNELS & COST */}
                            {/* ================================================================= */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                              <div className="lg:col-span-2 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-900/10 dark:to-teal-900/10 border border-emerald-200 dark:border-emerald-800/50 p-6 rounded-3xl shadow-sm relative overflow-hidden space-y-4">
                                <div className="absolute -right-10 -bottom-10 opacity-10 pointer-events-none"><IndianRupee size={200}/></div>
                                <h3 className="text-[10px] font-black text-emerald-600 dark:text-emerald-500 uppercase tracking-widest border-b border-emerald-200 dark:border-emerald-800/50 pb-2">Financial Overview (चुनी गई तारीख का बिज़नेस)</h3>
                                
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 relative z-10">
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-black uppercase text-neutral-500">Gross Sales</p>
                                    <p className="text-3xl font-black font-mono text-neutral-900 dark:text-white">₹{dashSale}</p>
                                    <p className="text-[10px] font-bold text-neutral-500">{dashOrdersCount} Orders Settled</p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-black uppercase text-red-500">Total Expenses</p>
                                    <p className="text-3xl font-black font-mono text-red-600">-₹{dashExpense}</p>
                                  </div>
                                  <div className="space-y-1 border-l border-emerald-200 dark:border-emerald-800/50 pl-4">
                                    <p className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400">Net Profit (मुनाफ़ा)</p>
                                    <p className={`text-3xl font-black font-mono ${dashNetProfit >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                                      {dashNetProfit >= 0 ? '+' : ''}₹{dashNetProfit}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400">Food Cost % (खरीद)</p>
                                    <p className="text-2xl font-black font-mono text-blue-700 dark:text-blue-300">{foodCostPct}%</p>
                                    <p className="text-[9px] font-bold text-neutral-500">Purchase: ₹{Math.round(periodPurchaseCost)}</p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap justify-between items-center gap-2 text-[10px] font-black uppercase bg-white dark:bg-neutral-900 p-2.5 rounded-xl shadow-inner border border-emerald-100 dark:border-neutral-800 relative z-10">
                                  <span className="text-neutral-500">AOV: <strong className="text-neutral-900 dark:text-white">₹{dashAov}</strong></span>
                                  <div className="flex gap-4">
                                    <span className="text-emerald-600 flex items-center gap-1"><IndianRupee size={12}/> Cash: ₹{dashCash}</span>
                                    <span className="text-blue-600 flex items-center gap-1">📱 UPI: ₹{dashUpi}</span>
                                  </div>
                                </div>

                                {/* Order Channels & Expense Category Breakdown */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 relative z-10">
                                  <div className="bg-white/80 dark:bg-neutral-900/80 p-3 rounded-2xl border border-emerald-100 dark:border-neutral-800 space-y-1.5">
                                    <p className="text-[9px] font-black uppercase text-neutral-500">🍽️ Order Channels (पैसा कहाँ से आया)</p>
                                    <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                                      <div className="bg-amber-50 dark:bg-amber-900/20 p-1.5 rounded-lg">
                                        <p className="font-bold text-amber-700 dark:text-amber-400">🪑 Table</p>
                                        <p className="font-mono font-black">₹{channelMap.table}</p>
                                      </div>
                                      <div className="bg-blue-50 dark:bg-blue-900/20 p-1.5 rounded-lg">
                                        <p className="font-bold text-blue-700 dark:text-blue-400">🛍️ Pickup</p>
                                        <p className="font-mono font-black">₹{channelMap.pickup}</p>
                                      </div>
                                      <div className="bg-purple-50 dark:bg-purple-900/20 p-1.5 rounded-lg">
                                        <p className="font-bold text-purple-700 dark:text-purple-400">🛵 Delivery</p>
                                        <p className="font-mono font-black">₹{channelMap.delivery}</p>
                                      </div>
                                    </div>
                                    <p className="text-[9px] font-bold text-neutral-500 flex justify-between pt-1">
                                      <span>💻 POS: ₹{channelMap.pos} ({channelMap.posOrd})</span>
                                      <span>🌐 Online App: ₹{channelMap.web} ({channelMap.webOrd})</span>
                                    </p>
                                  </div>

                                  <div className="bg-white/80 dark:bg-neutral-900/80 p-3 rounded-2xl border border-emerald-100 dark:border-neutral-800 space-y-1.5">
                                    <p className="text-[9px] font-black uppercase text-red-500">💸 Expense Breakdown (खर्च का हिसाब)</p>
                                    {expenseBreakdown.length === 0 ? (
                                      <p className="text-[10px] text-neutral-400 italic py-2">चुनी गई तारीख में कोई खर्च दर्ज नहीं है।</p>
                                    ) : (
                                      <div className="flex flex-wrap gap-1.5">
                                        {expenseBreakdown.map(([cat, amt]) => (
                                          <span key={cat} className="text-[10px] font-bold bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 px-2 py-1 rounded-lg border border-red-200 dark:border-red-800/40">
                                            {cat}: ₹{amt}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Customer Udhari + Vendor Payables */}
                              <div className="flex flex-col gap-3">
                                <div className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/50 p-4 rounded-3xl shadow-sm flex-1 flex flex-col justify-between relative overflow-hidden">
                                  <div>
                                    <p className="text-[10px] font-black uppercase text-red-500 mb-0.5">📕 Customer Udhari (बाजार से लेना है)</p>
                                    <p className="text-2xl font-black font-mono text-red-600">₹{lifetimePendingUdhari.toLocaleString('en-IN')}</p>
                                    <p className="text-[9px] text-neutral-500 font-bold">Period Given: ₹{periodUdhariGenerated} | 15+ Days Old: {oldUdhari15Days.length} Bills</p>
                                  </div>
                                  <button onClick={() => setActiveTab('udhari')} className="mt-2 bg-red-600 hover:bg-red-500 text-white text-[10px] font-black uppercase py-1.5 px-3 rounded-xl shadow-sm w-max">View Khata</button>
                                </div>

                                <div className="bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-200 dark:border-indigo-800/50 p-4 rounded-3xl shadow-sm flex items-center justify-between">
                                  <div>
                                    <p className="text-[10px] font-black uppercase text-indigo-600">🏪 Vendor Due (व्यापारियों को देना है)</p>
                                    <p className="text-xl font-black font-mono text-indigo-700 dark:text-indigo-400">₹{totalVendorDue.toFixed(0)}</p>
                                  </div>
                                  <button onClick={() => { setActiveTab('inventory'); setInventorySubTab('vendors'); }} className="bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black uppercase py-1.5 px-3 rounded-xl">Vendors</button>
                                </div>

                                <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/50 p-3.5 rounded-2xl shadow-sm flex items-center justify-between">
                                  <div>
                                    <p className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400">⚖️ Net Market Balance</p>
                                    <p className="text-[9px] text-neutral-500 font-bold">(Customer Udhari - Vendor Due)</p>
                                  </div>
                                  <p className={`text-base font-black font-mono ${netMarketBalance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    {netMarketBalance >= 0 ? '+' : ''}₹{Math.round(netMarketBalance)}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {/* ================================================================= */}
                            {/* ACTION CENTER + SECURITY MONITOR + PEAK HOURS & STAFF             */}
                            {/* ================================================================= */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                              {/* ✅ Today's Action Center (Birthdays + Low Stock + Old Udhari) */}
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-3xl shadow-sm space-y-3">
                                <h3 className="text-xs font-black uppercase text-pink-600 border-b border-neutral-100 dark:border-neutral-800 pb-2">⚡ Today's Action Center (अलर्ट्स)</h3>
                                <div className="grid grid-cols-2 gap-2">
                                  <div onClick={() => { setActiveTab('inventory'); setInventorySubTab('raw'); setRawRateFilter('low_stock'); }} className="cursor-pointer bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/40 p-2.5 rounded-xl hover:border-amber-500">
                                    <p className="text-[9px] font-black uppercase text-amber-700">📦 Low Stock</p>
                                    <p className="text-lg font-black font-mono text-amber-600">{lowStockRaws.length} Items</p>
                                  </div>
                                  <div onClick={() => setActiveTab('udhari')} className="cursor-pointer bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/40 p-2.5 rounded-xl hover:border-red-500">
                                    <p className="text-[9px] font-black uppercase text-red-600">⏰ 15+ Days Due</p>
                                    <p className="text-lg font-black font-mono text-red-600">{oldUdhari15Days.length} Bills</p>
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-black uppercase text-neutral-500">🎂 Upcoming Birthdays / Anniv (7 Days): {upcomingEvents.length}</p>
                                  {upcomingEvents.length === 0 ? (
                                    <p className="text-[10px] text-neutral-400 italic">अगले 7 दिनों में कोई सेव इवेंट नहीं है।</p>
                                  ) : (
                                    <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                                      {upcomingEvents.slice(0, 5).map((ev, idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-pink-50/70 dark:bg-pink-900/10 p-2 rounded-xl border border-pink-200 dark:border-pink-800/40">
                                          <div className="min-w-0 pr-2">
                                            <p className="text-[11px] font-black truncate text-neutral-800 dark:text-neutral-200">{ev.eventName} ({ev.eventType})</p>
                                            <p className="text-[9px] font-bold text-pink-600">{ev.daysLeft === 0 ? '🎉 आज है!' : `${ev.daysLeft} दिन बाद (${ev.eventDate})`}</p>
                                          </div>
                                          <button
                                            onClick={() => {
                                              const msg = `Happy ${ev.eventType} ${ev.eventName}! 🎂✨ ${storeNameConfig || 'Bum Bum Cafe'} की तरफ से खास शुभकामनाएं! आज आकर अपना स्पेशल सरप्राइज क्लेम करें। ☕`;
                                              window.open(`https://wa.me/91${String(ev.customerPhone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(msg)}`, '_blank');
                                            }}
                                            className="px-2.5 py-1 bg-green-600 text-white rounded-lg text-[9px] font-black uppercase shrink-0"
                                          >
                                            Wish 📲
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* 🚨 Security & Leakage Monitor */}
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-3xl shadow-sm space-y-3">
                                <h3 className="text-xs font-black uppercase text-red-600 border-b border-neutral-100 dark:border-neutral-800 pb-2 flex items-center gap-1.5">
                                  <SafeLock size={14} /> Security & Leakage Monitor (Red Flags)
                                </h3>
                                <div className="grid grid-cols-2 gap-2.5">
                                  <div className="bg-red-50/60 dark:bg-red-900/10 p-2.5 rounded-xl border border-red-200 dark:border-red-800/40">
                                    <p className="text-[9px] font-black uppercase text-red-500">✏️ Bill Re-Edits</p>
                                    <p className="text-lg font-black font-mono text-red-600">{periodEdits}</p>
                                  </div>
                                  <div className="bg-orange-50/60 dark:bg-orange-900/10 p-2.5 rounded-xl border border-orange-200 dark:border-orange-800/40">
                                    <p className="text-[9px] font-black uppercase text-orange-600">🖨️ Reprints</p>
                                    <p className="text-lg font-black font-mono text-orange-600">{periodReprints}</p>
                                  </div>
                                  <div className="bg-amber-50/60 dark:bg-amber-900/10 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/40">
                                    <p className="text-[9px] font-black uppercase text-amber-700">🟡 Unsettled Bills</p>
                                    <p className="text-sm font-black font-mono text-amber-700">{unsettledCount} (₹{unsettledAmt})</p>
                                  </div>
                                  <div className="bg-neutral-100 dark:bg-neutral-800 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                                    <p className="text-[9px] font-black uppercase text-neutral-500">❌ Cancelled / Rejected</p>
                                    <p className="text-lg font-black font-mono text-neutral-700 dark:text-neutral-200">{rejectedCount}</p>
                                  </div>
                                </div>
                                <div className="bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 flex justify-between items-center text-[10px] font-bold">
                                  <span className="text-neutral-500">Manual Discounts Given:</span>
                                  <span className="font-mono font-black text-orange-600">₹{dashDiscount}</span>
                                </div>
                              </div>

                              {/* ⏰ Peak Hours, Best/Weakest Day & Staff Leaderboard */}
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-3xl shadow-sm space-y-3">
                                <h3 className="text-xs font-black uppercase text-blue-600 border-b border-neutral-100 dark:border-neutral-800 pb-2 flex items-center gap-1.5">
                                  <Clock size={14} /> Peak Hours & Staff Leaderboard
                                </h3>
                                <div className="grid grid-cols-2 gap-2">
                                  <div className="bg-blue-50 dark:bg-blue-900/10 p-2.5 rounded-xl border border-blue-200 dark:border-blue-800/40">
                                    <p className="text-[9px] font-black uppercase text-blue-600">🔥 Peak Rush Hour</p>
                                    <p className="text-sm font-black font-mono text-blue-700 dark:text-blue-300">{topPeakHour ? `${topPeakHour.label} (₹${topPeakHour.amt})` : 'N/A'}</p>
                                  </div>
                                  <div className="bg-emerald-50 dark:bg-emerald-900/10 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/40">
                                    <p className="text-[9px] font-black uppercase text-emerald-600">📅 Best / Weak Day</p>
                                    <p className="text-[11px] font-black font-mono text-emerald-700 dark:text-emerald-300">
                                      {bestWeekday ? `${bestWeekday.day} (₹${bestWeekday.avg})` : 'N/A'}
                                      {weakestWeekday ? ` / ${weakestWeekday.day}` : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-black uppercase text-neutral-500">🏆 Staff Performance</p>
                                  {staffLeaderboard.length === 0 ? (
                                    <p className="text-[10px] text-neutral-400 italic">कोई स्टाफ डेटा नहीं।</p>
                                  ) : (
                                    <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                                      {staffLeaderboard.map((st, idx) => (
                                        <div key={st.name} className="flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 px-2.5 py-1.5 rounded-xl text-[11px] border border-neutral-200 dark:border-neutral-700">
                                          <span className="font-bold">#{idx + 1} {st.name}</span>
                                          <span className="font-mono font-black text-green-600">₹{st.amt} <span className="text-[9px] text-neutral-400">({st.orders} Bills • Avg ₹{st.aov})</span></span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* ================================================================= */}
                            {/* BOTTOM INSIGHTS: TOP/BOTTOM ITEMS + DISH MARGINS + COMBOS + CRM    */}
                            {/* ================================================================= */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                              {/* Top 5 vs Bottom 5 Items */}
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-3xl shadow-sm space-y-3">
                                <div className="flex justify-between items-center border-b border-neutral-100 dark:border-neutral-800 pb-2">
                                  <h3 className="text-xs font-black text-orange-600 uppercase flex items-center gap-2">
                                    <Layers size={16} /> {showBottomItems ? 'Bottom 5 / Zero-Sale Items' : 'Top 5 Selling Items'}
                                  </h3>
                                  <div className="flex bg-neutral-100 dark:bg-neutral-800 p-0.5 rounded-lg">
                                    <button onClick={() => setShowBottomItems(false)} className={`px-2.5 py-1 text-[9px] font-black uppercase rounded-md ${!showBottomItems ? 'bg-orange-600 text-white' : 'text-neutral-500'}`}>Top 5</button>
                                    <button onClick={() => setShowBottomItems(true)} className={`px-2.5 py-1 text-[9px] font-black uppercase rounded-md ${showBottomItems ? 'bg-red-600 text-white' : 'text-neutral-500'}`}>Bottom 5</button>
                                  </div>
                                </div>

                                {!showBottomItems ? (
                                  topItems.length === 0 ? (
                                    <p className="text-xs text-neutral-400 py-6 text-center italic">कोई बिक्री रिकॉर्ड नहीं मिला।</p>
                                  ) : (
                                    <div className="space-y-2">
                                      {topItems.map(([itemName, data], idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-orange-50/50 dark:bg-orange-900/10 px-3 py-2 rounded-xl border border-orange-100 dark:border-orange-800/30">
                                          <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black text-orange-400">#{idx + 1}</span>
                                            <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">{itemName}</span>
                                          </div>
                                          <div className="flex items-center gap-3 text-right">
                                            <span className="text-[11px] font-black font-mono text-neutral-500">{data.qty} Qty</span>
                                            <span className="text-xs font-black font-mono text-green-600 dark:text-green-400 w-16">₹{data.rev}</span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )
                                ) : (
                                  bottomItems.length === 0 ? (
                                    <p className="text-xs text-neutral-400 py-6 text-center italic">कोई डेटा नहीं।</p>
                                  ) : (
                                    <div className="space-y-2">
                                      {bottomItems.map((bi, idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-red-50/40 dark:bg-red-900/10 px-3 py-2 rounded-xl border border-red-100 dark:border-red-800/30">
                                          <div>
                                            <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">{bi.name}</span>
                                            <span className="text-[9px] text-neutral-400 ml-2">({bi.category})</span>
                                          </div>
                                          <span className="text-[11px] font-black font-mono text-red-600">{bi.qty} Sold</span>
                                        </div>
                                      ))}
                                    </div>
                                  )
                                )}
                              </div>

                              {/* Best Combos + Dish Margin */}
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-3xl shadow-sm space-y-4">
                                <div>
                                  <h3 className="text-xs font-black text-emerald-600 uppercase border-b border-neutral-100 dark:border-neutral-800 pb-2 mb-2">🍟 Frequently Bought Together (Best Combos)</h3>
                                  {topCombos.length === 0 ? (
                                    <p className="text-[11px] text-neutral-400 italic">कॉम्बो सुझाव के लिए अभी और मल्टी-आइटम ऑर्डर्स की ज़रूरत है।</p>
                                  ) : (
                                    <div className="flex flex-wrap gap-2">
                                      {topCombos.map(([pair, cnt]) => (
                                        <span key={pair} className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-xl text-[10px] font-bold">
                                          {pair} <strong className="font-mono ml-1 text-emerald-600">({cnt}x)</strong>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <h3 className="text-xs font-black text-blue-600 uppercase border-b border-neutral-100 dark:border-neutral-800 pb-2 mb-2">💰 Top Recipe Profit Margins (मुनाफा %)</h3>
                                  {dishMargins.length === 0 ? (
                                    <p className="text-[11px] text-neutral-400 italic">आइटम की Recipe और Raw Material Rate सेट होने पर मार्जिन यहाँ दिखेगा।</p>
                                  ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {dishMargins.map((dm, idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-blue-50/50 dark:bg-blue-900/10 px-2.5 py-1.5 rounded-xl border border-blue-100 dark:border-blue-800/30 text-[10px]">
                                          <span className="font-bold truncate pr-2">{dm.name}</span>
                                          <span className="font-mono font-black text-green-600 shrink-0">{dm.marginPct}% (₹{dm.profit})</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* CRM Footfall, New vs Repeat & Loyalty */}
                            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 rounded-3xl shadow-sm">
                              <div className="flex justify-between items-center border-b border-neutral-100 dark:border-neutral-800 pb-2 mb-4">
                                <h3 className="text-xs font-black text-purple-600 uppercase flex items-center gap-2"><SafeUserPlus size={16} /> CRM Footfall, Repeat Rate & Loyalty</h3>
                                <span className="text-[10px] font-bold text-neutral-500">
                                  New: <strong className="text-emerald-600">{newCustOrders}</strong> | Repeat: <strong className="text-blue-600">{repeatCustOrders}</strong>
                                </span>
                              </div>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <div className="bg-purple-50 dark:bg-purple-900/10 p-3 rounded-2xl border border-purple-100 dark:border-purple-800/30">
                                  <p className="text-[10px] font-black uppercase text-purple-500 mb-1">Total Footfall (लोग आए)</p>
                                  <p className="text-2xl font-black font-mono text-purple-700 dark:text-purple-400">{dashTotalGuests}</p>
                                  <div className="flex gap-2 mt-1 text-[9px] font-bold text-neutral-500">
                                    <span>👨 {dashMen}</span><span>👩 {dashWomen}</span><span>👶 {dashKids}</span>
                                  </div>
                                </div>
                                <div className="bg-blue-50 dark:bg-blue-900/10 p-3 rounded-2xl border border-blue-100 dark:border-blue-800/30">
                                  <p className="text-[10px] font-black uppercase text-blue-500 mb-1">Gamification Hits</p>
                                  <p className="text-2xl font-black font-mono text-blue-700 dark:text-blue-400">{gamersCount}</p>
                                </div>
                                <div className="bg-red-50 dark:bg-red-900/10 p-3 rounded-2xl border border-red-100 dark:border-red-800/30">
                                  <p className="text-[10px] font-black uppercase text-red-500 mb-1">Points Redeemed</p>
                                  <p className="text-2xl font-black font-mono text-red-600">-₹{dashPointsRedeemed}</p>
                                </div>
                                <div className="bg-orange-50 dark:bg-orange-900/10 p-3 rounded-2xl border border-orange-100 dark:border-orange-800/30">
                                  <p className="text-[10px] font-black uppercase text-orange-500 mb-1">Coupon Discount</p>
                                  <p className="text-2xl font-black font-mono text-orange-600">-₹{dashDiscount}</p>
                                </div>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()
                )}
                 {/* ========================================= */}
                {/* 2. SALES & REPORTS VIEW (PRO UPGRADED)    */}
                {/* ========================================= */}
                {dashboardSubTab === 'sales_report' && (
                  (() => {
                    const fmtAmt = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
                    const salesForPnl = includeUdhariInPnl ? reportSummary.totalSale : reportSummary.realizedSale;
                    const pnlProfit = salesForPnl - reportSummary.totalExpenseAmount;

                    // Expense Category Breakdown for P&L
                    const expCatSummary: { [cat: string]: number } = {};
                    dailyExpenses.forEach(exp => {
                      if (exp.entryType === 'pocket_settlement') return;
                      const c = exp.category || 'Other';
                      expCatSummary[c] = (expCatSummary[c] || 0) + (Number(exp.amount) || 0);
                    });
                    const expCatList = Object.entries(expCatSummary).sort((a, b) => b[1] - a[1]);

                    // Item-Wise Search + Sort + % Share
                    const totalItemRev = filteredItemWiseSales.reduce((s, r) => s + r.revenue, 0);
                    const displayedItemSales = filteredItemWiseSales
                      .filter(r => !itemReportSearch.trim() || r.name.toLowerCase().includes(itemReportSearch.toLowerCase()))
                      .sort((a, b) => itemReportSort === 'revenue' ? b.revenue - a.revenue : b.quantity - a.quantity);

                    // Hourly Sales Data (for Today / Yesterday)
                    const hourlyBuckets = Array.from({ length: 16 }, (_, i) => {
                      const hr = i + 8; // 8 AM to 11 PM
                      return { hr, label: `${hr % 12 || 12}${hr >= 12 ? 'P' : 'A'}`, total: 0, orders: 0 };
                    });
                    if (reportFilter === 'today' || reportFilter === 'yesterday') {
                      reportOrders.forEach(o => {
                        if (o.status !== 'completed') return;
                        const d = o.timestamp?.toDate ? o.timestamp.toDate() : new Date(o.timestamp || Date.now());
                        const hr = d.getHours();
                        const b = hourlyBuckets.find(x => x.hr === hr);
                        if (b) { b.total += Number(o.total) || 0; b.orders += 1; }
                      });
                    }

                    return (
                      <div className="max-w-7xl mx-auto space-y-6 pb-10">
                        <div className="flex flex-col lg:flex-row justify-between lg:items-center border-b border-neutral-200 dark:border-neutral-800 pb-4 gap-4">
                          <div>
                            <h2 className="text-lg font-black uppercase text-blue-600 dark:text-blue-500 flex items-center gap-2">
                              <SafeBarChart3 size={20} /> Sales & Item-wise Analytics
                            </h2>
                            <p className="text-xs text-neutral-600 dark:text-neutral-400">
                              Realized Collection vs Udhari, Drawer Cash Audit, Expense Split & Excel Exports.
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button onClick={handleDownloadSummaryPDF} className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-[10px] font-black uppercase flex items-center gap-1 shadow">
                                📥 PDF
                              </button>
                              <button onClick={handleSendOwnerSummary} className="px-3 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-[10px] font-black uppercase flex items-center gap-1 shadow">
                                <SafeSend size={12} /> WA
                              </button>
                              <button onClick={() => triggerCsvDownload(
                                reportOrders.filter(o => o.status === 'completed').map(o => ({
                                  billNumber: o.billNumber || '',
                                  date: (o.timestamp?.toDate ? o.timestamp.toDate() : new Date(o.timestamp || Date.now())).toLocaleString('en-IN'),
                                  customer: o.customerName || 'Walk-in',
                                  phone: o.customerPhone || '',
                                  type: o.fulfillmentType || 'pickup',
                                  payment: o.paymentMethod || 'cash',
                                  discount: o.discountAmount || 0,
                                  gst: o.gstAmount || 0,
                                  total: o.total || 0
                                })),
                                `Sales_Bills_${reportFilter}_${new Date().toISOString().split('T')[0]}`,
                                ['Bill No', 'Date', 'Customer', 'Phone', 'Type', 'Payment', 'Discount', 'GST', 'Total'],
                                ['billNumber', 'date', 'customer', 'phone', 'type', 'payment', 'discount', 'gst', 'total']
                              )} className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-black uppercase shadow">
                                📊 Bills Excel
                              </button>
                              <div className="flex flex-wrap bg-neutral-200 dark:bg-neutral-800/80 p-1 rounded-xl border border-neutral-300 dark:border-neutral-700 shadow-inner gap-0.5">
                                <button onClick={() => setReportFilter('today')} className={`px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'today' ? 'bg-blue-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>Today</button>
                                <button onClick={() => setReportFilter('yesterday')} className={`px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'yesterday' ? 'bg-blue-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>Yesterday</button>
                                <button onClick={() => setReportFilter('last7days')} className={`px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'last7days' ? 'bg-blue-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>7 Days</button>
                                <button onClick={() => setReportFilter('this_month')} className={`px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'this_month' ? 'bg-blue-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>This Month</button>
                                <button onClick={() => setReportFilter('last_month')} className={`px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'last_month' ? 'bg-blue-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>Last Month</button>
                                <button onClick={() => setReportFilter('custom')} className={`px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all ${reportFilter === 'custom' ? 'bg-blue-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}>📅 Custom</button>
                                <button onClick={() => fetchReportData(true)} className="px-2.5 py-1.5 text-[10px] font-black uppercase rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1" title="Force Refresh Data">
                                  <SafeRefreshCw size={12}/>
                                </button>
                              </div>
                            </div>
                            {reportFilter === 'custom' && (
                              <div className="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 shadow-sm">
                                <span className="text-[10px] font-black uppercase text-neutral-500 px-1">From</span>
                                <input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1 text-xs font-bold outline-none cursor-pointer" />
                                <span className="text-[10px] font-black uppercase text-neutral-500 px-1">To</span>
                                <input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1 text-xs font-bold outline-none cursor-pointer" />
                              </div>
                            )}
                          </div>
                        </div>

                        {isReportLoading ? (
                          <div className="flex flex-col items-center justify-center py-20">
                            <Loader2 className="animate-spin text-blue-500 mb-4" size={40} />
                            <p className="text-neutral-500 font-bold uppercase text-xs tracking-widest animate-pulse">Loading Reports...</p>
                          </div>
                        ) : (
                          <>
                            {/* 6 SUMMARY CARDS */}
                            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-3.5 rounded-2xl space-y-1 shadow-sm">
                                <p className="text-[10px] font-black uppercase text-neutral-500">Total Billing</p>
                                <p className="text-xl font-black font-mono text-green-600 dark:text-green-400">₹{fmtAmt(reportSummary.totalSale)}</p>
                                <p className="text-[9px] text-neutral-500 font-bold">{reportSummary.totalOrdersCount} Bills | Realized: ₹{fmtAmt(reportSummary.realizedSale)}</p>
                              </div>
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-3.5 rounded-2xl space-y-1 shadow-sm">
                                <p className="text-[10px] font-black uppercase text-neutral-500">Cash Received</p>
                                <p className="text-xl font-black font-mono text-amber-600 dark:text-amber-400">₹{fmtAmt(reportSummary.cashSale)}</p>
                                <p className="text-[9px] text-neutral-400 font-bold">Drawer Out: -₹{fmtAmt(reportSummary.totalDrawerCashOut)}</p>
                              </div>
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-3.5 rounded-2xl space-y-1 shadow-sm">
                                <p className="text-[10px] font-black uppercase text-neutral-500">UPI Received</p>
                                <p className="text-xl font-black font-mono text-blue-600 dark:text-blue-400">₹{fmtAmt(reportSummary.upiSale)}</p>
                                <p className="text-[9px] text-neutral-400 font-bold">UPI Exp: -₹{fmtAmt(reportSummary.upiExpenseAmount)}</p>
                              </div>
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-3.5 rounded-2xl space-y-1 shadow-sm">
                                <p className="text-[10px] font-black uppercase text-neutral-500">उधार (Due)</p>
                                <p className="text-xl font-black font-mono text-red-600 dark:text-red-400">₹{fmtAmt(reportSummary.dueSale)}</p>
                                <p className="text-[9px] text-neutral-400 font-bold">अभी मिलना बाकी</p>
                              </div>
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-3.5 rounded-2xl space-y-1 shadow-sm">
                                <p className="text-[10px] font-black uppercase text-neutral-500">Discount + Points</p>
                                <p className="text-xl font-black font-mono text-purple-600 dark:text-purple-400">₹{fmtAmt(reportSummary.totalDiscount + reportSummary.totalPointsRedeemed)}</p>
                                <p className="text-[9px] text-neutral-400 font-bold">Cpn: ₹{fmtAmt(reportSummary.totalDiscount)} | Pts: ₹{fmtAmt(reportSummary.totalPointsRedeemed)}</p>
                              </div>
                              <div className="bg-emerald-50 dark:bg-emerald-950/20 border-2 border-emerald-400 dark:border-emerald-800 p-3.5 rounded-2xl space-y-1 shadow-sm">
                                <p className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400">Net Cash in Drawer</p>
                                <p className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-400">₹{fmtAmt(reportSummary.netCashInDrawer)}</p>
                                <p className="text-[9px] text-emerald-600 font-bold">Open ₹{fmtAmt(reportSummary.openingCash)} + Cash - गल्ला खर्च</p>
                              </div>
                            </div>

                            {/* EXTRA CHARGES & TAX STRIP */}
                            <div className="flex flex-wrap justify-between items-center gap-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-4 py-2.5 rounded-2xl text-[11px] font-bold">
                              <span>🏛️ GST Collected: <strong className="font-mono text-red-600">₹{fmtAmt(reportSummary.totalGst)}</strong></span>
                              <span>📦 Packing Charge: <strong className="font-mono text-orange-600">₹{fmtAmt(reportSummary.totalPacking)}</strong></span>
                              <span>🛵 Delivery Fee: <strong className="font-mono text-blue-600">₹{fmtAmt(reportSummary.totalDelivery)}</strong></span>
                              <span>👛 Owner Pocket Expense (जेब से): <strong className="font-mono text-purple-600">₹{fmtAmt(reportSummary.pocketExpenseAmount)}</strong></span>
                            </div>

                            {/* PROFIT & LOSS + EXPENSE SOURCE BREAKDOWN */}
                            <div className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/10 dark:to-emerald-900/10 border border-green-200 dark:border-green-800/30 p-5 rounded-3xl shadow-sm space-y-4">
                              <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
                                <div>
                                  <h3 className="text-sm font-black uppercase text-green-700 dark:text-green-500 flex items-center gap-1.5">
                                    💰 Profit & Loss Statement (मुनाफ़ा और नुकसान)
                                  </h3>
                                  <div className="flex flex-wrap items-center gap-3 mt-1.5">
                                    <label className="flex items-center gap-1.5 text-[10px] font-black uppercase text-neutral-600 dark:text-neutral-300 cursor-pointer bg-white dark:bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700">
                                      <input type="checkbox" checked={includeUdhariInPnl} onChange={e => setIncludeUdhariInPnl(e.target.checked)} className="accent-green-600" />
                                      Include उधार (₹{fmtAmt(reportSummary.dueSale)}) in Sales
                                    </label>
                                    <button onClick={() => setActiveTab('expenses')} className="text-[10px] font-black uppercase text-blue-600 hover:underline">
                                      📒 Open Full Expense Book →
                                    </button>
                                  </div>
                                </div>
                                <div className="flex gap-4 md:gap-5 items-center bg-white dark:bg-neutral-900 p-3 rounded-2xl shadow-sm border border-neutral-100 dark:border-neutral-800 overflow-x-auto no-scrollbar">
                                  <div className="text-center px-2">
                                    <p className="text-[10px] font-black uppercase text-neutral-500">{includeUdhariInPnl ? 'Gross Sales' : 'Realized Cash+UPI'}</p>
                                    <p className="text-lg font-black font-mono text-neutral-800 dark:text-neutral-200">₹{fmtAmt(salesForPnl)}</p>
                                  </div>
                                  <div className="text-xl font-black text-neutral-300">-</div>
                                  <div className="text-center px-2">
                                    <p className="text-[10px] font-black uppercase text-red-500">Total Expenses</p>
                                    <p className="text-lg font-black font-mono text-red-600">₹{fmtAmt(reportSummary.totalExpenseAmount)}</p>
                                  </div>
                                  <div className="text-xl font-black text-neutral-300">=</div>
                                  <div className={`text-center px-4 py-1.5 rounded-xl border ${pnlProfit >= 0 ? 'bg-green-100 dark:bg-green-900/30 border-green-200 dark:border-green-800/50' : 'bg-red-100 dark:bg-red-900/30 border-red-200 dark:border-red-800/50'}`}>
                                    <p className={`text-[10px] font-black uppercase ${pnlProfit >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>Net Profit</p>
                                    <p className={`text-xl font-black font-mono ${pnlProfit >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                      {pnlProfit >= 0 ? '+' : ''}₹{fmtAmt(pnlProfit)}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Expense Source & Category Breakdown Pills */}
                              <div className="pt-3 border-t border-green-200/70 dark:border-green-800/40 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                                <div className="flex flex-wrap gap-2 font-black">
                                  <span className="bg-white dark:bg-neutral-900 px-2.5 py-1 rounded-lg border border-amber-300 text-amber-700">💵 गल्ले से: ₹{fmtAmt(reportSummary.drawerExpenseAmount)}</span>
                                  <span className="bg-white dark:bg-neutral-900 px-2.5 py-1 rounded-lg border border-purple-300 text-purple-700">👛 जेब से: ₹{fmtAmt(reportSummary.pocketExpenseAmount)}</span>
                                  <span className="bg-white dark:bg-neutral-900 px-2.5 py-1 rounded-lg border border-blue-300 text-blue-700">📱 UPI/Bank: ₹{fmtAmt(reportSummary.upiExpenseAmount)}</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {expCatList.slice(0, 5).map(([cat, amt]) => (
                                    <span key={cat} className="bg-red-500/10 text-red-700 dark:text-red-300 px-2 py-0.5 rounded font-bold">{cat}: ₹{fmtAmt(amt)}</span>
                                  ))}
                                </div>
                              </div>
                            </div>

                            {/* PRO CASH DRAWER AUDIT (OPENING CASH + NOTE COUNTER + SAVE LOG) */}
                            <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-5 rounded-3xl space-y-4 shadow-sm">
                              <div className="flex flex-wrap justify-between items-center gap-3 border-b border-neutral-300 dark:border-neutral-800 pb-3">
                                <div>
                                  <h3 className="text-xs font-black uppercase text-amber-600 dark:text-yellow-400">💵 Pro Cash Drawer Audit (गल्ला मिलान)</h3>
                                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                                    Opening (₹{fmtAmt(reportSummary.openingCash)}) + Cash Sale (₹{fmtAmt(reportSummary.cashSale)}) - गल्ला खर्च (₹{fmtAmt(reportSummary.totalDrawerCashOut)}) = Expected: <span className="font-mono text-green-600 dark:text-green-400 font-black">₹{fmtAmt(reportSummary.netCashInDrawer)}</span>
                                  </p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <button type="button" onClick={() => setShowDenomCalc(!showDenomCalc)} className="px-3 py-1.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl text-[10px] font-black uppercase">
                                    🧮 {showDenomCalc ? 'Hide Note Counter' : 'Note Counter (नोट गिनें)'}
                                  </button>
                                  <button onClick={() => {
                                    setEditingExpenseId(null); setExpenseTitle(''); setExpenseAmount(''); setExpenseSource('drawer'); setIsExpenseModalOpen(true);
                                  }} className="px-3 py-1.5 bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30 rounded-xl text-[10px] font-black uppercase">
                                    + Add Expense
                                  </button>
                                </div>
                              </div>

                              {/* Denomination Counter */}
                              {showDenomCalc && (
                                <div className="bg-amber-50/70 dark:bg-amber-950/20 p-3 rounded-2xl border border-amber-200 dark:border-amber-800/40 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                                  {[
                                    { key: 'n500', label: '₹500 x', mult: 500 },
                                    { key: 'n200', label: '₹200 x', mult: 200 },
                                    { key: 'n100', label: '₹100 x', mult: 100 },
                                    { key: 'n50', label: '₹50 x', mult: 50 },
                                    { key: 'n20', label: '₹20 x', mult: 20 },
                                    { key: 'n10', label: '₹10 x', mult: 10 },
                                    { key: 'coins', label: 'Coins ₹', mult: 1 },
                                  ].map(d => (
                                    <div key={d.key} className="bg-white dark:bg-neutral-900 p-2 rounded-xl border border-amber-200 dark:border-neutral-700">
                                      <label className="text-[10px] font-black text-neutral-500 block">{d.label}</label>
                                      <input
                                        type="number"
                                        min={0}
                                        value={(denomCounts as any)[d.key] || ''}
                                        onChange={e => {
                                          const val = Math.max(0, Number(e.target.value) || 0);
                                          const next = { ...denomCounts, [d.key]: val };
                                          setDenomCounts(next);
                                          const total = next.n500 * 500 + next.n200 * 200 + next.n100 * 100 + next.n50 * 50 + next.n20 * 20 + next.n10 * 10 + next.coins;
                                          setPhysicalCashInput(total);
                                        }}
                                        placeholder="0"
                                        className="w-full font-mono font-black text-xs outline-none bg-transparent mt-0.5"
                                      />
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                                <div className="md:col-span-3">
                                  <label className="text-[9px] font-black uppercase text-neutral-500 block mb-1">सुबह का गल्ला (Opening Cash ₹)</label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={openingCashInput}
                                    onChange={e => {
                                      const v = e.target.value === '' ? '' : Number(e.target.value);
                                      setOpeningCashInput(v);
                                      localStorage.setItem(`bb_pos_opening_cash_${new Date().toISOString().split('T')[0]}`, String(v || 0));
                                    }}
                                    placeholder="0"
                                    className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none"
                                  />
                                </div>
                                <div className="md:col-span-4">
                                  <label className="text-[9px] font-black uppercase text-neutral-500 block mb-1">गिना हुआ कैश (Counted Cash ₹)</label>
                                  <input
                                    type="number"
                                    placeholder="Counted Cash in Drawer (₹)"
                                    value={physicalCashInput}
                                    onChange={e => setPhysicalCashInput(e.target.value === '' ? '' : Number(e.target.value))}
                                    className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono text-neutral-900 dark:text-white outline-none font-bold"
                                  />
                                </div>
                                <div className="md:col-span-3">
                                  <label className="text-[9px] font-black uppercase text-neutral-500 block mb-1">नोट (Optional Note)</label>
                                  <input
                                    type="text"
                                    placeholder="e.g. Shift Close"
                                    value={auditNoteInput}
                                    onChange={handleTitleCaseChange(setAuditNoteInput)}
                                    className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold outline-none"
                                  />
                                </div>
                                <div className="md:col-span-2 pt-4">
                                  <button
                                    type="button"
                                    onClick={handleSaveCashAudit}
                                    disabled={isSavingCashAudit}
                                    className="w-full py-2.5 bg-green-600 hover:bg-green-500 text-white rounded-xl text-[10px] font-black uppercase shadow"
                                  >
                                    {isSavingCashAudit ? 'Saving...' : '🔒 Save Audit'}
                                  </button>
                                </div>
                              </div>

                              {physicalCashInput !== '' && (
                                <div className={`text-xs font-black px-4 py-2.5 rounded-xl border ${Number(physicalCashInput) === reportSummary.netCashInDrawer ? 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/40' : Number(physicalCashInput) > reportSummary.netCashInDrawer ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/40' : 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/40'}`}>
                                  {Number(physicalCashInput) === reportSummary.netCashInDrawer ? '✅ Matched! गल्ला बिल्कुल सही है।' : Number(physicalCashInput) > reportSummary.netCashInDrawer ? `⚠️ Excess: +₹${Number(physicalCashInput) - reportSummary.netCashInDrawer}` : `❌ Short: -₹${reportSummary.netCashInDrawer - Number(physicalCashInput)}`}
                                </div>
                              )}

                              {cashAuditHistory.length > 0 && (
                                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                                  <p className="text-[10px] font-black uppercase text-neutral-500 mb-1.5">📜 Recent Saved Drawer Audits</p>
                                  <div className="flex gap-2 overflow-x-auto pb-1">
                                    {cashAuditHistory.slice(0, 6).map((a: any, idx: number) => (
                                      <div key={a.id || idx} className="bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 rounded-xl text-[10px] shrink-0">
                                        <p className="font-mono font-bold text-neutral-700 dark:text-neutral-300">{a.date} • {a.staffName}</p>
                                        <p className={`font-mono font-black ${a.difference === 0 ? 'text-green-600' : a.difference > 0 ? 'text-blue-600' : 'text-red-600'}`}>
                                          Counted: ₹{a.countedCash} ({a.difference === 0 ? 'OK ✓' : a.difference > 0 ? `+₹${a.difference}` : `-₹${Math.abs(a.difference)}`})
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* ITEM-WISE SALES TABLE & PIE CHART */}
                            <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-5 rounded-3xl shadow-sm">
                              <div className="flex flex-col md:flex-row justify-between md:items-center border-b border-neutral-300 dark:border-neutral-800 pb-3 mb-4 gap-2">
                                <h3 className="text-xs font-black uppercase text-blue-600 dark:text-blue-500 flex items-center gap-1.5">
                                  <Layers size={14} /> आइटम-वाइज़ बिक्री रिपोर्ट और ग्राफ ({displayedItemSales.length})
                                </h3>
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    placeholder="🔍 आइटम खोजें..."
                                    value={itemReportSearch}
                                    onChange={handleTitleCaseChange(setItemReportSearch)}
                                    className="bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-bold outline-none w-40"
                                  />
                                  <select value={itemReportSort} onChange={e => setItemReportSort(e.target.value as any)} className="bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-xs font-bold rounded-lg px-2 py-1 outline-none cursor-pointer">
                                    <option value="qty">Sort: Highest Qty</option>
                                    <option value="revenue">Sort: Highest ₹</option>
                                  </select>
                                  <select value={reportCategoryFilter} onChange={e => setReportCategoryFilter(e.target.value)} className="bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-800 dark:text-neutral-200 rounded-lg px-2.5 py-1 outline-none cursor-pointer shadow-sm">
                                    {categories.filter(c => c !== '⭐ Top Items').map(cat => <option key={cat} value={cat}>{cat}</option>)}
                                  </select>
                                  <button onClick={() => triggerCsvDownload(
                                    displayedItemSales.map(i => ({ name: i.name, category: i.category, qty: i.quantity, revenue: i.revenue, share: totalItemRev > 0 ? ((i.revenue / totalItemRev) * 100).toFixed(1) + '%' : '0%' })),
                                    `Item_Sales_${reportFilter}_${new Date().toISOString().split('T')[0]}`,
                                    ['Item Name', 'Category', 'Qty Sold', 'Revenue', 'Share %'],
                                    ['name', 'category', 'qty', 'revenue', 'share']
                                  )} className="bg-green-600 hover:bg-green-500 text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase">
                                    📥 Items Excel
                                  </button>
                                </div>
                              </div>
                              <div className="flex flex-col lg:flex-row gap-6">
                                <div className="w-full lg:w-1/3 flex flex-col items-center bg-neutral-50 dark:bg-neutral-800/30 p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800">
                                  {chartData.length === 0 || chartData.reduce((s, c) => s + c.value, 0) === 0 ? (
                                    <div className="h-48 flex items-center justify-center text-xs text-neutral-400 font-bold">चार्ट के लिए कोई डेटा नहीं है</div>
                                  ) : (
                                    <>
                                      <div className="w-48 h-48 rounded-full flex items-center justify-center relative shadow-lg ring-4 ring-white dark:ring-neutral-900" 
                                        style={{ background: `conic-gradient(${chartData.map((slice, i, arr) => {
                                            const total = arr.reduce((acc, curr) => acc + curr.value, 0);
                                            const startPercent = arr.slice(0, i).reduce((acc, curr) => acc + curr.value, 0) / total * 100;
                                            const endPercent = startPercent + (slice.value / total * 100);
                                            return `${CHART_COLORS[i % CHART_COLORS.length]} ${startPercent}% ${endPercent}%`;
                                          }).join(', ')})`
                                        }}
                                      >
                                        <div className="w-32 h-32 bg-white dark:bg-neutral-900 rounded-full flex flex-col items-center justify-center shadow-inner">
                                          <span className="text-[10px] text-neutral-500 font-black uppercase">Food Items Sale</span>
                                          <span className="text-lg font-black text-neutral-900 dark:text-white font-mono">₹{fmtAmt(chartData.reduce((s, c) => s + c.value, 0))}</span>
                                        </div>
                                      </div>
                                      <div className="mt-6 w-full max-h-36 overflow-y-auto space-y-2 pr-1 scrollbar-hide">
                                        {chartData.map((slice, i) => {
                                          const total = chartData.reduce((s, c) => s + c.value, 0);
                                          const percentage = ((slice.value / total) * 100).toFixed(1);
                                          return (
                                            <div key={i} className="flex justify-between items-center text-[10px]">
                                              <div className="flex items-center gap-2 truncate pr-2">
                                                <span className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}></span>
                                                <span className="truncate font-bold text-neutral-700 dark:text-neutral-300">{slice.label}</span>
                                              </div>
                                              <div className="text-right shrink-0">
                                                <span className="font-mono font-black text-neutral-900 dark:text-white mr-2">₹{slice.value}</span>
                                                <span className="font-bold text-neutral-500 bg-neutral-200 dark:bg-neutral-800 px-1 rounded">{percentage}%</span>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </>
                                  )}
                                </div>
                                <div className="w-full lg:w-2/3 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden flex flex-col">
                                  {displayedItemSales.length === 0 ? (
                                    <p className="text-xs text-neutral-400 py-10 text-center">कोई बिक्री रिकॉर्ड नहीं मिला।</p>
                                  ) : (
                                    <div className="max-h-80 overflow-y-auto pr-1">
                                      <table className="w-full text-left text-xs">
                                        <thead>
                                          <tr className="bg-neutral-100 dark:bg-neutral-800 text-neutral-500 uppercase text-[10px] sticky top-0 z-10">
                                            <th className="py-2.5 px-3 font-black">Item Name</th>
                                            <th className="py-2.5 px-3 font-black">Category</th>
                                            <th className="py-2.5 px-3 font-black text-center">Qty</th>
                                            <th className="py-2.5 px-3 font-black text-center">Share %</th>
                                            <th className="py-2.5 px-3 font-black text-right">Revenue (₹)</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 bg-white dark:bg-neutral-900">
                                          {displayedItemSales.map((row, idx) => {
                                            const share = totalItemRev > 0 ? ((row.revenue / totalItemRev) * 100).toFixed(1) : '0.0';
                                            return (
                                              <tr key={idx} className="hover:bg-blue-50 dark:hover:bg-neutral-800/50 transition-colors">
                                                <td className="py-2.5 px-3 font-bold text-neutral-900 dark:text-neutral-100">{row.name}</td>
                                                <td className="py-2.5 px-3 text-[10px] text-neutral-500 font-bold">{row.category}</td>
                                                <td className="py-2.5 px-3 text-center font-mono font-black text-blue-600 bg-blue-500/5">{row.quantity}</td>
                                                <td className="py-2.5 px-3 text-center font-mono text-[10px] font-bold text-neutral-500">{share}%</td>
                                                <td className="py-2.5 px-3 text-right font-mono font-black text-green-600 dark:text-green-400">₹{row.revenue}</td>
                                              </tr>
                                            );
                                          })}
                                        </tbody>
                                        <tfoot className="sticky bottom-0 bg-neutral-100 dark:bg-neutral-800 border-t-2 border-neutral-300 dark:border-neutral-700">
                                          <tr>
                                            <td colSpan={2} className="py-3 px-3 font-black text-right uppercase text-neutral-800 dark:text-neutral-200 text-[11px]">
                                              {reportCategoryFilter === 'All' ? 'कुल बिक्री (All Items) :' : `${reportCategoryFilter} Total :`}
                                            </td>
                                            <td className="py-3 px-3 text-center font-mono font-black text-blue-600 text-sm">
                                              {displayedItemSales.reduce((sum, item) => sum + item.quantity, 0)}
                                            </td>
                                            <td className="py-3 px-3 text-center text-[10px] font-black text-neutral-500">100%</td>
                                            <td className="py-3 px-3 text-right font-mono font-black text-green-600 dark:text-green-400 text-sm">
                                              ₹{fmtAmt(displayedItemSales.reduce((sum, item) => sum + item.revenue, 0))}
                                            </td>
                                          </tr>
                                        </tfoot>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* SMART SALES GRAPH: HOURLY FOR TODAY/YESTERDAY, DAILY FOR MULTI-DAY */}
                            {(reportFilter === 'today' || reportFilter === 'yesterday') ? (
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-6 rounded-3xl shadow-sm">
                                <div className="flex justify-between items-center mb-6">
                                  <div>
                                    <h3 className="text-sm font-black uppercase text-blue-600 flex items-center gap-2">
                                      <Clock size={18} /> Hourly Sales Graph (सुबह 8 से रात 11 बजे तक)
                                    </h3>
                                    <p className="text-[10px] text-neutral-500 font-bold mt-1">किस घंटे में कितनी सेल हुई</p>
                                  </div>
                                  <span className="text-xs font-mono font-black text-green-600 bg-green-500/10 px-2.5 py-1 rounded-lg">
                                    Peak: ₹{Math.max(...hourlyBuckets.map(b => b.total))}
                                  </span>
                                </div>
                                <div className="flex items-end gap-1.5 sm:gap-3 h-48 pt-8 border-b border-neutral-200 dark:border-neutral-800 pb-2 overflow-x-auto">
                                  {hourlyBuckets.map(b => {
                                    const maxH = Math.max(...hourlyBuckets.map(x => x.total));
                                    const hPct = maxH > 0 && b.total > 0 ? Math.max((b.total / maxH) * 100, 5) : 0;
                                    return (
                                      <div key={b.hr} className="flex-1 min-w-[26px] flex flex-col items-center gap-1.5 h-full justify-end group relative">
                                        <div className="opacity-0 group-hover:opacity-100 absolute -top-7 bg-black text-white text-[9px] font-mono font-black px-1.5 py-0.5 rounded whitespace-nowrap z-20">
                                          ₹{b.total} ({b.orders})
                                        </div>
                                        <div className="w-full h-full bg-neutral-100 dark:bg-neutral-800/60 rounded-t-lg flex items-end overflow-hidden">
                                          {b.total > 0 && <div className="w-full bg-gradient-to-t from-orange-600 to-amber-400 rounded-t-md" style={{ height: `${hPct}%` }} />}
                                        </div>
                                        <span className="text-[9px] font-bold text-neutral-500">{b.label}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : dailyTrendData.length > 0 && (
                              <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 p-6 rounded-3xl shadow-sm relative overflow-hidden">
                                <div className="flex justify-between items-center mb-8 relative z-10">
                                  <div>
                                    <h3 className="text-sm font-black uppercase text-blue-600 dark:text-blue-500 flex items-center gap-2">
                                      <SafeBarChart3 size={18} /> Sales Trend (बिक्री ग्राफ)
                                    </h3>
                                    <p className="text-[10px] text-neutral-500 font-bold mt-1">तारीख-वार कुल बिक्री</p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-[9px] font-black uppercase text-neutral-500">Highest Day</p>
                                    <span className="text-sm font-mono font-black text-green-600 dark:text-green-400 bg-green-500/10 px-2 py-1 rounded-lg border border-green-500/20 shadow-sm">
                                      ₹{Math.max(...dailyTrendData.map(d => d.total))}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-end gap-2 sm:gap-3 h-56 relative z-10 pt-12 border-b border-neutral-200 dark:border-neutral-800 pb-2 overflow-x-auto scrollbar-hide">
                                  {dailyTrendData.map((day, idx) => {
                                    const maxVal = Math.max(...dailyTrendData.map(d => d.total));
                                    const barHeight = maxVal > 0 && day.total > 0 ? Math.max((day.total / maxVal) * 100, 3) : 0;
                                    const todayDateStr = `${String(new Date().getDate()).padStart(2, '0')} ${new Date().toLocaleString('default', { month: 'short' })}`;
                                    const isToday = day.date === todayDateStr;
                                    return (
                                      <div key={idx} className="flex flex-col items-center gap-2 group h-full justify-end min-w-[32px] sm:min-w-[44px] relative">
                                        <div className="opacity-0 group-hover:opacity-100 transition-all duration-300 flex flex-col items-center pointer-events-none absolute -top-8 z-20">
                                          <span className="bg-neutral-900 dark:bg-white text-white dark:text-black text-[10px] font-mono font-black px-2 py-1 rounded-lg shadow-lg whitespace-nowrap">
                                            ₹{day.total}
                                          </span>
                                        </div>
                                        <div className="w-full h-full bg-neutral-100 dark:bg-neutral-800/60 rounded-t-xl relative flex items-end justify-center overflow-hidden border border-neutral-200 dark:border-neutral-700/50">
                                          {day.total > 0 ? (
                                            <div className={`w-full rounded-t-lg transition-all duration-1000 ${isToday ? 'bg-gradient-to-t from-green-600 to-emerald-400' : 'bg-gradient-to-t from-blue-600 to-cyan-400'}`} style={{ height: `${barHeight}%` }}></div>
                                          ) : (
                                            <div className="text-[8px] text-neutral-400 font-bold mb-2">₹0</div>
                                          )}
                                        </div>
                                        <span className={`text-[10px] font-bold whitespace-nowrap ${isToday ? 'text-green-600 dark:text-green-400 font-black' : 'text-neutral-600 dark:text-neutral-400'}`}>
                                          {isToday ? 'Today' : day.date}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })()
                )}
                {/* ========================================= */}
                {/* 3. CRM ANALYTICS VIEW */}
                {/* ========================================= */}
                {dashboardSubTab === 'crm_analytics' && (
                  (() => {
                    const totalCust = allCustomers.length;
                    let totalGamerRevenue = 0; let gamersCount = 0; let returningGamersCount = 0;
                    let totalAOV_Revenue = 0; let totalAOV_Visits = 0;
                    
                    // 👉 NEW: Arrays instead of just counters
                    const vipList: any[] = [];
                    const regularList: any[] = [];
                    const atRiskList: any[] = [];
                    const sleepingList: any[] = [];
                    
                    let newCustomers7Days = 0;
                    
                   const fomoCustomers: any[] = [];
                                const acqTrend = { 6: 0, 5: 0, 4: 0, 3: 0, 2: 0, 1: 0, 0: 0 };
                                const retTrend = { 6: 0, 5: 0, 4: 0, 3: 0, 2: 0, 1: 0, 0: 0 }; // 👉 NEW: Regular/Returning Trend
                                
                                // ✅ FIX: सही कैलेंडर दिन (Midnight) से समय गिनना
                                const todayMidnight = new Date();
                                todayMidnight.setHours(0, 0, 0, 0);

                                allCustomers.forEach(c => {
                                  const lastActDate = c.lastActive?.toDate ? c.lastActive.toDate() : new Date(c.lastActive || 0);
                                  const lastActMidnight = new Date(lastActDate);
                                  lastActMidnight.setHours(0, 0, 0, 0);
                                  
                                  const daysSince = Math.round((todayMidnight.getTime() - lastActMidnight.getTime()) / (1000 * 3600 * 24));
                                  
                                  const visits = c.totalVisits || 0;
                                  const spent = c.totalSpent || 0;

                                  totalAOV_Revenue += spent;
                                  totalAOV_Visits += visits;

                                  const isGamer = c.lastPrizeWon || c.lastCatchGameScore !== undefined || (c.gamePoints && c.gamePoints > 0);
                                  if (isGamer) {
                                    gamersCount++;
                                    totalGamerRevenue += spent;
                                    if (visits > 1) returningGamersCount++;
                                  }

                                  const isVip = spent >= 5000 || visits >= 10;
                                  if (isVip) vipList.push(c);
                                  else if (daysSince > 30) sleepingList.push(c);
                                  else if (daysSince >= 15 && daysSince <= 30) atRiskList.push(c);
                                  else regularList.push(c);
                                  
                                  // ✅ FIX: Loyverse से इम्पोर्ट हुए ग्राहकों को झूठा (Fake) "New Customer" बनने से रोकना
                                  const isRealNewCustomer = !c.isImported || (c.isImported && c.lastBillNumber);
                                  
                                  // 👉 FIX: ग्राफ़ के लिए New और Regular दोनों को गिनें
                                  if (daysSince >= 0 && daysSince <= 6) {
                                    if (visits === 1 && isRealNewCustomer) {
                                      newCustomers7Days++;
                                      acqTrend[daysSince as keyof typeof acqTrend]++;
                                    } else if (visits > 1) {
                                      retTrend[daysSince as keyof typeof retTrend]++;
                                    }
                                  }

                                  if ((c.points > 40 || c.gamePoints > 40) && daysSince >= 15) {
                                    fomoCustomers.push({ ...c, daysSince });
                                  }
                                });


                    const aov = totalAOV_Visits > 0 ? Math.round(totalAOV_Revenue / totalAOV_Visits) : 0;
                    const gamerRetentionPct = gamersCount > 0 ? Math.round((returningGamersCount / gamersCount) * 100) : 0;
                    fomoCustomers.sort((a, b) => ((b.points || 0) + (b.gamePoints || 0)) - ((a.points || 0) + (a.gamePoints || 0)));

                    let totalMen = 0; let totalWomen = 0; let totalKids = 0; let totalGuests = 0;
                    let totalGuestRevenue = 0;

                    pastReceipts.forEach(o => {
                      if (o.status === 'completed' && o.guests && o.guests.total > 0) {
                        totalMen += (o.guests.men || 0);
                        totalWomen += (o.guests.women || 0);
                        totalKids += (o.guests.kids || 0);
                        totalGuests += (o.guests.total || 0);
                        totalGuestRevenue += (Number(o.total) || 0);
                      }
                    });
                    const avgPerHead = totalGuests > 0 ? Math.round(totalGuestRevenue / totalGuests) : 0;
                    
                    const hourCounts: { [key: number]: number } = {};
                    pastReceipts.forEach(o => {
                      if (o.status === 'completed') {
                        const d = o.timestamp?.toDate ? o.timestamp.toDate() : new Date(o.timestamp || Date.now());
                        const h = d.getHours();
                        hourCounts[h] = (hourCounts[h] || 0) + 1;
                      }
                    });
                    const sortedHours = Object.entries(hourCounts).sort((a: any, b: any) => b[1] - a[1]).slice(0, 2);
                    const peakHoursText = sortedHours.length > 0 
                      ? sortedHours.map(([h]) => { const hr = parseInt(h); return `${hr % 12 || 12} ${hr >= 12 ? 'PM' : 'AM'}`; }).join(' & ') 
                      : 'Load Receipts First';

                    const vipPct = totalCust > 0 ? (vipList.length / totalCust) * 100 : 0;
                    const regPct = totalCust > 0 ? (regularList.length / totalCust) * 100 : 0;
                    const riskPct = totalCust > 0 ? (atRiskList.length / totalCust) * 100 : 0;
                    const donutGradient = `conic-gradient(#eab308 0% ${vipPct}%, #10b981 ${vipPct}% ${vipPct + regPct}%, #f97316 ${vipPct + regPct}% ${vipPct + regPct + riskPct}%, #ef4444 ${vipPct + regPct + riskPct}% 100%)`;

                    return (
                      <div className="max-w-7xl mx-auto space-y-6 pb-10">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                          <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 border border-blue-200 dark:border-blue-800/50 p-4 rounded-2xl shadow-sm">
                            <p className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 flex items-center gap-1"><IndianRupee size={12}/> Average Order Value</p>
                            <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-1">₹{aov}</p>
                            <p className="text-[9px] text-blue-700 dark:text-blue-300 font-bold mt-1">औसत प्रति ग्राहक खर्च (AOV)</p>
                          </div>
                          <div className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-800/20 border border-purple-200 dark:border-purple-800/50 p-4 rounded-2xl shadow-sm">
                            <p className="text-[10px] font-black uppercase text-purple-600 dark:text-purple-400 flex items-center gap-1"><Gamepad2 size={12}/> Gamification ROI</p>
                            <div className="flex items-end justify-between mt-1">
                               <p className="text-xl font-black font-mono text-neutral-900 dark:text-white">₹{totalGamerRevenue}</p>
                               <span className="text-[10px] font-black text-purple-700 bg-purple-200 dark:bg-purple-900 px-2 py-0.5 rounded">{gamerRetentionPct}% Retained</span>
                            </div>
                            <p className="text-[9px] text-purple-700 dark:text-purple-300 font-bold mt-1">गेम खेलने वालों ने खर्च किए</p>
                          </div>
                          <div className="bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-800/20 border border-amber-200 dark:border-amber-800/50 p-4 rounded-2xl shadow-sm">
                            <p className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1"><Clock size={12}/> Best Visiting Hours</p>
                            <p className="text-xl font-black font-mono text-neutral-900 dark:text-white mt-1">{peakHoursText}</p>
                            <p className="text-[9px] text-amber-700 dark:text-amber-300 font-bold mt-1">सबसे ज़्यादा भीड़ का समय</p>
                            <button onClick={() => { if(pastReceipts.length === 0) fetchPastReceipts(); else toast.success("Data Analyzed!"); }} className="text-[9px] font-black uppercase mt-1 text-amber-600 underline cursor-pointer">Analyze Receipts</button>
                          </div>
                          <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-900/20 dark:to-emerald-800/20 border border-emerald-200 dark:border-emerald-800/50 p-4 rounded-2xl shadow-sm">
                            <p className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1"><SafeUserPlus size={12}/> Fresh Customers</p>
                            <p className="text-2xl font-black font-mono text-neutral-900 dark:text-white mt-1">+{newCustomers7Days}</p>
                            <p className="text-[9px] text-emerald-700 dark:text-emerald-300 font-bold mt-1">पिछले 7 दिनों में पहली बार आए</p>
                          </div>
                        </div>

                        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/10 dark:to-indigo-900/10 border border-blue-200 dark:border-blue-800/30 p-5 rounded-3xl mt-4 mb-4 shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-4">
                          <div>
                            <h3 className="text-sm font-black uppercase text-blue-700 dark:text-blue-500 flex items-center gap-1.5">
                              👥 Guest Demographics & Footfall
                            </h3>
                            <p className="text-[10px] text-blue-700/70 dark:text-blue-400/70 font-bold mt-1">
                              कैफे में आने वाले लोगों का रिकॉर्ड
                            </p>
                          </div>
                          <div className="flex gap-2 sm:gap-4 items-center bg-white dark:bg-neutral-900 p-3 rounded-2xl shadow-sm border border-neutral-100 dark:border-neutral-800 overflow-x-auto no-scrollbar">
                            <div className="text-center px-2 border-r border-neutral-200 dark:border-neutral-700">
                              <p className="text-[10px] font-black uppercase text-neutral-500">👨 Men</p>
                              <p className="text-lg font-black font-mono text-neutral-800 dark:text-neutral-200">{totalMen}</p>
                            </div>
                            <div className="text-center px-2 border-r border-neutral-200 dark:border-neutral-700">
                              <p className="text-[10px] font-black uppercase text-neutral-500">👩 Women</p>
                              <p className="text-lg font-black font-mono text-neutral-800 dark:text-neutral-200">{totalWomen}</p>
                            </div>
                            <div className="text-center px-2 border-r border-neutral-200 dark:border-neutral-700">
                              <p className="text-[10px] font-black uppercase text-neutral-500">👶 Kids</p>
                              <p className="text-lg font-black font-mono text-neutral-800 dark:text-neutral-200">{totalKids}</p>
                            </div>
                            <div className="text-center px-2">
                              <p className="text-[10px] font-black uppercase text-purple-600">Total</p>
                              <p className="text-lg font-black font-mono text-purple-600">{totalGuests}</p>
                            </div>
                            <div className="bg-blue-100 dark:bg-blue-900/30 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800/50 text-center ml-2">
                              <p className="text-[10px] font-black uppercase text-blue-700 dark:text-blue-400">Avg / Head</p>
                              <p className="text-lg font-black font-mono text-blue-600 dark:text-blue-400">₹{avgPerHead}</p>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl p-5 shadow-sm flex flex-col items-center">
                            <div className="w-full flex justify-between items-center mb-6 border-b border-neutral-100 dark:border-neutral-800 pb-2">
                               <h3 className="text-xs font-black uppercase text-neutral-600 dark:text-neutral-400">RFM Customer Segments</h3>
                               <button className="text-[9px] bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded font-bold uppercase text-neutral-500">Auto-Sorted</button>
                            </div>
                            <div className="w-40 h-40 rounded-full relative shadow-lg ring-4 ring-neutral-50 dark:ring-neutral-950 flex items-center justify-center" style={{ background: donutGradient }}>
                              <div className="w-24 h-24 bg-white dark:bg-neutral-900 rounded-full flex flex-col items-center justify-center shadow-inner">
                                <span className="text-xl font-black text-neutral-900 dark:text-white">{totalCust}</span>
                              </div>
                            </div>
                            <div className="mt-6 w-full grid grid-cols-2 gap-3">
                              <div onClick={() => { setSelectedSegmentTitle('VIP (👑)'); setSelectedSegmentCustomers(vipList); setIsSegmentModalOpen(true); }} className="bg-yellow-50 dark:bg-yellow-900/10 p-2 rounded-xl text-center border border-yellow-100 dark:border-yellow-900/50 cursor-pointer hover:bg-yellow-100 dark:hover:bg-yellow-900/30 transition-colors">
                                <p className="text-[10px] font-bold text-yellow-600">VIP (👑)</p>
                                <p className="text-sm font-black font-mono text-yellow-700">{vipList.length}</p>
                              </div>
                              <div onClick={() => { setSelectedSegmentTitle('Regular (🌟)'); setSelectedSegmentCustomers(regularList); setIsSegmentModalOpen(true); }} className="bg-green-50 dark:bg-green-900/10 p-2 rounded-xl text-center border border-green-100 dark:border-green-900/50 cursor-pointer hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors">
                                <p className="text-[10px] font-bold text-green-600">Regular (🌟)</p>
                                <p className="text-sm font-black font-mono text-green-700">{regularList.length}</p>
                              </div>
                              <div onClick={() => { setSelectedSegmentTitle('At-Risk (⚠️)'); setSelectedSegmentCustomers(atRiskList); setIsSegmentModalOpen(true); }} className="bg-orange-50 dark:bg-orange-900/10 p-2 rounded-xl text-center border border-orange-100 dark:border-orange-900/50 cursor-pointer hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors">
                                <p className="text-[10px] font-bold text-orange-600">At-Risk (⚠️)</p>
                                <p className="text-sm font-black font-mono text-orange-700">{atRiskList.length}</p>
                              </div>
                              <div onClick={() => { setSelectedSegmentTitle('Sleeping (😴)'); setSelectedSegmentCustomers(sleepingList); setIsSegmentModalOpen(true); }} className="bg-red-50 dark:bg-red-900/10 p-2 rounded-xl text-center border border-red-100 dark:border-red-900/50 cursor-pointer hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors">
                                <p className="text-[10px] font-bold text-red-600">Sleeping (😴)</p>
                                <p className="text-sm font-black font-mono text-red-700">{sleepingList.length}</p>
                              </div>
                            </div>
                          </div>

                          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
                            <div className="flex justify-between items-start mb-4">
                              <div>
                                <h3 className="text-xs font-black uppercase text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">📈 Daily Footfall Trend</h3>
                                <p className="text-[10px] font-bold text-neutral-500 mt-1">पिछले 7 दिन: नए vs रेगुलर ग्राहक</p>
                              </div>
                              <div className="flex flex-col gap-1 items-end">
                                <span className="text-[9px] font-black text-blue-600 bg-blue-100 dark:bg-blue-900/30 px-2 py-0.5 rounded flex items-center gap-1"><div className="w-2 h-2 bg-blue-500 rounded-full"></div> Regular</span>
                                <span className="text-[9px] font-black text-pink-600 bg-pink-100 dark:bg-pink-900/30 px-2 py-0.5 rounded flex items-center gap-1"><div className="w-2 h-2 bg-pink-500 rounded-full"></div> New</span>
                              </div>
                            </div>
                            
                            <div className="flex items-end justify-between h-40 mt-auto border-b border-neutral-200 dark:border-neutral-800 pb-2 relative">
                              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-20 dark:opacity-10">
                                <div className="border-b border-neutral-400 w-full h-0"></div><div className="border-b border-neutral-400 w-full h-0"></div><div className="border-b border-neutral-400 w-full h-0"></div>
                              </div>
                              {[6,5,4,3,2,1,0].map(dayOffset => {
                                const newCount = acqTrend[dayOffset as keyof typeof acqTrend];
                                const retCount = retTrend[dayOffset as keyof typeof retTrend];
                                
                                const maxNew = Math.max(...Object.values(acqTrend));
                                const maxRet = Math.max(...Object.values(retTrend));
                                const maxCount = Math.max(maxNew, maxRet) || 1;
                                
                                const newHeightPct = (newCount / maxCount) * 100;
                                const retHeightPct = (retCount / maxCount) * 100;
                                const dLabel = dayOffset === 0 ? 'Today' : `${dayOffset}d ago`;
                                
                                return (
                                  <div key={dayOffset} className="flex flex-col items-center gap-2 group w-10 sm:w-14 h-full justify-end relative z-10">
                                    {/* Tooltip (Hover करने पर दोनों डेटा दिखाएगा) */}
                                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-12 bg-black dark:bg-white text-white dark:text-black text-[10px] font-black px-2 py-1.5 rounded-lg shadow-lg whitespace-nowrap pointer-events-none flex flex-col gap-0.5 items-center z-20">
                                      <span className="text-pink-400 dark:text-pink-600">{newCount} New</span>
                                      <span className="text-blue-400 dark:text-blue-600">{retCount} Regular</span>
                                    </div>
                                    
                                    {/* Double Bars (पास-पास 2 खंभे) */}
                                    <div className="flex items-end gap-0.5 w-full h-full justify-center">
                                      <div className="w-1/2 rounded-t-sm transition-all duration-700 bg-gradient-to-t from-blue-700 to-blue-400 shadow-sm" style={{ height: `${Math.max(retHeightPct, 4)}%` }}></div>
                                      <div className={`w-1/2 rounded-t-sm transition-all duration-700 shadow-sm ${dayOffset === 0 ? 'bg-gradient-to-t from-emerald-600 to-green-400' : 'bg-gradient-to-t from-purple-600 to-pink-400'}`} style={{ height: `${Math.max(newHeightPct, 4)}%` }}></div>
                                    </div>
                                    
                                    <p className={`text-[9px] font-bold ${dayOffset===0 ? 'text-green-600 font-black' : 'text-neutral-500'} truncate w-full text-center`}>{dLabel}</p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                           <div className="bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-900/10 dark:to-orange-900/10 border border-red-200 dark:border-red-800/30 rounded-3xl p-5 shadow-sm">
                             <div className="flex justify-between items-center border-b border-red-200 dark:border-red-800/50 pb-2 mb-3">
                               <h3 className="text-xs font-black uppercase text-red-600 dark:text-red-500 flex items-center gap-1.5"><Tag size={16}/> FOMO Marketing ⏳</h3>
                               <span className="text-[9px] bg-red-100 dark:bg-red-900/50 text-red-600 px-2 py-1 rounded font-black uppercase animate-pulse">{fomoCustomers.length} Risking Expiry</span>
                             </div>
                             <p className="text-[10px] font-bold text-red-800/70 dark:text-red-300/70 mb-3">
                               इन ग्राहकों के पास बहुत सारे पॉइंट्स जमा हैं, लेकिन ये काफी दिनों से कैफे नहीं आए हैं। इन्हें डराने (FOMO) वाला मैसेज भेजकर वापस बुलाएं!
                             </p>
                             <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                               {fomoCustomers.length === 0 ? (
                                 <p className="text-xs text-neutral-500 py-6 text-center font-bold">कोई भी पॉइंट्स खतरे में नहीं हैं।</p>
                               ) : (
                                 fomoCustomers.slice(0, 10).map((c, idx) => {
                                   const msg = `Hi ${c.name}, आपके ${storeNameConfig || 'Bum Bum Cafe'} के ⭐ ${c.points || c.gamePoints} Points एक्सपायर होने वाले हैं! 😱 आज ही आएं और अपना बिल कम करवाएं या फ्री आइटम पाएं।`;
                                   return (
                                     <div key={idx} className="flex justify-between items-center bg-white dark:bg-neutral-800 p-2.5 rounded-xl border border-red-100 dark:border-red-900/30 shadow-sm">
                                       <div>
                                         <p className="font-bold text-xs text-neutral-900 dark:text-white uppercase">{c.name}</p>
                                         <p className="text-[10px] font-black text-red-600 dark:text-red-400 mt-0.5">⭐ {c.points || c.gamePoints} Pts • {c.daysSince} days ago</p>
                                       </div>
                                       <button onClick={() => window.open(`https://wa.me/91${String(c.phone || c.id).replace(/\D/g,'')}?text=${encodeURIComponent(msg)}`, '_blank')} className="bg-red-500 hover:bg-red-600 text-white px-3 py-1.5 rounded-lg text-[10px] font-black uppercase shadow-sm flex items-center gap-1">
                                          <SafeSend size={12}/> Alert
                                       </button>
                                     </div>
                                   );
                                 })
                               )}
                             </div>
                           </div>

                           <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl p-5 shadow-sm flex flex-col">
                             <div className="flex justify-between items-center border-b border-neutral-100 dark:border-neutral-800 pb-2 mb-3">
                               <h3 className="text-xs font-black uppercase text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">⭐ Customer Feedback Center</h3>
                               <span className="text-[9px] bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded font-bold text-neutral-500">Auto-Linked via WhatsApp</span>
                             </div>
                             <p className="text-[10px] font-bold text-neutral-500 mb-4">
                               जो बिल आप WhatsApp पर भेजते हैं, उसमें अब एक "Feedback Link" जाता है। अगर ग्राहक "Bad 🔴" पर क्लिक करता है, तो वो मैसेज सीधा आपके WhatsApp पर आएगा।
                             </p>
                             <div className="flex-1 flex flex-col justify-center items-center bg-neutral-50 dark:bg-neutral-800/30 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 p-4 text-center">
                                <div className="flex gap-4 text-3xl mb-3 opacity-80">
                                   <span>🟢</span><span>🟡</span><span>🔴</span>
                                </div>
                                <p className="text-sm font-black text-neutral-700 dark:text-neutral-300">Sentiment Tracking Active</p>
                                <p className="text-[10px] text-neutral-500 font-bold mt-2">
                                   अगर कोई ग्राहक शिकायत करे, तो Google Maps पर खराब रिव्यु डालने से पहले उसे कॉल करके मना लें (Damage Control)।
                                </p>
                             </div>
                           </div>
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            )}
           {/* TAB 8: SETTINGS (CORE CONFIGURATIONS ONLY) */}
            {activeTab === 'settings' && (
              <div className="flex-1 p-6 lg:p-10 h-full overflow-y-auto bg-[#f4f5f7] dark:bg-[#121212]">
                <div className="max-w-6xl mx-auto space-y-8 pb-10">
                  <div className="mb-8 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                    <h2 className="text-2xl font-black uppercase text-neutral-900 dark:text-white flex items-center gap-2">
                      <Settings size={28} className="text-neutral-500" /> Core Settings
                    </h2>
                    <p className="text-sm text-neutral-500 font-bold mt-1">Manage POS configuration, store identity, and UI preferences.</p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 rounded-3xl shadow-sm space-y-6">
                      <h3 className="text-sm font-black uppercase text-neutral-800 dark:text-neutral-200 border-b border-neutral-100 dark:border-neutral-800 pb-3 flex items-center gap-2">
                        <Receipt size={18} className="text-orange-500"/> Billing & Payments
                      </h3>
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase text-neutral-500">Next Bill / Invoice Number:</p>
                        <div className="flex gap-2">
                          <input type="number" value={manualInvoiceCounterInput} onChange={e => setManualInvoiceCounterInput(e.target.value)} className="flex-1 bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-3 py-2.5 text-sm font-mono outline-none" />
                         <button onClick={async () => {
  const num = parseInt(manualInvoiceCounterInput, 10);
  if (!isNaN(num) && num >= 1) {
    localStorage.setItem("bb_pos_local_bill_counter_pc", String(num - 1));
    if (navigator.onLine) {
      await setDoc(doc(db, "settings", "counters"), { lastBillNumber: num - 1, updatedAt: new Date() }, { merge: true });
    }
    toast.success(`अगला बिल #${num} से शुरू होगा! ✅`);
  }
}} className="bg-orange-600 text-white px-5 rounded-xl text-xs font-black uppercase">Set</button>
                        </div>
                      </div>
                      <div className="space-y-3 pt-2">
                        <div className="flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                          <p className="text-xs font-bold uppercase text-neutral-700 dark:text-neutral-300">Enable GST (टैक्स):</p>
                         <button onClick={() => { const newVal = !gstEnabled; setGstEnabled(newVal); localStorage.setItem("bb_pos_gst_enabled_pc", String(newVal)); updateGlobalPosConfig({ gstEnabled: newVal }); toast.success(newVal ? `GST Enabled!` : "GST Disabled!"); }} className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${gstEnabled ? 'bg-green-500' : 'bg-neutral-300 dark:bg-neutral-700'}`}>
                            <div className={`bg-white w-4 h-4 rounded-full transform transition-transform ${gstEnabled ? 'translate-x-6' : ''}`}></div>
                          </button>
                        </div>
                        {gstEnabled && (
                          <div className="flex gap-2">
                            <input type="number" value={gstRate} onChange={e => { const rate = Number(e.target.value); setGstRate(rate); localStorage.setItem("bb_pos_gst_rate_pc", String(rate)); updateGlobalPosConfig({ gstRate: rate }); }} placeholder="GST %" className="flex-1 bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-3 py-2.5 text-sm font-mono outline-none" />
                            <span className="bg-neutral-200 dark:bg-neutral-700 px-4 py-2.5 rounded-xl text-xs font-black uppercase">% Rate</span>
                          </div>
                        )}
                      </div>
                      <div className="flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                        <p className="text-xs font-bold uppercase text-neutral-700 dark:text-neutral-300">Cash Change Calculator:</p>
                        <button onClick={() => { const newVal = !cashTenderEnabled; setCashTenderEnabled(newVal); localStorage.setItem("bb_pos_cash_tender_enabled_pc", String(newVal)); }} className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${cashTenderEnabled ? 'bg-green-500' : 'bg-neutral-300 dark:bg-neutral-700'}`}>
                          <div className={`bg-white w-4 h-4 rounded-full transform transition-transform ${cashTenderEnabled ? 'translate-x-6' : ''}`}></div>
                        </button>
                      </div>
                       <div className="space-y-2 pt-2">
                        <p className="text-xs font-bold uppercase text-neutral-500">Dynamic UPI ID (QR Code):</p>
                        <div className="flex gap-2">
                          <input type="text" value={upiIdConfig} onChange={e => setUpiIdConfig(e.target.value)} className="flex-1 bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-3 py-2.5 text-sm font-mono outline-none" />
                         <button onClick={() => { localStorage.setItem("bb_pos_upi_id", upiIdConfig); updateGlobalPosConfig({ upiIdConfig }); toast.success("UPI ID Synced Across All Devices!"); }} className="bg-blue-600 text-white px-5 rounded-xl text-xs font-black uppercase">Save</button>
                        </div>
                      </div>
                      <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                        <p className="text-xs font-bold uppercase text-orange-600">🎯 Sales Targets (Monthly / Daily ₹):</p>
                        <div className="flex gap-2">
                          <input type="number" value={targetMonthInput} onChange={e => setTargetMonthInput(e.target.value)} placeholder="Monthly ₹" className="flex-1 bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none" />
                          <input type="number" value={targetDailyInput} onChange={e => setTargetDailyInput(e.target.value)} placeholder="Daily ₹" className="w-28 bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none" />
                          <button onClick={() => {
                            const mVal = Number(targetMonthInput) || 150000;
                            const dVal = Number(targetDailyInput) || 5000;
                            setMonthlySalesTarget(mVal);
                            setDailySalesTarget(dVal);
                            localStorage.setItem("bb_pos_monthly_target", String(mVal));
                            localStorage.setItem("bb_pos_daily_target", String(dVal));
                            updateGlobalPosConfig({ monthlySalesTarget: mVal, dailySalesTarget: dVal });
                            toast.success("Sales Targets Synced Across All Devices! 🎯");
                          }} className="bg-orange-600 text-white px-4 rounded-xl text-xs font-black uppercase">Save</button>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 rounded-3xl shadow-sm space-y-6">
                      <h3 className="text-sm font-black uppercase text-neutral-800 dark:text-neutral-200 border-b border-neutral-100 dark:border-neutral-800 pb-3 flex items-center gap-2">
                        <Layers size={18} className="text-blue-500"/> Store Profile
                      </h3>
                      <div className="space-y-3">
                        <p className="text-xs font-bold uppercase text-neutral-500">Store Identity (बिल पर छपने वाला नाम व पता):</p>
                        <div className="flex flex-col gap-3">
                         <input type="text" value={storeNameConfig} onChange={handleTitleCaseChange(setStoreNameConfig)} className="w-full bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-4 py-2.5 text-sm font-black outline-none" />
<textarea rows={2} value={storeAddressConfig} onChange={handleTitleCaseChange(setStoreAddressConfig)} className="w-full bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-4 py-2.5 text-xs font-bold outline-none resize-none" />
                          <div className="flex gap-2">
                            <input type="text" value={storePhoneConfig} onChange={e => setStorePhoneConfig(e.target.value)} className="flex-1 bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-4 py-2.5 text-sm font-mono font-bold outline-none" />
                            <button onClick={() => { localStorage.setItem("bb_pos_store_name", storeNameConfig); localStorage.setItem("bb_pos_store_address", storeAddressConfig); localStorage.setItem("bb_pos_store_phone", storePhoneConfig); updateGlobalPosConfig({ storeNameConfig, storeAddressConfig, storePhoneConfig }); toast.success("Store Profile Synced! ✅"); }} className="bg-blue-600 text-white px-6 rounded-xl text-xs font-black uppercase">Update</button>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2 pt-4 border-t border-neutral-100 dark:border-neutral-800">
                        <p className="text-xs font-bold uppercase text-neutral-500">Owner WhatsApp (For EOD Report):</p>
                        <div className="flex gap-2">
                          <input type="text" value={ownerPhoneConfig} onChange={e => setOwnerPhoneConfig(e.target.value)} className="flex-1 bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800 rounded-xl px-4 py-2.5 text-sm font-mono outline-none" />
                         <button onClick={() => { localStorage.setItem("bb_pos_owner_phone", ownerPhoneConfig); updateGlobalPosConfig({ ownerPhoneConfig }); toast.success("Synced!"); }} className="bg-green-600 text-white px-5 rounded-xl text-xs font-black uppercase">Save</button>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 rounded-3xl shadow-sm lg:col-span-2 space-y-6">
                      <h3 className="text-sm font-black uppercase text-neutral-800 dark:text-neutral-200 border-b border-neutral-100 dark:border-neutral-800 pb-3 flex items-center gap-2">
                        <Gamepad2 size={18} className="text-purple-500"/> Experience & Interface
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                          <div><p className="text-xs font-bold uppercase text-purple-600 dark:text-purple-400">Active Customer Game:</p></div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {['Ludo', 'SpinGame', 'CatchGame', 'FruitNinja', 'MemoryGame', 'Cafe2048', 'HungrySnake'].map(game => (
                              <button 
                                key={game} 
                                onClick={() => handleToggleGame(game)} 
                                className={`py-2 px-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                                  activeGameType === game 
                                    ? 'bg-purple-600 text-white shadow-lg ring-2 ring-purple-400 font-black' 
                                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                                }`}
                              >
                                {game === 'Ludo' ? '🎲 Ludo' : game}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-3">
                          <p className="text-xs font-bold uppercase text-neutral-500">UI Display Theme:</p>
                          <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-xl max-w-[300px]">
                            <button onClick={() => { setThemeMode('light'); localStorage.setItem("bb_pos_theme_pc", 'light'); }} className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase transition-all ${themeMode === 'light' ? 'bg-white text-orange-600 shadow' : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'}`}>☀️ Light</button>
                            <button onClick={() => { setThemeMode('dark'); localStorage.setItem("bb_pos_theme_pc", 'dark'); }} className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase transition-all ${themeMode === 'dark' ? 'bg-neutral-900 text-amber-400 shadow' : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'}`}>🌙 Dark</button>
                            <button onClick={() => { setThemeMode('auto'); localStorage.setItem("bb_pos_theme_pc", 'auto'); }} className={`flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase transition-all ${themeMode === 'auto' ? 'bg-white dark:bg-neutral-700 text-blue-600 dark:text-blue-400 shadow' : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'}`}>⚙️ Auto</button>
                          </div>
                        </div>
                      </div>
                    </div>
                    {/* 👉 NEW: STAFF MANAGEMENT SECTION */}
                    <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-6 rounded-3xl shadow-sm lg:col-span-2 space-y-4">
                      <div className="flex justify-between items-center border-b border-neutral-100 dark:border-neutral-800 pb-3">
                        <h3 className="text-sm font-black uppercase text-neutral-800 dark:text-neutral-200 flex items-center gap-2">
                          <SafeUserPlus size={18} className="text-green-500"/> Staff & Role Management (स्टाफ)
                        </h3>
                        <button onClick={() => { setEditStaffId(null); setStaffFormName(''); setStaffFormPin(''); setStaffFormRole('cashier'); setIsStaffModalOpen(true); }} className="bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase shadow-sm flex items-center gap-1">
                          + Add Staff
                        </button>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {staffList.length === 0 ? (
                          <p className="text-xs text-neutral-500 col-span-full py-4 text-center">अभी तक कोई स्टाफ नहीं जोड़ा गया है।</p>
                        ) : (
                          staffList.map(staff => (
                            <div key={staff.id} className="border border-neutral-200 dark:border-neutral-700 p-4 rounded-2xl flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 hover:border-green-500 transition-colors">
                              <div>
                                <p className="font-black text-sm text-neutral-900 dark:text-white uppercase">{staff.name}</p>
                                <p className="text-[10px] text-neutral-500 font-mono mt-0.5">Login PIN: <span className="font-black text-neutral-800 dark:text-neutral-300">{staff.pin}</span></p>
                                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded mt-2 inline-block shadow-sm border ${
                                  staff.role === 'admin' ? 'bg-purple-100 text-purple-700 border-purple-200' : 
                                  staff.role === 'captain' ? 'bg-blue-100 text-blue-700 border-blue-200' : 
                                  staff.role === 'delivery' ? 'bg-orange-100 text-orange-700 border-orange-200' : 
                                  'bg-green-100 text-green-700 border-green-200'
                                }`}>
                                  {staff.role}
                                </span>
                              </div>
                              <div className="flex flex-col gap-2">
                                <button onClick={() => { setEditStaffId(staff.id); setStaffFormName(staff.name); setStaffFormPin(staff.pin); setStaffFormRole(staff.role); setIsStaffModalOpen(true); }} className="p-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg shadow-sm hover:text-blue-600">
                                  <SafeEdit3 size={14}/>
                                </button>
                                <button onClick={() => handleDeleteStaff(staff.id, staff.name)} className="p-2 bg-red-50 dark:bg-red-900/20 text-red-600 border border-red-100 dark:border-red-800/50 rounded-lg shadow-sm hover:bg-red-500 hover:text-white transition-colors">
                                  <SafeTrash2 size={14}/>
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                  </div>
                </div>
              </div>
            )}

            {/* TAB 10: STAFF & SALARY MANAGEMENT */}
            {activeTab === 'staff_mgmt' && currentUser?.role === 'admin' && (
              <div className="flex-1 p-6 h-full overflow-y-auto bg-[#f4f5f7] dark:bg-[#121212]">
                <div className="max-w-5xl mx-auto">
                  <StaffManagement currentUser={currentUser} />
                </div>
              </div>
            )}

          </main>
        </>
      )}

      {/* POPUP: HELP & SHORTCUTS [F1] */}
      <AnimatePresence>
        {isHelpModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-2xl w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <h3 className="font-black text-lg uppercase text-orange-600 flex items-center gap-2">
                  <SafeHelpCircle size={22} /> Keyboard Shortcuts (शॉर्टकट्स)
                </h3>
                <button onClick={() => setIsHelpModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white transition-colors">
                  <X size={24} />
                </button>
              </div>
              
              <div className="overflow-y-auto pr-2 space-y-4 text-sm flex-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2 bg-neutral-50 dark:bg-neutral-800/50 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-800">
                    <h4 className="font-black text-neutral-500 uppercase text-[10px] border-b border-neutral-200 dark:border-neutral-700 pb-2 mb-2 tracking-wider">⚡ Navigation & Search</h4>
                    <p className="flex justify-between"><strong className="text-orange-600">F1</strong> <span>Help / Shortcuts</span></p>
                    <p className="flex justify-between"><strong className="text-orange-600">F2</strong> <span>Item Search (बिलिंग)</span></p>
                    <p className="flex justify-between"><strong className="text-orange-600">F4</strong> <span>Sales Report (बिक्री)</span></p>
                    <p className="flex justify-between"><strong className="text-orange-600">F5</strong> <span>Search Customer (ग्राहक)</span></p>
                    <p className="flex justify-between"><strong className="text-orange-600">F6</strong> <span>Daily Bills (सेटलमेंट)</span></p>
                    <p className="flex justify-between"><strong className="text-orange-600">F11</strong> <span>Customers Profile</span></p>
                  </div>
                  <div className="space-y-2 bg-neutral-50 dark:bg-neutral-800/50 p-4 rounded-2xl border border-neutral-100 dark:border-neutral-800">
                    <h4 className="font-black text-neutral-500 uppercase text-[10px] border-b border-neutral-200 dark:border-neutral-700 pb-2 mb-2 tracking-wider">🛒 Billing Actions</h4>
                    <p className="flex justify-between"><strong className="text-green-600">F3</strong> <span>Smart Hold (होल्ड / लिस्ट)</span></p>
                    <p className="flex justify-between"><strong className="text-green-600">F7</strong> <span>Save Table & Print KOT</span></p>
                    <p className="flex justify-between"><strong className="text-green-600">F8</strong> <span>Discount (छूट)</span></p>
                    <p className="flex justify-between"><strong className="text-green-600">F9</strong> <span>Checkout & Print Bill</span></p>
                    <p className="flex justify-between"><strong className="text-green-600">F10</strong> <span>Cash Tendered (कैश वापसी)</span></p>
                    <p className="flex justify-between"><strong className="text-green-600">F12</strong> <span>Order Type (Pickup/Table)</span></p>
                  </div>
                </div>
                <div className="bg-amber-50 dark:bg-amber-500/10 p-4 rounded-2xl border border-amber-200 dark:border-amber-500/30 mt-2">
                  <h4 className="font-black text-amber-600 dark:text-amber-400 uppercase text-[10px] mb-2 tracking-wider">💡 Smart Tricks</h4>
                  <ul className="list-disc pl-5 space-y-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300">
                    <li><strong className="text-amber-700 dark:text-amber-300">Qty * Code :</strong> आइटम सर्च में <code>3*101</code> टाइप करके Enter दबाएं, 101 कोड वाले 3 आइटम कार्ट में जुड़ जाएंगे।</li>
                    <li><strong className="text-amber-700 dark:text-amber-300">Delete :</strong> पूरा कार्ट एक झटके में खाली करने के लिए।</li>
                    <li><strong className="text-amber-700 dark:text-amber-300">Esc :</strong> कोई भी पॉपअप बंद करें और वापस बिलिंग पर जाएं।</li>
                  </ul>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      {/* POPUP: KEYBOARD VARIATION MODAL (TAB TO SELECT, ENTER TO ADD) */}
      <AnimatePresence>
        {isVariationModalOpen && selectedProductForVariation && (
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <div>
                  <h3 className="font-black text-sm uppercase text-orange-600">{selectedProductForVariation.name}</h3>
                  <p className="text-[10px] text-neutral-500">[Tab] से साइज़ चुनें व [Enter] दबाएँ</p>
                </div>
                <button onClick={() => setIsVariationModalOpen(false)} className="text-neutral-500"><X size={18} /></button>
              </div>

              {selectedProductForVariation.variants && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-neutral-500">Size / Portion:</label>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(selectedProductForVariation.variants).map(([size, price]: any, idx: number) => {
                      const isSelected = selectedVariantIndex === idx;
                      return (
                        <button 
                          key={size}
                          type="button"
                          onClick={() => { setSelectedVariantIndex(idx); setSelectedSize(size); setSelectedSizePrice(Number(price) || 100); }}
                          className={`py-2 px-3 rounded-xl text-xs font-black uppercase border transition-all ${
                            isSelected ? 'bg-orange-600 text-white border-orange-600 shadow ring-2 ring-orange-400' : 'bg-neutral-100 dark:bg-neutral-800'
                          }`}
                        >
                          <span className="font-mono text-[10px] opacity-70 mr-1">[{idx + 1}]</span>
                          {size} (₹{price})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <input 
                  type="text" 
                  placeholder="Cooking Note (Optional)" 
                  value={itemNoteInput} 
onChange={handleTitleCaseChange(setItemNoteInput)}
                  className="w-full bg-neutral-100 dark:bg-neutral-800 border rounded-xl px-3 py-2 text-xs outline-none font-bold" 
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setIsVariationModalOpen(false)} className="flex-1 py-2.5 bg-neutral-200 dark:bg-neutral-800 font-bold uppercase text-xs rounded-xl">Cancel [Esc]</button>
                <button type="button" onClick={handleAddCustomizedItemToCart} className="flex-1 bg-green-600 hover:bg-green-500 text-white font-black py-2.5 rounded-xl text-xs uppercase shadow">
                  Add [Enter]
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

   {/* POPUP: ITEM EDITOR MODAL */}
      <AnimatePresence>
        {isItemEditorModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border max-w-lg w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b pb-3">
                <h3 className="font-black text-sm uppercase text-orange-600">{editingItemObj ? 'Edit Food Item' : 'Add Food Item'}</h3>
                <button onClick={() => setIsItemEditorModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={18} /></button>
              </div>
              <form onSubmit={handleSaveItemToFirestore} className="space-y-3 text-xs">
                
                {/* Item Name */}
                <input type="text" required placeholder="Item Name *"value={itemNameInput} onChange={handleTitleCaseChange(setItemNameInput)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none focus:border-orange-500" autoFocus />
                
               {/* Price & Code */}
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" required min={0} placeholder="Default Price (₹) *" value={itemPriceInput} onChange={e => setItemPriceInput(e.target.value === '' ? '' : Number(e.target.value))} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-mono font-bold outline-none focus:border-orange-500" />
                  <div className="flex gap-1.5">
                    <input type="text" required placeholder="Short Code *" value={itemCodeInput} onChange={e => setItemCodeInput(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-mono font-bold outline-none focus:border-orange-500" />
                    <button
                      type="button"
                      title="इस Category का Next Code भरें"
                      onClick={() => {
                        const targetCat = isAddingNewCatInput && newCustomCategoryName.trim() ? newCustomCategoryName : itemCatInput;
                        setItemCodeInput(generateNextCategoryCode(targetCat, products, editingItemObj?.id));
                      }}
                      className="px-2.5 bg-orange-500/15 hover:bg-orange-500/25 text-orange-600 dark:text-orange-400 rounded-xl font-black text-xs shrink-0 border border-orange-500/30"
                    >
                      🔄
                    </button>
                  </div>
                </div>

               {/* Category Dropdown */}
                <div className="flex gap-2 items-center">
                  {!isAddingNewCatInput ? (
                    <select value={itemCatInput} onChange={e => {
                      if (e.target.value === 'ADD_NEW') {
                        setIsAddingNewCatInput(true);
                      } else {
                        const chosenCat = e.target.value;
                        setItemCatInput(chosenCat);
                        // 👉 Add और Update दोनों में Category चुनते ही उस Category का Next Item Code आ जाएगा
                        setItemCodeInput(generateNextCategoryCode(chosenCat, products, editingItemObj?.id));
                      }
                    }} className="flex-1 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none focus:border-orange-500">
                      {categories.filter(c => c !== 'All' && c !== '⭐ Top Items').map(c => <option key={c} value={c}>{c}</option>)}
                      <option value="ADD_NEW" className="font-black text-orange-600">+ Add New Category</option>
                    </select>
                  ) : (
                    <div className="flex-1 flex gap-2">
                      <input
                        type="text"
                        placeholder="New Category Name..."
                        value={newCustomCategoryName}
onChange={e => handleTitleCaseInput(e, (val) => {
  setNewCustomCategoryName(val);
  if (val.trim()) {
    setItemCodeInput(generateNextCategoryCode(val, products, editingItemObj?.id));
  }
})}
                        className="flex-1 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none focus:border-orange-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingNewCatInput(false);
                          setNewCustomCategoryName('');
                          setItemCodeInput(generateNextCategoryCode(itemCatInput, products, editingItemObj?.id));
                        }}
                        className="px-3 bg-red-500/10 text-red-600 rounded-xl font-bold hover:bg-red-500/20"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
               {/* Image URL & Availability */}
                <input type="text" placeholder="Image URL (Optional)" value={itemImageInput} onChange={e => setItemImageInput(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 outline-none focus:border-orange-500" />
                
                {/* 👉 NEW: Recipe (कच्चा माल) Mapping UI */}
                <div className="pt-2 border-t border-neutral-300 dark:border-neutral-800">
                  <label className="font-black uppercase text-green-600 mb-2 block">Recipe Mapping (कच्चा माल)</label>
                  
                 {itemRecipe.length > 0 && (
                    <div className="space-y-3 mb-3">
                      
                      {/* 1. जो माल 'All Sizes' (सभी में) डलेगा वो ऊपर दिखेगा */}
                      {itemRecipe.filter(r => !r.variant || r.variant === 'All').length > 0 && (
                        <div className="bg-neutral-50 dark:bg-neutral-900/50 p-2 rounded-xl border border-neutral-200 dark:border-neutral-800">
                          <p className="text-[10px] font-black uppercase text-neutral-500 mb-1.5 border-b border-neutral-200 dark:border-neutral-700 pb-1 px-1">
                            Common Items (सभी साइज़ में डलेगा)
                          </p>
                          <div className="space-y-1.5">
                            {itemRecipe.map((rec, idx) => {
                              if (rec.variant && rec.variant !== 'All') return null;
                              return (
                                <div key={idx} className="flex justify-between items-center bg-green-50 dark:bg-green-900/20 p-1.5 rounded-lg border border-green-200 dark:border-green-800/50">
                                  <span className="text-[10px] font-bold text-green-800 dark:text-green-400">{rec.name}</span>
                                  <div className="flex gap-2 items-center">
                                    <span className="text-[10px] font-black">{rec.qty} {rec.unit}</span>
                                    <button type="button" onClick={() => setItemRecipe(prev => prev.filter((_, i) => i !== idx))} className="text-red-500 hover:text-red-700"><SafeTrash2 size={12} /></button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* 2. Side-by-Side Variant Mapping (Plain vs Butter / Half vs Full) */}
                      {(() => {
                        const variantRecipes = itemRecipe.filter(r => r.variant && r.variant !== 'All');
                        const uniqueVariants = Array.from(new Set(variantRecipes.map(r => r.variant)));
                        
                        if (uniqueVariants.length === 0) return null;

                        return (
                          <div className={`grid gap-2 ${uniqueVariants.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            {uniqueVariants.map(vName => (
                              <div key={vName} className="bg-orange-50/50 dark:bg-orange-900/10 p-2 rounded-xl border border-orange-200 dark:border-orange-800/50">
                                <p className="text-[10px] font-black uppercase text-orange-600 dark:text-orange-400 mb-1.5 border-b border-orange-200 dark:border-orange-800/50 pb-1 text-center">
                                  For: {vName}
                                </p>
                                <div className="space-y-1.5">
                                  {itemRecipe.map((rec, idx) => {
                                    if (rec.variant !== vName) return null;
                                    return (
                                      <div key={idx} className="flex justify-between items-center bg-white dark:bg-neutral-800 p-1.5 rounded-lg border border-orange-100 dark:border-neutral-700 shadow-sm">
                                        <span className="text-[10px] font-bold text-neutral-800 dark:text-neutral-200 truncate pr-1">{rec.name}</span>
                                        <div className="flex gap-1.5 items-center shrink-0">
                                          <span className="text-[10px] font-black">{rec.qty} {rec.unit}</span>
                                          <button type="button" onClick={() => setItemRecipe(prev => prev.filter((_, i) => i !== idx))} className="text-red-500 hover:bg-red-50 p-0.5 rounded"><SafeTrash2 size={12} /></button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  )}

  {/* 👉 UPDATE: Smart Searchable Dropdown for Raw Materials */}
                  <div className="flex gap-2">
                    
                    {/* 🔍 Searchable Dropdown Wrapper */}
                    <div className="relative flex-1">
                      <input 
                        type="text" 
                        placeholder="🔍 कच्चा माल खोजें / चुनें..." 
                       value={recipeSearchTerm}
onChange={e => handleTitleCaseInput(e, (val) => {
  setRecipeSearchTerm(val);
  setShowRawDropdown(true);
  setSelectedRawId(''); // टाइप करने पर पुरानी सेलेक्शन हटा दें
})}
                        onFocus={() => setShowRawDropdown(true)}
                        onBlur={() => setTimeout(() => setShowRawDropdown(false), 200)}
                        className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-2 text-xs font-bold outline-none focus:border-green-500"
                      />
                      
                      {/* लटकती हुई (Floating) लिस्ट जो टाइप करने पर फ़िल्टर होगी */}
                      {showRawDropdown && (
                        <div className="absolute z-50 top-full left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg shadow-xl">
                          {rawMaterials.filter(rm => rm.name.toLowerCase().includes(recipeSearchTerm.toLowerCase())).map(rm => (
                            <div 
                              key={rm.id} 
                              onClick={() => {
                                setSelectedRawId(rm.id);
                                setRecipeSearchTerm(`${rm.name} (${rm.unit})`);
                                setShowRawDropdown(false);
                              }}
                              className="p-2 text-xs border-b border-neutral-100 dark:border-neutral-800 hover:bg-green-50 dark:hover:bg-green-900/30 cursor-pointer text-neutral-800 dark:text-neutral-200"
                            >
                              {rm.name} <span className="text-[10px] text-neutral-500">({rm.unit})</span>
                            </div>
                          ))}
                          {rawMaterials.filter(rm => rm.name.toLowerCase().includes(recipeSearchTerm.toLowerCase())).length === 0 && (
                            <div className="p-2 text-xs text-neutral-500 text-center">कोई आइटम नहीं मिला</div>
                          )}
                        </div>
                      )}
                    </div>
{/* अगर आइटम में Variants हैं, तो ये ड्रॉपडाउन दिखेगा */}
                    {hasVariants && Object.keys(itemVariantsList).length > 0 && (
                      <select value={selectedRawVariant} onChange={e => setSelectedRawVariant(e.target.value)} className="w-20 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-2 text-xs font-bold outline-none cursor-pointer focus:border-orange-500">
                        <option value="All">All Size</option>
                        {Object.keys(itemVariantsList).map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                    )}

                    {/* 👉 NEW: Dine-in / Parcel Selector */}
                    <select value={selectedRawOrderType} onChange={e => setSelectedRawOrderType(e.target.value)} className="w-20 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-2 text-xs font-bold outline-none cursor-pointer focus:border-blue-500">
                      <option value="All">All Type</option>
                      <option value="Parcel">Parcel</option>
                      <option value="Table">Dine-in</option>
                    </select>

                    <input type="number" step="0.0001" min={0} placeholder="Qty" value={selectedRawQty} onChange={e => setSelectedRawQty(e.target.value === '' ? '' : Number(e.target.value))} className="w-16 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-2 text-xs font-mono outline-none focus:border-green-500 text-center" />
                    
                    <button type="button" onClick={() => {
                      if (!selectedRawId || !selectedRawQty) return toast.error("कच्चा माल और मात्रा चुनें!");
                      const matched = rawMaterials.find(r => r.id === selectedRawId);
                      if (matched) {
                        setItemRecipe(prev => [...prev, { 
                          rawId: matched.id, 
                          name: matched.name, 
                          qty: Number(selectedRawQty), 
                          unit: matched.unit,
                          variant: hasVariants ? selectedRawVariant : 'All',
                          orderType: selectedRawOrderType // 👉 NEW: Save Parcel/Table logic
                        }]);
                        setSelectedRawId(''); setSelectedRawQty(''); setSelectedRawVariant('All'); setSelectedRawOrderType('All');
                        setRecipeSearchTerm(''); 
                      }
                    }} className="bg-green-600 hover:bg-green-500 text-white px-3 rounded-lg font-black text-[10px] uppercase shadow-sm">Add</button>
                  </div>
                  <p className="text-[9px] text-neutral-500 mt-1.5 font-bold">यह आइटम बिकने पर, ऊपर चुना गया कच्चा माल स्टॉक से अपने-आप कट जाएगा।</p>
                </div>
                
                <div className="flex items-center gap-2 px-1">
                  <input type="checkbox" id="availCheckbox" checked={itemIsAvailable} onChange={e => setItemIsAvailable(e.target.checked)} className="w-4 h-4 accent-orange-600 cursor-pointer" />
                  <label htmlFor="availCheckbox" className="font-bold cursor-pointer select-none">Item is Available (In Stock)</label>
                </div>

                {/* Variants / Portions (Forsan) Section */}
                <div className="pt-3 pb-1 border-t border-neutral-300 dark:border-neutral-800">
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-black uppercase text-orange-600">Variants / Portions (साइज़)</label>
                    <button type="button" onClick={() => setHasVariants(!hasVariants)} className={`px-2 py-1 rounded text-[10px] font-black uppercase transition-all shadow-sm ${hasVariants ? 'bg-orange-600 text-white' : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'}`}>
                      {hasVariants ? 'Enabled ✓' : '+ Enable Variants'}
                    </button>
                  </div>

                  {hasVariants && (
                    <div className="space-y-3 bg-neutral-50 dark:bg-neutral-900/40 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
                      
                      {/* Presets */}
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => handleApplyVariantPreset('half_full')} className="px-2 py-1 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded text-[9px] font-bold hover:border-orange-500">Half/Full</button>
                        <button type="button" onClick={() => handleApplyVariantPreset('reg_large')} className="px-2 py-1 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded text-[9px] font-bold hover:border-orange-500">Reg/Large</button>
                        <button type="button" onClick={() => handleApplyVariantPreset('pizza')} className="px-2 py-1 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded text-[9px] font-bold hover:border-orange-500">Pizza Sizes</button>
                      </div>

                      {/* Current Variants List */}
                      {Object.keys(itemVariantsList).length > 0 && (
                        <div className="space-y-1.5">
                          {Object.entries(itemVariantsList).map(([vName, vPrice]) => (
                            <div key={vName} className="flex justify-between items-center bg-white dark:bg-neutral-800 p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 shadow-sm">
                              <span className="font-bold">{vName}</span>
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-orange-600 dark:text-orange-400 font-black">₹{String(vPrice)}</span>
                                <button type="button" onClick={() => handleRemoveVariantRow(vName)} className="text-red-500 hover:text-red-600 bg-red-500/10 p-1 rounded"><SafeTrash2 size={14} /></button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Add New Custom Variant */}
                      <div className="flex gap-2 items-center pt-2">
                        <input type="text" placeholder="Name (e.g. Plate)" value={newVariantName} onChange={handleTitleCaseChange(setNewVariantName)} className="flex-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-lg p-2 outline-none focus:border-orange-500" />
                        <input type="number" min={0} placeholder="Price (₹)" value={newVariantPrice} onChange={e => setNewVariantPrice(e.target.value === '' ? '' : Number(e.target.value))} className="w-20 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-lg p-2 font-mono outline-none focus:border-orange-500" />
                        <button type="button" onClick={handleAddVariantRow} className="bg-neutral-800 dark:bg-neutral-700 text-white px-3 py-2 rounded-lg font-black text-[10px] uppercase hover:bg-neutral-900">Add</button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={() => setIsItemEditorModalOpen(false)} className="flex-1 py-3 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white font-black uppercase rounded-xl hover:bg-neutral-300 dark:hover:bg-neutral-700">Cancel</button>
                  <button type="submit" className="flex-1 py-3 bg-green-600 hover:bg-green-500 text-white font-black uppercase rounded-xl shadow-lg">Save Item</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* POPUP: ADD / EDIT CUSTOMER PROFILE */}
      <AnimatePresence>
        {isAddEditCustModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-2xl w-full rounded-3xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
              
              {/* Header */}
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <h3 className="font-black text-sm uppercase text-orange-600 flex items-center gap-2">
                  <SafeUserPlus size={18} /> {editingCustProfile ? 'Edit Customer Profile' : 'Add New Customer'}
                </h3>
                <button onClick={() => setIsAddEditCustModalOpen(false)} className="text-neutral-500 hover:text-red-500 bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-full transition-colors"><X size={18} /></button>
              </div>

              <form onSubmit={handleSaveCustomerProfile} className="flex-1 overflow-y-auto pr-2 space-y-4 mt-4">
                
                {/* 2-Column Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  
                  {/* Left Column: Basic Info */}
                  <div className="space-y-3">
                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase text-neutral-500">Customer Name *</label>
                       <input type="text" required placeholder="e.g. Rahul Kumar" value={custFormName} onChange={handleTitleCaseChange(setCustFormName)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none focus:border-orange-500 text-xs" autoFocus />
                    </div>
                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase text-neutral-500">Phone Number (10 Digits) *</label>
                       <input type="tel" maxLength={10} required disabled={!!editingCustProfile} placeholder="e.g. 9876543210" value={custFormPhone} onChange={e => setCustFormPhone(e.target.value.replace(/\D/g, ''))} className={`w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-mono font-bold outline-none text-xs ${editingCustProfile ? 'opacity-60 cursor-not-allowed' : 'focus:border-orange-500'}`} />
                       {editingCustProfile && <p className="text-[9px] text-red-500 italic">फ़ोन नंबर एडिट नहीं किया जा सकता, क्योंकि यह प्राइमरी ID है।</p>}
                    </div>
                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase text-neutral-500">Address (Optional)</label>
                       <textarea rows={2} placeholder="Full Delivery Address..." value={custFormAddress} onChange={handleTitleCaseChange(setCustFormAddress)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none focus:border-orange-500 text-xs resize-none" />
                    </div>
                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase text-neutral-500">📝 Customer Note (Preference)</label>
                       <input type="text" placeholder="e.g. Jain Food, Less Spicy..." value={custFormNote} onChange={handleTitleCaseChange(setCustFormNote)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none focus:border-orange-500 text-xs" />
                    </div>
                  </div>

                  {/* Right Column: Financials & Security */}
                  <div className="space-y-3">
                    <div className="flex gap-3">
                      <div className="space-y-1 flex-1">
                         <label className="text-[10px] font-black uppercase text-amber-600">⭐ Loyalty Points</label>
                         <input type="number" min={0} placeholder="e.g. 150" value={custFormPoints} onChange={e => setCustFormPoints(e.target.value === '' ? '' : Number(e.target.value))} className="w-full bg-amber-50 dark:bg-amber-900/10 border border-amber-300 dark:border-amber-800 rounded-xl p-2.5 font-mono font-black outline-none focus:border-amber-500 text-xs text-amber-700 dark:text-amber-400" />
                      </div>
                      <div className="space-y-1 flex-1">
                         <label className="text-[10px] font-black uppercase text-green-600">💳 Wallet (₹)</label>
                         <input type="number" min={0} placeholder="e.g. 1200" value={custFormWalletBalance} onChange={e => setCustFormWalletBalance(e.target.value === '' ? '' : Number(e.target.value))} className="w-full bg-green-50 dark:bg-green-900/10 border border-green-300 dark:border-green-800 rounded-xl p-2.5 font-mono font-black outline-none focus:border-green-500 text-xs text-green-700 dark:text-green-400" />
                      </div>
                    </div>
                    
                    <div className="space-y-1">
                       <label className="text-[10px] font-black uppercase text-neutral-500">Security PIN (4 Digits)</label>
                       <input type="text" maxLength={4} placeholder="e.g. 1234" value={custFormPin} onChange={e => setCustFormPin(e.target.value.replace(/\D/g, ''))} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-mono font-black outline-none focus:border-orange-500 text-xs tracking-widest" />
                       <p className="text-[9px] text-neutral-500 font-bold">यह ग्राहक का ऐप में पॉइंट्स गिफ्ट करने वाला पासवर्ड है।</p>
                    </div>

                    {/* ACCOUNT LOCK TOGGLE */}
                    <div className="space-y-1 pt-2 border-t border-neutral-200 dark:border-neutral-800 mt-2">
                       <label className="text-[10px] font-black uppercase text-red-600">
                         🚫 Freeze / Lock Account
                       </label>
                       <label className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/50 rounded-xl p-3 flex flex-col gap-1.5 cursor-pointer hover:border-red-400 transition-colors">
                         <div className="flex items-center gap-2">
                           <input 
                             type="checkbox" 
                             checked={custFormIsLocked} 
                             onChange={e => setCustFormIsLocked(e.target.checked)} 
                             className="w-4 h-4 accent-red-600 cursor-pointer"
                           />
                           <span className="text-xs font-bold text-red-700 dark:text-red-400">Lock This Account (चीटिंग रोकें)</span>
                         </div>
                         <p className="text-[9px] font-bold text-red-500 leading-tight">
                           इसे चालू करने पर ग्राहक पॉइंट्स रिडीम, ट्रान्सफर या कमा नहीं पाएगा।
                         </p>
                       </label>
                    </div>
                  </div>
                </div>

                {/* Special Dates (Full Width) */}
                <div className="space-y-2 pt-4 border-t border-neutral-200 dark:border-neutral-800">
                   <div className="flex justify-between items-center">
                     <label className="text-[10px] font-black uppercase text-neutral-500">📅 Special Dates (Birthdays)</label>
                     <button type="button" onClick={() => setCustFormSpecialDates([...custFormSpecialDates, {type: 'Birthday', name: '', date: ''}])} className="text-[9px] bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400 px-2 py-1 rounded-md font-black uppercase shadow-sm border border-orange-200 dark:border-orange-800">+ Add Date</button>
                   </div>
                   <div className="max-h-24 overflow-y-auto space-y-1.5 pr-1">
                     {custFormSpecialDates.map((item, index) => (
                       <div key={index} className="flex gap-1.5 items-center bg-neutral-50 dark:bg-neutral-900/50 p-2 rounded-lg border border-neutral-200 dark:border-neutral-700">
                          <select value={item.type} onChange={e => { const newArr = [...custFormSpecialDates]; newArr[index].type = e.target.value; setCustFormSpecialDates(newArr); }} className="w-24 bg-transparent text-[10px] outline-none font-bold text-neutral-700 dark:text-neutral-300">
                            <option value="Birthday">Birthday</option>
                            <option value="Anniversary">Anniversary</option>
                          </select>
                          <input type="text" placeholder="Name (Self/Kid)" value={item.name} onChange={e => handleTitleCaseInput(e, (val) => { const newArr = [...custFormSpecialDates]; newArr[index].name = val; setCustFormSpecialDates(newArr); })} className="w-32 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-md p-1.5 text-xs outline-none focus:border-orange-500" />
                          <input type="date" value={item.date} onChange={e => { const newArr = [...custFormSpecialDates]; newArr[index].date = e.target.value; setCustFormSpecialDates(newArr); }} className="flex-1 bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-md p-1.5 text-xs outline-none focus:border-orange-500 cursor-pointer" />
                          <button type="button" onClick={() => setCustFormSpecialDates(custFormSpecialDates.filter((_, i) => i !== index))} className="text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 p-1.5 rounded-md transition-colors"><X size={16}/></button>
                       </div>
                     ))}
                   </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex gap-3 pt-4 shrink-0 border-t border-neutral-200 dark:border-neutral-800 mt-6 pb-2">
                  <button type="button" onClick={() => setIsAddEditCustModalOpen(false)} className="flex-1 py-3 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white font-black uppercase text-xs rounded-xl hover:bg-neutral-300 transition-colors">Cancel</button>
                  <button type="submit" className="flex-[2] py-3 bg-green-600 hover:bg-green-500 text-white font-black uppercase text-xs rounded-xl shadow-lg">Save Profile</button>
                </div>
              </form>

            </motion.div>
          </div>
        )}
      </AnimatePresence>
{/* 👉 NEW POPUP: GUEST COUNT MODAL */}
      <AnimatePresence>
        {isGuestModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-blue-600 flex items-center gap-2">
                  👥 Guest Count (कितने लोग आए?)
                </h3>
                <button onClick={() => setIsGuestModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>
              
              <div className="flex gap-3">
                <div className="flex-1 flex flex-col items-center bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 rounded-xl p-3">
                   <span className="text-2xl mb-2">👨</span>
                   <p className="text-[10px] font-black uppercase text-neutral-500 mb-1">Men (आदमी)</p>
                   <input type="number" min={0} value={guestMen} onChange={e => setGuestMen(e.target.value === '' ? '' : Number(e.target.value))} className="w-full text-center text-sm font-bold bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg py-1.5 outline-none focus:border-blue-500" />
                </div>
                <div className="flex-1 flex flex-col items-center bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 rounded-xl p-3">
                   <span className="text-2xl mb-2">👩</span>
                   <p className="text-[10px] font-black uppercase text-neutral-500 mb-1">Women (औरत)</p>
                   <input type="number" min={0} value={guestWomen} onChange={e => setGuestWomen(e.target.value === '' ? '' : Number(e.target.value))} className="w-full text-center text-sm font-bold bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg py-1.5 outline-none focus:border-blue-500" />
                </div>
                <div className="flex-1 flex flex-col items-center bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 rounded-xl p-3">
                   <span className="text-2xl mb-2">👶</span>
                   <p className="text-[10px] font-black uppercase text-neutral-500 mb-1">Kids (बच्चे)</p>
                   <input type="number" min={0} value={guestKids} onChange={e => setGuestKids(e.target.value === '' ? '' : Number(e.target.value))} className="w-full text-center text-sm font-bold bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg py-1.5 outline-none focus:border-blue-500" />
                </div>
              </div>

              <button onClick={() => setIsGuestModalOpen(false)} className="w-full py-3 mt-2 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all">
                Save & Close (सेव करें)
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* POPUP: SMART EXPENSE ENTRY / EDIT (गल्ला / जेब / UPI) */}
      <AnimatePresence>
        {isExpenseModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-md w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-red-600 flex items-center gap-2">
                  <Receipt size={18} /> {editingExpenseId ? 'Edit Expense (खर्च सुधारें)' : 'Add Expense (नया खर्च दर्ज करें)'}
                </h3>
                <button onClick={() => { setIsExpenseModalOpen(false); setEditingExpenseId(null); }} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={18} /></button>
              </div>

              {/* 1-Tap Quick Expense Presets */}
              {!editingExpenseId && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '🥛 Milk', title: 'Milk Purchase', cat: 'Milk / Dairy' },
                    { label: '🥬 Sabzi', title: 'Fresh Vegetables', cat: 'Vegetables' },
                    { label: '🔥 Gas', title: 'Gas Cylinder / Fuel', cat: 'Gas / Electricity' },
                    { label: '🧊 Ice', title: 'Ice Cubes', cat: 'Grocery / Kirana' },
                    { label: '📦 Packing', title: 'Packing Boxes / Cups', cat: 'Packing / Disposal' },
                    { label: '👨‍🍳 Staff Adv', title: 'Staff Advance', cat: 'Staff Salary / Advance' },
                  ].map(preset => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => { setExpenseTitle(preset.title); setExpenseCategory(preset.cat); }}
                      className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 hover:bg-orange-500 hover:text-white rounded-lg text-[10px] font-black border border-neutral-200 dark:border-neutral-700 transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSaveExpense} className="space-y-3 text-xs">
                {/* Payment Source Selector */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500 block">पैसा कहाँ से दिया? (Paid From) *</label>
                  <div className="grid grid-cols-3 gap-1.5 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl border border-neutral-200 dark:border-neutral-700">
                    <button type="button" onClick={() => setExpenseSource('drawer')} className={`py-2 rounded-lg text-[10px] font-black uppercase transition-all ${expenseSource === 'drawer' ? 'bg-amber-500 text-black shadow' : 'text-neutral-600 dark:text-neutral-400'}`}>
                      💵 गल्ले से
                    </button>
                    <button type="button" onClick={() => setExpenseSource('pocket')} className={`py-2 rounded-lg text-[10px] font-black uppercase transition-all ${expenseSource === 'pocket' ? 'bg-purple-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'}`}>
                      👛 जेब से
                    </button>
                    <button type="button" onClick={() => setExpenseSource('upi')} className={`py-2 rounded-lg text-[10px] font-black uppercase transition-all ${expenseSource === 'upi' ? 'bg-blue-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'}`}>
                      📱 UPI / Bank
                    </button>
                  </div>
                </div>

                <input type="text" required placeholder="खर्च का नाम (e.g. Milk 5L, Gas, Advance) *" value={expenseTitle} onChange={handleTitleCaseChange(setExpenseTitle)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl p-2.5 font-bold outline-none focus:border-red-500" autoFocus />

                <div className="grid grid-cols-2 gap-2.5">
                  <input type="number" required min={1} step="0.01" placeholder="राशि ₹ (Amount) *" value={expenseAmount} onChange={e => setExpenseAmount(e.target.value === '' ? '' : Number(e.target.value))} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl p-2.5 font-mono text-sm outline-none font-black focus:border-red-500" />
                  <input type="date" value={expenseDateInput} onChange={e => setExpenseDateInput(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl p-2.5 text-xs font-bold outline-none cursor-pointer" />
                </div>

               <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Category (कैटेगरी चुनें)</label>
                  
                  {!isAddingNewExpCat ? (
                    <select 
                      value={expenseCategory} 
                      onChange={e => {
                        if (e.target.value === 'ADD_NEW') {
                          setIsAddingNewExpCat(true);
                        } else {
                          setExpenseCategory(e.target.value);
                        }
                      }} 
                      className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl p-2.5 font-bold outline-none cursor-pointer focus:border-red-500"
                    >
                      {/* पुरानी फिक्स लिस्ट + डेटाबेस में मौजूद नई कस्टम कैटेगरीज को मिलाकर दिखाना */}
                      {Array.from(new Set([
                        "🥛 Milk / Dairy", "🥬 Vegetables", "🛒 Grocery / Kirana", 
                        "🔥 Gas / Electricity", "👨‍🍳 Staff Salary / Advance", "🏪 Vendor Payment", 
                        "📦 Packing / Disposal", "🧹 Cleaning / Maintenance", "🏠 Rent", "📌 Other",
                        ...dailyExpenses.map(e => e.category).filter(Boolean)
                      ])).sort().map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      
                      {/* नया जोड़ने का जादुई बटन */}
                      <option value="ADD_NEW" className="font-black text-red-600 bg-red-50 dark:bg-red-900/20">
                        + Add New Category (नई बनाएँ)
                      </option>
                    </select>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="नई केटेगरी का नाम लिखें..."
                        value={newExpCatInput}
                        onChange={handleTitleCaseChange(setNewExpCatInput)}
                        className="flex-1 bg-neutral-100 dark:bg-neutral-950 border border-red-300 dark:border-red-800/50 rounded-xl p-2.5 font-bold outline-none focus:border-red-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingNewExpCat(false);
                          setNewExpCatInput('');
                        }}
                        className="px-3 bg-red-50 dark:bg-red-900/20 text-red-600 border border-red-200 dark:border-red-800/50 rounded-xl font-bold hover:bg-red-100 transition-colors"
                      >
                        रद्द करें (Cancel)
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <input type="text" placeholder="Staff Name (यदि एडवांस हो)" value={expenseStaffName} onChange={handleTitleCaseChange(setExpenseStaffName)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl p-2 text-xs font-bold outline-none" />
                  <input type="text" placeholder="Note / Remark (वैकल्पिक)" value={expenseNote} onChange={handleTitleCaseChange(setExpenseNote)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl p-2 text-xs font-bold outline-none" />
                </div>

                <button type="submit" className="w-full py-3 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-xl shadow-lg">
                  {editingExpenseId ? 'Update Expense (अपडेट करें)' : 'Save Expense (सेव करें)'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>{/* POPUP: PARKED / HELD CARTS */}
      <AnimatePresence>
        {isHeldCartsModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-lg w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <div>
                  <h3 className="font-black text-sm uppercase text-amber-600 flex items-center gap-2">
                    <SafePauseCircle size={18} /> Parked Carts ({heldCarts.length})
                  </h3>
                  <p className="text-[10px] text-neutral-500">होल्ड किये गए कस्टमर के आर्डर रिस्टोर करें</p>
                </div>
                <button onClick={() => setIsHeldCartsModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white transition-colors">
                  <X size={20} />
                </button>
              </div>
              
              <div className="space-y-3 overflow-y-auto pr-1 flex-1">
                {heldCarts.length === 0 ? (
                  <div className="text-center py-10">
                     <p className="text-xs text-neutral-500 font-bold">कोई भी कार्ट होल्ड (Park) पर नहीं है।</p>
                  </div>
                ) : (
                  heldCarts.map(cartObj => (
                    <div key={cartObj.id} className="bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 p-4 rounded-2xl flex justify-between items-center shadow-sm hover:border-amber-500 transition-colors">
                      <div>
                        <p className="font-bold text-sm text-neutral-900 dark:text-white">👤 {cartObj.customerName}</p>
                        <p className="text-[10px] text-neutral-500 font-mono mt-1">
                          ⏰ {cartObj.heldAt} • 🛒 {cartObj.cart.length} Items • 🪑 {cartObj.tableNumber}
                        </p>
                        <p className="text-xs font-black text-green-600 dark:text-green-400 mt-1">
                          Total: ₹{cartObj.total}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleRestoreHeldCart(cartObj)} 
                          className="bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase shadow-md flex items-center gap-1"
                        >
                          <SafePlayCircle size={14} /> Restore
                        </button>
                        <button 
                          onClick={() => handleDeleteHeldCart(cartObj.id)} 
                          className="bg-red-500/10 hover:bg-red-500 hover:text-white text-red-600 px-3 py-2 rounded-xl text-xs font-black uppercase transition-colors"
                        >
                          <SafeTrash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      {/* POPUP: CUSTOMER ORDER HISTORY (SMART CRM) */}
      <AnimatePresence>
        {isCustHistoryModalOpen && selectedHistoryCust && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-2xl w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
              
              {/* Header */}
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <div>
                  <h3 className="font-black text-sm uppercase text-blue-600 flex items-center gap-2">
                    <History size={18} /> Customer Profile & History
                  </h3>
                  <p className="text-[11px] text-neutral-900 dark:text-white font-black mt-1">
                    👤 {selectedHistoryCust.name} <span className="text-neutral-500 font-mono">({selectedHistoryCust.phone || selectedHistoryCust.id})</span>
                  </p>
                </div>
                <button onClick={() => setIsCustHistoryModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white transition-colors bg-neutral-100 dark:bg-neutral-800 p-2 rounded-full">
                  <X size={20} />
                </button>
              </div>
              
              <div className="overflow-y-auto pr-1 flex-1 space-y-4">
                {isCustHistoryLoading ? (
                  <div className="flex justify-center py-10"><Loader2 className="animate-spin text-blue-500" size={32} /></div>
                ) : (
                  <>
                    {/* 📊 SMART INSIGHTS SECTION */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
                      
                      {/* Loyalty & Game Box */}
                      <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/50 p-3 rounded-2xl flex flex-col justify-between">
                        <div>
                          <p className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-500 mb-1">⭐ Loyalty Analytics</p>
                          <div className="flex justify-between items-center text-xs font-bold text-neutral-700 dark:text-neutral-300">
                            <span>Current Balance:</span>
                            <span className="font-black text-amber-600 text-sm">{selectedHistoryCust.points || 0} Pts</span>
                          </div>
                          {customerInsights && (
                            <>
                              <div className="flex justify-between items-center text-[10px] mt-1">
                                <span className="text-green-600 dark:text-green-400">Total Earned Lifetime:</span>
                                <span>+{customerInsights.totalEarned} Pts</span>
                              </div>
                              <div className="flex justify-between items-center text-[10px]">
                                <span className="text-red-500 dark:text-red-400">Total Redeemed Lifetime:</span>
                                <span>-{customerInsights.totalRedeemed} Pts</span>
                              </div>
                            </>
                          )}
                        </div>
                        
                       {/* Game Status */}
{(selectedHistoryCust.lastPrizeWon || selectedHistoryCust.lastCatchGameScore !== undefined) && (
  <div className="mt-2 pt-2 border-t border-amber-200 dark:border-amber-800/50 space-y-1.5">
     <p className="text-[10px] font-black uppercase text-purple-600 dark:text-purple-400">🎰 Game Records</p>
     
     {/* Spin Game Record */}
     {selectedHistoryCust.lastPrizeWon && (
       <div className="bg-white/50 dark:bg-black/20 p-1.5 rounded-lg border border-amber-100 dark:border-amber-900/30">
         <p className="text-[9px] font-bold text-neutral-500">🎡 Spin Wheel:</p>
         <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">Won: <span className="text-green-600">{selectedHistoryCust.lastPrizeWon}</span></p>
         <p className="text-[9px] text-neutral-500">Status: {selectedHistoryCust.voucherClaimed ? 'Claimed ✅' : 'Not Claimed Yet 🟡'}</p>
       </div>
     )}

     {/* Catch Game Record */}
     {selectedHistoryCust.lastCatchGameScore !== undefined && (
       <div className="bg-white/50 dark:bg-black/20 p-1.5 rounded-lg border border-amber-100 dark:border-amber-900/30">
         <p className="text-[9px] font-bold text-neutral-500">🍔 Catch Game:</p>
         <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">Last Score: <span className="text-orange-600 font-mono font-black">{selectedHistoryCust.lastCatchGameScore}</span></p>
         <p className="text-[9px] text-neutral-500">Today's Points Used: {selectedHistoryCust.todayGamePoints || 0}/20</p>
         {selectedHistoryCust.lastGameDate && <p className="text-[8px] text-neutral-400">Played On: {selectedHistoryCust.lastGameDate}</p>}
       </div>
     )}
  </div>
)}
                      </div>

                      {/* Favorite Items Box */}
                      <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/50 p-3 rounded-2xl">
                        <p className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-500 mb-2">❤️ Most Purchased Items (फेवरेट)</p>
                        {customerInsights?.favoriteItems?.length ? (
                          <div className="space-y-1.5">
                            {customerInsights.favoriteItems.map(([itemName, qty]: any, idx: number) => (
                              <div key={idx} className="flex justify-between items-center bg-white dark:bg-neutral-800 px-2 py-1.5 rounded-lg shadow-sm border border-blue-100 dark:border-neutral-700">
                                <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 truncate pr-2">#{idx+1} {itemName}</span>
                                <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/30 px-1.5 rounded">Ordered {qty}x</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-neutral-500 italic">Not enough data yet.</p>
                        )}
                      </div>
                    </div>

                    {/* 🛍️ BILLING HISTORY LIST */}
                    <div className="pt-2">
                      <h4 className="text-[10px] font-black uppercase text-neutral-500 mb-2">🛍️ Past Bills ({custHistoryList.length} Found)</h4>
                      {custHistoryList.length === 0 ? (
                        <div className="text-center py-10 border border-dashed rounded-xl border-neutral-300 dark:border-neutral-700">
                           <p className="text-xs text-neutral-500 font-bold">इस ग्राहक का कोई पुराना बिल नहीं मिला।</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {custHistoryList.map((order, index) => {
                            const orderDate = order.timestamp?.toDate ? order.timestamp.toDate() : new Date(order.timestamp || Date.now());
                            return (
                              <div key={order.id} className="bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-700/50 p-3 rounded-2xl flex flex-col gap-2 hover:border-blue-400 transition-colors">
                                
                                <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-700 pb-2">
                                  <div className="flex gap-2 items-center">
                                    <span className="font-mono font-black text-blue-600 dark:text-blue-400 text-sm">Bill #{order.billNumber}</span>
                                    <span className="text-[9px] font-black text-neutral-500 bg-neutral-200 dark:bg-neutral-700 px-1.5 py-0.5 rounded uppercase">{order.fulfillmentType || 'pickup'}</span>
                                    <span className="text-[9px] font-bold text-neutral-400">{orderDate.toLocaleString()}</span>
                                  </div>
                                  
                                  {/* Point Transaction for this Bill */}
                                  <div className="flex gap-1.5">
                                    {order.pointsEarned > 0 && <span className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-[9px] font-black px-1.5 py-0.5 rounded border border-green-200 dark:border-green-800">+ {order.pointsEarned} Pts</span>}
                                    {order.pointsRedeemed > 0 && <span className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-[9px] font-black px-1.5 py-0.5 rounded border border-red-200 dark:border-red-800">- {order.pointsRedeemed} Pts</span>}
                                  </div>
                                </div>
                                
                                <div className="flex justify-between items-end">
                                  <div className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium space-y-0.5">
                                    {order.items?.map((it: any, i: number) => (
                                      <p key={i}>• {it.name} <span className="font-bold text-orange-600 dark:text-orange-400">x{it.quantity}</span></p>
                                    ))}
                                    {order.promoCodeUsed && (
                                      <p className="text-orange-500 mt-1 font-bold text-[10px]">🎟️ Coupon: {order.promoCodeUsed}</p>
                                    )}
                                  </div>
                                  <div className="text-right">
                                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded block mb-1 ${order.paymentMethod === 'upi' ? 'bg-blue-500/15 text-blue-600' : order.paymentMethod === 'due' ? 'bg-red-500/15 text-red-600' : 'bg-green-500/15 text-green-600'}`}>
                                      {order.paymentMethod || 'cash'}
                                    </span>
                                    <span className="font-mono font-black text-green-600 dark:text-green-400 text-base">₹{order.total}</span>
                                  </div>
                                </div>

                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* POPUP: CATEGORY MANAGER MODAL (REORDER CATS) */}
      <AnimatePresence>
        {isCatManagerModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-md w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-orange-600 flex items-center gap-2">
                  <ArrowLeftRight size={18} /> Category Manager
                </h3>
                <button onClick={() => setIsCatManagerModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white transition-colors">
                  <X size={20} />
                </button>
              </div>
              
              {/* Reorder Section */}
              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase text-neutral-500">Reorder Categories (Left / Right)</p>
               <div className="flex flex-col gap-2 max-h-[250px] overflow-y-auto p-2 bg-neutral-100 dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
                  {categories.filter(c => c !== 'All' && c !== '⭐ Top Items').map((cat, idx, arr) => (
                    <div key={cat} className="flex flex-col gap-1.5 bg-white dark:bg-neutral-800 p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 shadow-sm">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-black text-orange-600">{cat}</span>
                        <div className="flex gap-1 bg-neutral-100 dark:bg-neutral-900 rounded p-0.5">
                          <button onClick={() => handleMoveCategory(cat, 'left')} disabled={idx === 0} className="p-1 text-neutral-500 hover:text-orange-600 disabled:opacity-30"><SafeChevronLeft size={14} /></button>
                          <button onClick={() => handleMoveCategory(cat, 'right')} disabled={idx === arr.length - 1} className="p-1 text-neutral-500 hover:text-orange-600 disabled:opacity-30"><SafeChevronRight size={14} /></button>
                        </div>
                      </div>
                      <input 
                        type="text" 
                        placeholder="अपनी Custom Image का Link (URL) यहाँ डालें..." 
                        value={categoryImages[cat] || ''}
                        onChange={(e) => {
                          const newImgs = { ...categoryImages, [cat]: e.target.value };
                          setCategoryImages(newImgs);
                          updateGlobalPosConfig({ categoryImages: newImgs });
                        }}
                        className="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded px-2 py-1.5 text-[10px] outline-none font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Merge Section */}
              <div className="space-y-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <p className="text-[10px] font-black uppercase text-neutral-500">Merge Categories (Combine Items)</p>
                <div className="flex flex-col gap-2">
                  <select value={mergeSourceCat} onChange={e => setMergeSourceCat(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none text-xs">
                    <option value="">Select Source Category (From)</option>
                    {categories.filter(c => c !== 'All' && c !== '⭐ Top Items').map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <div className="flex justify-center text-neutral-400"><ArrowLeftRight size={16} className="rotate-90" /></div>
                  <select value={mergeTargetCat} onChange={e => setMergeTargetCat(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-2.5 font-bold outline-none text-xs">
                    <option value="">Select Target Category (To)</option>
                    {categories.filter(c => c !== 'All' && c !== '⭐ Top Items').map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button onClick={handleMergeCategories} className="w-full py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-black uppercase text-xs rounded-xl shadow-lg mt-1">
                    Merge Categories
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* CUSTOMER DIRECTORY MODAL [F11] */}
      <CustomerDirectoryModal 
        isCustomerModalOpen={isCustomerModalOpen} 
        setIsCustomerModalOpen={setIsCustomerModalOpen} 
        customerSearchQuery={customerSearchQuery} 
        setCustomerSearchQuery={setCustomerSearchQuery} 
        searchedCustomers={searchedCustomers} 
        isSearchingCustomer={isSearchingCustomer} 
        newCustName="" setNewCustName={() => {}} 
        newCustPhone="" setNewCustPhone={() => {}} 
        newCustAddress="" setNewCustAddress={() => {}} 
        editingCustomer={null} viewingHistoryCustomer={null} 
        customerHistoryList={[]} editCustPoints={0} 
        setEditCustPoints={() => {}} 
        handleSelectCustomer={(cust: any) => {
          setCustomerPhone(cust.phone); 
          setCustomerName(cust.name || ''); 
          setCustomerPoints(cust.points || 0); 
          setAddress(cust.address || '');
          setIsCustomerModalOpen(false);
          setTimeout(() => searchInputRef.current?.focus(), 60);
        }} 
        handleLoadCustomerHistory={() => {}} 
        handleStartEditProfile={() => {}} 
        handleUpdateCustomerProfile={() => {}} 
        handleSaveNewCustomer={() => {}} 
        setViewingHistoryCustomer={() => {}} 
        setCustomerHistoryList={() => {}} 
        setEditingCustomer={() => {}} 
       searchDbCustomers={() => {}} 
        triggerBeep={triggerBeep}
      />

      {/* 🎰 POPUP: GAME REWARD VERIFICATION MODAL */}
      <AnimatePresence>
        {isGameVerifyModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-md w-full rounded-3xl p-6 shadow-2xl space-y-4">
              
              {/* हेडर */}
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="p-2 bg-purple-500/10 text-purple-600 rounded-xl text-lg">🎰</span>
                  <div>
                    <h3 className="font-black text-sm uppercase text-purple-600 dark:text-purple-400">
                      गेम इनाम वेरिफिकेशन
                    </h3>
                    <p className="text-[10px] text-neutral-500 font-bold">नंबर डालें या विजेता देखें</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => setShowTodaysWinnersList(!showTodaysWinnersList)}
                    className="bg-amber-100 hover:bg-amber-200 text-amber-700 px-3 py-1.5 rounded-lg text-xs font-bold border border-amber-300 transition-colors shadow-sm"
                  >
                    🏆 आज के विजेता ({todaysGameWinners.length})
                  </button>
                  <button onClick={() => setIsGameVerifyModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white">
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* आज के विजेताओं की लिस्ट */}
              {showTodaysWinnersList && (
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/50 rounded-xl p-3 max-h-48 overflow-y-auto space-y-2">
                  <h4 className="text-xs font-black text-amber-800 dark:text-amber-400 uppercase mb-2">आज के गेम विजेता</h4>
                  {todaysGameWinners.length === 0 ? (
                    <p className="text-xs text-amber-600">आज अभी तक कोई विजेता नहीं है।</p>
                  ) : (
                    todaysGameWinners.map((winner, idx) => (
                      <div key={idx} className="flex justify-between items-center bg-white dark:bg-neutral-800 p-2 rounded-lg border border-amber-100 dark:border-neutral-700 shadow-sm">
                        <div>
                          <p className="text-xs font-bold text-neutral-900 dark:text-white">{winner.name} <span className="text-[10px] text-neutral-400 font-mono">({winner.phone})</span></p>
                          <p className="text-[10px] font-black text-green-600 dark:text-green-400">{winner.lastPrizeWon}</p>
                        </div>
                        <button 
                          onClick={() => handlePrintGameWinner(winner)}
                          className="bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 rounded-lg text-[10px] font-black uppercase shadow-sm flex gap-1 items-center"
                        >
                          🖨️ 0 Bill
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* सर्च इनपुट */}
              <div className="flex gap-2">
                <input 
                  type="text" 
                  autoFocus
                  placeholder="उदा. 9876543210 या BOM-4821" 
                  value={gameSearchInput}
                  onChange={e => setGameSearchInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleVerifyGameCode(gameSearchInput)}
                  className="flex-1 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold outline-none font-mono uppercase" 
                />
                <button 
                  type="button" 
                  onClick={() => handleVerifyGameCode(gameSearchInput)}
                  disabled={isGameVerifying}
                  className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase shadow"
                >
                  {isGameVerifying ? "..." : "जांचें"}
                </button>
              </div>

              {/* परिणाम कार्ड */}
              {gameVerifyResult && (
                <div className={`p-4 rounded-2xl border space-y-2.5 ${
                  gameVerifyResult.voucherClaimed 
                    ? 'bg-red-50 dark:bg-red-950/20 border-red-300 dark:border-red-800'
                    : gameVerifyResult.lastPrizeWon === 'Better Luck'
                    ? 'bg-neutral-100 dark:bg-neutral-800 border-neutral-300'
                    : 'bg-green-50 dark:bg-green-950/20 border-green-400 dark:border-green-700'
                }`}>
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-black text-sm text-neutral-900 dark:text-white uppercase flex items-center gap-1.5">
                        👤 {gameVerifyResult.name || 'ग्राहक'}
                        <span className="bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 text-[9px] px-1.5 py-0.5 rounded font-black">
                          🎰 Game User
                        </span>
                      </p>
                      <p className="text-xs font-mono text-neutral-500 mt-0.5">📞 {gameVerifyResult.phone || gameVerifyResult.id}</p>
                      {gameVerifyResult.table && (
                        <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">🪑 {gameVerifyResult.table}</p>
                      )}
                    </div>

                    {gameVerifyResult.voucherCode && (
                      <span className="font-mono font-black text-xs bg-white dark:bg-neutral-900 border px-2 py-1 rounded-lg text-blue-600 shadow-sm">
                        {gameVerifyResult.voucherCode}
                      </span>
                    )}
                  </div>

                 {/* गेम का विवरण (Spin Game या Catch Game) */}
                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    {gameVerifyResult.lastCatchGameScore !== undefined ? (
                      <div className="space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-neutral-500">Catch Game Score:</span>
                          <span className="text-sm font-black text-orange-600">{gameVerifyResult.lastCatchGameScore}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-neutral-500">Today's Limit Used:</span>
                          <span className="text-sm font-black text-green-600">{gameVerifyResult.todayGamePoints || 0} / 20 Pts</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-neutral-500">Total Game Balance:</span>
                          <span className="text-sm font-black text-purple-600">🎰 {gameVerifyResult.gamePoints || 0} Pts</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-neutral-500">जीता हुआ इनाम (Spin):</span>
                        <span className={`text-sm font-black ${
                          gameVerifyResult.lastPrizeWon === 'Better Luck' ? 'text-neutral-500' : 'text-green-600 dark:text-green-400'
                        }`}>
                          {gameVerifyResult.lastPrizeWon || 'कोई इनाम नहीं'}
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-[10px] text-neutral-400 italic mt-2">
                    खेला गया: {gameVerifyResult.minutesAgo === 0 ? 'अभी-अभी' : `${gameVerifyResult.minutesAgo} मिनट पहले`}
                  </p>

                  {/* एक्शन बटन (सिर्फ Spin Game के लिए क्योंकि Catch Game के पॉइंट्स सीधे कार्ट में रिडीम होते हैं) */}
                  {gameVerifyResult.lastPrizeWon && gameVerifyResult.lastPrizeWon !== 'Better Luck' && (
                    <div className="pt-2">
                      {gameVerifyResult.voucherClaimed ? (
                        <div className="w-full py-2 bg-red-500/10 text-red-600 border border-red-500/20 text-center rounded-xl text-xs font-black uppercase">
                          🚫 यह इनाम पहले ही दिया जा चुका है!
                        </div>
                      ) : (
                        <button 
                          type="button"
                          onClick={handleClaimGameReward}
                          disabled={isClaimingReward}
                          className="w-full py-2.5 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-black uppercase shadow-lg transition-all"
                        >
                          {isClaimingReward ? "अपडेट हो रहा है..." : "✓ इनाम दिया (Mark as Claimed)"}
                        </button>
                      )}
                      
                      <button 
                        type="button"
                        onClick={() => handlePrintGameWinner(gameVerifyResult)}
                        className="w-full mt-2 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black uppercase shadow-lg transition-all"
                      >
                        🖨️ 0 Bill & KOT निकालें (विजेता)
                      </button>
                    </div>
                  )}
                </div>
              )}

            </motion.div>
          </div>
        )}
     </AnimatePresence>

      {/* 👉 NEW POPUP: TABLE TRANSFER MODAL */}
      <AnimatePresence>
        {isTableTransferModalOpen && tableTransferSourceOrder && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-blue-600 flex items-center gap-2">
                  <ArrowLeftRight size={18} /> Transfer Table
                </h3>
                <button onClick={() => setIsTableTransferModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>
              
              <div className="space-y-4">
                <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-xl border border-blue-100 dark:border-blue-800/50">
                  <p className="text-[10px] font-black uppercase text-neutral-500">Current Table (अभी की टेबल):</p>
                  <p className="text-xl font-black text-blue-700 dark:text-blue-400 mt-1">🪑 {tableTransferSourceOrder.tableNumber}</p>
                  <p className="text-xs font-bold text-neutral-600 mt-1">👤 Customer: {tableTransferSourceOrder.customerName || 'Walk-in Guest'}</p>
                </div>

                <div>
                  <p className="text-[10px] font-black uppercase text-neutral-500 mb-2">Select New Table (नयी खाली टेबल चुनें):</p>
                  <div className="grid grid-cols-3 gap-2">
                    {dynamicTables.map((tName) => {
                      const isOccupied = activeTableOrders.some(o => o.tableNumber === tName);
                      const isCurrent = tName === tableTransferSourceOrder.tableNumber;
                      
                      return (
                        <button
                          key={tName}
                          disabled={isOccupied || isCurrent}
                          onClick={() => setTableTransferTarget(tName)}
                          className={`py-2 rounded-xl text-xs font-black uppercase border transition-all ${
                            isCurrent ? 'bg-neutral-200 dark:bg-neutral-800 opacity-50 cursor-not-allowed text-neutral-500' :
                            isOccupied ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50 text-red-500 opacity-50 cursor-not-allowed' :
                            tableTransferTarget === tName ? 'bg-blue-600 border-blue-600 text-white shadow-md scale-105' : 
                            'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 hover:border-blue-400'
                          }`}
                        >
                          {tName.replace('Table ', 'T')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button 
                  onClick={handleTransferTableConfirm}
                  disabled={!tableTransferTarget}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-300 dark:disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all"
                >
                  Confirm Transfer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
           {/* 👉 NEW POPUP: TABLE MERGE MODAL */}
      <AnimatePresence>
        {isTableMergeModalOpen && tableMergeSourceOrder && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-purple-600 flex items-center gap-2">
                  <Plus size={18} /> Merge Tables (बिल मिलाएं)
                </h3>
                <button onClick={() => setIsTableMergeModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>
              
              <div className="space-y-4">
                <div className="bg-purple-50 dark:bg-purple-900/20 p-3 rounded-xl border border-purple-100 dark:border-purple-800/50">
                  <p className="text-[10px] font-black uppercase text-neutral-500">Source Table (यह बिल उठेगा):</p>
                  <p className="text-xl font-black text-purple-700 dark:text-purple-400 mt-1">🪑 {tableMergeSourceOrder.tableNumber}</p>
                </div>

                <div>
                  <p className="text-[10px] font-black uppercase text-neutral-500 mb-2">Select Target Table (किस टेबल में जोड़ना है?):</p>
                  <div className="grid grid-cols-2 gap-2">
                    {activeTableOrders.map(o => {
                      if (o.id === tableMergeSourceOrder.id) return null; // खुद को न दिखाएं
                      return (
                        <button
                          key={o.id}
                          onClick={() => setTableMergeTargetOrderId(o.id)}
                          className={`py-2 px-2 rounded-xl text-xs font-black uppercase border transition-all ${
                            tableMergeTargetOrderId === o.id ? 'bg-purple-600 border-purple-600 text-white shadow-md scale-105' : 
                            'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 hover:border-purple-400 text-neutral-700 dark:text-white'
                          }`}
                        >
                          {o.tableNumber.replace('Table ', 'T')} <br/>
                          <span className="text-[9px] font-mono opacity-80">(₹{o.total})</span>
                        </button>
                      );
                    })}
                    {activeTableOrders.length <= 1 && (
                      <p className="text-xs text-neutral-500 col-span-2 py-2">मर्ज करने के लिए कोई दूसरी टेबल चालू नहीं है।</p>
                    )}
                  </div>
                </div>

                <button 
                  onClick={handleMergeTableConfirm}
                  disabled={!tableMergeTargetOrderId}
                  className="w-full py-3 bg-purple-600 hover:bg-purple-500 disabled:bg-neutral-300 dark:disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all"
                >
                  Merge Bills
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
{/* 👉 NEW POPUP: RAW MATERIAL CATEGORY MANAGER (ADD / RENAME / DELETE) */}
      <AnimatePresence>
        {isRawCatManagerOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-md w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <h3 className="font-black text-sm uppercase text-blue-600 flex items-center gap-2">
                  📦 Raw Categories (जोड़ें / Rename करें)
                </h3>
                <button onClick={() => setIsRawCatManagerOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>

              {/* Add New Category */}
              <div className="flex gap-2 shrink-0">
                <input
                  type="text"
                  placeholder="नई केटेगरी लिखें (जैसे: Spices, Bakery)..."
                  value={newRawCatName}
                  onChange={handleTitleCaseChange(setNewRawCatName)}
                  onKeyDown={e => e.key === 'Enter' && handleAddRawCategory()}
                  className="flex-1 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddRawCategory}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase shadow"
                >
                  + Add
                </button>
              </div>

              {/* Existing Categories List with Rename & Delete */}
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {rawCategoriesList.map(cat => {
                  const count = rawMaterials.filter(r => getRawCategory(r) === cat.id).length;
                  const isRenaming = renamingRawCatId === cat.id;

                  return (
                    <div key={cat.id} className="flex items-center justify-between gap-2 bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 p-2.5 rounded-xl">
                      {isRenaming ? (
                        <div className="flex-1 flex gap-1.5 items-center">
                          <input
                            type="text"
                            autoFocus
                            value={renameRawCatValue}
                            onChange={handleTitleCaseChange(setRenameRawCatValue)}
                            onKeyDown={e => e.key === 'Enter' && handleRenameRawCategory(cat.id)}
                            className="flex-1 bg-white dark:bg-neutral-900 border border-blue-500 rounded-lg px-2.5 py-1 text-xs font-bold outline-none"
                          />
                          <button type="button" onClick={() => handleRenameRawCategory(cat.id)} className="bg-green-600 text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase">Save</button>
                          <button type="button" onClick={() => setRenamingRawCatId(null)} className="bg-neutral-300 dark:bg-neutral-700 text-neutral-800 dark:text-white px-2 py-1 rounded-lg text-[10px] font-black uppercase">✕</button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-black text-neutral-900 dark:text-white truncate">{cat.label}</span>
                            <span className="text-[10px] font-mono font-bold bg-neutral-200 dark:bg-neutral-700 px-1.5 py-0.5 rounded-full">{count}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingRawCatId(cat.id);
                                setRenameRawCatValue(cat.id);
                              }}
                              className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500 hover:text-black text-amber-700 dark:text-amber-400 rounded-lg text-[10px] font-black uppercase transition-colors"
                            >
                              ✏️ Rename
                            </button>
                            {cat.id !== 'Other' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRawCategory(cat.id)}
                                className="p-1.5 bg-red-500/10 hover:bg-red-500 hover:text-white text-red-600 rounded-lg transition-colors"
                                title="केटेगरी हटाएँ"
                              >
                                <SafeTrash2 size={13} />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

{/* 👉 NEW POPUP: RAW MATERIAL MODAL (WITH RATE FIELD) */}
      <AnimatePresence>
        {isRawModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-green-600 flex items-center gap-2">
                  <SafePackagePlus size={18} /> {editRawId ? 'Update Stock & Rate' : 'Add Raw Material'}
                </h3>
                <button onClick={() => setIsRawModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>
              
              <form onSubmit={async (e) => {
                e.preventDefault();
                
                const trimmedName = toTitleCase(rawFormName.trim());
                if (!trimmedName) return toast.error("नाम डालना अनिवार्य है!");

                const isDuplicate = rawMaterials.some(r => r.name.toLowerCase() === trimmedName.toLowerCase() && r.id !== editRawId);
                if (isDuplicate) {
                  return toast.error(`"${trimmedName}" नाम का माल पहले से मौजूद है! कृपया कोई दूसरा नाम दें।`);
                }

                const toastId = toast.loading("Saving...");
                try {
                  let payload: any = { 
                    name: trimmedName, 
                    unit: rawFormUnit, 
                    category: rawFormCategory,
                    lowAlert: Number(rawFormLowAlert) || 0,
                    lastRate: Number(rawFormRate) || 0 // 👉 भाव (Rate) सेव होगा
                  };

                  if (editRawId) {
                    let finalStock = Number(rawFormStock) || 0;
                    let finalRec = Number(rawTotalReceived) || 0;
                    let finalCons = Number(rawTotalConsumed) || 0;
                    let actQty = Number(rawActionQty);

                    if (!isNaN(actQty) && rawActionQty !== '') {
                      if (rawActionType === 'add') {
                         finalStock += actQty;
                         finalRec += actQty;
                      } else if (rawActionType === 'reduce') {
                         finalStock = Math.max(0, finalStock - actQty);
                         finalCons += actQty;
                      } else if (rawActionType === 'set') {
                         finalStock = actQty;
                      }
                    }
                    
                    payload.stock = finalStock;
                    payload.totalReceived = finalRec;
                    payload.totalConsumed = finalCons;

                    await updateDoc(doc(db, "raw_materials", editRawId), payload);
                  } else {
                    payload.stock = Number(rawFormStock) || 0;
                    payload.openingStock = Number(rawFormStock) || 0;
                    payload.totalReceived = Number(rawFormStock) || 0;
                    payload.totalConsumed = 0;
                    await addDoc(collection(db, "raw_materials"), payload);
                  }
                  
                  toast.dismiss(toastId);
                  toast.success("कच्चा माल व भाव सफलतापूर्वक सेव हो गया! ✅");
                  setIsRawModalOpen(false);
                } catch (err) {
                  toast.dismiss(toastId);
                  toast.error("Failed to save!");
                }
              }} className="space-y-3.5">
                
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1 col-span-2">
                    <label className="text-[10px] font-black uppercase text-neutral-500">Material Name *</label>
                    <input type="text" required value={rawFormName} onChange={handleTitleCaseChange(setRawFormName)} placeholder="e.g. Nirma Powder" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-green-500" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-neutral-500">Unit (इकाई)</label>
                    <select value={rawFormUnit} onChange={e=>setRawFormUnit(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-2 py-2 text-xs font-bold outline-none cursor-pointer focus:border-green-500">
                      <option value="Kg">Kg</option>
                      <option value="Gram">Gram</option>
                      <option value="Ltr">Litre</option>
                      <option value="Pcs">Pieces</option>
                      <option value="Box">Box</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Category (केटेगरी)</label>
                  <select value={rawFormCategory} onChange={e => setRawFormCategory(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold outline-none cursor-pointer focus:border-green-500">
                    {RAW_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>

                {/* 👉 यहाँ डालेंगे भाव (Rate) */}
                <div className="space-y-1 bg-green-50 dark:bg-green-900/10 p-2.5 rounded-xl border border-green-200 dark:border-green-800/40">
                  <label className="text-[10px] font-black uppercase text-green-700 dark:text-green-400 flex items-center justify-between">
                    <span>खरीद भाव / Rate (₹ प्रति {rawFormUnit}) *</span>
                    <span className="text-[9px] font-normal text-neutral-500">जैसे 1 {rawFormUnit} की कीमत</span>
                  </label>
                  <input 
                    type="number" 
                    step="0.01" 
                    min={0}
                    value={rawFormRate} 
                    onChange={e => setRawFormRate(e.target.value === '' ? '' : Number(e.target.value))} 
                    placeholder={`उदा: ₹45 प्रति ${rawFormUnit}`} 
                    className="w-full bg-white dark:bg-neutral-950 border-2 border-green-500/50 focus:border-green-500 rounded-lg px-3 py-2 text-sm font-mono font-black outline-none" 
                  />
                </div>

                {editRawId ? (
                  <div className="space-y-2 p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700">
                    <div className="flex justify-between items-center mb-1 border-b border-neutral-200 dark:border-neutral-700 pb-2">
                      <p className="text-[10px] font-black uppercase text-neutral-500">अभी का स्टॉक (Current Stock):</p>
                      <p className="text-sm font-black font-mono text-neutral-900 dark:text-white">{rawFormStock} {rawFormUnit}</p>
                    </div>
                    <label className="text-[10px] font-black uppercase text-neutral-500 block">स्टॉक अपडेट करें (Action):</label>
                    <div className="flex gap-1 bg-white dark:bg-neutral-900 p-1 rounded-lg border border-neutral-200 dark:border-neutral-700">
                      <button type="button" onClick={() => setRawActionType('add')} className={`flex-1 py-1.5 text-[10px] font-black uppercase rounded transition-colors ${rawActionType==='add' ? 'bg-green-600 text-white shadow' : 'text-neutral-500'}`}>+ माल आया</button>
                      <button type="button" onClick={() => setRawActionType('reduce')} className={`flex-1 py-1.5 text-[10px] font-black uppercase rounded transition-colors ${rawActionType==='reduce' ? 'bg-orange-600 text-white shadow' : 'text-neutral-500'}`}>- खराब हुआ</button>
                      <button type="button" onClick={() => setRawActionType('set')} className={`flex-1 py-1.5 text-[10px] font-black uppercase rounded transition-colors ${rawActionType==='set' ? 'bg-blue-600 text-white shadow' : 'text-neutral-500'}`}>= सीधा लिखें</button>
                    </div>
                    <input 
                      type="number" 
                      min={0} 
                      step="0.0001" 
                      value={rawActionQty} 
                      onChange={e=>setRawActionQty(e.target.value as any)} 
                      placeholder={rawActionType === 'add' ? `कितना ${rawFormUnit} नया आया?` : rawActionType === 'reduce' ? `कितना ${rawFormUnit} खराब/वेस्ट हुआ?` : 'नया स्टॉक बिलकुल सीधा लिखें...'} 
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-lg px-3 py-2 text-xs font-mono font-bold outline-none mt-1" 
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-neutral-500">Initial Stock (शुरुआती स्टॉक)</label>
                    <input type="number" required min={0} step="0.0001" value={rawFormStock} onChange={e=>setRawFormStock(e.target.value as any)} placeholder="0.00" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none focus:border-green-500" />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Low Stock Alert Below:</label>
                  <input type="number" required min={0} step="0.0001" value={rawFormLowAlert} onChange={e=>setRawFormLowAlert(e.target.value as any)} placeholder="e.g. 5" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold outline-none focus:border-red-500" />
                </div>
                
                <button type="submit" className="w-full py-3 mt-2 bg-green-600 hover:bg-green-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all">
                  Save Material & Rate (सेव करें)
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    {/* 👉 NEW BULK POPUP: PURCHASE ENTRY (एक साथ सारा माल चढ़ाएं) */}
      <AnimatePresence>
        {isPurchaseModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-3xl w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
              
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <div>
                  <h3 className="font-black text-sm uppercase text-blue-600 flex items-center gap-2">
                    <SafeFileText size={18} /> Bulk Purchase Entry (एक साथ सारा माल चढ़ाएं)
                  </h3>
                  <p className="text-[10px] text-neutral-500 font-bold mt-1">आइटम मैन्युअली जोड़ें या 📸 AI से बिल स्कैन करें</p>
                </div>
                
                <div className="flex items-center gap-2">
                  {/* 📸 AI Camera Scan Button */}
                  <label 
                    className={`bg-purple-600 hover:bg-purple-500 text-white px-3.5 py-2 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 shadow-md cursor-pointer transition-all ${
                      isScanningBill ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    {isScanningBill ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Scanning...</span>
                      </>
                    ) : (
                      <>
                        <span>📸 Scan Bill (AI)</span>
                      </>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      capture="environment" 
                      className="hidden" 
                      onChange={handleScanBillWithCamera} 
                    />
                  </label>

                  <button onClick={() => setIsPurchaseModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-full"><X size={20} /></button>
                </div>
              </div>
              
              {/* TOP: Input Section */}
              <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/50 p-3 rounded-2xl shrink-0 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-1/4">
                    <label className="text-[10px] font-black uppercase text-blue-600">Date (तारीख)</label>
                    <input type="date" value={purchaseDate} onChange={e=>setPurchaseDate(e.target.value)} className="w-full bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-700/50 rounded-xl px-2 py-2 text-xs font-bold outline-none focus:border-blue-500 cursor-pointer" />
                  </div>
                  
                  {/* Smart Searchable Dropdown */}
                  <div className="w-2/4 relative">
                    <label className="text-[10px] font-black uppercase text-blue-600">Item (कच्चा माल)</label>
                    <input 
                      type="text" 
                      placeholder="🔍 कच्चा माल खोजें / चुनें..." 
                      value={purchaseSearchTerm}
onChange={e => handleTitleCaseInput(e, (val) => {
  setPurchaseSearchTerm(val);
  setShowPurchaseDropdown(true);
  setPurchaseItemId(''); 
})}
                      onFocus={() => setShowPurchaseDropdown(true)}
                      onBlur={() => setTimeout(() => setShowPurchaseDropdown(false), 200)}
                      className="w-full bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-700/50 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-blue-500"
                    />
                    {showPurchaseDropdown && (
                      <div className="absolute z-50 top-full left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl shadow-xl">
                        {rawMaterials.filter(rm => rm.name.toLowerCase().includes(purchaseSearchTerm.toLowerCase())).map(rm => (
                          <div key={rm.id} onClick={() => { setPurchaseItemId(rm.id); setPurchaseSearchTerm(`${rm.name} (${rm.unit})`); setShowPurchaseDropdown(false); }} className="p-2.5 text-xs border-b border-neutral-100 dark:border-neutral-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 cursor-pointer text-neutral-800 dark:text-neutral-200">
                            {rm.name} <span className="text-[10px] text-neutral-500">({rm.unit})</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="w-1/4">
                    <label className="text-[10px] font-black uppercase text-blue-600">Qty (मात्रा)</label>
                    <input type="number" step="0.0001" min={0.0001} value={purchaseQty} onChange={e=>setPurchaseQty(e.target.value === '' ? '' : Number(e.target.value))} placeholder="e.g. 10" className="w-full bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-700/50 rounded-xl px-2 py-2 text-xs font-mono font-bold outline-none focus:border-blue-500" />
                  </div>

                  <div className="w-1/4">
                    <label className="text-[10px] font-black uppercase text-blue-600">Rate (भाव)</label>
                    <input type="number" step="0.01" min={0} value={purchaseRate} onChange={e=>setPurchaseRate(e.target.value === '' ? '' : Number(e.target.value))} placeholder="₹" className="w-full bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-700/50 rounded-xl px-2 py-2 text-xs font-mono font-bold outline-none focus:border-blue-500" />
                  </div>

                  <div className="w-auto pt-4">
                    <button type="button" onClick={() => {
                       if (!purchaseItemId || !purchaseQty || !purchaseRate) return toast.error("माल, मात्रा और भाव भरना अनिवार्य है!");
                       const selectedMaterial = rawMaterials.find(r => r.id === purchaseItemId);
                       const amount = Number(purchaseQty) * Number(purchaseRate);
                       
                       setPurchaseItemList(prev => [...prev, {
                         rawId: purchaseItemId,
                         name: selectedMaterial.name,
                         unit: selectedMaterial.unit,
                         qty: Number(purchaseQty),
                         rate: Number(purchaseRate),
                         amount: amount
                       }]);
                       
                       // Reset Inputs for next item
                       setPurchaseItemId('');
                       setPurchaseSearchTerm('');
                       setPurchaseQty('');
                       setPurchaseRate('');
                       toast.success(`${selectedMaterial.name} लिस्ट में जुड़ गया!`);
                    }} className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase shadow shrink-0">
                      + Add
                    </button>
                  </div>
                </div>
              </div>

              {/* MIDDLE: List of Added Items */}
              <div className="flex-1 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-xl bg-neutral-50 dark:bg-neutral-900/50">
                {purchaseItemList.length === 0 ? (
                  <div className="flex items-center justify-center h-32 text-neutral-400 text-xs font-bold uppercase">
                    लिस्ट खाली है। ऊपर से आइटम जोड़ें।
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 sticky top-0">
                      <tr>
                        <th className="py-2 px-3 font-black">Item Name</th>
                        <th className="py-2 px-3 font-black text-center">Qty</th>
                        <th className="py-2 px-3 font-black text-right">Rate</th>
                        <th className="py-2 px-3 font-black text-right">Amount</th>
                        <th className="py-2 px-3 font-black text-center">🗑️</th>
                      </tr>
                    </thead>
                   <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {purchaseItemList.map((item, idx) => (
                        <tr key={idx} className="bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                          <td className="py-2 px-3 font-bold">
                            {/* आइटम का नाम एडिटेबल */}
                            <input 
                              type="text" 
                              value={item.name} 
                              onChange={(e) => handleTitleCaseInput(e, (val) => {
                                setPurchaseItemList(prev => {
                                  const next = [...prev];
                                  next[idx].name = val;
                                  return next;
                                });
                              })}
                              className="bg-transparent border-b border-transparent hover:border-neutral-300 focus:border-blue-500 outline-none w-full font-bold text-xs"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            {/* मात्रा (Qty) एडिटेबल */}
                            <div className="flex items-center justify-center gap-1">
                              <input 
                                type="number" 
                                step="0.001" 
                                value={item.qty} 
                                onChange={(e) => {
                                  const newQty = Number(e.target.value) || 0;
                                  setPurchaseItemList(prev => {
                                    const next = [...prev];
                                    next[idx].qty = newQty;
                                    next[idx].amount = newQty * next[idx].rate;
                                    return next;
                                  });
                                }}
                                className="w-16 bg-neutral-100 dark:bg-neutral-800 rounded px-1.5 py-0.5 text-center font-mono font-bold text-xs outline-none focus:border-blue-500 border border-neutral-300 dark:border-neutral-700"
                              />
                              <span className="text-[10px] text-neutral-500">{item.unit}</span>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right">
                            {/* भाव (Rate) एडिटेबल */}
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-neutral-400 text-xs">₹</span>
                              <input 
                                type="number" 
                                step="0.01" 
                                value={item.rate} 
                                onChange={(e) => {
                                  const newRate = Number(e.target.value) || 0;
                                  setPurchaseItemList(prev => {
                                    const next = [...prev];
                                    next[idx].rate = newRate;
                                    next[idx].amount = next[idx].qty * newRate;
                                    return next;
                                  });
                                }}
                                className="w-16 bg-neutral-100 dark:bg-neutral-800 rounded px-1.5 py-0.5 text-right font-mono font-bold text-xs outline-none focus:border-blue-500 border border-neutral-300 dark:border-neutral-700"
                              />
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-black text-blue-600 dark:text-blue-400">
                            ₹{item.amount.toFixed(2)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button 
                              onClick={() => setPurchaseItemList(prev => prev.filter((_, i) => i !== idx))} 
                              className="text-red-500 hover:bg-red-100 dark:hover:bg-red-900/40 p-1 rounded transition-colors"
                              title="हटाएँ"
                            >
                              <SafeTrash2 size={14}/>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

         {/* BOTTOM: Grand Total, Vendor Due & Save */}
              <div className="flex flex-col gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 shrink-0">
                
                {/* 👉 NEW: VENDOR & PARTIAL PAYMENT SECTION WITH AUTO-DROPDOWN */}
                <div className="flex items-end gap-3 bg-blue-50 dark:bg-blue-900/20 p-2.5 rounded-xl border border-blue-200 dark:border-blue-800/50 relative">
                   
                   {/* 🔍 Smart Vendor Dropdown Box */}
                   <div className="flex-1 relative">
                     <div className="flex justify-between items-center mb-1">
                       <label className="text-[10px] font-black uppercase text-blue-600">
                         वेंडर / दुकानदार का नाम *
                       </label>
                       {purchaseVendorPhone && (
                         <span className="text-[9px] font-mono font-bold text-green-600 bg-green-100 dark:bg-green-900/30 px-1.5 rounded">
                           📞 {purchaseVendorPhone} (Linked)
                         </span>
                       )}
                     </div>

                     <input 
                       type="text" 
                       value={purchaseVendorName} 
                       onChange={e => handleTitleCaseInput(e, (val) => {
                         setPurchaseVendorName(val);
                         setShowVendorDropdown(true);
                       })} 
                       onFocus={() => setShowVendorDropdown(true)}
                       onBlur={() => setTimeout(() => setShowVendorDropdown(false), 250)}
                       placeholder="🔍 नाम लिखें या लिस्ट से चुनें..." 
                       className="w-full bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-700/50 rounded-lg px-2.5 py-1.5 text-xs font-bold outline-none focus:border-blue-500" 
                     />

                     {/* लटकती हुई (Floating) ड्रॉपडाउन लिस्ट */}
                     {showVendorDropdown && vendorsList.length > 0 && (
                       <div className="absolute z-50 bottom-full left-0 right-0 mb-1 max-h-48 overflow-y-auto bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl shadow-2xl">
                         <div className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 border-b border-neutral-200 dark:border-neutral-700 text-[9px] font-black uppercase text-neutral-500 sticky top-0">
                           📋 पुराने व्यापारी (क्लिक करके चुनें)
                         </div>

                         {vendorsList
                           .filter(v => {
                             if (!purchaseVendorName.trim()) return true;
                             const q = purchaseVendorName.toLowerCase().trim();
                             return v.name.toLowerCase().includes(q) || String(v.phone || '').includes(q);
                           })
                           .slice(0, 10)
                           .map(v => (
                             <div 
                               key={v.id} 
                               onMouseDown={() => {
                                 setPurchaseVendorName(v.name);
                                 setPurchaseVendorPhone(v.phone || '');
                                 setShowVendorDropdown(false);
                               }}
                               className="p-2.5 text-xs border-b border-neutral-100 dark:border-neutral-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 cursor-pointer flex justify-between items-center transition-colors"
                             >
                               <div>
                                 <p className="font-bold text-neutral-900 dark:text-white uppercase">{v.name}</p>
                                 {v.phone ? (
                                   <p className="text-[10px] text-green-600 font-mono mt-0.5">📞 {v.phone}</p>
                                 ) : (
                                   <p className="text-[9px] text-neutral-400 italic mt-0.5">नंबर सेव नहीं है</p>
                                 )}
                               </div>

                               {Number(v.totalDue) > 0 ? (
                                 <span className="text-[9px] bg-red-100 dark:bg-red-900/40 text-red-600 font-bold px-2 py-0.5 rounded border border-red-200 dark:border-red-800">
                                   उधार: ₹{Number(v.totalDue).toFixed(2)}
                                 </span>
                               ) : (
                                 <span className="text-[9px] bg-green-100 text-green-700 font-bold px-1.5 py-0.5 rounded">
                                   चुकता ✓
                                 </span>
                               )}
                             </div>
                           ))}

                         {vendorsList.filter(v => {
                           if (!purchaseVendorName.trim()) return true;
                           const q = purchaseVendorName.toLowerCase().trim();
                           return v.name.toLowerCase().includes(q) || String(v.phone || '').includes(q);
                         }).length === 0 && (
                           <div className="p-3 text-xs text-neutral-500 text-center">
                             नया वेंडर! यही नाम सेव हो जाएगा।
                           </div>
                         )}
                       </div>
                     )}
                   </div>
                   
                   <div className="w-1/4">
                     <label className="text-[10px] font-black uppercase text-green-600 block mb-1">कितने पैसे दिए (PAID)</label>
                     <input type="number" value={purchasePaidAmount} onChange={e => setPurchasePaidAmount(e.target.value === '' ? '' : Number(e.target.value))} placeholder="₹" className="w-full bg-white dark:bg-neutral-900 border border-green-200 dark:border-green-700/50 rounded-lg px-2 py-1.5 text-xs font-mono font-bold outline-none focus:border-green-500 text-green-700" />
                   </div>
                   
                    <div className="w-1/4">
                     <label className="text-[10px] font-black uppercase text-red-500 block mb-1">कितने बाकी हैं (DUE)</label>
                     <div className="w-full bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-lg px-2 py-1.5 text-xs font-mono font-black text-red-600 text-right">
                       ₹{Math.max(0, purchaseItemList.reduce((sum, item) => sum + item.amount, 0) - (Number(purchasePaidAmount) || 0)).toFixed(2)}
                     </div>
                   </div>
                </div>
                {Number(purchasePaidAmount) > 0 && (
                  <div className="flex items-center justify-between gap-2 bg-neutral-100 dark:bg-neutral-800/80 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                    <span className="text-[10px] font-black uppercase text-neutral-500">पैसा कहाँ से दिया (Paid From):</span>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setPurchasePaySource('drawer')} className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${purchasePaySource === 'drawer' ? 'bg-amber-500 text-black' : 'bg-white dark:bg-neutral-900 text-neutral-500'}`}>💵 गल्ले से</button>
                      <button type="button" onClick={() => setPurchasePaySource('pocket')} className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${purchasePaySource === 'pocket' ? 'bg-purple-600 text-white' : 'bg-white dark:bg-neutral-900 text-neutral-500'}`}>👛 जेब से</button>
                      <button type="button" onClick={() => setPurchasePaySource('upi')} className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${purchasePaySource === 'upi' ? 'bg-blue-600 text-white' : 'bg-white dark:bg-neutral-900 text-neutral-500'}`}>📱 UPI</button>
                    </div>
                  </div>
                )}
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-[10px] font-black uppercase text-neutral-500">Grand Total ({purchaseItemList.length} Items)</p>
                    <p className="text-xl font-black font-mono text-blue-700 dark:text-blue-400">
                      ₹{purchaseItemList.reduce((sum, item) => sum + item.amount, 0).toFixed(2)}
                    </p>
                  </div>

                  <button 
                    onClick={async () => {
                      if (purchaseItemList.length === 0) return toast.error("सेव करने के लिए लिस्ट में कम से कम 1 आइटम होना चाहिए!");
                      if (!purchaseVendorName.trim()) return toast.error("कृपया वेंडर (दुकानदार) का नाम लिखें!");
                      
                      const grandTotal = purchaseItemList.reduce((sum, item) => sum + item.amount, 0);
                      const paidAmt = Number(purchasePaidAmount) || 0;
                      const dueAmt = grandTotal - paidAmt;
                      
                      const toastId = toast.loading("माल चढ़ाया जा रहा है...");
                      
                      try {
                        const batch = writeBatch(db);
                        
                        // वेंडर का ID बनाने के लिए नाम के स्पेस हटा दिए
                        const vendorId = purchaseVendorName.trim().toLowerCase().replace(/\s+/g, '_');

                        purchaseItemList.forEach((item) => {
                           // स्टॉक बढ़ाएं
                           const rawRef = doc(db, "raw_materials", item.rawId);
                           batch.update(rawRef, {
                             stock: increment(item.qty),
                             totalReceived: increment(item.qty),
                             lastRate: Number(item.rate) 
                           });
                           
                           // परचेस हिस्ट्री सेव करें
                           const purchaseRef = doc(collection(db, "raw_purchases"));
                           batch.set(purchaseRef, {
                             rawId: item.rawId, name: item.name, unit: item.unit, qty: item.qty, rate: item.rate, amount: item.amount,
                             vendorName: purchaseVendorName.trim(), // 👉 नया
                             date: purchaseDate, timestamp: new Date()
                           });
                        });

                        // 👉 NEW: वेंडर के उधार खाते में जोड़ें (Vendor Ledger)
                        const vendorRef = doc(db, "vendors", vendorId);
                        batch.set(vendorRef, {
                           name: purchaseVendorName.trim(),
                           totalPurchased: increment(grandTotal),
                           totalPaid: increment(paidAmt),
                           totalDue: increment(dueAmt),
                           lastPurchaseDate: purchaseDate,
                           updatedAt: new Date()
                        }, { merge: true });

                        // 👉 NEW: गल्ले का खर्च (सिर्फ उतना ही कटेगा जितने नकद पैसे दिए हैं)
                         if (paidAmt > 0) {
                           const srcTag = purchasePaySource === 'drawer' ? 'गल्ले से' : purchasePaySource === 'pocket' ? 'जेब से' : 'UPI';
                           const expenseRef = doc(collection(db, "daily_expenses"));
                           batch.set(expenseRef, {
                              title: `Paid to ${purchaseVendorName.trim()} (${srcTag})`,
                              amount: paidAmt,
                              category: 'Raw Material',
                              source: purchasePaySource,
                              date: purchaseDate,
                              timestamp: new Date(),
                              enteredBy: currentUser?.name || 'Staff'
                           });
                        }

                        await batch.commit();

                        toast.dismiss(toastId);
                        if (dueAmt > 0) {
                          toast.success(`माल जुड़ गया! ₹${dueAmt} ${purchaseVendorName} के खाते में उधार चढ़ गया। 📕`);
                        } else {
                          toast.success(`माल जुड़ गया! पूरा पेमेंट हो गया। ✅`);
                        }
                        
                        // फॉर्म क्लियर करें
                        setPurchaseItemList([]);
                        setPurchaseVendorName('');
                        setPurchasePaidAmount('');
                        setIsPurchaseModalOpen(false);
                        
                      } catch (err) {
                        toast.dismiss(toastId);
                        toast.error("एंट्री सेव करने में समस्या आई!");
                        console.error(err);
                      }
                    }} 
                    disabled={purchaseItemList.length === 0}
                    className="py-3 px-8 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-400 text-white font-black uppercase text-sm rounded-xl shadow-lg transition-all"
                  >
                    Save Invoice (सेव करें)
                  </button>
                </div>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>
     {/* 👉 NEW POPUP: PURCHASE HISTORY MODAL (DATE, ITEM, VENDOR FILTER + TOTAL) */}
      <AnimatePresence>
        {isPurchaseHistoryModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-5xl w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
              
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <div>
                  <h3 className="font-black text-sm uppercase text-indigo-600 flex items-center gap-2">
                    <History size={18} /> Raw Material Purchase History (खरीदा हुआ माल)
                  </h3>
                  <p className="text-[10px] text-neutral-500 font-bold mt-1">
                    Date, Item या Vendor के अनुसार फ़िल्टर करें और तुरंत Total राशि व मात्रा देखें
                  </p>
                </div>
                <button onClick={() => setIsPurchaseHistoryModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-full"><X size={20} /></button>
              </div>

              {/* QUICK DATE PRESETS + SEARCH + CLEAR */}
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-2.5 bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-2xl border border-neutral-200 dark:border-neutral-700 shrink-0">
                <div className="flex flex-wrap bg-neutral-200 dark:bg-neutral-800 p-1 rounded-xl shadow-inner gap-1">
                  <button 
                    onClick={() => { setPurchaseHistoryExactDate(''); setPurchaseHistoryFilter('today'); }} 
                    className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                      !purchaseHistoryExactDate && purchaseHistoryFilter === 'today' ? 'bg-indigo-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    Today (आज)
                  </button>
                  <button 
                    onClick={() => { setPurchaseHistoryExactDate(''); setPurchaseHistoryFilter('this_month'); }} 
                    className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                      !purchaseHistoryExactDate && purchaseHistoryFilter === 'this_month' ? 'bg-indigo-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    This Month (इस महीने)
                  </button>
                  <button 
                    onClick={() => { setPurchaseHistoryExactDate(''); setPurchaseHistoryFilter('last_month'); }} 
                    className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                      !purchaseHistoryExactDate && purchaseHistoryFilter === 'last_month' ? 'bg-indigo-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    Last Month (पिछला महीना)
                  </button>
                  <button 
                    onClick={() => { setPurchaseHistoryExactDate(''); setPurchaseHistoryFilter('all'); }} 
                    className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all ${
                      !purchaseHistoryExactDate && purchaseHistoryFilter === 'all' ? 'bg-indigo-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    All Time (सब)
                  </button>
                  <button 
                    onClick={() => { setPurchaseHistoryExactDate(''); setPurchaseHistoryFilter('custom'); }} 
                    className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all flex items-center gap-1 ${
                      !purchaseHistoryExactDate && purchaseHistoryFilter === 'custom' ? 'bg-indigo-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    📅 Range
                  </button>
                </div>

                <div className="flex items-center gap-2 w-full lg:w-auto">
                  <div className="flex-1 lg:w-60 relative">
                    <SafeSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={14} />
                    <input 
                      type="text" 
                      placeholder="माल, वेंडर या तारीख खोजें..." 
                      value={purchaseHistorySearch} 
                      onChange={handleTitleCaseChange(setPurchaseHistorySearch)}
                      className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold outline-none focus:border-indigo-500" 
                    />
                  </div>
                  {(purchaseHistoryExactDate || purchaseHistoryItemFilter !== 'All' || purchaseHistoryVendorFilter !== 'All' || purchaseHistorySearch) && (
                    <button
                      onClick={() => {
                        setPurchaseHistoryExactDate('');
                        setPurchaseHistoryItemFilter('All');
                        setPurchaseHistoryVendorFilter('All');
                        setPurchaseHistorySearch('');
                      }}
                      className="px-3 py-1.5 bg-red-50 dark:bg-red-900/20 text-red-600 border border-red-200 dark:border-red-800 rounded-xl text-[10px] font-black uppercase hover:bg-red-100 shrink-0"
                    >
                      ✕ Clear
                    </button>
                  )}
                </div>
              </div>

              {/* DEDICATED DATE, ITEM, VENDOR & SORT FILTERS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 rounded-2xl border border-indigo-200/70 dark:border-indigo-800/40 shrink-0">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 flex justify-between">
                    <span>📅 Exact Date (खास तारीख)</span>
                    {purchaseHistoryExactDate && (
                      <button onClick={() => setPurchaseHistoryExactDate('')} className="text-red-500 hover:underline">Reset</button>
                    )}
                  </label>
                  <input 
                    type="date" 
                    value={purchaseHistoryExactDate} 
                    onChange={e => setPurchaseHistoryExactDate(e.target.value)} 
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none focus:border-indigo-500 cursor-pointer" 
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">📦 Item Filter (माल चुनें)</label>
                  <select 
                    value={purchaseHistoryItemFilter} 
                    onChange={e => setPurchaseHistoryItemFilter(e.target.value)} 
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="All">All Items (सभी सामान)</option>
                    {purchaseHistoryItemOptions.map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">🏪 Vendor Filter (व्यापारी चुनें)</label>
                  <select 
                    value={purchaseHistoryVendorFilter} 
                    onChange={e => setPurchaseHistoryVendorFilter(e.target.value)} 
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="All">All Vendors (सभी व्यापारी)</option>
                    {purchaseHistoryVendorOptions.map(vendor => (
                      <option key={vendor} value={vendor}>{vendor}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">↕️ Sort By (क्रम)</label>
                  <select 
                    value={purchaseHistorySortBy} 
                    onChange={e => setPurchaseHistorySortBy(e.target.value as any)} 
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="date_desc">Date: Newest First (नई तारीख)</option>
                    <option value="date_asc">Date: Oldest First (पुरानी तारीख)</option>
                    <option value="amount_desc">Amount: High to Low (ज्यादा राशि)</option>
                    <option value="amount_asc">Amount: Low to High (कम राशि)</option>
                  </select>
                </div>
              </div>

              {/* Custom Date Range Pickers */}
              {!purchaseHistoryExactDate && purchaseHistoryFilter === 'custom' && (
                <div className="flex items-center gap-3 bg-indigo-50/50 dark:bg-indigo-900/10 p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800/40 shrink-0">
                  <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400">तारीख से:</span>
                  <input 
                    type="date" 
                    value={purchaseHistoryStartDate} 
                    onChange={e => setPurchaseHistoryStartDate(e.target.value)} 
                    className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-bold outline-none cursor-pointer" 
                  />
                  <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400">तक:</span>
                  <input 
                    type="date" 
                    value={purchaseHistoryEndDate} 
                    onChange={e => setPurchaseHistoryEndDate(e.target.value)} 
                    className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-bold outline-none cursor-pointer" 
                  />
                </div>
              )}

              {isPurchaseHistoryLoading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin text-indigo-500" size={32} /></div>
              ) : (
                <>
                  {/* SUMMARY CARDS: TOTAL AMOUNT + TOTAL QTY + ENTRIES */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 shrink-0">
                    <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800/50 p-3.5 rounded-2xl shadow-sm">
                      <p className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 truncate">
                        {purchaseHistoryExactDate
                          ? `Date: ${purchaseHistoryExactDate}`
                          : purchaseHistoryFilter === 'today'
                          ? 'आज का कुल माल (Today Total)'
                          : purchaseHistoryFilter === 'this_month'
                          ? 'इस महीने का कुल माल (This Month)'
                          : purchaseHistoryFilter === 'last_month'
                          ? 'पिछले महीने का कुल माल (Last Month)'
                          : purchaseHistoryFilter === 'custom'
                          ? `${purchaseHistoryStartDate} to ${purchaseHistoryEndDate}`
                          : 'कुल माल (All Time)'}
                        {purchaseHistoryItemFilter !== 'All' ? ` • ${purchaseHistoryItemFilter}` : ''}
                        {purchaseHistoryVendorFilter !== 'All' ? ` • ${purchaseHistoryVendorFilter}` : ''}
                      </p>
                      <p className="text-2xl font-black font-mono text-indigo-700 dark:text-indigo-300 mt-1">
                        ₹{purchaseHistoryTotals.totalAmount.toFixed(2)}
                      </p>
                    </div>

                    <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 p-3.5 rounded-2xl shadow-sm">
                      <p className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400">कुल मात्रा (Filtered Qty Total)</p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {Object.keys(purchaseHistoryTotals.qtyByUnit).length === 0 ? (
                          <span className="text-lg font-black font-mono text-neutral-400">0</span>
                        ) : (
                          Object.entries(purchaseHistoryTotals.qtyByUnit).map(([unit, qty]) => (
                            <span key={unit} className="bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-lg text-sm font-black font-mono text-emerald-700 dark:text-emerald-400">
                              {Number(qty.toFixed(3))} {unit}
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 p-3.5 rounded-2xl shadow-sm flex justify-between items-center">
                      <div>
                        <p className="text-[10px] font-black uppercase text-neutral-500">Entries Found</p>
                        <p className="text-2xl font-black font-mono text-neutral-800 dark:text-neutral-200 mt-1">{filteredPurchaseHistory.length}</p>
                      </div>
                      <button
                        onClick={() => triggerCsvDownload(
                          filteredPurchaseHistory.map(i => ({
                            date: getPurchaseItemDateStr(i),
                            name: i.name || '',
                            vendorName: i.vendorName || '',
                            qty: `${i.qty || 0} ${i.unit || ''}`,
                            rate: i.rate || 0,
                            amount: Number(i.amount || 0).toFixed(2)
                          })),
                          `Purchase_History_${new Date().toISOString().split('T')[0]}`,
                          ['Date', 'Item Name', 'Vendor', 'Qty', 'Rate', 'Total'],
                          ['date', 'name', 'vendorName', 'qty', 'rate', 'amount']
                        )}
                        className="px-3 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-[10px] font-black uppercase shadow"
                      >
                        📥 Excel
                      </button>
                    </div>
                  </div>

                  {/* TABLE WITH STICKY TOTAL FOOTER */}
                  <div className="flex-1 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-2xl bg-neutral-50 dark:bg-neutral-900/50">
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 sticky top-0 z-10">
                        <tr>
                          <th className="py-2.5 px-3 font-black">Date (तारीख)</th>
                          <th className="py-2.5 px-3 font-black">Item Name</th>
                          <th className="py-2.5 px-3 font-black">Vendor (व्यापारी)</th>
                          <th className="py-2.5 px-3 font-black text-center">Qty (मात्रा)</th>
                          <th className="py-2.5 px-3 font-black text-right">Rate (भाव)</th>
                          <th className="py-2.5 px-3 font-black text-right">Total (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {filteredPurchaseHistory.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-12 text-center text-neutral-400 font-bold">
                              इस फ़िल्टर में कोई खरीद एंट्री नहीं मिली।
                            </td>
                          </tr>
                        ) : (
                          filteredPurchaseHistory.map((item) => (
                            <tr key={item.id} className="bg-white dark:bg-neutral-900 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors">
                              <td className="py-2.5 px-3 font-bold text-neutral-700 dark:text-neutral-300 font-mono">
                                {getPurchaseItemDateStr(item)}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-neutral-900 dark:text-white">
                                <button
                                  type="button"
                                  onClick={() => setPurchaseHistoryItemFilter(String(item.name || '').trim())}
                                  className="hover:text-indigo-600 hover:underline text-left"
                                  title="सिर्फ इस आइटम का टोटल देखने के लिए क्लिक करें"
                                >
                                  {item.name}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 font-bold text-neutral-500">
                                {item.vendorName ? (
                                  <button
                                    type="button"
                                    onClick={() => setPurchaseHistoryVendorFilter(String(item.vendorName).trim())}
                                    className="hover:text-indigo-600 hover:underline text-left"
                                    title="सिर्फ इस वेंडर का टोटल देखने के लिए क्लिक करें"
                                  >
                                    {item.vendorName}
                                  </button>
                                ) : '--'}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono font-bold">{item.qty} <span className="text-[9px] text-neutral-500">{item.unit}</span></td>
                              <td className="py-2.5 px-3 text-right font-mono text-neutral-500">₹{item.rate}</td>
                              <td className="py-2.5 px-3 text-right font-mono font-black text-indigo-600 dark:text-indigo-400">₹{Number(item.amount || 0).toFixed(2)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {filteredPurchaseHistory.length > 0 && (
                        <tfoot className="sticky bottom-0 z-10 bg-indigo-50 dark:bg-neutral-800 border-t-2 border-indigo-300 dark:border-neutral-700">
                          <tr>
                            <td colSpan={3} className="py-3 px-3 font-black uppercase text-indigo-700 dark:text-indigo-300 text-xs">
                              Filtered Grand Total ({filteredPurchaseHistory.length} Entries)
                            </td>
                            <td className="py-3 px-3 text-center font-mono font-black text-emerald-700 dark:text-emerald-400">
                              {Object.entries(purchaseHistoryTotals.qtyByUnit).map(([u, q]) => `${Number(q.toFixed(3))} ${u}`).join(' + ')}
                            </td>
                            <td className="py-3 px-3 text-right text-neutral-400">--</td>
                            <td className="py-3 px-3 text-right font-mono font-black text-sm text-indigo-700 dark:text-indigo-300">
                              ₹{purchaseHistoryTotals.totalAmount.toFixed(2)}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
  {/* 👉 NEW POPUP: MONTH END STOCK REPORT MODAL */}
      <AnimatePresence>
        {isStockReportModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-[95vw] w-full rounded-3xl p-6 shadow-2xl space-y-4 h-[95vh] flex flex-col">
              
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <div>
                  <h3 className="font-black text-sm uppercase text-purple-600 flex items-center gap-2">
                    <SafeBarChart3 size={18} /> Stock Report (महीने का स्टॉक)
                  </h3>
                  <p className="text-[10px] text-neutral-500 font-bold mt-1">
                    नीचे तारीख चुनें और Excel डाउनलोड करें (लाइव डेटा ऑल-टाइम स्टॉक दिखाता है)।
                  </p>
                </div>
                
                {/* 👉 NEW: Custom Date Picker and Download Button */}
                <div className="flex gap-3 items-center">
                  <div className="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 shadow-sm">
                    <span className="text-[10px] font-black uppercase text-neutral-500 px-1">From</span>
                    <input type="date" value={stockStartDate} onChange={e => setStockStartDate(e.target.value)} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1.5 text-xs font-bold outline-none cursor-pointer" />
                    <span className="text-[10px] font-black uppercase text-neutral-500 px-1">To</span>
                    <input type="date" value={stockEndDate} onChange={e => setStockEndDate(e.target.value)} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1.5 text-xs font-bold outline-none cursor-pointer" />
                  </div>

                  <button onClick={handleDownloadStockReport} className="bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-xl text-[11px] font-black uppercase flex items-center gap-1.5 shadow-sm">
                    📥 Download Excel
                  </button>
                  <button onClick={() => setIsStockReportModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 p-2 rounded-full ml-2">
                    <X size={20} />
                  </button>
                </div>
              </div>

             {/* 👉 TOTALS SUMMARY CARDS (टेबल के ऊपर) */}
              {(() => {
                // चुनी गई तारीख के बीच की गई नई खरीद की मैपिंग
                const periodPurchasesMap: { [rawId: string]: number } = {};
                purchaseHistoryList.forEach(p => {
                  let pDate = p.date;
                  if (!pDate && p.timestamp) {
                    const d = p.timestamp?.toDate ? p.timestamp.toDate() : new Date(p.timestamp);
                    pDate = d.toISOString().split('T')[0];
                  }
                  if (pDate && pDate >= stockStartDate && pDate <= stockEndDate && p.rawId) {
                    periodPurchasesMap[p.rawId] = (periodPurchasesMap[p.rawId] || 0) + (Number(p.qty) || 0);
                  }
                });

                // कुल असली स्टॉक की कीमत
                const totalActualVal = rawMaterials.reduce((sum, r) => sum + ((Number(r.stock) || 0) * (Number(r.lastRate) || 0)), 0);
                
                // प्रारंभिक + नई खरीद की कुल कीमत (Total Available Value)
                const totalAvailableVal = rawMaterials.reduce((sum, r) => {
                  const opening = Number(r.openingStock !== undefined ? r.openingStock : r.stock) || 0;
                  const newBuy = periodPurchasesMap[r.id] || 0;
                  return sum + ((opening + newBuy) * (Number(r.lastRate) || 0));
                }, 0);

                const totalConsumedVal = Math.max(0, totalAvailableVal - totalActualVal);

                return (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
                      <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-xl border border-blue-200 dark:border-blue-800/50">
                        <p className="text-[10px] font-black uppercase text-blue-600">कुल प्रकार का माल</p>
                        <p className="text-lg font-black font-mono text-blue-700 dark:text-blue-400">{rawMaterials.length} Items</p>
                      </div>
                      <div className="bg-purple-50 dark:bg-purple-900/20 p-3 rounded-xl border border-purple-200 dark:border-purple-800/50">
                        <p className="text-[10px] font-black uppercase text-purple-600">कुल उपलब्ध माल (Available)</p>
                        <p className="text-lg font-black font-mono text-purple-700 dark:text-purple-400">₹{totalAvailableVal.toFixed(2)}</p>
                      </div>
                      <div className="bg-green-50 dark:bg-green-900/20 p-3 rounded-xl border border-green-200 dark:border-green-800/50">
                        <p className="text-[10px] font-black uppercase text-green-600">असली गोदाम माल (Actual Stock)</p>
                        <p className="text-lg font-black font-mono text-green-700 dark:text-green-400">₹{totalActualVal.toFixed(2)}</p>
                      </div>
                      <div className="bg-orange-50 dark:bg-orange-900/20 p-3 rounded-xl border border-orange-200 dark:border-orange-800/50">
                        <p className="text-[10px] font-black uppercase text-orange-600">महीने की खपत (Consumed)</p>
                        <p className="text-lg font-black font-mono text-orange-700 dark:text-orange-400">₹{totalConsumedVal.toFixed(2)}</p>
                      </div>
                    </div>

                    <div className="flex-1 overflow-auto rounded-xl shadow-inner border border-blue-600">
                      <table className="w-full text-left text-xs whitespace-nowrap">
                        <thead className="bg-[#0070c0] text-white sticky top-0 shadow-md z-20">
                          <tr>
                            <th className="py-3 px-3 font-black border-r border-blue-400/50">Item Name <br/><span className="text-[9px] font-normal opacity-90">(माल का नाम)</span></th>
                            <th className="py-3 px-3 font-black text-center border-r border-blue-400/50 bg-blue-700">प्रारंभिक स्टॉक <br/><span className="text-[9px] font-normal opacity-90">(Opening)</span></th>
                            <th className="py-3 px-3 font-black text-center border-r border-blue-400/50">नई खरीद <br/><span className="text-[9px] font-normal opacity-90">(Period Received)</span></th>
                            <th className="py-3 px-3 font-black text-center border-r border-blue-400/50">कुल उपलब्ध <br/><span className="text-[9px] font-normal opacity-90">(Available)</span></th>
                            <th className="py-3 px-3 font-black text-center border-r border-blue-400/50">खपत/इस्तेमाल <br/><span className="text-[9px] font-normal opacity-90">(Consumed)</span></th>
                            <th className="py-3 px-3 font-black text-center border-r border-blue-400/50">अंतिम स्टॉक <br/><span className="text-[9px] font-normal opacity-90">(Closing)</span></th>
                            <th className="py-3 px-3 font-black text-center border-r border-blue-400/50 bg-green-700">गोदाम गिनती <br/><span className="text-[9px] font-normal opacity-90">(Physical Count)</span></th>
                            <th className="py-3 px-3 font-black text-center border-r border-blue-400/50">भाव (Rate) <br/><span className="text-[9px] font-normal opacity-90">Last Buy</span></th>
                            <th className="py-3 px-3 font-black text-right bg-green-600">कुल कीमत <br/><span className="text-[9px] font-normal opacity-90">(Amount)</span></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                          {rawMaterials.length === 0 ? (
                            <tr><td colSpan={9} className="py-10 text-center text-neutral-400 font-bold">कोई माल नहीं है।</td></tr>
                          ) : (
                            <>
                              <tr className="bg-yellow-100 dark:bg-yellow-900/30 font-black text-neutral-900 dark:text-white sticky top-[45px] z-10 shadow-sm border-b-2 border-yellow-300 dark:border-yellow-700">
                                <td className="py-2.5 px-3 border-r border-yellow-300 dark:border-yellow-700/50">GRAND TOTAL (कुल)</td>
                                <td className="py-2.5 px-3 text-center text-neutral-400 border-r border-yellow-300 dark:border-yellow-700/50">--</td>
                                <td className="py-2.5 px-3 text-center text-blue-700 border-r border-yellow-300 dark:border-yellow-700/50">
                                  + ₹{rawMaterials.reduce((sum, r) => sum + ((periodPurchasesMap[r.id] || 0) * (Number(r.lastRate) || 0)), 0).toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-center text-purple-700 border-r border-yellow-300 dark:border-yellow-700/50">
                                  ₹{totalAvailableVal.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-center text-red-600 border-r border-yellow-300 dark:border-yellow-700/50">
                                  - ₹{totalConsumedVal.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-center text-green-700 border-r border-yellow-300 dark:border-yellow-700/50">
                                  ₹{totalActualVal.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-center text-neutral-400 border-r border-yellow-300 dark:border-yellow-700/50">--</td>
                                <td className="py-2.5 px-3 text-center text-neutral-400 border-r border-yellow-300 dark:border-yellow-700/50">--</td>
                                <td className="py-2.5 px-3 text-right text-green-700 dark:text-green-400 bg-green-500/10">
                                  ₹{totalActualVal.toFixed(2)}
                                </td>
                              </tr>
                              
                              {rawMaterials.map((r) => {
                                // जिस महीने की रिपोर्ट देखी जा रही है (जैसे: "2026-10" या "2026-11")
                                const viewingMonthKey = stockStartDate ? stockStartDate.slice(0, 7) : new Date().toISOString().slice(0, 7);

                                // 👉 चक्र लॉजिक: अगर इस महीने का अलग से ओपनिंग है तो वो उठाएगा, नहीं तो पिछला क्लोजिंग उठाएगा
                                const opening = Number(
                                  r.monthlyOpenings?.[viewingMonthKey] !== undefined 
                                    ? r.monthlyOpenings[viewingMonthKey] 
                                    : (r.openingStock !== undefined ? r.openingStock : r.stock)
                                ) || 0;

                                const newBuy = periodPurchasesMap[r.id] || 0;
                                const totalAvail = opening + newBuy;
                                const actual = Number(r.stock) || 0;
                                const consumed = Math.max(0, totalAvail - actual);
                                const expected = totalAvail - consumed;
                                const rate = Number(r.lastRate) || 0;
                                const amount = actual * rate;

                                return (
                                  <tr key={r.id} className="bg-white dark:bg-neutral-900 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors">
                                    <td className="py-3 px-3 font-bold text-neutral-900 dark:text-neutral-100 border-r border-neutral-100 dark:border-neutral-800">{r.name}</td>
                                    
                                    {/* प्रारंभिक स्टॉक (Opening) - महीने के अनुसार ऑटो रोलओवर */}
                                    <td className="py-3 px-3 text-center font-mono font-black text-indigo-600 bg-indigo-50/30 border-r border-neutral-100 dark:border-neutral-800">
                                      {opening.toFixed(2)} <span className="text-[9px] text-neutral-500">{r.unit}</span>
                                    </td>

                                    {/* नई खरीद (Period Received) */}
                                    <td className="py-3 px-3 text-center font-mono font-bold text-blue-600 border-r border-neutral-100 dark:border-neutral-800">
                                      + {newBuy.toFixed(2)} <span className="text-[9px] text-neutral-500">{r.unit}</span>
                                    </td>

                                    {/* कुल उपलब्ध (Available) */}
                                    <td className="py-3 px-3 text-center font-mono font-black text-neutral-800 dark:text-neutral-200 bg-neutral-50 dark:bg-neutral-800/50 border-r border-neutral-100 dark:border-neutral-800">
                                      {totalAvail.toFixed(2)} <span className="text-[9px] text-neutral-500">{r.unit}</span>
                                    </td>

                                    {/* खपत (Consumed) */}
                                    <td className="py-3 px-3 text-center font-mono font-bold text-red-500 border-r border-neutral-100 dark:border-neutral-800">
                                      - {consumed.toFixed(2)} <span className="text-[9px] text-neutral-500">{r.unit}</span>
                                    </td>

                                    {/* अंतिम स्टॉक (Closing) */}
                                    <td className="py-3 px-3 text-center font-mono font-black text-purple-700 dark:text-purple-400 bg-purple-500/5 border-r border-neutral-100 dark:border-neutral-800">
                                      {expected.toFixed(2)} <span className="text-[9px] text-purple-400">{r.unit}</span>
                                    </td>

                                    {/* गोदाम गिनती (Physical Actual) */}
                                    <td className="py-3 px-3 text-center font-mono font-black text-green-600 border-r border-neutral-100 dark:border-neutral-800 bg-green-50/20">
                                      {actual.toFixed(2)} <span className="text-[9px] text-neutral-500">{r.unit}</span>
                                    </td>

                                    {/* भाव (Rate) */}
                                    <td className="py-3 px-3 text-center font-mono font-bold text-neutral-600 dark:text-neutral-400 border-r border-neutral-100 dark:border-neutral-800">
                                      ₹{rate} <span className="text-[9px] text-neutral-400">/{r.unit}</span>
                                    </td>

                                    {/* कुल कीमत (Amount) */}
                                    <td className="py-3 px-3 text-right font-mono font-black text-green-700 dark:text-green-400 bg-green-500/10">
                                      ₹{amount.toFixed(2)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
                  {/* 👉 NEW POPUP: STAFF MANAGEMENT MODAL */}
      <AnimatePresence>
        {isStaffModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-green-600 flex items-center gap-2">
                  <SafeUserPlus size={18} /> {editStaffId ? 'Update Staff' : 'Add New Staff'}
                </h3>
                <button onClick={() => setIsStaffModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>
              
              <form onSubmit={async (e) => {
                e.preventDefault();
                if (!staffFormName.trim() || !staffFormPin.trim()) return toast.error("नाम और PIN अनिवार्य हैं!");
                if (staffFormPin.length < 4) return toast.error("PIN कम से कम 4 अंकों का होना चाहिए!");

                const toastId = toast.loading("Saving staff...");
                try {
                  if (editStaffId) {
                    await updateDoc(doc(db, "cafe_users", editStaffId), { name: toTitleCase(staffFormName.trim()), pin: staffFormPin, role: staffFormRole });
                  } else {
                    // डुप्लीकेट PIN चेक करें
                    const q = query(collection(db, "cafe_users"), where("pin", "==", staffFormPin));
                    const snap = await getDocs(q);
                    if (!snap.empty) {
                      toast.dismiss(toastId);
                      return toast.error("❌ यह PIN पहले से किसी और का है! कोई दूसरा PIN बनाएं।");
                    }
                    await addDoc(collection(db, "cafe_users"), { name: toTitleCase(staffFormName.trim()), pin: staffFormPin, role: staffFormRole });
                  }
                  toast.dismiss(toastId);
                  toast.success("Staff Profile Saved! ✅");
                  setIsStaffModalOpen(false);
                } catch(err) {
                  toast.dismiss(toastId);
                  toast.error("सेव करने में समस्या आई!");
                }
              }} className="space-y-4">
                
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Staff Name (नाम)</label>
                  <input type="text" required value={staffFormName} onChange={handleTitleCaseChange(setStaffFormName)} placeholder="e.g. Rahul Waiter" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-xs font-bold outline-none focus:border-green-500" />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Login PIN (पासवर्ड)</label>
                  <input type="text" required minLength={4} maxLength={6} value={staffFormPin} onChange={e=>setStaffFormPin(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 5566" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-sm font-mono font-black outline-none focus:border-green-500 tracking-widest" />
                  <p className="text-[9px] text-neutral-400">सिर्फ नंबर डालें (कम से कम 4 अंक)</p>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Assign Role (अधिकार)</label>
                <select value={staffFormRole} onChange={e=>setStaffFormRole(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-xs font-bold outline-none cursor-pointer focus:border-green-500">
                    <option value="admin">👑 Admin (मालिक - फुल एक्सेस)</option>
                    <option value="cashier">💵 Cashier (कैशियर - बिलिंग और सेटलमेंट)</option>
                    <option value="captain">👨‍🍳 Captain (कैप्टन - सिर्फ टेबल आर्डर)</option>
                    <option value="delivery">🛵 Delivery Boy (डिलीवरी - सिर्फ लाइव आर्डर)</option>
                  </select>
                </div>
                
              <button type="submit" className="w-full py-3 mt-2 bg-green-600 hover:bg-green-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all">
                  Save Staff Profile
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 👉 NEW POPUP: POST-CHECKOUT CASH CHANGE (बिल कटने के बाद चेंज) */}
      <AnimatePresence>
        {completedOrderChange && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white dark:bg-neutral-900 border-4 border-green-500 max-w-sm w-full rounded-3xl p-8 shadow-[0_0_50px_rgba(34,197,94,0.3)] text-center flex flex-col items-center">
              
              <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mb-4">
                <Check size={40} className="animate-pulse" />
              </div>
              
              <h2 className="text-3xl font-black uppercase text-neutral-900 dark:text-white mb-1">Bill Printed!</h2>
              <p className="text-neutral-500 font-bold mb-6">ऑर्डर सफलतापूर्वक सेव हो गया</p>
              
              <div className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-2xl p-5 space-y-3 mb-6 shadow-inner">
                <div className="flex justify-between text-sm font-bold text-neutral-600 dark:text-neutral-400">
                  <span>Total Bill (कुल बिल):</span>
                  <span>₹{completedOrderChange.total}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-neutral-600 dark:text-neutral-400">
                  <span>Cash Given (कैश मिला):</span>
                  <span>₹{completedOrderChange.tendered}</span>
                </div>
                <div className="border-t border-dashed border-neutral-300 dark:border-neutral-600 pt-3 mt-3 flex flex-col items-center gap-1">
                  <span className="text-xs font-black text-neutral-500 uppercase">Change to Return (वापस दें)</span>
                  <span className="text-5xl font-black font-mono text-green-600 dark:text-green-500">₹{completedOrderChange.change}</span>
                </div>
              </div>

              <button 
                autoFocus
                onClick={() => setCompletedOrderChange(null)}
                className="w-full py-4 bg-green-600 hover:bg-green-500 text-white font-black text-sm uppercase rounded-xl shadow-lg transition-all"
              >
                Done [Enter]
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* 👉 NEW POPUP: SECURITY AUTHORIZATION (For Edit/Reprint) */}
      <AnimatePresence>
        {isSecurityModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="bg-white dark:bg-neutral-900 border-2 border-red-500 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-red-600 flex items-center gap-2">
                  <SafeLock size={18} /> Admin Authorization
                </h3>
                <button onClick={() => { setIsSecurityModalOpen(false); setSecurityReason(''); setSecurityPin(''); }} className="text-neutral-500 hover:text-red-500"><X size={20} /></button>
              </div>

              <div className="text-center bg-red-50 dark:bg-red-900/20 py-3 rounded-xl border border-red-200 dark:border-red-800/50">
                <p className="text-xs font-black uppercase text-red-700 dark:text-red-400">
                  {securityAction === 'edit' ? '✏️ Bill Re-Edit Request' : '🖨️ Bill Reprint Request'}
                </p>
                <p className="text-[10px] text-red-600 dark:text-red-300 font-bold mt-1">
                  Bill #{securityTargetOrder?.billNumber}
                </p>
              </div>

              <form onSubmit={handleSecurityActionConfirm} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">कारण (Reason) *</label>
                  <input 
                    type="text" 
                    required 
                    autoFocus
                    placeholder="उदा: प्रिंटर पेपर ख़त्म था / आइटम बदलना है..." 
                   value={securityReason} 
onChange={handleTitleCaseChange(setSecurityReason)}
                    className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-red-500" 
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Your Staff PIN *</label>
                  <input 
                    type="password" 
                    required 
                    maxLength={6} 
                    value={securityPin} 
                    onChange={e => setSecurityPin(e.target.value.replace(/\D/g, ''))} 
                    placeholder="Enter PIN" 
                    className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-black outline-none focus:border-red-500 tracking-widest text-center" 
                  />
                </div>

                <button 
                  type="submit" 
                  className="w-full py-3 bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase rounded-xl shadow-lg transition-all"
                >
                  Verify & Continue
                </button>
              </form>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 👉 NEW POPUP: SEGMENT CUSTOMERS LIST & WHATSAPP */}
      <AnimatePresence>
        {isSegmentModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 max-w-md w-full rounded-3xl p-6 shadow-2xl flex flex-col max-h-[85vh]">
              
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 mb-4 shrink-0">
                <h3 className="font-black text-sm uppercase text-blue-600 flex items-center gap-2">
                  {selectedSegmentTitle} ({selectedSegmentCustomers.length})
                </h3>
                <button onClick={() => setIsSegmentModalOpen(false)} className="text-neutral-500 hover:text-red-500 bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-full">
                  <X size={18} />
                </button>
              </div>

              <div className="overflow-y-auto space-y-3 pr-1 flex-1">
                {selectedSegmentCustomers.length === 0 ? (
                  <p className="text-center text-xs text-neutral-500 py-10 font-bold">इस केटेगरी में कोई ग्राहक नहीं है।</p>
                ) : (
                  selectedSegmentCustomers.map((c, idx) => (
                    <div key={idx} className="flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:border-blue-400 transition-colors">
                      <div>
                        <p className="font-bold text-xs text-neutral-900 dark:text-white uppercase">{c.name || 'Valued Guest'}</p>
                        <p className="text-[10px] font-mono text-neutral-500 mt-1">📞 {c.phone || c.id}</p>
                        <p className="text-[9px] font-black text-green-600 dark:text-green-400 mt-1">Spent: ₹{c.totalSpent || 0} | Visits: {c.totalVisits || 0}</p>
                      </div>
                      
                      <button 
                        onClick={() => window.open(`https://wa.me/91${String(c.phone || c.id).replace(/\D/g,'')}?text=${encodeURIComponent(`Hi ${c.name || ''}, we have a special offer for you at ${storeNameConfig || 'Bum Bum Cafe'}! ☕`)}`, '_blank')} 
                        className="bg-green-500 hover:bg-green-600 text-white px-3 py-2 rounded-xl text-[10px] font-black uppercase shadow-sm flex items-center gap-1 transition-colors"
                      >
                        <SafeSend size={12}/> Message
                      </button>
                    </div>
                  ))
                )}
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* POPUP: PAST RECEIPT VIEW MODAL */}
      <AnimatePresence>
        {isReceiptModalOpen && selectedReceipt && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <div>
                  <h3 className="font-black text-sm uppercase text-neutral-800 dark:text-neutral-200 flex items-center gap-2">
                    <SafePrinter size={18} /> Receipt Details
                  </h3>
                  <p className="text-[10px] text-neutral-500 font-mono mt-1">Bill #{selectedReceipt.billNumber || 'N/A'}</p>
                </div>
                <button onClick={() => setIsReceiptModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>

              <div className="space-y-3">
                <div className="bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-xl border border-neutral-200 dark:border-neutral-700">
                   <p className="font-bold text-xs text-neutral-900 dark:text-white uppercase">👤 {selectedReceipt.customerName || 'Walk-in Guest'}</p>
                   {selectedReceipt.customerPhone && <p className="text-[10px] text-neutral-500 font-mono mt-1">📞 {selectedReceipt.customerPhone}</p>}
                   <p className="text-[10px] text-neutral-500 mt-1">📅 {selectedReceipt.timestamp?.toDate ? selectedReceipt.timestamp.toDate().toLocaleString() : new Date(selectedReceipt.timestamp || Date.now()).toLocaleString()}</p>
                   <p className="text-[10px] font-black uppercase mt-2"><span className="text-neutral-400">Type:</span> {selectedReceipt.fulfillmentType || 'pickup'} | <span className="text-neutral-400">Pay:</span> {selectedReceipt.paymentMethod || 'cash'}</p>
                </div>

                <div className="max-h-48 overflow-y-auto pr-1 space-y-1.5 border-t border-b border-dashed border-neutral-200 dark:border-neutral-700 py-2">
                  {selectedReceipt.items?.map((it: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-xs font-medium">
                      <div className="flex-1">
                        <span>{it.name}</span>
                        {it.note && <span className="block text-[9px] text-neutral-400 italic">{it.note}</span>}
                      </div>
                      <div className="text-right shrink-0 ml-2">
                         <span className="text-neutral-500 mr-2">{it.quantity}x</span>
                         <span className="font-bold text-neutral-900 dark:text-white">₹{it.price * it.quantity}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 text-xs font-bold text-right pt-2">
                   <div className="flex justify-between text-neutral-500"><span>Subtotal:</span><span>₹{selectedReceipt.subtotal}</span></div>
                   {(selectedReceipt.discountAmount > 0) && <div className="flex justify-between text-orange-500"><span>Discount:</span><span>-₹{selectedReceipt.discountAmount}</span></div>}
                   {(selectedReceipt.pointsRedeemed > 0) && <div className="flex justify-between text-amber-500"><span>Points Redeemed:</span><span>-₹{selectedReceipt.pointsRedeemed}</span></div>}
                   {(selectedReceipt.gstAmount > 0) && <div className="flex justify-between text-red-500"><span>GST:</span><span>+₹{selectedReceipt.gstAmount}</span></div>}
                   {(selectedReceipt.deliveryFee > 0) && <div className="flex justify-between text-blue-500"><span>Delivery:</span><span>+₹{selectedReceipt.deliveryFee}</span></div>}
                   {(selectedReceipt.packingCharge > 0) && <div className="flex justify-between text-orange-500"><span>Packing:</span><span>+₹{selectedReceipt.packingCharge}</span></div>}
                   <div className="flex justify-between text-lg font-black text-green-600 dark:text-green-500 border-t border-neutral-200 dark:border-neutral-700 pt-1 mt-1">
                      <span>Total:</span><span>₹{selectedReceipt.total}</span>
                   </div>
                </div>
              </div>

             <div className="flex gap-2 pt-2">
                <button onClick={() => { setIsReceiptModalOpen(false); handlePrintReceiptDirect(selectedReceipt, true); }} className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-black uppercase text-[10px] rounded-xl shadow-lg transition-colors flex items-center justify-center gap-1">
                   <SafePrinter size={14}/> Print KOT
                </button>
                <button onClick={() => { setIsReceiptModalOpen(false); handlePrintReceiptDirect(selectedReceipt, false); }} className="flex-1 py-2.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white font-black uppercase text-[10px] rounded-xl shadow border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors flex items-center justify-center gap-1">
                   <SafePrinter size={14}/> Print Bill
                </button>
                <button onClick={() => handleSendWhatsAppBill(selectedReceipt)} className="flex-1 py-2.5 bg-green-600 hover:bg-green-500 text-white font-black uppercase text-[10px] rounded-xl shadow-lg transition-colors flex items-center justify-center gap-1">
                   <SafeShare2 size={14}/> WhatsApp
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 👉 POPUP: PAY VENDOR DUE MODAL */}
      <AnimatePresence>
        {payVendorObj && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-green-600 flex items-center gap-2">
                  💵 Pay Vendor Due (उधार चुकाएं)
                </h3>
                <button onClick={() => setPayVendorObj(null)} className="text-neutral-500 hover:text-black dark:hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div className="bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-2xl border border-neutral-200 dark:border-neutral-700 space-y-1">
                <p className="text-[10px] font-black uppercase text-neutral-500">व्यापारी का नाम:</p>
                <p className="text-sm font-black text-neutral-900 dark:text-white uppercase">{payVendorObj.name}</p>
                <p className="text-xs font-bold text-red-600">कुल बाकी उधारी: ₹{Number(payVendorObj.totalDue || 0).toFixed(2)}</p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-neutral-500 block mb-1">भुगतान राशि (₹) *</label>
                  <input 
                    type="number" 
                    min={1} 
                    max={payVendorObj.totalDue} 
                    value={vendorPayAmount} 
                    onChange={e => setVendorPayAmount(e.target.value === '' ? '' : Number(e.target.value))} 
                    className="w-full bg-white dark:bg-neutral-950 border-2 border-green-500/40 focus:border-green-500 rounded-xl px-3 py-2 text-base font-mono font-black outline-none" 
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-neutral-500 block mb-1">पैसा कहाँ से दिया? (Payment Source)</label>
                  <div className="grid grid-cols-3 gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl border border-neutral-200 dark:border-neutral-700">
                    <button 
                      type="button" 
                      onClick={() => setVendorPayMethod('drawer')} 
                      className={`py-2 text-[10px] font-black uppercase rounded-lg transition-colors ${
                        vendorPayMethod === 'drawer' ? 'bg-amber-500 text-black shadow' : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      💵 गल्ले से
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setVendorPayMethod('pocket')} 
                      className={`py-2 text-[10px] font-black uppercase rounded-lg transition-colors ${
                        vendorPayMethod === 'pocket' ? 'bg-purple-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      👛 जेब से
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setVendorPayMethod('upi')} 
                      className={`py-2 text-[10px] font-black uppercase rounded-lg transition-colors ${
                        vendorPayMethod === 'upi' ? 'bg-blue-600 text-white shadow' : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      📱 UPI
                    </button>
                  </div>
                </div>

                <button 
                  onClick={handlePayVendorDue} 
                  className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all"
                >
                  Confirm Payment (भुगतान दर्ज करें)
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 👉 POPUP: EDIT VENDOR PHONE NUMBER */}
      <AnimatePresence>
        {editingVendorPhoneObj && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-blue-600 flex items-center gap-2">
                  📞 Vendor Mobile Number
                </h3>
                <button onClick={() => setEditingVendorPhoneObj(null)} className="text-neutral-500 hover:text-black dark:hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div>
                <p className="text-xs font-bold text-neutral-500 uppercase">{editingVendorPhoneObj.name}</p>
                <input 
                  type="tel" 
                  maxLength={10} 
                  autoFocus
                  placeholder="10 अंकों का मोबाइल नंबर..." 
                  value={vendorPhoneInput} 
                  onChange={e => setVendorPhoneInput(e.target.value.replace(/\D/g, ''))} 
                  className="w-full mt-2 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-black outline-none focus:border-blue-500" 
                />
              </div>

              <button 
                onClick={handleSaveVendorPhone} 
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all"
              >
                Save Phone Number
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 👉 NEW POPUP: STOCK AUDIT MODAL (माहवारी स्टॉक गिनती) */}
      <AnimatePresence>
        {isStockAuditModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-4xl w-full rounded-3xl p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
              
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0">
                <div>
                  <h3 className="font-black text-sm uppercase text-amber-600 flex items-center gap-2">
                    <Check size={18} /> Physical Stock Audit (माहवारी स्टॉक गिनती व मिलान)
                  </h3>
                  <p className="text-[10px] text-neutral-500 font-bold mt-0.5">
                    किचन में गिना हुआ माल यहाँ लिखें। सिस्टम अपने-आप पुराना स्टॉक बदलकर नया स्टॉक सेट कर देगा।
                  </p>
                </div>
                <button onClick={() => setIsStockAuditModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-full">
                  <X size={20} />
                </button>
              </div>

              {!auditSummaryResult ? (
                <>
                  <div className="flex flex-col sm:flex-row justify-between gap-3 bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-2xl border border-neutral-200 dark:border-neutral-700 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase text-neutral-500">Audit Date:</span>
                      <input 
                        type="date" 
                        value={auditDate} 
                        onChange={e => setAuditDate(e.target.value)} 
                        className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2.5 py-1 text-xs font-bold outline-none cursor-pointer" 
                      />
                    </div>

                    <div className="flex-1 max-w-xs relative">
                      <SafeSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" size={14} />
                      <input 
                        type="text" 
                        placeholder="कच्चा माल खोजें..." 
                       value={auditSearchQuery} 
onChange={handleTitleCaseChange(setAuditSearchQuery)}
                        className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg pl-8 pr-3 py-1 text-xs font-bold outline-none" 
                      />
                    </div>

                    <button 
                      type="button" 
                      onClick={() => {
                        const filled: { [key: string]: number } = {};
                        rawMaterials.forEach(rm => filled[rm.id] = Number(rm.stock) || 0);
                        setAuditCounts(filled);
                        toast.success("सभी आइटम सिस्टम स्टॉक से भर दिए गए!");
                      }} 
                      className="px-3 py-1 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 text-neutral-700 dark:text-neutral-200 rounded-lg text-[10px] font-black uppercase transition-colors"
                    >
                      ⚡ Reset to System Stock
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-2xl bg-neutral-50/50 dark:bg-neutral-900/50">
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 sticky top-0 z-10">
                        <tr>
                          <th className="py-2.5 px-3 font-black">Item Name</th>
                          <th className="py-2.5 px-3 font-black text-center">System Stock (कंप्यूटर)</th>
                          <th className="py-2.5 px-3 font-black text-center bg-amber-500/10 text-amber-700 dark:text-amber-400">हाथ से गिना माल (Counted)</th>
                          <th className="py-2.5 px-3 font-black text-center">अंतर (Difference)</th>
                          <th className="py-2.5 px-3 font-black text-center">Low Alert</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {rawMaterials
                          .filter(rm => rm.name.toLowerCase().includes(auditSearchQuery.toLowerCase()))
                          .map((rm, idx) => {
                            const systemStock = Number(rm.stock) || 0;
                            const enteredCount = auditCounts[rm.id];
                            const physical = enteredCount !== '' && enteredCount !== undefined ? Number(enteredCount) : systemStock;
                            const diff = physical - systemStock;
                            const isLow = physical <= Number(rm.lowAlert);

                            return (
                              <tr key={rm.id} className="bg-white dark:bg-neutral-900 hover:bg-amber-50/50 dark:hover:bg-neutral-800/50 transition-colors">
                                <td className="py-2.5 px-3 font-bold text-neutral-900 dark:text-neutral-100">
                                  {rm.name}
                                </td>
                                
                                <td className="py-2.5 px-3 text-center font-mono font-bold text-neutral-500">
                                  {systemStock} <span className="text-[10px]">{rm.unit}</span>
                                </td>

                                <td className="py-2 px-3 text-center bg-amber-500/5">
                                  <div className="inline-flex items-center gap-1">
                                    <input 
                                      id={`audit-input-${idx}`}
                                      type="number" 
                                      step="0.001" 
                                      min={0}
                                      autoFocus={idx === 0}
                                      value={enteredCount !== undefined ? enteredCount : systemStock} 
                                      onFocus={(e) => e.target.select()}
                                      onChange={e => {
                                        const val = e.target.value === '' ? '' : Number(e.target.value);
                                        setAuditCounts(prev => ({ ...prev, [rm.id]: val }));
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'ArrowDown') {
                                          e.preventDefault();
                                          const nextInput = document.getElementById(`audit-input-${idx + 1}`) as HTMLInputElement;
                                          if (nextInput) {
                                            nextInput.focus();
                                            nextInput.select();
                                          }
                                        } else if (e.key === 'ArrowUp') {
                                          e.preventDefault();
                                          const prevInput = document.getElementById(`audit-input-${idx - 1}`) as HTMLInputElement;
                                          if (prevInput) {
                                            prevInput.focus();
                                            prevInput.select();
                                          }
                                        }
                                      }}
                                      className="w-24 bg-white dark:bg-neutral-950 border-2 border-amber-500/40 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 rounded-lg px-2 py-1 text-xs font-mono font-black text-center outline-none transition-all" 
                                    />
                                    <span className="text-[10px] font-bold text-neutral-400">{rm.unit}</span>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-center font-mono font-black">
                                  {diff === 0 ? (
                                    <span className="text-neutral-400 font-normal">0 (बराबर)</span>
                                  ) : diff < 0 ? (
                                    <span className="text-red-500 bg-red-50 dark:bg-red-900/20 px-2 py-0.5 rounded-md border border-red-200 dark:border-red-800/40">
                                      {diff.toFixed(2)} {rm.unit} (कम)
                                    </span>
                                  ) : (
                                    <span className="text-green-600 bg-green-50 dark:bg-green-900/20 px-2 py-0.5 rounded-md border border-green-200 dark:border-green-800/40">
                                      +{diff.toFixed(2)} {rm.unit} (ज्यादा)
                                    </span>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 text-center">
                                  {isLow ? (
                                    <span className="bg-red-500 text-white text-[9px] font-black uppercase px-2 py-0.5 rounded shadow-sm animate-pulse">
                                      मंगवाना है ⚠️
                                    </span>
                                  ) : (
                                    <span className="text-neutral-400 text-[10px] font-bold">
                                      पर्याप्त ({rm.lowAlert} {rm.unit})
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-between items-center pt-2 border-t border-neutral-200 dark:border-neutral-800 shrink-0">
                    <p className="text-[11px] text-neutral-500 font-bold">
                      कुल कच्चे माल: <span className="font-black text-neutral-800 dark:text-neutral-200">{rawMaterials.length} Items</span>
                    </p>

                    <button 
                      type="button" 
                      onClick={handleSaveStockAudit} 
                      disabled={isSavingAudit}
                      className="px-8 py-3 bg-amber-600 hover:bg-amber-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all flex items-center gap-2"
                    >
                      {isSavingAudit ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                      <span>Save & Close Month (स्टॉक सेव करें)</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-4 overflow-y-auto flex-1 pr-1">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/50 p-4 rounded-2xl">
                      <p className="text-[10px] font-black uppercase text-red-600">कुल अंतर / नुकसान (Loss / Wastage)</p>
                      <p className="text-2xl font-black font-mono text-red-600 mt-1">₹{auditSummaryResult.totalShortageValue.toFixed(2)}</p>
                      <p className="text-[10px] text-red-700/70 dark:text-red-400/70 font-bold mt-1">
                        {auditSummaryResult.shortages.length} सामानों में खपत से ज्यादा कमी निकली।
                      </p>
                    </div>

                    <div className="bg-green-50 dark:bg-green-900/10 border border-green-200 dark:border-green-800/50 p-4 rounded-2xl flex justify-between items-center">
                      <div>
                        <p className="text-[10px] font-black uppercase text-green-600">खत्म होने वाला माल (To Reorder)</p>
                        <p className="text-2xl font-black font-mono text-green-700 dark:text-green-400 mt-1">
                          {auditSummaryResult.reorderList.length} Items
                        </p>
                        <p className="text-[10px] text-green-700/70 dark:text-green-400/70 font-bold mt-1">
                          यह सामान तुरंत वेंडर से मंगवाना पड़ेगा।
                        </p>
                      </div>

                      <button 
                        onClick={handleSendReorderWhatsApp} 
                        className="bg-green-600 hover:bg-green-500 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase shadow flex items-center gap-1.5 transition-colors"
                      >
                        <SafeSend size={14} /> WhatsApp Order
                      </button>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 shadow-sm">
                    <h4 className="text-xs font-black uppercase text-neutral-800 dark:text-neutral-200 mb-3 flex items-center gap-1.5">
                      🛒 क्या-क्या माल मंगवाना है (Purchase Reorder List):
                    </h4>

                    {auditSummaryResult.reorderList.length === 0 ? (
                      <p className="text-xs text-neutral-400 py-6 text-center font-bold">सभी सामान पर्याप्त मात्रा में उपलब्ध हैं!</p>
                    ) : (
                      <div className="space-y-2">
                        {auditSummaryResult.reorderList.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700">
                            <div>
                              <p className="font-bold text-xs text-neutral-900 dark:text-white">{item.name}</p>
                              <p className="text-[10px] text-neutral-500 font-mono">
                                अभी बचा है: <span className="font-bold text-red-500">{item.current} {item.unit}</span> (अलर्ट सीमा: {item.alert} {item.unit})
                              </p>
                            </div>
                            <span className="text-xs font-black font-mono text-green-600 bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 px-3 py-1.5 rounded-lg">
                              + {item.suggestedBuy} {item.unit} मंगवाएं
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                 <div className="flex justify-end pt-2">
                    <button 
                      onClick={() => setIsStockAuditModalOpen(false)} 
                      className="px-6 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-black uppercase rounded-xl"
                    >
                      Done (समाप्त)
                    </button>
                  </div>
                </div>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 🎯 POPUP: EDIT MONTHLY & DAILY SALES TARGET */}
      <AnimatePresence>
        {isTargetModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <h3 className="font-black text-sm uppercase text-orange-600">🎯 Set Sales Targets</h3>
                <button onClick={() => setIsTargetModalOpen(false)} className="text-neutral-500 hover:text-black dark:hover:text-white"><X size={20} /></button>
              </div>
              <form onSubmit={(e) => {
                e.preventDefault();
                const mVal = Number(targetMonthInput) || 150000;
                const dVal = Number(targetDailyInput) || 5000;
                setMonthlySalesTarget(mVal);
                setDailySalesTarget(dVal);
                localStorage.setItem("bb_pos_monthly_target", String(mVal));
                localStorage.setItem("bb_pos_daily_target", String(dVal));
                updateGlobalPosConfig({ monthlySalesTarget: mVal, dailySalesTarget: dVal });
                setIsTargetModalOpen(false);
                toast.success("Sales Targets Updated & Synced! 🎯✅");
              }} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Monthly Sales Target (₹) *</label>
                  <input type="number" required min={1} value={targetMonthInput} onChange={e => setTargetMonthInput(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-sm font-mono font-black outline-none focus:border-orange-500" autoFocus />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Daily Sales Target (₹) *</label>
                  <input type="number" required min={1} value={targetDailyInput} onChange={e => setTargetDailyInput(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-sm font-mono font-black outline-none focus:border-orange-500" />
                </div>
                <button type="submit" className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-white font-black uppercase text-xs rounded-xl shadow-lg">
                  Save & Sync Target
                </button>
              </form>
            </motion.div>
          </div>
       )}
      </AnimatePresence>

      {/* 👉 NEW POPUP: UDHARI CUSTOMERS LIST MODAL */}
      <AnimatePresence>
        {isUdhariCustomersModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-lg w-full rounded-3xl p-6 shadow-2xl flex flex-col max-h-[85vh]">
              <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3 shrink-0 mb-4">
                <h3 className="font-black text-sm uppercase text-red-600 flex items-center gap-2">
                  👥 उधार वाले ग्राहक ({uniqueUdhariCustomers.length})
                </h3>
                <button onClick={() => setIsUdhariCustomersModalOpen(false)} className="text-neutral-500 hover:text-red-500 bg-neutral-100 dark:bg-neutral-800 p-1.5 rounded-full transition-colors">
                  <X size={20} />
                </button>
              </div>
              
              <div className="overflow-y-auto pr-1 flex-1 space-y-3">
                {uniqueUdhariCustomers.length === 0 ? (
                  <p className="text-center py-10 text-neutral-500 font-bold text-xs">कोई भी उधार पेंडिंग नहीं है!</p>
                ) : (
                  uniqueUdhariCustomers.map((cust, idx) => (
                    <div key={idx} className="bg-red-50/50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/40 p-3 rounded-2xl flex justify-between items-center hover:border-red-400 transition-colors shadow-sm">
                      <div>
                        <p className="font-black text-sm text-neutral-900 dark:text-white uppercase">{cust.name}</p>
                        {cust.phone ? (
                          <p className="text-[10px] text-neutral-500 font-mono mt-0.5">📞 {cust.phone}</p>
                        ) : (
                          <p className="text-[9px] text-red-400 italic mt-0.5">नंबर सेव नहीं है</p>
                        )}
                        <span className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/50 text-[9px] font-bold px-1.5 py-0.5 rounded inline-block mt-1.5">
                          {cust.billCount} Bills Pending
                        </span>
                      </div>
                      <div className="text-right flex flex-col items-end gap-2">
                        <p className="font-mono font-black text-lg text-red-600 dark:text-red-400">₹{cust.totalDue}</p>
                        <button 
                          onClick={() => {
                            if (!cust.phone) return toast.error("इस ग्राहक का नंबर सेव नहीं है!");
                            // पुराने फंक्शन का उपयोग कर रहे हैं (ताकि सारा बिल विवरण WhatsApp पर जाए)
                            handleSendUdhariReminder({ customerPhone: cust.phone, customerName: cust.name });
                          }}
                          disabled={!cust.phone}
                          className="px-3 py-1.5 bg-green-600 hover:bg-green-500 disabled:bg-neutral-200 dark:disabled:bg-neutral-800 disabled:text-neutral-400 text-white rounded-lg text-[10px] font-black uppercase shadow-sm flex items-center gap-1.5 transition-colors"
                        >
                          <SafeSend size={12} /> WA Reminder
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
