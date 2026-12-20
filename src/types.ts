export interface Customer {
  id: string;
  name: string;
  phone: string;
  balance: number; // Positive means outstanding balance (receivables)
  lastActive: string; // ISO String
  creditLimit?: number; // threshold limit, e.g. 20000
  muteAlert?: boolean; // mute visual warning badges
  qrCodeUrl?: string; // UPI QR code URL or payment link
  customRates?: {[fabricType: string]: number}; // Negotiated special rates per fabric type
}

export interface BatchItem {
  id: string;
  weight: number;
  measurement?: string; // e.g. "14 inch"
  rate?: number; // e.g. 210
  isCredit?: boolean; // true = Credit (unpaid), false = Paid
  paid?: boolean; // true = explicitly Paid; undefined/false = Credit (plain)
}

export interface Transaction {
  id: string;
  customerId: string;
  customerName: string;
  type: 'cutting' | 'payment';
  fabricType?: string; // e.g. "Rib 1x1", "Rib 2x2", etc.
  rate?: number; // per kg
  weight?: number; // in kg
  amount: number; // amount of transaction in INR
  note: string;
  createdAt: string; // ISO String
  date?: string; // ISO or YYYY-MM-DD for date filtering
  rollCount?: number;
  paymentMethod?: string;
  operator?: string;
  updatedAt?: string;
  recordedBy: 'Manager' | 'Owner';
  tag?: 'Regular' | 'Urgent'; // Transaction Tagging
  specification?: string; // e.g. "14 inch lot target"
  batchWeights?: string; // list of weights for batch mode, e.g. "10, 15, 12.5"
  batchItems?: BatchItem[]; // separated batch entry items with individual measurements/prices
  isCredit?: boolean; // true = Credit (amount not yet paid), false = Paid
  paid?: boolean; // true = explicitly Paid; undefined/false = Credit (plain)
  billedBillId?: string; // ID of active SentBill locking this entry
  billedBillNo?: string; // Human-readable Bill No. e.g. KRC-2026-001
}

export interface SentBill {
  id: string;
  billNo: string; // e.g. KRC-2026-001
  customerId: string;
  customerName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  entryIds: string[]; // cutting transaction IDs locked in this bill
  paymentIds: string[]; // payment transaction IDs included in this bill
  oldBalance: number; // carried forward from previous bill (labeled "Old Balance")
  currentCharges: number; // sum of new cutting entries in this bill
  paymentsReceived: number; // sum of payments included in this bill
  totalPayable: number; // oldBalance + currentCharges - paymentsReceived
  totalWeight: number; // sum of cutting weights in kg
  sentAt: string; // ISO string
  updatedAt?: string; // ISO string for sync conflict resolution
  sentBy: string; // operator name
  status: 'active' | 'carried_forward' | 'settled' | 'unlocked';
  carriedForwardToBillId?: string;
  carriedForwardToBillNo?: string;
  previousBillId?: string;
  previousBillNo?: string;
  unlockedAt?: string;
  unlockedBy?: string;
  note?: string;
}

export interface FabricRates {
  [key: string]: number;
}

export interface Expense {
  id: string;
  amount: number;
  category: string;
  note: string;
  createdAt: string;
}

export interface OtcService {
  id: string;
  serviceType: string;
  amount: number;
  note: string;
  createdAt: string;
}

export interface Employee {
  id: string;
  name: string;
  phone: string;
  role: string; // e.g. "Cutter", "Helper", "Operator", "Supervisor"
  wageType: 'Daily' | 'PieceRate';
  wageRate: number; // e.g. ₹500 / day, or ₹15 / kg
  otRate: number; // e.g. ₹100 / hour
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  status: 'Present' | 'Absent' | 'HalfDay';
  otHours: number;
  pieceWeight?: number; // fabric weight (kg) if piece-rate
  calculatedWage: number; // computed wage
  note: string;
  createdAt: string;
  updatedAt?: string;
}

export interface WagePayment {
  id: string;
  employeeId: string;
  employeeName: string;
  amount: number; // Amount paid to staff
  paymentDate: string; // YYYY-MM-DD
  paymentMethod: 'Cash' | 'GPay/UPI' | 'Bank Tx';
  note: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string; // ISO String
  operator: string;  // name of operator
  action: string;    // action category
  details: string;   // human readable description
}

export interface UserAccount {
  id: string;
  username: string; // User ID / Login ID
  passwordHash: string; // Plaintext pin/password for local verification
  fullName: string;
  role: 'Owner' | 'Manager' | 'Operator';
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  lastLogin?: string;
  permissions?: string[];
}

export interface ActiveSession {
  id: string;
  userId?: string;
  username?: string;
  operatorName: string;
  role: 'Manager' | 'Owner' | 'Operator';
  loginTime: string;
  lastActive: string;
  deviceInfo: string;
  locationLabel?: string;
  isCurrentSession?: boolean;
}

export interface SessionGuardConfig {
  maxAllowedLogins: number;
  preventThirdPartyLogins: boolean;
}

