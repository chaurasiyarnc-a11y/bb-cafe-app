'use client';
import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, writeBatch, addDoc, updateDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { UserCheck, IndianRupee, Calendar, CheckCircle, XCircle, Clock, Save, X, Edit3, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function StaffManagement({ currentUser }: { currentUser: any }) {
  const [activeTab, setActiveTab] = useState<'attendance' | 'salary'>('attendance');
  
  // 1. Employee Management States
  const [employees, setEmployees] = useState<any[]>([]);
  const [isEmpModalOpen, setIsEmpModalOpen] = useState(false);
  const [empFormName, setEmpFormName] = useState('');
  const [empFormRole, setEmpFormRole] = useState('Kitchen Staff / Cook');
  const [empFormSalary, setEmpFormSalary] = useState<number | ''>('');
  const [editEmpId, setEditEmpId] = useState<string | null>(null);

  // 2. Attendance States
  const [attDate, setAttDate] = useState(new Date().toISOString().split('T')[0]);
  const [attendanceData, setAttendanceData] = useState<{ [staffId: string]: string }>({});
  const [isLoading, setIsLoading] = useState(false);

  // 3. Salary & Advance States
  const [salaryMonth, setSalaryMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
  const [salaryReport, setSalaryReport] = useState<any[]>([]);
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<any>(null);
  const [advanceAmount, setAdvanceAmount] = useState<number | ''>('');
  const [advanceNote, setAdvanceNote] = useState('');
  
  // 👉 NEW: Back Date & Drawer Deduction Logic
  const [advanceDate, setAdvanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [deductFromDrawer, setDeductFromDrawer] = useState(true);

  // -----------------------------------------------------
  // 🟢 FETCH EMPLOYEES
  // -----------------------------------------------------
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "employees"), (snap) => {
      setEmployees(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  // -----------------------------------------------------
  // 🟢 ATTENDANCE LOGIC
  // -----------------------------------------------------
  const fetchAttendance = async () => {
    setIsLoading(true);
    try {
      const q = query(collection(db, "staff_attendance"), where("date", "==", attDate));
      const snap = await getDocs(q);
      const fetched: any = {};
      
      // Default everyone to 'present' initially
      employees.forEach(s => fetched[s.id] = 'present'); 
      
      // Override with DB data if exists
      snap.docs.forEach(d => {
        fetched[d.data().staffId] = d.data().status;
      });
      setAttendanceData(fetched);
    } catch (error) {
      toast.error("हाजिरी लोड करने में समस्या आई");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'attendance' && employees.length > 0) fetchAttendance();
  }, [attDate, activeTab, employees]);

  const handleSaveAttendance = async () => {
    const toastId = toast.loading("हाजिरी सेव हो रही है...");
    try {
      const batch = writeBatch(db);
      
      employees.forEach(emp => {
        const status = attendanceData[emp.id] || 'present';
        const docId = `${attDate}_${emp.id}`;
        const ref = doc(db, "staff_attendance", docId);
        
        batch.set(ref, {
          staffId: emp.id,
          staffName: emp.name,
          date: attDate,
          month: attDate.slice(0, 7),
          status: status,
          updatedBy: currentUser?.name || 'Admin',
          timestamp: new Date()
        }, { merge: true });
      });

      await batch.commit();
      toast.dismiss(toastId);
      toast.success(`${attDate} की हाजिरी सेव हो गई! ✅`);
    } catch (error) {
      toast.dismiss(toastId);
      toast.error("हाजिरी सेव करने में त्रुटि!");
    }
  };

  // -----------------------------------------------------
  // 🟢 SALARY & ADVANCE LOGIC
  // -----------------------------------------------------
  const fetchSalaryReport = async () => {
    setIsLoading(true);
    try {
      const attQuery = query(collection(db, "staff_attendance"), where("month", "==", salaryMonth));
      const attSnap = await getDocs(attQuery);
      
      const payQuery = query(collection(db, "staff_payments"), where("month", "==", salaryMonth));
      const paySnap = await getDocs(payQuery);

      const report = employees.map(emp => {
        const baseSalary = Number(emp.salary) || 0;
        
        let presentDays = 0;
        attSnap.docs.forEach(d => {
          const data = d.data();
          if (data.staffId === emp.id) {
            if (data.status === 'present') presentDays += 1;
            else if (data.status === 'half') presentDays += 0.5;
          }
        });

        const [year, month] = salaryMonth.split('-');
        const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
        
        const earnedSalary = Math.round((baseSalary / daysInMonth) * presentDays);

        let totalAdvance = 0;
        let isSettled = false;
        paySnap.docs.forEach(d => {
          const data = d.data();
          if (data.staffId === emp.id) {
            if (data.type === 'advance') totalAdvance += Number(data.amount);
            if (data.type === 'settlement') isSettled = true;
          }
        });

        const netPayable = earnedSalary - totalAdvance;
        return { ...emp, baseSalary, presentDays, earnedSalary, totalAdvance, netPayable, isSettled };
      });

      setSalaryReport(report);
    } catch (error) {
      toast.error("सैलरी रिपोर्ट लोड करने में त्रुटि");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'salary') fetchSalaryReport();
  }, [salaryMonth, activeTab, employees]);

  const handleGiveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !advanceAmount) return;

    const toastId = toast.loading("एडवांस दर्ज हो रहा है...");
    try {
      // 1. Save in Staff Payments (ताकि सैलरी से कट जाए)
      await addDoc(collection(db, "staff_payments"), {
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
        amount: Number(advanceAmount),
        type: 'advance',
        month: salaryMonth, // किस महीने की सैलरी से कटेगा
        date: advanceDate, // 👉 यूज़र द्वारा चुनी गई तारीख
        note: advanceNote,
        timestamp: new Date(`${advanceDate}T12:00:00`), 
        givenBy: currentUser?.name || 'Admin'
      });

      // 2. Save in Daily Expenses (गल्ले का खर्च - सिर्फ तब जब चेकबॉक्स ON हो)
      if (deductFromDrawer) {
        await addDoc(collection(db, "daily_expenses"), {
          title: `Staff Advance: ${selectedStaff.name}`,
          amount: Number(advanceAmount),
          category: 'Staff Salary / Advance',
          source: 'drawer',
          date: advanceDate, // 👉 यूज़र द्वारा चुनी गई तारीख
          timestamp: new Date(`${advanceDate}T12:00:00`),
          enteredBy: currentUser?.name || 'Admin'
        });
      }

      toast.dismiss(toastId);
      if (deductFromDrawer) {
        toast.success(`एडवांस दर्ज हो गया और गल्ले से कट गया! ✅`);
      } else {
        toast.success(`एडवांस दर्ज हुआ (गल्ले से नहीं कटा)! ✅`);
      }
      
      setIsAdvanceModalOpen(false);
      setAdvanceAmount('');
      setAdvanceNote('');
      fetchSalaryReport();
    } catch (error) {
      toast.dismiss(toastId);
      toast.error("एडवांस दर्ज करने में त्रुटि");
    }
  };

  const handleSettleSalary = async (staff: any) => {
    if (!window.confirm(`क्या आप ${staff.name} की बची हुई सैलरी (₹${staff.netPayable}) चुकता करना चाहते हैं?`)) return;

    const toastId = toast.loading("सैलरी सेटल हो रही है...");
    try {
      const todayDateStr = new Date().toISOString().split('T')[0];

      await addDoc(collection(db, "staff_payments"), {
        staffId: staff.id,
        staffName: staff.name,
        amount: staff.netPayable,
        type: 'settlement',
        month: salaryMonth,
        date: todayDateStr,
        note: "Full Month Settlement",
        timestamp: new Date(),
        givenBy: currentUser?.name || 'Admin'
      });

      if (staff.netPayable > 0) {
        await addDoc(collection(db, "daily_expenses"), {
          title: `Salary Settlement: ${staff.name}`,
          amount: staff.netPayable,
          category: 'Staff Salary / Advance',
          source: 'drawer',
          date: todayDateStr,
          timestamp: new Date(),
          enteredBy: currentUser?.name || 'Admin'
        });
      }

      toast.dismiss(toastId);
      toast.success("सैलरी सेटल हो गई! ✅");
      fetchSalaryReport();
    } catch (error) {
      toast.dismiss(toastId);
      toast.error("सैलरी सेटल करने में त्रुटि");
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-3xl shadow-sm border border-neutral-200 dark:border-neutral-800 p-6">
      
      {/* Header & Sub-Tabs */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-black uppercase text-neutral-800 dark:text-neutral-200 flex items-center gap-2">
            <UserCheck size={24} className="text-orange-500" /> Payroll & Attendance
          </h2>
          <p className="text-xs font-bold text-neutral-500 mt-1">अपने कैफे के सभी कर्मचारियों की हाजिरी और वेतन मैनेज करें।</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
            <button onClick={() => setActiveTab('attendance')} className={`px-4 py-2 text-xs font-black uppercase rounded-lg transition-all ${activeTab === 'attendance' ? 'bg-orange-600 text-white shadow' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-white'}`}>
               📝 Attendance
            </button>
            <button onClick={() => setActiveTab('salary')} className={`px-4 py-2 text-xs font-black uppercase rounded-lg transition-all ${activeTab === 'salary' ? 'bg-blue-600 text-white shadow' : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-white'}`}>
               💰 Salary
            </button>
          </div>
          <button 
            onClick={() => { setEditEmpId(null); setEmpFormName(''); setEmpFormRole('Kitchen Staff / Cook'); setEmpFormSalary(''); setIsEmpModalOpen(true); }}
            className="bg-green-600 hover:bg-green-500 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase shadow-sm"
          >
            + Add Staff
          </button>
        </div>
      </div>

      {employees.length === 0 ? (
        <div className="text-center py-20 text-neutral-500 font-bold border-2 border-dashed rounded-2xl border-neutral-200 dark:border-neutral-700">
          <p>अभी तक कोई कर्मचारी नहीं जोड़ा गया है।</p>
          <p className="text-xs mt-1">ऊपर दिए गए "+ Add Staff" बटन पर क्लिक करें।</p>
        </div>
      ) : (
        <>
          {/* ========================================== */}
          {/* 1. ATTENDANCE TAB */}
          {/* ========================================== */}
          {activeTab === 'attendance' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-neutral-50 dark:bg-neutral-800/50 p-3 rounded-2xl border border-neutral-200 dark:border-neutral-700">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-black uppercase text-neutral-500"><Calendar size={16}/> तारीख चुनें:</span>
                  <input type="date" value={attDate} onChange={e => setAttDate(e.target.value)} className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-600 rounded-lg px-3 py-1.5 text-xs font-bold outline-none cursor-pointer" />
                </div>
                <button onClick={handleSaveAttendance} className="bg-green-600 hover:bg-green-500 text-white px-5 py-2 rounded-xl text-xs font-black uppercase flex items-center gap-2 shadow-lg transition-all">
                  <Save size={16} /> Save Attendance
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {employees.map(emp => (
                  <div key={emp.id} className="border border-neutral-200 dark:border-neutral-700 p-4 rounded-2xl bg-white dark:bg-neutral-900 shadow-sm flex flex-col gap-3">
                    <div className="flex justify-between items-start border-b border-neutral-100 dark:border-neutral-800 pb-2">
                      <div>
                        <p className="font-black text-sm uppercase text-neutral-800 dark:text-white">{emp.name}</p>
                        <span className="text-[10px] text-neutral-500 font-bold">{emp.role}</span>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => { setEditEmpId(emp.id); setEmpFormName(emp.name); setEmpFormRole(emp.role); setEmpFormSalary(emp.salary); setIsEmpModalOpen(true); }} className="text-blue-500 hover:bg-blue-50 p-1.5 rounded"><Edit3 size={14}/></button>
                        <button onClick={async () => { if(window.confirm('Delete this staff member?')) { await deleteDoc(doc(db, "employees", emp.id)); toast.success("Deleted!"); } }} className="text-red-500 hover:bg-red-50 p-1.5 rounded"><Trash2 size={14}/></button>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-1.5 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
                      <button 
                        onClick={() => setAttendanceData(p => ({...p, [emp.id]: 'present'}))}
                        className={`flex flex-col items-center py-2 rounded-lg text-[10px] font-black uppercase transition-all ${attendanceData[emp.id] === 'present' ? 'bg-green-500 text-white shadow' : 'text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-700'}`}
                      >
                        <CheckCircle size={14} className="mb-1"/> Present
                      </button>
                      <button 
                        onClick={() => setAttendanceData(p => ({...p, [emp.id]: 'half'}))}
                        className={`flex flex-col items-center py-2 rounded-lg text-[10px] font-black uppercase transition-all ${attendanceData[emp.id] === 'half' ? 'bg-amber-500 text-white shadow' : 'text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-700'}`}
                      >
                        <Clock size={14} className="mb-1"/> Half Day
                      </button>
                      <button 
                        onClick={() => setAttendanceData(p => ({...p, [emp.id]: 'absent'}))}
                        className={`flex flex-col items-center py-2 rounded-lg text-[10px] font-black uppercase transition-all ${attendanceData[emp.id] === 'absent' ? 'bg-red-500 text-white shadow' : 'text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-700'}`}
                      >
                        <XCircle size={14} className="mb-1"/> Absent
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ========================================== */}
          {/* 2. SALARY & ADVANCE TAB */}
          {/* ========================================== */}
          {activeTab === 'salary' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center bg-blue-50 dark:bg-blue-900/10 p-3 rounded-2xl border border-blue-200 dark:border-blue-800/50">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-black uppercase text-blue-700 dark:text-blue-400">📅 महीना चुनें (Month):</span>
                  <input type="month" value={salaryMonth} onChange={e => setSalaryMonth(e.target.value)} className="bg-white dark:bg-neutral-900 border border-blue-300 dark:border-blue-700 rounded-lg px-3 py-1.5 text-xs font-bold outline-none cursor-pointer" />
                </div>
              </div>

              <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded-2xl">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                    <tr>
                      <th className="py-3 px-4 font-black">Staff Name</th>
                      <th className="py-3 px-4 font-black text-center">Base Salary (महीने की)</th>
                      <th className="py-3 px-4 font-black text-center text-blue-600">Present Days</th>
                      <th className="py-3 px-4 font-black text-center text-green-600">Earned (कमाई)</th>
                      <th className="py-3 px-4 font-black text-center text-red-500">Advance Taken</th>
                      <th className="py-3 px-4 font-black text-right text-orange-600">Net Payable</th>
                      <th className="py-3 px-4 font-black text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 bg-white dark:bg-neutral-900">
                    {salaryReport.map((staff, idx) => (
                      <tr key={idx} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-neutral-900 dark:text-white uppercase">{staff.name} <br/><span className="text-[9px] text-neutral-400 normal-case">{staff.role}</span></td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-neutral-500">₹{staff.baseSalary}</td>
                        <td className="py-3 px-4 text-center font-mono font-black text-blue-600">{staff.presentDays} <span className="text-[10px]">Days</span></td>
                        <td className="py-3 px-4 text-center font-mono font-black text-green-600">₹{staff.earnedSalary}</td>
                        <td className="py-3 px-4 text-center font-mono font-black text-red-500">- ₹{staff.totalAdvance}</td>
                        <td className="py-3 px-4 text-right font-mono font-black text-orange-600 text-sm bg-orange-50/50 dark:bg-orange-900/10">₹{staff.netPayable}</td>
                        <td className="py-3 px-4 text-center">
                          {staff.isSettled ? (
                            <span className="bg-green-100 text-green-700 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase">Paid ✅</span>
                          ) : (
                            <div className="flex gap-2 justify-center">
                              <button 
                                onClick={() => { 
                                  setSelectedStaff(staff); 
                                  setIsAdvanceModalOpen(true);
                                  setAdvanceDate(new Date().toISOString().split('T')[0]);
                                  setDeductFromDrawer(true);
                                }}
                                className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-colors"
                              >
                                Advance
                              </button>
                              <button 
                                onClick={() => handleSettleSalary(staff)}
                                className="bg-green-600 hover:bg-green-500 text-white px-3 py-1.5 rounded-lg text-[10px] font-black uppercase shadow transition-colors"
                              >
                                Settle Pay
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                ))}
              </tbody>
              {/* 👉 NEW: TABLE FOOTER FOR TOTALS */}
              {salaryReport.length > 0 && (
                <tfoot className="bg-neutral-100 dark:bg-neutral-800 border-t-2 border-neutral-300 dark:border-neutral-700 sticky bottom-0 z-10">
                  <tr>
                    <td colSpan={3} className="py-3 px-4 font-black text-right uppercase text-neutral-800 dark:text-neutral-200 text-[11px]">
                      Grand Total (कुल) :
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-black text-green-600 text-sm">
                      ₹{salaryReport.reduce((sum, staff) => sum + (staff.earnedSalary || 0), 0)}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-black text-red-500 text-sm">
                      - ₹{salaryReport.reduce((sum, staff) => sum + (staff.totalAdvance || 0), 0)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-black text-orange-600 text-base bg-orange-100 dark:bg-orange-900/30 border-l border-orange-200 dark:border-orange-800/50">
                      ₹{salaryReport.reduce((sum, staff) => sum + (staff.netPayable || 0), 0)}
                    </td>
                    <td className="py-3 px-4 text-center"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
        </>
      )}

      {/* ========================================== */}
      {/* ADD/EDIT EMPLOYEE MODAL */}
      {/* ========================================== */}
      {isEmpModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <h3 className="font-black text-sm uppercase text-green-600 flex items-center gap-2">
                <UserCheck size={18} /> {editEmpId ? 'Update Employee' : 'Add Employee'}
              </h3>
              <button onClick={() => setIsEmpModalOpen(false)} className="text-neutral-500"><X size={20} /></button>
            </div>
            
            <form onSubmit={async (e) => {
              e.preventDefault();
              if (!empFormName.trim() || !empFormSalary) return toast.error("नाम और सैलरी अनिवार्य हैं!");
              
              const toastId = toast.loading("Saving employee...");
              try {
                const payload = {
                  name: empFormName.trim(),
                  role: empFormRole,
                  salary: Number(empFormSalary)
                };
                
                if (editEmpId) {
                  await updateDoc(doc(db, "employees", editEmpId), payload);
                } else {
                  await addDoc(collection(db, "employees"), payload);
                }
                toast.dismiss(toastId);
                toast.success("Employee Saved! ✅");
                setIsEmpModalOpen(false);
              } catch(err) {
                toast.dismiss(toastId);
                toast.error("Error saving employee.");
              }
            }} className="space-y-4">
              
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-neutral-500">Employee Name (नाम)</label>
                <input type="text" required value={empFormName} onChange={e=>setEmpFormName(e.target.value)} placeholder="e.g. Ramesh" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-xs font-bold outline-none focus:border-green-500" autoFocus />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Role / Work</label>
                  <select value={empFormRole} onChange={e=>setEmpFormRole(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-2 py-2.5 text-xs font-bold outline-none">
                    <option value="Kitchen Staff / Cook">👨‍🍳 Cook/Chef</option>
                    <option value="Steward / Waiter">🍽️ Steward</option>
                    <option value="Cleaner / Dishwasher">🧹 Cleaner</option>
                    <option value="Manager / Cashier">💼 Manager</option>
                    <option value="Other">📌 Other</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Monthly Salary (₹)</label>
                  <input type="number" required min={1} value={empFormSalary} onChange={e=>setEmpFormSalary(e.target.value === '' ? '' : Number(e.target.value))} placeholder="e.g. 15000" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2.5 text-xs font-mono font-bold outline-none focus:border-green-500" />
                </div>
              </div>
              
              <button type="submit" className="w-full py-3 mt-2 bg-green-600 hover:bg-green-500 text-white font-black uppercase text-xs rounded-xl shadow-lg transition-all">
                Save Employee
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Advance Payment Modal */}
      {isAdvanceModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 max-w-sm w-full rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <h3 className="font-black text-sm uppercase text-red-600 flex items-center gap-2">
                <IndianRupee size={18} /> Give Advance
              </h3>
              <button onClick={() => setIsAdvanceModalOpen(false)} className="text-neutral-500"><XCircle size={20} /></button>
            </div>
            
            <div className="bg-neutral-50 dark:bg-neutral-800 p-3 rounded-xl border border-neutral-200 dark:border-neutral-700">
              <p className="text-[10px] font-black uppercase text-neutral-500">Staff Name</p>
              <p className="text-sm font-black text-neutral-900 dark:text-white uppercase">{selectedStaff?.name}</p>
            </div>

            <form onSubmit={handleGiveAdvance} className="space-y-3">
              
              <div className="space-y-1">
               <label className="text-[10px] font-black uppercase text-neutral-500">Advance Amount (₹) *</label>
                <input type="number" required min={1} value={advanceAmount} onChange={e => setAdvanceAmount(e.target.value === '' ? '' : Number(e.target.value))} placeholder="Enter Amount ₹" className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-black outline-none focus:border-red-500" autoFocus />
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">तारीख (Date)</label>
                  <input type="date" value={advanceDate} onChange={e => setAdvanceDate(e.target.value)} className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-1.5 text-xs font-bold outline-none cursor-pointer" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-neutral-500">Note (Optional)</label>
                  <input type="text" value={advanceNote} onChange={e => setAdvanceNote(e.target.value)} placeholder="Reason..." className="w-full bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded-xl px-3 py-1.5 text-xs font-bold outline-none" />
                </div>
              </div>

              {/* 👉 NEW: Drawer Deduction Checkbox */}
              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <label className="flex items-center gap-2 cursor-pointer bg-red-50 dark:bg-red-900/10 p-2 rounded-xl border border-red-200 dark:border-red-800/40">
                  <input type="checkbox" checked={deductFromDrawer} onChange={e => setDeductFromDrawer(e.target.checked)} className="w-4 h-4 accent-red-600" />
                  <span className="text-xs font-bold text-red-700 dark:text-red-400">इस एडवांस को गल्ले के खर्चे (Expense Book) में भी जोड़ें</span>
                </label>
              </div>

              <button type="submit" className="w-full py-3 bg-red-600 hover:bg-red-500 text-white font-black uppercase text-xs rounded-xl shadow-lg mt-2">
                Confirm & Pay Advance
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
