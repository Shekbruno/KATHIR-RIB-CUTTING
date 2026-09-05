import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import QuickConfirmModal from './QuickConfirmModal';
import { 
  Users, 
  UserPlus, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Calendar, 
  Trash2, 
  Phone, 
  User, 
  Award, 
  Plus, 
  CreditCard, 
  FileText, 
  Printer, 
  DownloadCloud,
  FileSpreadsheet, 
  Briefcase, 
  Check, 
  TrendingUp,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Employee, AttendanceRecord, WagePayment } from '../types';
import { ThemeStyles } from '../lib/theme';
import CustomDatePicker from './CustomDatePicker';

interface AttendanceTabProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  wagePayments: WagePayment[];
  onAddEmployee: (emp: Omit<Employee, 'id' | 'createdAt'>) => void;
  onDeleteEmployee: (id: string) => void;
  onSaveAttendanceBatch: (records: Omit<AttendanceRecord, 'id' | 'createdAt'>[]) => void;
  onDeleteAttendanceRecord: (id: string) => void;
  onRecordWagePayment: (payment: Omit<WagePayment, 'id' | 'createdAt'>) => void;
  onDeleteWagePayment: (id: string) => void;
  theme: 'light' | 'dark';
  styles: ThemeStyles;
  isOwnerUnlocked?: boolean;
}

export default function AttendanceTab({
  employees,
  attendance,
  wagePayments,
  onAddEmployee,
  onDeleteEmployee,
  onSaveAttendanceBatch,
  onDeleteAttendanceRecord,
  onRecordWagePayment,
  onDeleteWagePayment,
  theme,
  styles,
  isOwnerUnlocked = true
}: AttendanceTabProps) {
  // --- SUB TABS ---
  const [activeSubTab, setActiveSubTab] = useState<'attendance' | 'staff' | 'payments' | 'statements'>('attendance');

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // --- ATTENDANCE FORM STATE ---
  const [attendanceDate, setAttendanceDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });

  // Local temp states for batch recording
  // Key: employeeId, Value: attendance record state
  const [tempRecords, setTempRecords] = useState<Record<string, {
    status: AttendanceRecord['status'];
    otHours: number;
    pieceWeight: number;
    note: string;
  }>>({});

  // Initialize or synchronize local temp state whenever date or employees change
  React.useEffect(() => {
    const recordsForDate = attendance.filter(r => r.date === attendanceDate);
    const initialTemp: Record<string, {
      status: AttendanceRecord['status'];
      otHours: number;
      pieceWeight: number;
      note: string;
    }> = {};

    employees.forEach(emp => {
      const existing = recordsForDate.find(r => r.employeeId === emp.id);
      if (existing) {
        initialTemp[emp.id] = {
          status: existing.status,
          otHours: existing.otHours,
          pieceWeight: existing.pieceWeight || 0,
          note: existing.note || ''
        };
      } else {
        initialTemp[emp.id] = {
          status: 'Present',
          otHours: 0,
          pieceWeight: 0,
          note: ''
        };
      }
    });

    setTempRecords(initialTemp);
  }, [attendanceDate, employees, attendance]);

  // --- NEW EMPLOYEE FORM STATE ---
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpPhone, setNewEmpPhone] = useState('');
  const [newEmpRole, setNewEmpRole] = useState('Cutter');
  const [newEmpWageType, setNewEmpWageType] = useState<'Daily' | 'PieceRate'>('Daily');
  const [newEmpWageRate, setNewEmpWageRate] = useState('');
  const [newEmpOtRate, setNewEmpOtRate] = useState('80');

  // --- WAGE PAYMENT FORM STATE ---
  const [payoutEmpId, setPayoutEmpId] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutDate, setPayoutDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [payoutMethod, setPayoutMethod] = useState<WagePayment['paymentMethod']>('Cash');
  const [payoutNote, setPayoutNote] = useState('');

  // --- SELECTED STATEMENT EMPLOYEE ---
  const [selectedStatementEmpId, setSelectedStatementEmpId] = useState<string>('');
  const [statementPrintStyle, setStatementPrintStyle] = useState<'traditional' | 'modern'>('traditional');

  const cardBg = theme === 'dark' ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-800';
  const inputBg = theme === 'dark' ? 'bg-slate-800 text-white border-slate-700' : 'bg-slate-50 text-slate-900 border-slate-200';
  const labelText = theme === 'dark' ? 'text-slate-300' : 'text-slate-700';
  const mutedText = theme === 'dark' ? 'text-slate-400' : 'text-slate-500';

  // --- HELPER CALCULATIONS ---
  // Calculates accrued wage for a single employee based on their inputs
  const computeWage = (empId: string, status: AttendanceRecord['status'], ot: number, pieceW: number) => {
    const emp = employees.find(e => e.id === empId);
    if (!emp || status === 'Absent') return 0;
    
    let base = 0;
    if (emp.wageType === 'Daily') {
      base = status === 'HalfDay' ? emp.wageRate / 2 : emp.wageRate;
    } else {
      // Piece-rate
      base = pieceW * emp.wageRate;
    }

    const otPay = ot * emp.otRate;
    return base + otPay;
  };

  // --- FINANCES METRICS ---
  // Accrued Wages: total calculated wages for all recorded attendances
  const totalAccruedWages = useMemo(() => {
    return attendance.reduce((sum, r) => sum + r.calculatedWage, 0);
  }, [attendance]);

  // Paid Wages: total advance payouts recorded
  const totalPaidWages = useMemo(() => {
    return wagePayments.reduce((sum, p) => sum + p.amount, 0);
  }, [wagePayments]);

  const totalOutstandingWages = totalAccruedWages - totalPaidWages;

  // Accrued, Paid, Outstanding per Employee map
  const staffLedgers = useMemo(() => {
    const ledgerMap: Record<string, { accrued: number; paid: number; balance: number }> = {};
    
    employees.forEach(e => {
      ledgerMap[e.id] = { accrued: 0, paid: 0, balance: 0 };
    });

    attendance.forEach(r => {
      if (ledgerMap[r.employeeId]) {
        ledgerMap[r.employeeId].accrued += r.calculatedWage;
      }
    });

    wagePayments.forEach(p => {
      if (ledgerMap[p.employeeId]) {
        ledgerMap[p.employeeId].paid += p.amount;
      }
    });

    employees.forEach(e => {
      ledgerMap[e.id].balance = ledgerMap[e.id].accrued - ledgerMap[e.id].paid;
    });

    return ledgerMap;
  }, [employees, attendance, wagePayments]);

  // Selected Employee Statement Entries (Chronologically ordered logs)
  const employeeStatementLogs = useMemo(() => {
    if (!selectedStatementEmpId) return [];
    
    const logs: {
      id: string;
      date: string;
      type: 'credit' | 'debit';
      description: string;
      detail: string;
      amount: number;
      rawDate: string;
    }[] = [];

    // Add attendance credits
    attendance
      .filter(r => r.employeeId === selectedStatementEmpId)
      .forEach(r => {
        logs.push({
          id: r.id,
          date: r.date,
          type: 'credit',
          description: r.status === 'Present' ? 'Daily Attendance (Present)' : r.status === 'HalfDay' ? 'Daily Attendance (Half Day)' : 'Daily Attendance (Absent)',
          detail: `${r.otHours > 0 ? `OT: ${r.otHours} hrs` : ''} ${r.pieceWeight ? `Fabric Cut: ${r.pieceWeight} kg` : ''} ${r.note ? `[${r.note}]` : ''}`,
          amount: r.calculatedWage,
          rawDate: r.date
        });
      });

    // Add payouts debits
    wagePayments
      .filter(p => p.employeeId === selectedStatementEmpId)
      .forEach(p => {
        logs.push({
          id: p.id,
          date: p.paymentDate,
          type: 'debit',
          description: `Wage Payout (${p.paymentMethod})`,
          detail: p.note || 'Regular advance / payout',
          amount: p.amount,
          rawDate: p.paymentDate
        });
      });

    // Sort logs chronologically, credits first on matching dates
    return logs.sort((a, b) => {
      if (a.rawDate !== b.rawDate) {
        return a.rawDate.localeCompare(b.rawDate);
      }
      return a.type === 'credit' ? -1 : 1;
    });
  }, [selectedStatementEmpId, attendance, wagePayments]);

  // --- HANDLERS ---
  const handleAddEmployeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmpName.trim()) {
      alert('Please enter an employee name');
      return;
    }
    const rateVal = parseFloat(newEmpWageRate);
    if (isNaN(rateVal) || rateVal < 0) {
      alert('Please enter a valid wage rate');
      return;
    }
    const otVal = parseFloat(newEmpOtRate) || 0;

    onAddEmployee({
      name: newEmpName.trim(),
      phone: newEmpPhone.trim() || 'No Phone',
      role: newEmpRole.trim(),
      wageType: newEmpWageType,
      wageRate: rateVal,
      otRate: otVal
    });

    setNewEmpName('');
    setNewEmpPhone('');
    setNewEmpRole('Cutter');
    setNewEmpWageRate('');
    setNewEmpOtRate('80');
  };

  const handleSaveAttendanceSheet = () => {
    const payload: Omit<AttendanceRecord, 'id' | 'createdAt'>[] = [];
    
    employees.forEach(emp => {
      const tempObj = tempRecords[emp.id];
      if (tempObj) {
        const calculated = computeWage(emp.id, tempObj.status, tempObj.otHours, tempObj.pieceWeight);
        payload.push({
          employeeId: emp.id,
          employeeName: emp.name,
          date: attendanceDate,
          status: tempObj.status,
          otHours: tempObj.otHours,
          pieceWeight: emp.wageType === 'PieceRate' ? tempObj.pieceWeight : undefined,
          calculatedWage: calculated,
          note: tempObj.note
        });
      }
    });

    onSaveAttendanceBatch(payload);
  };

  const handleRecordPayoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutEmpId) {
      alert('Please select an employee');
      return;
    }
    const amountVal = parseFloat(payoutAmount);
    if (isNaN(amountVal) || amountVal <= 0) {
      alert('Please enter a valid payout amount');
      return;
    }

    const empObj = employees.find(emp => emp.id === payoutEmpId);
    if (!empObj) return;

    onRecordWagePayment({
      employeeId: payoutEmpId,
      employeeName: empObj.name,
      amount: amountVal,
      paymentDate: payoutDate,
      paymentMethod: payoutMethod,
      note: payoutNote.trim() || 'Regular payout / advance'
    });

    setPayoutAmount('');
    setPayoutNote('');
  };

  const handlePrintStatement = () => {
    const emp = employees.find(e => e.id === selectedStatementEmpId);
    if (!emp) return;

    // Open clean print layout
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to print statement sheets.');
      return;
    }

    const isTraditional = statementPrintStyle === 'traditional';

    const rows = employeeStatementLogs.map((log, index) => {
      const amtColor = log.type === 'credit' 
        ? (isTraditional ? '#002A54' : '#333') 
        : '#e53e3e';
      return `
        <tr style="border-bottom: 1px dashed ${isTraditional ? '#A3C1AD' : '#ccc'};">
          <td style="padding: 8px; font-family: ${isTraditional ? 'inherit' : 'monospace'};">${log.date}</td>
          <td style="padding: 8px;">
            <strong style="font-size: ${isTraditional ? '18px' : '13px'};">${log.description}</strong><br/>
            <small style="color: ${isTraditional ? '#002A54' : '#666'}; opacity: 0.8;">${log.detail}</small>
          </td>
          <td style="padding: 8px; font-family: ${isTraditional ? 'inherit' : 'monospace'}; text-align: right; color: ${amtColor}">
            ${log.type === 'credit' ? `₹${log.amount}` : `-₹${log.amount}`}
          </td>
        </tr>
      `;
    }).join('');

    const totalCredits = employeeStatementLogs.filter(l => l.type === 'credit').reduce((sum, l) => sum + l.amount, 0);
    const totalDebits = employeeStatementLogs.filter(l => l.type === 'debit').reduce((sum, l) => sum + l.amount, 0);
    const balanceDue = totalCredits - totalDebits;

    const htmlContent = isTraditional ? `
      <html>
        <head>
          <title>Wage Statement - ${emp.name}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&family=Playpen+Sans:wght@400;600;800&display=swap');
            body { 
              font-family: 'Caveat', 'Playpen Sans', cursive, sans-serif; 
              font-size: 18px; 
              line-height: 1.4; 
              padding: 40px; 
              color: #002A54; 
              background-color: #FCFBF7;
            }
            .card {
              border: 3px solid #A3C1AD;
              border-radius: 20px;
              padding: 30px;
              background: #FCFBF7;
              max-width: 800px;
              margin: 0 auto;
              box-shadow: 0 4px 12px rgba(0,0,0,0.05);
            }
            .header { text-align: center; border-bottom: 2px dashed #A3C1AD; padding-bottom: 15px; margin-bottom: 25px; }
            h1 { font-size: 32px; margin: 0; text-transform: uppercase; letter-spacing: 1px; color: #002A54; font-weight: 800; }
            .subtitle { font-size: 16px; margin-top: 4px; font-weight: 600; font-family: 'Playpen Sans', sans-serif; opacity: 0.8; }
            .info-block { display: flex; justify-content: space-between; flex-wrap: wrap; margin-bottom: 25px; font-size: 19px; line-height: 1.6; border-bottom: 1px solid #A3C1AD; padding-bottom: 15px; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th { border-bottom: 2px solid #A3C1AD; text-align: left; padding: 10px 8px; font-size: 20px; font-weight: 700; color: #002A54; }
            td { padding: 10px 8px; font-size: 18px; }
            .totals { margin-top: 30px; border-top: 2px dashed #A3C1AD; padding-top: 15px; font-size: 20px; }
            .total-row { display: flex; justify-content: space-between; padding: 4px 0; }
            .grand-total { font-size: 24px; font-weight: 800; border-top: 2px solid #002A54; border-bottom: 4px double #002A54; padding: 8px 0; margin-top: 8px; }
            .footer { margin-top: 40px; text-align: center; font-size: 16px; color: #002A54; opacity: 0.8; font-style: italic; }
          </style>
        </head>
        <body onload="window.print()">
          <div class="card">
            <div class="header">
              <h1>KATHIR RIB CUTTING</h1>
              <div class="subtitle">60 Feet Road West, Velliangkadu, Tirupur - 641 604.</div>
              <div class="subtitle" style="font-weight: bold; margin-top: 2px;">Cell: 91719 32090, 89730 61903</div>
            </div>
            
            <div class="info-block">
              <div>
                <strong>Employee:</strong> ${emp.name.toUpperCase()}<br/>
                <strong>Role/Position:</strong> ${emp.role}
              </div>
              <div style="text-align: right;">
                <strong>Wage rate:</strong> ${emp.wageType === 'Daily' ? `₹${emp.wageRate}/day` : `₹${emp.wageRate}/kg piece-rate`}<br/>
                <strong>Date:</strong> ${new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 120px;">DATE</th>
                  <th>TRANSACTION DESCRIPTION</th>
                  <th style="text-align: right; width: 150px;">AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>

            <div class="totals">
              <div class="total-row">
                <span>Total Accrued Earnings:</span>
                <span>₹${totalCredits.toLocaleString('en-IN')}</span>
              </div>
              <div class="total-row" style="color: #e53e3e;">
                <span>Total Advances / Paid Payouts:</span>
                <span>-₹${totalDebits.toLocaleString('en-IN')}</span>
              </div>
              <div class="total-row grand-total">
                <span>NET OUTSTANDING WAGES DUE:</span>
                <span>₹${balanceDue.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div class="footer">
              <p>Hand-written traditional ledger copy. Authorized Signatory: Kathir Unit Manager</p>
            </div>
          </div>
        </body>
      </html>
    ` : `
      <html>
        <head>
          <title>Wage Statement - ${emp.name}</title>
          <style>
            body { 
              font-family: 'Courier New', Courier, monospace; 
              font-size: 12px; 
              line-height: 1.4; 
              padding: 10px; 
              color: #000; 
              background-color: #fff;
              max-width: 80mm;
              margin: 0 auto;
            }
            .header { text-align: center; border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 12px; }
            h1 { font-size: 15px; margin: 0; text-transform: uppercase; font-weight: 900; }
            table { width: 100%; border-collapse: collapse; }
            th { border-bottom: 1px dashed #000; text-align: left; padding: 6px 4px; font-size: 11px; font-weight: bold; }
            td { padding: 6px 4px; font-size: 11px; }
            .totals { margin-top: 15px; border-top: 1px dashed #000; padding-top: 8px; font-weight: bold; }
            .total-row { display: flex; justify-content: space-between; padding: 2px 0; }
            .grand-total { font-size: 13px; border-top: 1px dashed #000; border-bottom: 2px double #000; padding: 4px 0; margin-top: 4px; }
            .footer { margin-top: 25px; text-align: center; font-size: 9px; color: #333; }
          </style>
        </head>
        <body onload="window.print()">
          <div class="header">
            <h1>KATHIR RIB CUTTING</h1>
            <p style="margin: 2px 0; font-size: 10px;">Staff Wage Statement (POS Slip)</p>
            <p style="margin: 2px 0; font-size: 9px;">Tiruppur Fabric Cluster, TN</p>
          </div>
          
          <div style="margin-bottom: 12px; font-size: 11px; line-height: 1.5; border-bottom: 1px dashed #000; padding-bottom: 8px;">
            <strong>EMP:</strong> ${emp.name.toUpperCase()}<br/>
            <strong>ROLE:</strong> ${emp.role}<br/>
            <strong>WAGE:</strong> ${emp.wageType === 'Daily' ? `₹${emp.wageRate}/day` : `₹${emp.wageRate}/kg`} (OT: ₹${emp.otRate}/h)<br/>
            <strong>DATE:</strong> ${new Date().toLocaleDateString('en-IN')}<br/>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 70px;">DATE</th>
                <th>DESCRIPTION</th>
                <th style="text-align: right; width: 85px;">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>

          <div class="totals">
            <div class="total-row">
              <span>Accrued:</span>
              <span>₹${totalCredits.toLocaleString('en-IN')}</span>
            </div>
            <div class="total-row">
              <span>Advances:</span>
              <span>-₹${totalDebits.toLocaleString('en-IN')}</span>
            </div>
            <div class="total-row grand-total">
              <span>NET DUE:</span>
              <span>₹${balanceDue.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div class="footer">
            <p style="margin: 0;">Computer generated wage slip.</p>
            <p style="margin: 2px 0 0 0; font-weight: bold; text-transform: uppercase; font-size: 8px; letter-spacing: 0.5px;">Kathir Billing Network</p>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleDownloadStatement = () => {
    const emp = employees.find(e => e.id === selectedStatementEmpId);
    if (!emp) return;

    const isTraditional = statementPrintStyle === 'traditional';

    const rows = employeeStatementLogs.map((log, index) => {
      const amtColor = log.type === 'credit' 
        ? (isTraditional ? '#002A54' : '#333') 
        : '#e53e3e';
      return `
        <tr style="border-bottom: 1px dashed ${isTraditional ? '#A3C1AD' : '#ccc'};">
          <td style="padding: 8px; font-family: ${isTraditional ? 'inherit' : 'monospace'};">${log.date}</td>
          <td style="padding: 8px;">
            <strong style="font-size: ${isTraditional ? '18px' : '13px'};">${log.description}</strong><br/>
            <small style="color: ${isTraditional ? '#002A54' : '#666'}; opacity: 0.8;">${log.detail}</small>
          </td>
          <td style="padding: 8px; font-family: ${isTraditional ? 'inherit' : 'monospace'}; text-align: right; color: ${amtColor}">
            ${log.type === 'credit' ? `₹${log.amount}` : `-₹${log.amount}`}
          </td>
        </tr>
      `;
    }).join('');

    const totalCredits = employeeStatementLogs.filter(l => l.type === 'credit').reduce((sum, l) => sum + l.amount, 0);
    const totalDebits = employeeStatementLogs.filter(l => l.type === 'debit').reduce((sum, l) => sum + l.amount, 0);
    const balanceDue = totalCredits - totalDebits;

    const htmlContent = isTraditional ? `
      <html>
        <head>
          <title>Wage Statement - ${emp.name}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@400;700&family=Playpen+Sans:wght@400;600;800&display=swap');
            body { 
              font-family: 'Caveat', 'Playpen Sans', cursive, sans-serif; 
              font-size: 18px; 
              line-height: 1.4; 
              padding: 40px; 
              color: #002A54; 
              background-color: #FCFBF7;
            }
            .card {
              border: 3px solid #A3C1AD;
              border-radius: 20px;
              padding: 30px;
              background: #FCFBF7;
              max-width: 800px;
              margin: 0 auto;
              box-shadow: 0 4px 12px rgba(0,0,0,0.05);
            }
            .header { text-align: center; border-bottom: 2px dashed #A3C1AD; padding-bottom: 15px; margin-bottom: 25px; }
            h1 { font-size: 32px; margin: 0; text-transform: uppercase; letter-spacing: 1px; color: #002A54; font-weight: 800; }
            .subtitle { font-size: 16px; margin-top: 4px; font-weight: 600; font-family: 'Playpen Sans', sans-serif; opacity: 0.8; }
            .info-block { display: flex; justify-content: space-between; flex-wrap: wrap; margin-bottom: 25px; font-size: 19px; line-height: 1.6; border-bottom: 1px solid #A3C1AD; padding-bottom: 15px; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th { border-bottom: 2px solid #A3C1AD; text-align: left; padding: 10px 8px; font-size: 20px; font-weight: 700; color: #002A54; }
            td { padding: 10px 8px; font-size: 18px; }
            .totals { margin-top: 30px; border-top: 2px dashed #A3C1AD; padding-top: 15px; font-size: 20px; }
            .total-row { display: flex; justify-content: space-between; padding: 4px 0; }
            .grand-total { font-size: 24px; font-weight: 800; border-top: 2px solid #002A54; border-bottom: 4px double #002A54; padding: 8px 0; margin-top: 8px; }
            .footer { margin-top: 40px; text-align: center; font-size: 16px; color: #002A54; opacity: 0.8; font-style: italic; }
            .print-btn {
              display: block;
              width: 100%;
              text-align: center;
              background: #002A54;
              color: white;
              border: none;
              padding: 12px;
              border-radius: 12px;
              font-weight: bold;
              cursor: pointer;
              margin-top: 24px;
              font-size: 15px;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              font-family: sans-serif;
            }
            @media print {
              .print-btn { display: none !important; }
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="header">
              <h1>KATHIR RIB CUTTING</h1>
              <div class="subtitle">60 Feet Road West, Velliangkadu, Tirupur - 641 604.</div>
              <div class="subtitle" style="font-weight: bold; margin-top: 2px;">Cell: 91719 32090, 89730 61903</div>
            </div>
            
            <div class="info-block">
              <div>
                <strong>Employee:</strong> ${emp.name.toUpperCase()}<br/>
                <strong>Role/Position:</strong> ${emp.role}
              </div>
              <div style="text-align: right;">
                <strong>Wage rate:</strong> ${emp.wageType === 'Daily' ? `₹${emp.wageRate}/day` : `₹${emp.wageRate}/kg piece-rate`}<br/>
                <strong>Date:</strong> ${new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 120px;">DATE</th>
                  <th>TRANSACTION DESCRIPTION</th>
                  <th style="text-align: right; width: 150px;">AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>

            <div class="totals">
              <div class="total-row">
                <span>Total Accrued Earnings:</span>
                <span>₹${totalCredits.toLocaleString('en-IN')}</span>
              </div>
              <div class="total-row" style="color: #e53e3e;">
                <span>Total Advances / Paid Payouts:</span>
                <span>-₹${totalDebits.toLocaleString('en-IN')}</span>
              </div>
              <div class="total-row grand-total">
                <span>NET OUTSTANDING WAGES DUE:</span>
                <span>₹${balanceDue.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div class="footer">
              <p>Hand-written traditional ledger copy. Authorized Signatory: Kathir Unit Manager</p>
            </div>
            <button class="print-btn" onclick="window.print()">Print This Page</button>
          </div>
        </body>
      </html>
    ` : `
      <html>
        <head>
          <title>Wage Statement - ${emp.name}</title>
          <style>
            body { 
              font-family: 'Courier New', Courier, monospace; 
              font-size: 12px; 
              line-height: 1.4; 
              padding: 10px; 
              color: #000; 
              background-color: #fff;
              max-width: 80mm;
              margin: 0 auto;
            }
            .header { text-align: center; border-bottom: 1px dashed #000; padding-bottom: 8px; margin-bottom: 12px; }
            h1 { font-size: 15px; margin: 0; text-transform: uppercase; font-weight: 900; }
            table { width: 100%; border-collapse: collapse; }
            th { border-bottom: 1px dashed #000; text-align: left; padding: 6px 4px; font-size: 11px; font-weight: bold; }
            td { padding: 6px 4px; font-size: 11px; }
            .totals { margin-top: 15px; border-top: 1px dashed #000; padding-top: 8px; font-weight: bold; }
            .total-row { display: flex; justify-content: space-between; padding: 2px 0; }
            .grand-total { font-size: 13px; border-top: 1px dashed #000; border-bottom: 2px double #000; padding: 4px 0; margin-top: 4px; }
            .footer { margin-top: 25px; text-align: center; font-size: 9px; color: #333; }
            .print-btn {
              display: block;
              width: 100%;
              text-align: center;
              background: #000;
              color: white;
              border: none;
              padding: 8px;
              font-family: monospace;
              font-weight: bold;
              cursor: pointer;
              margin-top: 15px;
              font-size: 12px;
            }
            @media print {
              .print-btn { display: none !important; }
            }
          </style>
        </head>
        <body>
          <div class="receipt">
            <div class="header">
              <h1>KATHIR RIB CUTTING</h1>
              <p style="margin: 2px 0; font-size: 10px;">Staff Wage Statement (POS Slip)</p>
              <p style="margin: 2px 0; font-size: 9px;">Tiruppur Fabric Cluster, TN</p>
            </div>
            
            <div style="margin-bottom: 12px; font-size: 11px; line-height: 1.5; border-bottom: 1px dashed #000; padding-bottom: 8px;">
              <strong>EMP:</strong> ${emp.name.toUpperCase()}<br/>
              <strong>ROLE:</strong> ${emp.role}<br/>
              <strong>WAGE:</strong> ${emp.wageType === 'Daily' ? `₹${emp.wageRate}/day` : `₹${emp.wageRate}/kg`} (OT: ₹${emp.otRate}/h)<br/>
              <strong>DATE:</strong> ${new Date().toLocaleDateString('en-IN')}<br/>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 70px;">DATE</th>
                  <th>DESCRIPTION</th>
                  <th style="text-align: right; width: 85px;">AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>

            <div class="totals">
              <div class="total-row">
                <span>Accrued:</span>
                <span>₹${totalCredits.toLocaleString('en-IN')}</span>
              </div>
              <div class="total-row">
                <span>Advances:</span>
                <span>-₹${totalDebits.toLocaleString('en-IN')}</span>
              </div>
              <div class="total-row grand-total">
                <span>NET DUE:</span>
                <span>₹${balanceDue.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div class="footer">
              <p style="margin: 0;">Computer generated wage slip.</p>
              <p style="margin: 2px 0 0 0; font-weight: bold; text-transform: uppercase; font-size: 8px; letter-spacing: 0.5px;">Kathir Billing Network</p>
            </div>
            <button class="print-btn" onclick="window.print()">Print This Slip</button>
          </div>
        </body>
      </html>
    `;

    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Wage_Statement_${emp.name.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  React.useEffect(() => {
    if (employees.length > 0 && !selectedStatementEmpId) {
      setSelectedStatementEmpId(employees[0].id);
    }
  }, [employees, selectedStatementEmpId]);

  if (!isOwnerUnlocked) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 pb-20 animate-fade-in">
        
        {/* Public Header Card */}
        <div className={`p-6 sm:p-8 rounded-[2rem] border ${cardBg} flex flex-col md:flex-row justify-between items-start md:items-center gap-4`}>
          <div>
            <span className={`px-2.5 py-1 ${styles.primaryLightBg} ${styles.primaryLightText} border rounded-full text-[10px] font-black uppercase tracking-widest`}>
              Staff / Labor Salary Panel
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight mt-2 uppercase">Staff Salary Wages</h2>
            <p className={`${mutedText} text-xs mt-1`}>
              Review your overall completed shifts, accrued salary earnings, advances received, and outstanding wage balances. Contact the owner if any profile edits are required.
            </p>
          </div>
        </div>

        {/* Dense Read-Only Wage Table */}
        <div className={`p-6 rounded-[2.5rem] border ${cardBg} shadow-sm`}>
          <h3 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2">
            <Users size={16} className={styles.primaryText} />
            <span>Overall Labor Shift & Salary Earnings</span>
          </h3>

          {employees.length === 0 ? (
            <div className="text-center py-12 text-slate-400 italic">No registered employees in database.</div>
          ) : (
            <div className="overflow-x-auto border border-slate-200/10 rounded-2xl">
              <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                <thead>
                  <tr className="bg-slate-500/5 border-b border-slate-200/10 text-[9px] font-black uppercase tracking-widest text-slate-400">
                    <th className="p-4 pl-6">Employee Name</th>
                    <th className="p-4">Role</th>
                    <th className="p-4">Wage Profile</th>
                    <th className="p-4">Shifts Logged (P / H / A)</th>
                    <th className="p-4 text-right">Earned Wage</th>
                    <th className="p-4 text-right">Advances Paid</th>
                    <th className="p-4 text-right pr-6">Outstanding Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/10 font-medium">
                  {employees.map(emp => {
                    const ledger = staffLedgers[emp.id] || { accrued: 0, paid: 0, balance: 0 };
                    
                    // Count shifts
                    const empRecords = attendance.filter(r => r.employeeId === emp.id);
                    const present = empRecords.filter(r => r.status === 'Present').length;
                    const halfDay = empRecords.filter(r => r.status === 'HalfDay').length;
                    const absent = empRecords.filter(r => r.status === 'Absent').length;

                    return (
                      <tr key={emp.id} className="hover:bg-slate-500/5 transition-colors">
                        <td className="p-4 pl-6">
                          <div className="font-bold text-slate-800 dark:text-slate-100 uppercase">{emp.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">{emp.phone}</div>
                        </td>
                        <td className="p-4 text-slate-400 uppercase font-bold text-[10px]">{emp.role}</td>
                        <td className="p-4">
                          <span className="px-2 py-0.5 rounded-md border text-[9px] font-bold bg-slate-500/5 text-slate-500">
                            {emp.wageType === 'Daily' ? `₹${emp.wageRate}/day` : `₹${emp.wageRate}/kg`}
                          </span>
                        </td>
                        <td className="p-4 font-mono font-bold text-[11px]">
                          <span className="text-emerald-600 dark:text-emerald-400" title="Present shifts count">{present} Present</span>
                          <span className="text-slate-300 mx-1.5">•</span>
                          <span className="text-amber-500" title="HalfDay shifts count">{halfDay} Half-Day</span>
                          <span className="text-slate-300 mx-1.5">•</span>
                          <span className="text-rose-500" title="Absent count">{absent} Absent</span>
                        </td>
                        <td className="p-4 text-right font-mono font-bold text-slate-800 dark:text-slate-100">
                          ₹{ledger.accrued.toLocaleString('en-IN')}
                        </td>
                        <td className="p-4 text-right font-mono font-bold text-rose-500">
                          -₹{ledger.paid.toLocaleString('en-IN')}
                        </td>
                        <td className={`p-4 text-right pr-6 font-mono font-black text-sm ${ledger.balance > 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`}>
                          ₹{ledger.balance.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Interactive Statement Search For Verification */}
        {employees.length > 0 && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg} shadow-sm space-y-6`}>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200/10 pb-4">
              <div>
                <h3 className="text-sm font-black uppercase tracking-widest">Verify Your Statement History</h3>
                <p className={`${mutedText} text-[10px] mt-0.5`}>Select your name to check the exact daily dates of your work shifts and advance cash payouts.</p>
              </div>

              <div className="flex items-center gap-2 self-stretch sm:self-auto bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200/10">
                <Users size={14} className="text-slate-400 ml-2" />
                <select
                  value={selectedStatementEmpId}
                  onChange={(e) => setSelectedStatementEmpId(e.target.value)}
                  className="bg-transparent font-bold text-xs outline-none text-slate-700 dark:text-white"
                >
                  <option value="" disabled>Select Employee...</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.name.toUpperCase()}</option>
                  ))}
                </select>
              </div>
            </div>

            {selectedStatementEmpId && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/30 p-3 rounded-2xl border border-slate-200/5">
                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Continuous Audited Ledger Statement Logs</span>
                    {/* Print Style Switcher */}
                    <div className="flex gap-1.5 p-1 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/10 w-fit">
                      <button
                        type="button"
                        onClick={() => setStatementPrintStyle('traditional')}
                        className={`py-1 px-2.5 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                          statementPrintStyle === 'traditional'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                        }`}
                      >
                        <FileText size={10} /> Traditional Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatementPrintStyle('modern')}
                        className={`py-1 px-2.5 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                          statementPrintStyle === 'modern'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                        }`}
                      >
                        <Printer size={10} /> Modern POS Slip
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-2 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={handlePrintStatement}
                      className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] uppercase tracking-wider px-4 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <Printer size={12} />
                      <span>Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadStatement}
                      className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider px-4 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <DownloadCloud size={12} />
                      <span>Download</span>
                    </button>
                  </div>
                </div>

                {employeeStatementLogs.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 border border-dashed border-slate-200/10 rounded-2xl italic">
                    No shift records or payouts logged for this employee yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200/10 rounded-2xl">
                    <table className="w-full text-left border-collapse text-xs min-w-[650px]">
                      <thead>
                        <tr className="bg-slate-500/5 border-b border-slate-200/10 text-[9px] font-black uppercase tracking-widest text-slate-400">
                          <th className="p-4 pl-6">Date</th>
                          <th className="p-4">Transaction Entry</th>
                          <th className="p-4">Details</th>
                          <th className="p-4 text-right pr-6">Amount (INR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100/10">
                        {employeeStatementLogs.map((log, index) => (
                          <tr key={index} className="hover:bg-slate-500/5 transition-colors">
                            <td className="p-4 pl-6 font-mono font-bold text-slate-500">{log.date}</td>
                            <td className="p-4 font-bold">{log.description}</td>
                            <td className="p-4 text-slate-400 italic text-[11px]">{log.detail}</td>
                            <td className={`p-4 text-right pr-6 font-mono font-black ${
                              log.type === 'credit' ? 'text-slate-800 dark:text-slate-200' : 'text-rose-500'
                            }`}>
                              {log.type === 'credit' ? `+₹${log.amount.toLocaleString('en-IN')}` : `-₹${log.amount.toLocaleString('en-IN')}`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      
      {/* Header Board */}
      <div className={`p-6 rounded-[2.5rem] border ${cardBg} flex flex-col md:flex-row justify-between items-start md:items-center gap-4`}>
        <div>
          <span className={`px-2.5 py-1 ${styles.primaryLightBg} ${styles.primaryLightText} border rounded-full text-[10px] font-black uppercase tracking-widest`}>
            Staff & Labor Management
          </span>
          <h2 className="text-3xl font-black tracking-tight mt-2 uppercase">Attendance & Payroll Hub</h2>
          <p className={`${mutedText} text-xs mt-1`}>Log daily factory shifts, track overtime (OT), compute piece-rate wages based on fabric tonnage cut, and disburse advances.</p>
        </div>
        
        {/* Rapid Financial Counters */}
        <div className="flex gap-4 self-stretch md:self-auto flex-wrap sm:flex-nowrap">
          <div className={`p-4 rounded-3xl border flex-1 text-center sm:text-right ${theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'} shrink-0`}>
            <div className={`text-[9px] ${mutedText} font-black uppercase tracking-widest`}>Accrued Wages</div>
            <div className="text-xl font-black font-mono text-indigo-600 mt-1">₹{totalAccruedWages.toLocaleString('en-IN')}</div>
          </div>
          <div className={`p-4 rounded-3xl border flex-1 text-center sm:text-right ${theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'} shrink-0`}>
            <div className={`text-[9px] ${mutedText} font-black uppercase tracking-widest`}>Total Paid Advances</div>
            <div className="text-xl font-black font-mono text-emerald-600 mt-1">₹{totalPaidWages.toLocaleString('en-IN')}</div>
          </div>
          <div className={`p-4 rounded-3xl border flex-1 text-center sm:text-right ${theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'} shrink-0`}>
            <div className={`text-[9px] ${mutedText} font-black uppercase tracking-widest`}>Outstanding Payable</div>
            <div className={`text-xl font-black font-mono mt-1 ${totalOutstandingWages > 0 ? 'text-amber-500' : 'text-slate-500'}`}>₹{totalOutstandingWages.toLocaleString('en-IN')}</div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex bg-slate-200/50 dark:bg-slate-800/80 p-1.5 rounded-2xl w-full flex-wrap sm:flex-nowrap gap-1">
        <button
          onClick={() => setActiveSubTab('attendance')}
          className={`flex-1 px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
            activeSubTab === 'attendance'
              ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Calendar size={14} />
          <span>Daily Register</span>
        </button>
        <button
          onClick={() => setActiveSubTab('staff')}
          className={`flex-1 px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
            activeSubTab === 'staff'
              ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Users size={14} />
          <span>Staff Directory ({employees.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('payments')}
          className={`flex-1 px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
            activeSubTab === 'payments'
              ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <CreditCard size={14} />
          <span>Advance Wage Desk</span>
        </button>
        <button
          onClick={() => {
            setActiveSubTab('statements');
            if (employees.length > 0 && !selectedStatementEmpId) {
              setSelectedStatementEmpId(employees[0].id);
            }
          }}
          className={`flex-1 px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
            activeSubTab === 'statements'
              ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <FileText size={14} />
          <span>Staff Statements</span>
        </button>
      </div>

      {/* CONTENT AREA */}
      <div className="grid grid-cols-1 gap-6">

        {/* --- TAB PANEL 1: DAILY REGISTER --- */}
        {activeSubTab === 'attendance' && (
          <div className="space-y-6">
            <div className={`p-6 rounded-[2.5rem] border ${cardBg}`}>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200/10 pb-4 mb-6">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-widest">Shift Attendance Ledger</h3>
                  <p className={`${mutedText} text-[10px] mt-0.5`}>Select a date to record, check-off or override work shifts.</p>
                </div>
                
                {/* Datepicker controller */}
                <div className="flex flex-col sm:items-end gap-2 self-stretch sm:self-auto">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/10">
                    <button
                      type="button"
                      title="Previous Day"
                      onClick={() => {
                        const d = new Date(attendanceDate);
                        if (!isNaN(d.getTime())) {
                          d.setDate(d.getDate() - 1);
                          setAttendanceDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
                        }
                      }}
                      className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white transition-all cursor-pointer"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <CustomDatePicker 
                      value={attendanceDate} 
                      onChange={setAttendanceDate} 
                      className="w-[160px]" 
                    />
                    <button
                      type="button"
                      title="Next Day"
                      onClick={() => {
                        const d = new Date(attendanceDate);
                        if (!isNaN(d.getTime())) {
                          d.setDate(d.getDate() + 1);
                          setAttendanceDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
                        }
                      }}
                      className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white transition-all cursor-pointer"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  
                  {/* Quick Shortcuts */}
                  <div className="flex gap-1.5 self-center sm:self-auto">
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setAttendanceDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
                      }}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[9px] font-black uppercase text-slate-500 dark:text-slate-400 rounded-md transition-all cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        const yesterday = new Date();
                        yesterday.setDate(now.getDate() - 1);
                        setAttendanceDate(`${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`);
                      }}
                      className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[9px] font-black uppercase text-slate-500 dark:text-slate-400 rounded-md transition-all cursor-pointer"
                    >
                      Yesterday
                    </button>
                  </div>
                </div>
              </div>

              {employees.length === 0 ? (
                <div className="text-center p-12 text-slate-400 italic">
                  No staff members registered. Please go to the <strong>Staff Directory</strong> tab to register workers.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[700px]">
                      <thead>
                        <tr className="border-b border-slate-200/10 text-[10px] font-black uppercase text-slate-400 tracking-widest">
                          <th className="pb-3 pl-4">Staff Member</th>
                          <th className="pb-3">Wage Profile</th>
                          <th className="pb-3 text-center">Status Toggle</th>
                          <th className="pb-3 text-center w-28">Overtime (Hrs)</th>
                          <th className="pb-3 text-center w-36">Piece Weight (kg)</th>
                          <th className="pb-3 pl-4">Shift Memo / Note</th>
                          <th className="pb-3 text-right pr-4">Est. Shift Wage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100/10 text-xs">
                        {employees.map(emp => {
                          const temp = tempRecords[emp.id] || { status: 'Present', otHours: 0, pieceWeight: 0, note: '' };
                          const calculated = computeWage(emp.id, temp.status, temp.otHours, temp.pieceWeight);
                          
                          return (
                            <tr key={emp.id} className="hover:bg-slate-500/5 transition-colors">
                              <td className="py-4 pl-4 font-bold">
                                <div>{emp.name}</div>
                                <div className="text-[10px] text-slate-400 font-normal">{emp.role}</div>
                              </td>
                              <td className="py-4 font-mono text-[10px] text-slate-400">
                                {emp.wageType === 'Daily' ? (
                                  <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md">₹{emp.wageRate}/day</span>
                                ) : (
                                  <span className="bg-purple-100/30 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 px-2 py-0.5 rounded-md">₹{emp.wageRate}/kg piece-rate</span>
                                )}
                              </td>
                              <td className="py-4 text-center">
                                <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200/10">
                                  <button
                                    type="button"
                                    onClick={() => setTempRecords(prev => ({
                                      ...prev,
                                      [emp.id]: { ...prev[emp.id], status: 'Present' }
                                    }))}
                                    className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                                      temp.status === 'Present'
                                        ? 'bg-emerald-500 text-white shadow-sm'
                                        : 'text-slate-400 hover:text-slate-600'
                                    }`}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setTempRecords(prev => ({
                                      ...prev,
                                      [emp.id]: { ...prev[emp.id], status: 'HalfDay' }
                                    }))}
                                    className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                                      temp.status === 'HalfDay'
                                        ? 'bg-amber-500 text-white shadow-sm'
                                        : 'text-slate-400 hover:text-slate-600'
                                    }`}
                                  >
                                    Half Day
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setTempRecords(prev => ({
                                      ...prev,
                                      [emp.id]: { ...prev[emp.id], status: 'Absent', otHours: 0 }
                                    }))}
                                    className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                                      temp.status === 'Absent'
                                        ? 'bg-rose-500 text-white shadow-sm'
                                        : 'text-slate-400 hover:text-slate-600'
                                    }`}
                                  >
                                    Absent
                                  </button>
                                </div>
                              </td>
                              <td className="py-4 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  max="12"
                                  disabled={temp.status === 'Absent'}
                                  value={temp.status === 'Absent' ? '' : temp.otHours}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0;
                                    setTempRecords(prev => ({
                                      ...prev,
                                      [emp.id]: { ...prev[emp.id], otHours: val }
                                    }));
                                  }}
                                  className={`w-16 px-2 py-1 rounded-lg outline-none font-bold text-center border text-xs focus:ring-1 focus:ring-indigo-500 ${inputBg}`}
                                  placeholder="0"
                                />
                              </td>
                              <td className="py-4 text-center">
                                {emp.wageType === 'PieceRate' ? (
                                  <input
                                    type="number"
                                    min="0"
                                    disabled={temp.status === 'Absent'}
                                    value={temp.status === 'Absent' ? '' : temp.pieceWeight}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0;
                                      setTempRecords(prev => ({
                                        ...prev,
                                        [emp.id]: { ...prev[emp.id], pieceWeight: val }
                                      }));
                                    }}
                                    className={`w-24 px-2 py-1 rounded-lg outline-none font-bold text-center border text-xs focus:ring-1 focus:ring-indigo-500 ${inputBg}`}
                                    placeholder="Tonnage (kg)"
                                  />
                                ) : (
                                  <span className="text-[10px] text-slate-400 italic">Fixed Day</span>
                                )}
                              </td>
                              <td className="py-4 pl-4">
                                <input
                                  type="text"
                                  placeholder="Memo (e.g., Night shift)"
                                  value={temp.note}
                                  onChange={(e) => {
                                    setTempRecords(prev => ({
                                      ...prev,
                                      [emp.id]: { ...prev[emp.id], note: e.target.value }
                                    }));
                                  }}
                                  className={`w-full max-w-[200px] px-2 py-1 rounded-lg outline-none border text-xs ${inputBg}`}
                                />
                              </td>
                              <td className="py-4 text-right pr-4 font-mono font-black text-slate-900 dark:text-white">
                                ₹{calculated.toLocaleString('en-IN')}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end pt-4 border-t border-slate-200/10">
                    <button
                      type="button"
                      onClick={handleSaveAttendanceSheet}
                      className={`px-6 py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-md text-white ${styles.primaryBg} ${styles.primaryHover}`}
                    >
                      <CheckCircle size={14} />
                      <span>Save & Lock Date Attendance Sheet</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Past logged history register list */}
            <div className={`p-6 rounded-[2.5rem] border ${cardBg}`}>
              <div className="flex justify-between items-center border-b border-slate-200/10 pb-4 mb-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                    <FileSpreadsheet size={16} className="text-indigo-500" />
                    <span>Logged Shift Records (Continuous Stream)</span>
                  </h3>
                  <p className={`${mutedText} text-[10px] mt-0.5`}>A continuous audited trace of all recorded worker shifts.</p>
                </div>
                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 dark:bg-slate-800 px-2.5 py-0.5 rounded-md border border-indigo-100/10 font-mono">Total {attendance.length} Shifts</span>
              </div>

              {attendance.length === 0 ? (
                <div className="text-center p-8 text-slate-400 italic">No attendance records have been registered yet.</div>
              ) : (
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/10 text-[9px] font-black uppercase text-slate-400 tracking-widest">
                        <th className="pb-3 pl-4">Date</th>
                        <th className="pb-3">Worker</th>
                        <th className="pb-3">Shift Status</th>
                        <th className="pb-3 text-center">OT Hours</th>
                        <th className="pb-3 text-center">Work Details</th>
                        <th className="pb-3">Shift Memo</th>
                        <th className="pb-3 text-right">Computed Wage</th>
                        <th className="pb-3 text-center pr-4">Revert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100/10 text-xs">
                      {[...attendance].sort((a, b) => b.date.localeCompare(a.date)).map(record => {
                        return (
                          <tr key={record.id} className="hover:bg-slate-500/5 transition-colors">
                            <td className="py-3 pl-4 font-mono font-bold">{record.date}</td>
                            <td className="py-3 font-semibold">{record.employeeName}</td>
                            <td className="py-3">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                record.status === 'Present' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/20' :
                                record.status === 'HalfDay' ? 'bg-amber-50 text-amber-700 border border-amber-200/20' :
                                'bg-rose-50 text-rose-700 border border-rose-200/20'
                              }`}>
                                {record.status === 'Present' ? 'Full Day' : record.status === 'HalfDay' ? 'Half Day' : 'Absent'}
                              </span>
                            </td>
                            <td className="py-3 text-center font-mono">{record.otHours} hrs</td>
                            <td className="py-3 text-center font-mono text-slate-500">
                              {record.pieceWeight ? `${record.pieceWeight} kg cut` : 'Regular'}
                            </td>
                            <td className="py-3 italic text-slate-400">{record.note || 'No memo'}</td>
                            <td className="py-3 text-right font-mono font-black text-indigo-500">₹{record.calculatedWage.toLocaleString('en-IN')}</td>
                            <td className="py-3 text-center pr-4">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmState({
                                    isOpen: true,
                                    title: 'Delete Attendance Record',
                                    message: `Are you sure you want to delete this shift attendance record for ${record.employeeName}? This will adjust the employee's wage balance!`,
                                    onConfirm: () => {
                                      onDeleteAttendanceRecord(record.id);
                                    }
                                  });
                                }}
                                className="p-1 text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-md transition-all cursor-pointer"
                                title="Delete attendance row"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* --- TAB PANEL 2: STAFF DIRECTORY --- */}
        {activeSubTab === 'staff' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Column: Staff registration */}
            <div className="lg:col-span-4">
              <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4`}>
                <div className="flex items-center gap-2 border-b border-slate-200/10 pb-3">
                  <UserPlus className="text-indigo-500" size={18} />
                  <h3 className="text-sm font-black uppercase tracking-widest">Register New Worker</h3>
                </div>

                <form onSubmit={handleAddEmployeeSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Anand Murugesan"
                      value={newEmpName}
                      onChange={(e) => setNewEmpName(e.target.value)}
                      className={`w-full px-4 py-3 rounded-2xl outline-none font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Mobile Phone</label>
                    <input
                      type="tel"
                      placeholder="e.g. 9876543210"
                      value={newEmpPhone}
                      onChange={(e) => setNewEmpPhone(e.target.value)}
                      className={`w-full px-4 py-3 rounded-2xl outline-none font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Role / Designation</label>
                    <input
                      type="text"
                      placeholder="e.g. Head Cutter"
                      value={newEmpRole}
                      onChange={(e) => setNewEmpRole(e.target.value)}
                      className={`w-full px-4 py-3 rounded-2xl outline-none font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Wage Model Type</label>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-150 dark:bg-slate-850 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setNewEmpWageType('Daily')}
                        className={`py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition ${
                          newEmpWageType === 'Daily'
                            ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm font-bold'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Daily Wage
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewEmpWageType('PieceRate')}
                        className={`py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition ${
                          newEmpWageType === 'PieceRate'
                            ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm font-bold'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Piece-Rate (per kg)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">
                        {newEmpWageType === 'Daily' ? 'Daily Wage (₹)' : 'Rate per kg (₹)'}
                      </label>
                      <input
                        type="number"
                        required
                        placeholder={newEmpWageType === 'Daily' ? 'e.g. 600' : 'e.g. 15'}
                        value={newEmpWageRate}
                        onChange={(e) => setNewEmpWageRate(e.target.value)}
                        className={`w-full px-4 py-3 rounded-2xl outline-none font-mono font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">OT Hourly Rate (₹)</label>
                      <input
                        type="number"
                        placeholder="e.g. 80"
                        value={newEmpOtRate}
                        onChange={(e) => setNewEmpOtRate(e.target.value)}
                        className={`w-full px-4 py-3 rounded-2xl outline-none font-mono font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className={`w-full py-3.5 rounded-2xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 text-white transition-all shadow-md ${styles.primaryBg} ${styles.primaryHover}`}
                  >
                    <Plus size={14} />
                    <span>Register Employee</span>
                  </button>
                </form>
              </div>
            </div>

            {/* Right Column: Staff roster directory with outstanding wage balances */}
            <div className="lg:col-span-8">
              <div className={`p-6 rounded-[2.5rem] border ${cardBg}`}>
                <div className="flex justify-between items-center border-b border-slate-200/10 pb-4 mb-6">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                      <Users className="text-indigo-500" size={18} />
                      <span>Factory Workers Roster</span>
                    </h3>
                    <p className={`${mutedText} text-[10px] mt-0.5`}>View staff wage configurations and active running balance amounts.</p>
                  </div>
                </div>

                {employees.length === 0 ? (
                  <div className="text-center p-12 text-slate-400 italic">No workers currently registered. Regiser staff using the left panel.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {employees.map(emp => {
                      const ledger = staffLedgers[emp.id] || { accrued: 0, paid: 0, balance: 0 };
                      return (
                        <div key={emp.id} className="p-5 rounded-3xl border border-slate-200/10 bg-slate-500/5 hover:border-slate-450/40 transition-all flex flex-col justify-between">
                          
                          {/* Profile details */}
                          <div>
                            <div className="flex items-start justify-between">
                              <div className="space-y-1">
                                <div className="text-xs font-black uppercase tracking-wide">{emp.name}</div>
                                <div className="text-[10px] bg-indigo-50 dark:bg-slate-800 text-indigo-700 dark:text-indigo-400 px-2 py-0.5 rounded-md inline-block font-bold border border-indigo-100/10">
                                  {emp.role}
                                </div>
                              </div>
                              
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmState({
                                    isOpen: true,
                                    title: 'Remove Worker Profile',
                                    message: `Are you sure you want to remove worker "${emp.name}"? Historical logs will be preserved but the profile will be de-listed from future rosters.`,
                                    onConfirm: () => {
                                      onDeleteEmployee(emp.id);
                                    }
                                  });
                                }}
                                className="p-1 text-slate-300 hover:text-rose-500 transition-all cursor-pointer"
                                title="Delete worker profile"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>

                            <div className="mt-4 space-y-1.5 text-[11px] text-slate-500">
                              <div className="flex items-center gap-1.5">
                                <Phone size={12} className="text-slate-400 shrink-0" />
                                <span className="font-mono">{emp.phone}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Briefcase size={12} className="text-slate-400 shrink-0" />
                                <span>
                                  {emp.wageType === 'Daily' ? 'Fixed Wage Daily Model' : 'Piece-Rate Fabric Tonnage Model'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 font-bold text-slate-650 dark:text-slate-350">
                                <TrendingUp size={12} className="text-slate-400 shrink-0" />
                                <span>
                                  {emp.wageType === 'Daily' ? `₹${emp.wageRate}/day` : `₹${emp.wageRate}/kg`} (OT ₹{emp.otRate}/hr)
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Ledger balance strip */}
                          <div className="mt-5 pt-3 border-t border-dashed border-slate-200/10 flex justify-between items-center">
                            <div className="space-y-0.5">
                              <div className="text-[8px] text-slate-400 uppercase tracking-widest font-black">Accrued Wage Earnings</div>
                              <div className="text-xs font-mono font-bold">₹{ledger.accrued.toLocaleString('en-IN')}</div>
                            </div>
                            <div className="text-right space-y-0.5">
                              <div className="text-[8px] text-slate-400 uppercase tracking-widest font-black">Wage Balance Due</div>
                              <div className={`text-sm font-mono font-black ${ledger.balance > 0 ? 'text-amber-500' : 'text-slate-500'}`}>
                                ₹{ledger.balance.toLocaleString('en-IN')}
                              </div>
                            </div>
                          </div>

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* --- TAB PANEL 3: ADVANCE WAGE DESK --- */}
        {activeSubTab === 'payments' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left side payout logger form */}
            <div className="lg:col-span-5">
              <div className={`p-6 rounded-[2.5rem] border ${cardBg} space-y-4`}>
                <div className="flex items-center gap-2 border-b border-slate-200/10 pb-3">
                  <CreditCard className="text-emerald-500" size={18} />
                  <h3 className="text-sm font-black uppercase tracking-widest">Record Staff Payout / Advance</h3>
                </div>

                <form onSubmit={handleRecordPayoutSubmit} className="space-y-4">
                  
                  {/* Selected Worker */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Worker Name</label>
                    <select
                      required
                      value={payoutEmpId}
                      onChange={(e) => setPayoutEmpId(e.target.value)}
                      className={`w-full px-4 py-3 rounded-2xl outline-none font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    >
                      <option value="">-- Select Employee --</option>
                      {employees.map(e => {
                        const ledger = staffLedgers[e.id] || { balance: 0 };
                        return (
                          <option key={e.id} value={e.id}>
                            {e.name} ({e.role}) - Due: ₹{ledger.balance}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Payout amount */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Disbursed Amount (INR)</label>
                    <div className="relative">
                      <span className="absolute left-4 top-3 text-slate-400 font-bold text-xs">₹</span>
                      <input
                        type="number"
                        required
                        placeholder="e.g. 1000"
                        value={payoutAmount}
                        onChange={(e) => setPayoutAmount(e.target.value)}
                        className={`w-full pl-8 pr-4 py-3 rounded-2xl outline-none font-mono font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                      />
                    </div>
                  </div>

                  {/* Payout Date */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Payout Disbursal Date</label>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            setPayoutDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
                          }}
                          className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-700 text-[8px] font-black uppercase text-slate-500 dark:text-slate-400 rounded-md transition-all cursor-pointer"
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const yesterday = new Date();
                            yesterday.setDate(now.getDate() - 1);
                            setPayoutDate(`${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`);
                          }}
                          className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-700 text-[8px] font-black uppercase text-slate-500 dark:text-slate-400 rounded-md transition-all cursor-pointer"
                        >
                          Yesterday
                        </button>
                      </div>
                    </div>
                    <CustomDatePicker 
                      value={payoutDate} 
                      onChange={setPayoutDate} 
                      className="w-full" 
                    />
                  </div>

                  {/* Payment Method */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Payment Method</label>
                    <select
                      required
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value as WagePayment['paymentMethod'])}
                      className={`w-full px-4 py-3 rounded-2xl outline-none font-bold text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    >
                      <option value="Cash">Cash Handout</option>
                      <option value="GPay/UPI">GPay / UPI Mobile Transfer</option>
                      <option value="Bank Tx">Direct Bank Wire</option>
                    </select>
                  </div>

                  {/* Note / Memo */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-wider block text-slate-400">Memo / Narration</label>
                    <input
                      type="text"
                      placeholder="e.g., Weekly advance payment"
                      value={payoutNote}
                      onChange={(e) => setPayoutNote(e.target.value)}
                      className={`w-full px-4 py-3 rounded-2xl outline-none text-xs transition-all focus:ring-2 focus:ring-indigo-500 ${inputBg}`}
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-2xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md"
                  >
                    <Check size={14} />
                    <span>Confirm Advance / Payout Disbursal</span>
                  </button>

                </form>
              </div>
            </div>

            {/* Right side payouts logs stream */}
            <div className="lg:col-span-7">
              <div className={`p-6 rounded-[2.5rem] border ${cardBg}`}>
                <div className="flex justify-between items-center border-b border-slate-200/10 pb-4 mb-4">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                      <CreditCard className="text-emerald-500" size={18} />
                      <span>Audited Payouts Logs</span>
                    </h3>
                    <p className={`${mutedText} text-[10px] mt-0.5`}>A continuous historical record of all advances and final wage clearances paid.</p>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 px-2.5 py-0.5 rounded-md border border-emerald-100/10 font-mono">
                    Paid ₹{totalPaidWages.toLocaleString('en-IN')}
                  </span>
                </div>

                {wagePayments.length === 0 ? (
                  <div className="text-center p-8 text-slate-400 italic">No wage payouts or advances have been logged yet.</div>
                ) : (
                  <div className="overflow-y-auto max-h-[450px] divide-y divide-slate-100/10">
                    {[...wagePayments].sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)).map(payment => {
                      return (
                        <div key={payment.id} className="py-3 flex items-center justify-between gap-4 hover:bg-slate-500/5 px-2 rounded-xl transition-all">
                          <div>
                            <div className="font-bold text-xs">{payment.employeeName}</div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono">{payment.paymentDate}</span>
                              <span>•</span>
                              <span className="font-bold text-emerald-600">{payment.paymentMethod}</span>
                            </div>
                            <div className="text-[10px] italic text-slate-400 mt-1">{payment.note}</div>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            <span className="font-mono font-black text-sm text-emerald-600">-₹{payment.amount.toLocaleString('en-IN')}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmState({
                                  isOpen: true,
                                  title: 'Delete Advance Payment',
                                  message: `Are you sure you want to delete/revert this advance payment of ₹${payment.amount.toLocaleString('en-IN')} for ${payment.employeeName}? The employee's outstanding wage balance will adjust accordingly!`,
                                  onConfirm: () => {
                                    onDeleteWagePayment(payment.id);
                                  }
                                });
                              }}
                              className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-md transition-all cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* --- TAB PANEL 4: STAFF STATEMENTS --- */}
        {activeSubTab === 'statements' && (
          <div className={`p-6 rounded-[2.5rem] border ${cardBg}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/10 pb-5 mb-6">
              <div className="space-y-1">
                <h3 className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                  <FileText className="text-indigo-500" size={18} />
                  <span>Interactive Employee Wage Ledger Statements</span>
                </h3>
                <p className={`${mutedText} text-[10px]`}>Generate and print itemized continuous ledger logs containing shift earnings & advances.</p>
              </div>

              {/* Staff dropdown select */}
              <div className="flex items-center gap-3">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0">Select Worker</label>
                <select
                  value={selectedStatementEmpId}
                  onChange={(e) => setSelectedStatementEmpId(e.target.value)}
                  className={`px-3 py-2 rounded-xl outline-none font-bold text-xs border ${inputBg}`}
                >
                  <option value="">-- Choose Worker --</option>
                  {employees.map(e => (
                    <option key={e.id} value={e.id}>{e.name} ({e.role})</option>
                  ))}
                </select>
              </div>
            </div>

            {!selectedStatementEmpId ? (
              <div className="text-center p-12 text-slate-400 italic">Select an employee from the dropdown above to audit.</div>
            ) : (
              <div className="space-y-6">
                
                {/* Statement profile header statistics */}
                {employees.find(e => e.id === selectedStatementEmpId) && (() => {
                  const emp = employees.find(e => e.id === selectedStatementEmpId)!;
                  const ledger = staffLedgers[emp.id] || { accrued: 0, paid: 0, balance: 0 };
                  
                  return (
                    <div className="p-5 rounded-3xl bg-slate-500/5 border border-slate-200/10 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest font-black">Worker Profile</div>
                        <div className="font-bold text-sm mt-1">{emp.name}</div>
                        <div className="text-[10px] text-slate-400">{emp.role} • {emp.phone}</div>
                      </div>
                      <div className="text-center md:text-left">
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest font-black">Wage Accruals</div>
                        <div className="text-base font-mono font-black text-indigo-500 mt-1">₹{ledger.accrued.toLocaleString('en-IN')}</div>
                      </div>
                      <div className="text-center md:text-left">
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest font-black">Advances Paid</div>
                        <div className="text-base font-mono font-black text-emerald-600 mt-1">₹{ledger.paid.toLocaleString('en-IN')}</div>
                      </div>
                      <div className="text-center md:text-right">
                        <div className="text-[10px] text-slate-400 uppercase tracking-widest font-black">Net Wage Due</div>
                        <div className={`text-lg font-mono font-black mt-1 ${ledger.balance > 0 ? 'text-amber-500 animate-pulse' : 'text-slate-500'}`}>
                          ₹{ledger.balance.toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Ledger stream table */}
                <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/30 p-3 rounded-2xl border border-slate-200/5">
                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Continuous Audited Ledger Statement Logs</span>
                    {/* Print Style Switcher */}
                    <div className="flex gap-1.5 p-1 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200/10 w-fit">
                      <button
                        type="button"
                        onClick={() => setStatementPrintStyle('traditional')}
                        className={`py-1 px-2.5 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                          statementPrintStyle === 'traditional'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                        }`}
                      >
                        <FileText size={10} /> Traditional Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatementPrintStyle('modern')}
                        className={`py-1 px-2.5 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                          statementPrintStyle === 'modern'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                        }`}
                      >
                        <Printer size={10} /> Modern POS Slip
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-2 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={handlePrintStatement}
                      className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] uppercase tracking-wider px-4 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <Printer size={12} />
                      <span>Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadStatement}
                      className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase tracking-wider px-4 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <DownloadCloud size={12} />
                      <span>Download</span>
                    </button>
                  </div>
                </div>

                  {employeeStatementLogs.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 border border-dashed border-slate-200/10 rounded-2xl italic">
                      No shift records or payouts logged for this employee yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200/10 rounded-2xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-500/5 border-b border-slate-200/10 text-[9px] font-black uppercase tracking-widest text-slate-400">
                            <th className="p-4 pl-6">Date</th>
                            <th className="p-4">Transaction Entry</th>
                            <th className="p-4">Details</th>
                            <th className="p-4 text-right pr-6">Amount (INR)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100/10">
                          {employeeStatementLogs.map((log, index) => {
                            return (
                              <tr key={index} className="hover:bg-slate-500/5 transition-colors">
                                <td className="p-4 pl-6 font-mono font-bold text-slate-500">{log.date}</td>
                                <td className="p-4 font-bold">{log.description}</td>
                                <td className="p-4 text-slate-400 italic text-[11px]">{log.detail}</td>
                                <td className={`p-4 text-right pr-6 font-mono font-black ${
                                  log.type === 'credit' ? 'text-slate-800 dark:text-slate-200' : 'text-rose-500'
                                }`}>
                                  {log.type === 'credit' ? `+₹${log.amount.toLocaleString('en-IN')}` : `-₹${log.amount.toLocaleString('en-IN')}`}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

              </div>
            )}
          </div>
        )}

      </div>

      <QuickConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmState.onConfirm}
        title={confirmState.title}
        message={confirmState.message}
        isDelete={true}
        confirmText="Delete"
      />

    </div>
  );
}
