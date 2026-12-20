import { Customer, SentBill, Transaction } from '../types';
import { isEntryPaid } from './paidStatus';

export function formatLocalIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getTxDateObj(tx: Transaction): Date {
  if (tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
    const [y, m, d] = tx.date.split('-').map(Number);
    const fallback = new Date(tx.createdAt);
    return new Date(
      y,
      m - 1,
      d,
      Number.isNaN(fallback.getHours()) ? 12 : fallback.getHours(),
      Number.isNaN(fallback.getMinutes()) ? 0 : fallback.getMinutes()
    );
  }
  const dt = new Date(tx.createdAt);
  return Number.isNaN(dt.getTime()) ? new Date() : dt;
}

export function getTxLocalDateStr(tx: Transaction): string {
  if (tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
    return tx.date;
  }
  return formatLocalIsoDate(getTxDateObj(tx));
}

export function getNextDayStr(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1);
  return formatLocalIsoDate(next);
}

export function formatBillDate(dateStr?: string): string {
  if (!dateStr) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBillPeriod(startDate?: string, endDate?: string): string {
  if (!startDate && !endDate) return 'All entries';
  if (startDate && endDate && startDate === endDate) return formatBillDate(startDate);
  if (startDate && endDate) return `${formatBillDate(startDate)} – ${formatBillDate(endDate)}`;
  if (startDate) return `From ${formatBillDate(startDate)}`;
  return `Up to ${formatBillDate(endDate)}`;
}

export function generateNextBillNo(existingBills: SentBill[], year = new Date().getFullYear()): string {
  const prefix = `KRC-${year}-`;
  let maxSeq = 0;
  for (const bill of existingBills) {
    if (!bill.billNo) continue;
    if (bill.billNo.startsWith(prefix)) {
      const numPart = parseInt(bill.billNo.slice(prefix.length), 10);
      if (!Number.isNaN(numPart) && numPart > maxSeq) {
        maxSeq = numPart;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function getActiveSentBillsForCustomer(sentBills: SentBill[], customerId: string): SentBill[] {
  return sentBills
    .filter((b) => b.customerId === customerId && b.status !== 'unlocked')
    .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());
}

export function getAllSentBillsForCustomer(sentBills: SentBill[], customerId: string): SentBill[] {
  return sentBills
    .filter((b) => b.customerId === customerId)
    .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());
}

export function getLatestLockedBill(sentBills: SentBill[], customerId: string): SentBill | null {
  const active = getActiveSentBillsForCustomer(sentBills, customerId);
  if (active.length === 0) return null;
  // Prefer the bill with the latest endDate, breaking ties by sentAt
  return [...active].sort((a, b) => {
    const endCmp = (b.endDate || '').localeCompare(a.endDate || '');
    if (endCmp !== 0) return endCmp;
    return new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime();
  })[0];
}

export function getLockedEntryIdSet(sentBills: SentBill[], customerId: string): Set<string> {
  const set = new Set<string>();
  for (const bill of getActiveSentBillsForCustomer(sentBills, customerId)) {
    for (const id of bill.entryIds || []) set.add(id);
    for (const id of bill.paymentIds || []) set.add(id);
  }
  return set;
}

export function findActiveBillForTx(tx: Transaction, sentBills: SentBill[]): SentBill | null {
  if (tx.billedBillId) {
    const byId = sentBills.find((b) => b.id === tx.billedBillId && b.status !== 'unlocked');
    if (byId) return byId;
  }
  return (
    sentBills.find(
      (b) =>
        b.customerId === tx.customerId &&
        b.status !== 'unlocked' &&
        ((b.entryIds || []).includes(tx.id) || (b.paymentIds || []).includes(tx.id))
    ) || null
  );
}

export function findOverlappingSentBills(
  sentBills: SentBill[],
  customerId: string,
  startDate: string,
  endDate: string,
  selectedTxs: Transaction[]
): SentBill[] {
  const activeBills = getActiveSentBillsForCustomer(sentBills, customerId);
  if (activeBills.length === 0) return [];

  const selectedIds = new Set(selectedTxs.map((t) => t.id));
  const selectedBillIds = new Set(
    selectedTxs.map((t) => t.billedBillId).filter((id): id is string => Boolean(id))
  );

  return activeBills.filter((bill) => {
    // 1. Direct entry overlap
    if (selectedBillIds.has(bill.id)) return true;
    const hasEntryOverlap =
      (bill.entryIds || []).some((id) => selectedIds.has(id)) ||
      (bill.paymentIds || []).some((id) => selectedIds.has(id));
    if (hasEntryOverlap) return true;

    // 2. Date-range overlap (only if the user explicitly picked a range)
    if (startDate || endDate) {
      const rangeStart = startDate || '0000-01-01';
      const rangeEnd = endDate || '9999-12-31';
      const billStart = bill.startDate || '0000-01-01';
      const billEnd = bill.endDate || '9999-12-31';
      if (rangeStart <= billEnd && rangeEnd >= billStart) {
        return true;
      }
    }

    return false;
  });
}

export interface CustomerBillingDraft {
  previousBill: SentBill | null;
  suggestedStartDate: string;
  allUnbilledCuttingTxs: Transaction[];
  allUnbilledPaymentTxs: Transaction[];
  draftCuttingTxs: Transaction[];
  draftPaymentTxs: Transaction[];
  draftTransactions: Transaction[];
  billedCountInSelected: number;
  oldBalance: number;
  currentCharges: number;
  paymentsReceived: number;
  totalPayable: number;
  totalWeight: number;
  effectiveStartDate: string;
  effectiveEndDate: string;
  overlappingBills: SentBill[];
  hasOverlap: boolean;
}

export function computeCustomerBillingDraft(
  customer: Customer,
  allTransactions: Transaction[],
  sentBills: SentBill[],
  options: {
    startDate?: string;
    endDate?: string;
    selectedTxs?: Transaction[];
    unbilledOnly?: boolean;
  } = {}
): CustomerBillingDraft {
  const { startDate = '', endDate = '', selectedTxs, unbilledOnly = false } = options;

  const customerTxs = allTransactions.filter((t) => t.customerId === customer.id);
  const lockedIds = getLockedEntryIdSet(sentBills, customer.id);
  const previousBill = getLatestLockedBill(sentBills, customer.id);
  const suggestedStartDate = previousBill?.endDate ? getNextDayStr(previousBill.endDate) : '';

  const isLocked = (tx: Transaction) =>
    lockedIds.has(tx.id) ||
    Boolean(
      tx.billedBillId &&
        sentBills.some((b) => b.id === tx.billedBillId && b.status !== 'unlocked')
    );

  const allUnbilledCuttingTxs = customerTxs.filter((t) => t.type === 'cutting' && !isLocked(t));
  const allUnbilledPaymentTxs = customerTxs.filter((t) => t.type === 'payment' && !isLocked(t));

  // Pool of transactions in the current draft
  let pool = selectedTxs ? [...selectedTxs] : [...customerTxs];
  if (!selectedTxs && (startDate || endDate)) {
    pool = pool.filter((tx) => {
      const ds = getTxLocalDateStr(tx);
      if (startDate && ds < startDate) return false;
      if (endDate && ds > endDate) return false;
      return true;
    });
  }

  const billedCountInSelected = pool.filter((t) => isLocked(t)).length;
  const effectivePool = unbilledOnly ? pool.filter((t) => !isLocked(t)) : pool;

  const draftCuttingTxs = effectivePool.filter((t) => t.type === 'cutting');
  const draftPaymentTxs = effectivePool.filter((t) => t.type === 'payment');

  const currentCharges = draftCuttingTxs.reduce((sum, t) => sum + t.amount, 0);
  const paymentsReceived = draftPaymentTxs.reduce((sum, t) => sum + Math.abs(t.amount), 0);
  const totalWeight = draftCuttingTxs.reduce((sum, t) => sum + (t.weight || 0), 0);

  // Old Balance calculation:
  // Equals customer live balance minus net of current draft entries, so:
  //   Old Balance + Current Charges - Payments Received === Live Balance
  // When drafting all unbilled entries after a previous bill, this matches the
  // previous bill's closing Total Payable exactly.
  const oldBalance = customer.balance - (currentCharges - paymentsReceived);
  const totalPayable = oldBalance + currentCharges - paymentsReceived;

  const txDates = effectivePool.map((t) => getTxLocalDateStr(t)).sort();
  const effectiveStartDate = unbilledOnly
    ? txDates[0] || suggestedStartDate || startDate || formatLocalIsoDate(new Date())
    : startDate || txDates[0] || formatLocalIsoDate(new Date());
  const effectiveEndDate = unbilledOnly
    ? txDates[txDates.length - 1] || endDate || effectiveStartDate
    : endDate || txDates[txDates.length - 1] || effectiveStartDate;

  const overlappingBills = unbilledOnly
    ? []
    : findOverlappingSentBills(sentBills, customer.id, startDate, endDate, effectivePool);

  return {
    previousBill,
    suggestedStartDate,
    allUnbilledCuttingTxs,
    allUnbilledPaymentTxs,
    draftCuttingTxs,
    draftPaymentTxs,
    draftTransactions: effectivePool,
    billedCountInSelected,
    oldBalance,
    currentCharges,
    paymentsReceived,
    totalPayable,
    totalWeight,
    effectiveStartDate,
    effectiveEndDate,
    overlappingBills,
    hasOverlap: overlappingBills.length > 0 || (!unbilledOnly && billedCountInSelected > 0),
  };
}

export type BillLiveStatusKey = 'unpaid' | 'partial' | 'paid' | 'carried_forward' | 'unlocked';

export interface BillLiveStatus {
  status: BillLiveStatusKey;
  label: string;
  paidAfter: number;
  pendingAmount: number;
}

export function getBillLiveStatus(
  bill: SentBill,
  allBills: SentBill[],
  transactions: Transaction[]
): BillLiveStatus {
  if (bill.status === 'unlocked') {
    return { status: 'unlocked', label: 'Unlocked', paidAfter: 0, pendingAmount: 0 };
  }

  if (bill.status === 'carried_forward' || bill.carriedForwardToBillNo) {
    return {
      status: 'carried_forward',
      label: bill.carriedForwardToBillNo
        ? `Carried to ${bill.carriedForwardToBillNo}`
        : 'Carried Forward',
      paidAfter: 0,
      pendingAmount: 0,
    };
  }

  if (bill.totalPayable <= 0) {
    return { status: 'paid', label: 'Paid', paidAfter: 0, pendingAmount: 0 };
  }

  // Sum unbilled payments received after this bill was sent
  const billLockedSet = new Set([...(bill.entryIds || []), ...(bill.paymentIds || [])]);
  const allOtherLockedIds = new Set<string>();
  for (const other of allBills) {
    if (other.id === bill.id || other.status === 'unlocked') continue;
    for (const id of other.paymentIds || []) allOtherLockedIds.add(id);
  }

  const billSentTime = new Date(bill.sentAt).getTime();
  const paidAfter = transactions
    .filter((tx) => {
      if (tx.customerId !== bill.customerId || tx.type !== 'payment') return false;
      if (billLockedSet.has(tx.id) || allOtherLockedIds.has(tx.id)) return false;
      if (tx.billedBillId && tx.billedBillId !== bill.id) return false;
      return new Date(tx.createdAt).getTime() >= billSentTime || getTxLocalDateStr(tx) >= bill.endDate;
    })
    .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);

  const pendingAmount = Math.max(0, bill.totalPayable - paidAfter);
  if (pendingAmount <= 0) {
    return { status: 'paid', label: 'Paid', paidAfter, pendingAmount: 0 };
  }
  if (paidAfter > 0) {
    return { status: 'partial', label: 'Partial', paidAfter, pendingAmount };
  }
  return { status: 'unpaid', label: 'Unpaid', paidAfter: 0, pendingAmount };
}

export function buildBillReminderText(
  customer: Customer,
  bill: SentBill,
  pendingAmount: number,
  paidAfter = 0
): string {
  const lines: string[] = [];
  lines.push(`*KATHIR RIB CUTTING - BALANCE REMINDER*`);
  lines.push(`----------------------------------`);
  lines.push(`Client: *${customer.name}*`);
  lines.push(`Ref Bill No: *${bill.billNo}* (${formatBillPeriod(bill.startDate, bill.endDate)})`);
  lines.push(`Original Bill Payable: ₹${bill.totalPayable.toLocaleString('en-IN')}`);
  if (paidAfter > 0) {
    lines.push(`Paid Since Bill: -₹${paidAfter.toLocaleString('en-IN')}`);
  }
  lines.push(`----------------------------------`);
  lines.push(`*Pending Balance Due: ₹${pendingAmount.toLocaleString('en-IN')}*`);
  lines.push(``);
  lines.push(`_This is a gentle reminder for the balance on Bill ${bill.billNo} (not a new charge). Thank you!_`);
  if (customer.qrCodeUrl) {
    lines.push(`Pay via UPI: ${customer.qrCodeUrl}`);
  }
  return lines.join('\n');
}

export function buildBillSummaryText(params: {
  customer: Customer;
  billNo?: string;
  startDate?: string;
  endDate?: string;
  transactions: Transaction[];
  oldBalance: number;
  currentCharges: number;
  paymentsReceived: number;
  totalPayable: number;
  isDuplicate?: boolean;
}): string {
  const {
    customer,
    billNo,
    startDate,
    endDate,
    transactions,
    oldBalance,
    currentCharges,
    paymentsReceived,
    totalPayable,
    isDuplicate = false,
  } = params;

  const cuttingTxs = transactions.filter((t) => t.type === 'cutting');
  const totalKgs = cuttingTxs.reduce((sum, t) => sum + (t.weight || 0), 0);

  const lines: string[] = [];
  lines.push(`🧾 *KATHIR RIB CUTTING - BILL STATEMENT*`);
  if (isDuplicate) {
    lines.push(`⚠️ *DUPLICATE COPY — FOR REFERENCE ONLY*`);
  }
  lines.push(`----------------------------------`);
  lines.push(`👤 *Client:* ${customer.name}`);
  if (billNo) lines.push(`🔢 *Bill No:* ${billNo}`);
  if (startDate || endDate) {
    lines.push(`📅 *Period:* ${formatBillPeriod(startDate, endDate)}`);
  }
  lines.push(``);

  if (cuttingTxs.length > 0) {
    lines.push(`✂️ *Cutting Entries (${cuttingTxs.length}):*`);
    cuttingTxs.slice(-10).forEach((tx) => {
      const txDate = new Date(tx.createdAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      });
      const paidTag = isEntryPaid(tx) ? ' [PAID]' : '';
      lines.push(
        `- ${txDate}: ${tx.weight?.toFixed(1) || '0.0'}kg @ ₹${tx.rate || 0} = ₹${tx.amount.toLocaleString('en-IN')}${paidTag}`
      );
    });
    lines.push(``);
  }

  lines.push(`📊 *BILL SUMMARY*`);
  lines.push(`• Total Fabric Cut: ${totalKgs.toFixed(2)} kg`);
  if (oldBalance !== 0) {
    lines.push(
      `• *Old Balance:* ${oldBalance < 0 ? '-₹' : '₹'}${Math.abs(oldBalance).toLocaleString('en-IN')}`
    );
  }
  lines.push(`• Current Bill: ₹${currentCharges.toLocaleString('en-IN')}`);
  if (paymentsReceived > 0) {
    lines.push(`• Less Payments: -₹${paymentsReceived.toLocaleString('en-IN')}`);
  }
  lines.push(`----------------------------------`);
  lines.push(
    `📌 *TOTAL PAYABLE:* ${totalPayable < 0 ? '-₹' : '₹'}${Math.abs(totalPayable).toLocaleString('en-IN')}`
  );
  lines.push(``);
  lines.push(`_Thank you for doing business with Kathir Rib Cutting!_`);
  if (customer.qrCodeUrl) {
    lines.push(`💳 Pay via UPI: ${customer.qrCodeUrl}`);
  }
  return lines.join('\n');
}
