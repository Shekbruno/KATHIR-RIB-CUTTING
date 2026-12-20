import { Customer, Transaction, FabricRates, Employee, AttendanceRecord, WagePayment, SentBill } from './types';

export const DEFAULT_RATES: FabricRates = {
  "Rib 1x1": 430,
  "Rib 2x2": 450,
  "Lycra Rib": 470,
  "Collar": 435,
  "Custom": 0
};

export const DEFAULT_INCH_MEASUREMENTS: string[] = [
  '14 inch', '15 inch', '16 inch', '17 inch', '18 inch', '19 inch', '20 inch', '21 inch', '22 inch', '23 inch', '24 inch', '25 inch', '26 inch', '28 inch', '30 inch', '32 inch', '34 inch', '36 inch'
];

export const DEFAULT_CM_MEASUREMENTS: string[] = [
  '18 cm', '19 cm', '20 cm', '21 cm', '22 cm', '23 cm', '24 cm', '25 cm', '26 cm', '27 cm', '28 cm', '30 cm', '32 cm', '34 cm', '36 cm'
];

// Create ISO strings relative to current time
const now = new Date();
const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000).toISOString();
const daysAgoStr = (d: number) => {
  const dt = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  return dt.toISOString().split('T')[0];
};


export const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: '1',
    name: 'Arun Textiles',
    phone: '9876543210',
    balance: 14500,
    lastActive: hoursAgo(1),
    creditLimit: 12000,
    muteAlert: false
  },
  {
    id: '2',
    name: 'Sree Amman Knits',
    phone: '9988776655',
    balance: 3200,
    lastActive: hoursAgo(3),
    creditLimit: 15000,
    muteAlert: false
  },
  {
    id: '3',
    name: 'Vijay Fabrics',
    phone: '9000011223',
    balance: 0,
    lastActive: hoursAgo(25),
    creditLimit: 20000,
    muteAlert: false
  },
  {
    id: '4',
    name: 'Tiruppur Exports',
    phone: '8887776661',
    balance: 5420,
    lastActive: hoursAgo(55), // Older than 48h
    creditLimit: 5000,
    muteAlert: true // Muted credit alert!
  }
];

export const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: 't1',
    customerId: '1',
    customerName: 'Arun Textiles',
    type: 'cutting',
    fabricType: 'Rib 1x1',
    rate: 430,
    weight: 25.0,
    amount: 10750,
    note: '14 inch cutting targets, high tension',
    createdAt: hoursAgo(1.5),
    recordedBy: 'Manager'
  },
  {
    id: 't2',
    customerId: '1',
    customerName: 'Arun Textiles',
    type: 'cutting',
    fabricType: 'Lycra Rib',
    rate: 470,
    weight: 8.0,
    amount: 3750,
    note: 'Sample batch collar trim',
    createdAt: hoursAgo(1),
    recordedBy: 'Manager'
  },
  {
    id: 't3',
    customerId: '2',
    customerName: 'Sree Amman Knits',
    type: 'cutting',
    fabricType: 'Collar',
    rate: 435,
    weight: 7.35,
    amount: 3200,
    note: '22 cm standard collar',
    createdAt: hoursAgo(3),
    recordedBy: 'Manager'
  },
  {
    id: 't4',
    customerId: '3',
    customerName: 'Vijay Fabrics',
    type: 'payment',
    amount: -5000,
    note: 'Received cash in office',
    createdAt: hoursAgo(25),
    recordedBy: 'Owner'
  },
  {
    id: 't5',
    customerId: '4',
    customerName: 'Tiruppur Exports',
    type: 'cutting',
    fabricType: 'Rib 2x2',
    rate: 450,
    weight: 12.04,
    amount: 5420,
    note: 'Urgent export delivery',
    createdAt: hoursAgo(55),
    recordedBy: 'Manager'
  }
];

export const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'e1',
    name: 'Ramesh Kumar',
    phone: '9443210987',
    role: 'Senior Cutter',
    wageType: 'Daily',
    wageRate: 600,
    otRate: 80,
    createdAt: hoursAgo(120)
  },
  {
    id: 'e2',
    name: 'Muthu Vel',
    phone: '9843152763',
    role: 'Helper & Loader',
    wageType: 'PieceRate',
    wageRate: 15, // ₹15 per kg
    otRate: 60,
    createdAt: hoursAgo(120)
  },
  {
    id: 'e3',
    name: 'Selvi Mani',
    phone: '8220193847',
    role: 'Finishing Specialist',
    wageType: 'Daily',
    wageRate: 500,
    otRate: 70,
    createdAt: hoursAgo(120)
  }
];

export const INITIAL_ATTENDANCE: AttendanceRecord[] = [
  {
    id: 'a1',
    employeeId: 'e1',
    employeeName: 'Ramesh Kumar',
    date: daysAgoStr(2),
    status: 'Present',
    otHours: 2,
    calculatedWage: 760, // 600 + (2 * 80)
    note: 'Completed urgent Rib cutting',
    createdAt: hoursAgo(48)
  },
  {
    id: 'a2',
    employeeId: 'e2',
    employeeName: 'Muthu Vel',
    date: daysAgoStr(2),
    status: 'Present',
    otHours: 0,
    pieceWeight: 32, // 32kg
    calculatedWage: 480, // 32 * 15
    note: 'Weight recorded by Manager',
    createdAt: hoursAgo(48)
  },
  {
    id: 'a3',
    employeeId: 'e3',
    employeeName: 'Selvi Mani',
    date: daysAgoStr(2),
    status: 'HalfDay',
    otHours: 1,
    calculatedWage: 320, // 250 + 70
    note: 'Left early for family function',
    createdAt: hoursAgo(48)
  },
  {
    id: 'a4',
    employeeId: 'e1',
    employeeName: 'Ramesh Kumar',
    date: daysAgoStr(1),
    status: 'Present',
    otHours: 0,
    calculatedWage: 600,
    note: 'On time',
    createdAt: hoursAgo(24)
  },
  {
    id: 'a5',
    employeeId: 'e2',
    employeeName: 'Muthu Vel',
    date: daysAgoStr(1),
    status: 'Present',
    otHours: 3,
    pieceWeight: 45, // 45kg * 15 = 675 + 180 = 855
    calculatedWage: 855,
    note: 'High volume output support',
    createdAt: hoursAgo(24)
  },
  {
    id: 'a6',
    employeeId: 'e3',
    employeeName: 'Selvi Mani',
    date: daysAgoStr(1),
    status: 'Absent',
    otHours: 0,
    calculatedWage: 0,
    note: 'Sick leave',
    createdAt: hoursAgo(24)
  }
];

export const INITIAL_WAGE_PAYMENTS: WagePayment[] = [
  {
    id: 'wp1',
    employeeId: 'e1',
    employeeName: 'Ramesh Kumar',
    amount: 500,
    paymentDate: daysAgoStr(1),
    paymentMethod: 'GPay/UPI',
    note: 'Weekly advance payout requested',
    createdAt: hoursAgo(18)
  }
];

export function getLocalData() {
  try {
    const customersJson = localStorage.getItem('rib_cutting_customers');
    const transactionsJson = localStorage.getItem('rib_cutting_transactions');
    const ratesJson = localStorage.getItem('rib_cutting_rates');
    
    const employeesJson = localStorage.getItem('rib_cutting_employees');
    const attendanceJson = localStorage.getItem('rib_cutting_attendance');
    const wagePaymentsJson = localStorage.getItem('rib_cutting_wage_payments');
    const auditLogsJson = localStorage.getItem('rib_cutting_audit_logs');

    const inchMeasurementsJson = localStorage.getItem('rib_cutting_inch_measurements');
    const cmMeasurementsJson = localStorage.getItem('rib_cutting_cm_measurements');
    const sentBillsJson = localStorage.getItem('kathir_sent_bills');

    return {
      customers: customersJson ? JSON.parse(customersJson) : INITIAL_CUSTOMERS,
      transactions: transactionsJson ? JSON.parse(transactionsJson) : INITIAL_TRANSACTIONS,
      rates: ratesJson ? JSON.parse(ratesJson) : DEFAULT_RATES,
      employees: employeesJson ? JSON.parse(employeesJson) : INITIAL_EMPLOYEES,
      attendance: attendanceJson ? JSON.parse(attendanceJson) : INITIAL_ATTENDANCE,
      wagePayments: wagePaymentsJson ? JSON.parse(wagePaymentsJson) : INITIAL_WAGE_PAYMENTS,
      auditLogs: auditLogsJson ? JSON.parse(auditLogsJson) : [],
      inchMeasurements: inchMeasurementsJson ? JSON.parse(inchMeasurementsJson) : DEFAULT_INCH_MEASUREMENTS,
      cmMeasurements: cmMeasurementsJson ? JSON.parse(cmMeasurementsJson) : DEFAULT_CM_MEASUREMENTS,
      sentBills: sentBillsJson ? (JSON.parse(sentBillsJson) as SentBill[]) : []
    };
  } catch (e) {
    console.error("Failed to load local storage data", e);
    return {
      customers: INITIAL_CUSTOMERS,
      transactions: INITIAL_TRANSACTIONS,
      rates: DEFAULT_RATES,
      employees: INITIAL_EMPLOYEES,
      attendance: INITIAL_ATTENDANCE,
      wagePayments: INITIAL_WAGE_PAYMENTS,
      auditLogs: [],
      inchMeasurements: DEFAULT_INCH_MEASUREMENTS,
      cmMeasurements: DEFAULT_CM_MEASUREMENTS,
      sentBills: [] as SentBill[]
    };
  }
}

export function saveLocalData(
  customers: Customer[], 
  transactions: Transaction[], 
  rates: FabricRates,
  employees?: Employee[],
  attendance?: AttendanceRecord[],
  wagePayments?: WagePayment[],
  auditLogs?: any[],
  inchMeasurements?: string[],
  cmMeasurements?: string[],
  sentBills?: SentBill[]
) {
  try {
    localStorage.setItem('rib_cutting_customers', JSON.stringify(customers));
    localStorage.setItem('rib_cutting_transactions', JSON.stringify(transactions));
    localStorage.setItem('rib_cutting_rates', JSON.stringify(rates));
    
    if (employees) localStorage.setItem('rib_cutting_employees', JSON.stringify(employees));
    if (attendance) localStorage.setItem('rib_cutting_attendance', JSON.stringify(attendance));
    if (wagePayments) localStorage.setItem('rib_cutting_wage_payments', JSON.stringify(wagePayments));
    if (auditLogs) localStorage.setItem('rib_cutting_audit_logs', JSON.stringify(auditLogs));
    if (inchMeasurements) localStorage.setItem('rib_cutting_inch_measurements', JSON.stringify(inchMeasurements));
    if (cmMeasurements) localStorage.setItem('rib_cutting_cm_measurements', JSON.stringify(cmMeasurements));
    if (sentBills) localStorage.setItem('kathir_sent_bills', JSON.stringify(sentBills));
  } catch (e) {
    console.error("Failed to save local storage data", e);
  }
}

