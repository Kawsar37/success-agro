"use client";

import React, { useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Modal } from "@/components/ui/Modal";
import { formatBDT, formatDate } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import {
  BookOpen,
  Users,
  Printer,
  Download,
  Plus,
  Search,
  Trash2,
  Edit2,
  Calendar,
  CheckCircle,
  FileSpreadsheet,
} from "lucide-react";

type LedgerSession = "JAN_JUN" | "JUL_DEC";

const sessionLabel = (session: LedgerSession) =>
  session === "JAN_JUN" ? "জানুয়ারী / জুন" : "জুলাই / ডিসেম্বর";

const MIN_LEDGER_YEAR = 2020;
const MAX_LEDGER_YEAR = Math.max(2040, new Date().getFullYear() + 5);
const LEDGER_YEARS = Array.from(
  { length: MAX_LEDGER_YEAR - MIN_LEDGER_YEAR + 1 },
  (_, index) => MIN_LEDGER_YEAR + index
);

const filterLabelClass =
  "block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5";
const filterControlClass =
  "w-full h-10 text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg px-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

function LedgerFilterField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className={filterLabelClass}>{label}</label>
      {children}
    </div>
  );
}

export default function LedgerPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="flex justify-center p-12">
            <LoadingSpinner size="lg" />
          </div>
        </AppShell>
      }
    >
      <LedgerContent />
    </Suspense>
  );
}

function LedgerContent() {
  const { user, isAdmin, isSalesOfficer } = useAuth();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const urlDealerId = searchParams.get("dealerId") || "";

  // Main Tab: "customer" (Image 1) or "salesOfficer" (Image 2)
  const [activeTab, setActiveTab] = useState<"customer" | "salesOfficer">("customer");

  // ================= TAB 1: CUSTOMER LEDGER STATE =================
  const today = new Date();
  const defaultSession: LedgerSession = today.getMonth() <= 5 ? "JAN_JUN" : "JUL_DEC";

  const [selectedDealerId, setSelectedDealerId] = useState<string>(urlDealerId);
  const [selectedSession, setSelectedSession] = useState<LedgerSession>(defaultSession);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());
  const [territoryFilter, setTerritoryFilter] = useState<string>("");
  const [dealerSearchTerm, setDealerSearchTerm] = useState<string>("");

  const periodLabel = `${sessionLabel(selectedSession)} - ${selectedYear}`;

  // Modals for Customer Ledger
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<"INVOICE" | "PAYMENT" | "BONUS" | "RETURN">("INVOICE");
  const [editingEntry, setEditingEntry] = useState<any | null>(null);

  const initialForm = {
    date: new Date().toISOString().split("T")[0],
    invoiceSlNo: "",
    amount: "",
    paymentDate: new Date().toISOString().split("T")[0],
    bonusDate: new Date().toISOString().split("T")[0],
    returnDate: new Date().toISOString().split("T")[0],
    moneyReceiptNumber: "",
    bankReceiptNumber: "",
    notes: "",
  };
  const [formData, setFormData] = useState(initialForm);

  // ================= TAB 2: SALES OFFICER LEDGER STATE =================
  const [selectedOfficerId, setSelectedOfficerId] = useState<string>("");

  // 1. Fetch Dealers List
  const { data: dealers, isLoading: loadingDealers } = useQuery({
    queryKey: ["dealers-ledger-summary", selectedSession, selectedYear, territoryFilter],
    queryFn: async () =>
      (
        await api.get("/accounts/dealers-ledger-summary", {
          params: {
            session: selectedSession,
            sessionYear: selectedYear,
            territoryId: territoryFilter || undefined,
          },
        })
      ).data.data,
  });

  const { data: territories } = useQuery({
    queryKey: ["territories-filter"],
    queryFn: async () => (await api.get("/master-data/territories")).data.data,
  });

  // Auto-select dealer
  React.useEffect(() => {
    if (dealers && dealers.length > 0) {
      const stillVisible = dealers.some((d: any) => d._id === selectedDealerId);
      if (!selectedDealerId || !stillVisible) {
        if (urlDealerId && dealers.some((d: any) => d._id === urlDealerId)) {
          setSelectedDealerId(urlDealerId);
        } else {
          setSelectedDealerId(dealers[0]._id);
        }
      }
    }
  }, [dealers, selectedDealerId, urlDealerId]);

  // 2. Fetch Selected Dealer Customer Ledger
  const {
    data: dealerLedgerData,
    isLoading: loadingDealerLedger,
  } = useQuery({
    queryKey: ["dealer-ledger", selectedDealerId, selectedSession, selectedYear],
    queryFn: async () => {
      if (!selectedDealerId) return null;
      return (
        await api.get(`/accounts/dealer-ledger/${selectedDealerId}`, {
          params: { session: selectedSession, sessionYear: selectedYear },
        })
      ).data.data;
    },
    enabled: !!selectedDealerId,
  });

  // 3. Fetch Sales Officers List
  const { data: salesOfficers, isLoading: loadingOfficers } = useQuery({
    queryKey: ["sales-officers-list"],
    queryFn: async () => (await api.get("/accounts/sales-officers-list")).data.data,
  });

  // Auto-select Sales Officer
  React.useEffect(() => {
    if (!selectedOfficerId && salesOfficers && salesOfficers.length > 0) {
      if (isSalesOfficer && user?.salesOfficerProfile) {
        const found = salesOfficers.find((so: any) => so._id === user.salesOfficerProfile);
        if (found) setSelectedOfficerId(found._id);
        else setSelectedOfficerId(salesOfficers[0]._id);
      } else {
        setSelectedOfficerId(salesOfficers[0]._id);
      }
    }
  }, [salesOfficers, selectedOfficerId, isSalesOfficer, user]);

  // 4. Fetch Sales Officer Dealer Ledger Data
  const {
    data: officerLedgerData,
    isLoading: loadingOfficerLedger,
  } = useQuery({
    queryKey: ["sales-officer-ledger", selectedOfficerId, selectedSession, selectedYear],
    queryFn: async () => {
      if (!selectedOfficerId) return null;
      return (
        await api.get(`/accounts/sales-officer-ledger/${selectedOfficerId}`, {
          params: { session: selectedSession, sessionYear: selectedYear },
        })
      ).data.data;
    },
    enabled: !!selectedOfficerId && activeTab === "salesOfficer",
  });

  // 5. Add Manual Entry Mutation
  const addEntryMutation = useMutation({
    mutationFn: async (payload: any) => {
      return (await api.post("/accounts/dealer-ledger", payload)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dealer-ledger"] });
      queryClient.invalidateQueries({ queryKey: ["dealers-ledger-summary"] });
      queryClient.invalidateQueries({ queryKey: ["sales-officer-ledger"] });
      toast.success("Ledger entry added successfully!");
      setIsManualModalOpen(false);
      setFormData(initialForm);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to add ledger entry");
    },
  });

  // 6. Delete Entry Mutation
  const deleteEntryMutation = useMutation({
    mutationFn: async (id: string) => {
      return (await api.delete(`/accounts/dealer-ledger/${id}`)).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dealer-ledger"] });
      queryClient.invalidateQueries({ queryKey: ["dealers-ledger-summary"] });
      queryClient.invalidateQueries({ queryKey: ["sales-officer-ledger"] });
      toast.success("Ledger entry removed and balance updated");
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || "Failed to delete entry");
    },
  });

  // Filtered dealers for selector
  const filteredDealers = useMemo(() => {
    if (!dealers) return [];
    if (!dealerSearchTerm.trim()) return dealers;
    const term = dealerSearchTerm.toLowerCase();
    return dealers.filter(
      (d: any) =>
        d.businessName?.toLowerCase().includes(term) ||
        d.dealerCode?.toLowerCase().includes(term) ||
        d.phone?.includes(term)
    );
  }, [dealers, dealerSearchTerm]);

  const currentDealer = dealerLedgerData?.dealer || dealers?.find((d: any) => d._id === selectedDealerId);
  const ledgerEntries = dealerLedgerData?.entries || [];
  const ledgerSummary = dealerLedgerData?.summary || {};

  const handleOpenAddModal = (type: "INVOICE" | "PAYMENT" | "BONUS" | "RETURN") => {
    setEntryType(type);
    setEditingEntry(null);
    const count = ledgerEntries.length + 1;
    const now = new Date();
    const isCurrentSession =
      now.getFullYear() === selectedYear &&
      (selectedSession === "JAN_JUN" ? now.getMonth() <= 5 : now.getMonth() >= 6);
    const defaultDate = isCurrentSession
      ? now.toISOString().split("T")[0]
      : `${selectedYear}-${selectedSession === "JAN_JUN" ? "01-01" : "07-01"}`;

    setFormData({
      date: defaultDate,
      invoiceSlNo: String(count),
      amount: "",
      paymentDate: defaultDate,
      bonusDate: defaultDate,
      returnDate: defaultDate,
      moneyReceiptNumber: "",
      bankReceiptNumber: "",
      notes: "",
    });
    setIsManualModalOpen(true);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDealerId) {
      toast.error("Please select a dealer");
      return;
    }
    const numAmt = Number(formData.amount);
    if (!numAmt || numAmt <= 0) {
      toast.error("Please enter a valid amount greater than 0");
      return;
    }

    const payload: any = {
      dealerId: selectedDealerId,
      date: formData.date,
      session: selectedSession,
      sessionYear: selectedYear,
      notes: formData.notes,
    };

    if (entryType === "INVOICE") {
      payload.transactionType = "INVOICE";
      payload.invoiceNumber = formData.invoiceSlNo?.trim() || String(ledgerEntries.length + 1);
      payload.invoiceAmount = numAmt;
    } else if (entryType === "PAYMENT") {
      payload.transactionType = "COLLECTION";
      payload.paymentAmount = numAmt;
      payload.paymentDate = formData.paymentDate || formData.date;
      payload.moneyReceiptNumber = formData.moneyReceiptNumber?.trim();
      payload.bankReceiptNumber = formData.bankReceiptNumber?.trim();
    } else if (entryType === "BONUS") {
      payload.transactionType = "ADJUSTMENT";
      payload.bonusAmount = numAmt;
      payload.bonusDate = formData.bonusDate || formData.date;
    } else if (entryType === "RETURN") {
      payload.transactionType = "SALES_RETURN";
      payload.returnAmount = numAmt;
      payload.returnDate = formData.returnDate || formData.date;
    }

    addEntryMutation.mutate(payload);
  };

  const openLandscapePrint = () => {
    const styleId = "ledger-landscape-print-style";
    document.getElementById(styleId)?.remove();

    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      @page {
        size: A4 landscape;
        margin: 8mm;
      }
      @media print {
        [data-sonner-toaster] {
          display: none !important;
        }
        html, body {
          width: 297mm !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        main {
          width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: visible !important;
        }
        .printable-ledger-sheet {
          width: 100% !important;
          max-width: none !important;
          margin: 0 !important;
          padding: 0 !important;
          border: none !important;
        }
        .printable-ledger-sheet .overflow-x-auto {
          overflow: visible !important;
        }
        .printable-ledger-sheet table {
          min-width: 0 !important;
          width: 100% !important;
          font-size: 9px !important;
          page-break-inside: auto;
        }
        .printable-ledger-sheet th,
        .printable-ledger-sheet td {
          padding: 3px 4px !important;
          white-space: nowrap;
        }
        .printable-ledger-sheet thead {
          display: table-header-group;
        }
        .printable-ledger-sheet tfoot {
          display: table-footer-group;
        }
      }
    `;
    document.head.appendChild(style);

    const cleanup = () => {
      style.remove();
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    window.setTimeout(cleanup, 60000);
  };

  return (
    <AppShell>
      <div className="space-y-6 print:space-y-0 print:m-0 print:p-0">
        {/* ================= TOP HEADER & TABS ================= */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:hidden">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dealer Ledger</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Simple, authentic Customer Ledger and Sales Officer territory reports
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => {
                toast.info("Choose “Save as PDF” as the destination to download the ledger.");
                openLandscapePrint();
              }}
              className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg shadow-sm transition active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>Save / Download PDF</span>
            </button>
            <button
              onClick={openLandscapePrint}
              className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm transition active:scale-95"
            >
              <Printer className="w-4 h-4" />
              <span>Print Ledger (Landscape)</span>
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 border-b border-slate-200 print:hidden overflow-x-auto no-scrollbar flex-nowrap pb-1">
          <button
            onClick={() => setActiveTab("customer")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === "customer"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Customer Ledger (গ্রাহক খতিয়ান)</span>
          </button>
          <button
            onClick={() => setActiveTab("salesOfficer")}
            className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 shrink-0 whitespace-nowrap ${
              activeTab === "salesOfficer"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Sales Officer Dealer Ledger (এস ও খতিয়ান)</span>
          </button>
        </div>

        {/* =================================================================== */}
        {/* TAB 1: CUSTOMER LEDGER (EXACTLY MATCHING IMAGE 1)                   */}
        {/* =================================================================== */}
        {activeTab === "customer" && (
          <div className="space-y-4 print:space-y-0 print:m-0 print:p-0">
            {/* Customer Ledger Filter Bar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs print:hidden">
              <div className="flex flex-col xl:flex-row xl:items-end gap-4">
                <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <LedgerFilterField label="Dealer / Customer" className="lg:col-span-2">
                    <select
                      value={selectedDealerId}
                      onChange={(e) => setSelectedDealerId(e.target.value)}
                      className={filterControlClass}
                    >
                      {dealers?.map((d: any) => (
                        <option key={d._id} value={d._id}>
                          {d.dealerCode} - {d.businessName}
                        </option>
                      ))}
                    </select>
                  </LedgerFilterField>

                  <LedgerFilterField label="Territory" className="lg:col-span-2">
                    <select
                      value={territoryFilter}
                      onChange={(e) => setTerritoryFilter(e.target.value)}
                      className={filterControlClass}
                    >
                      <option value="">All Territories</option>
                      {territories?.map((territory: any) => (
                        <option key={territory._id} value={territory._id}>
                          {territory.name} ({territory.region})
                        </option>
                      ))}
                    </select>
                  </LedgerFilterField>

                  <LedgerFilterField label="Session / সেশন">
                    <select
                      value={selectedSession}
                      onChange={(e) => setSelectedSession(e.target.value as LedgerSession)}
                      className={filterControlClass}
                    >
                      <option value="JAN_JUN">January - June</option>
                      <option value="JUL_DEC">July - December</option>
                    </select>
                  </LedgerFilterField>

                  <LedgerFilterField label="Year">
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className={filterControlClass}
                    >
                      {LEDGER_YEARS.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </LedgerFilterField>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap gap-2 xl:border-l xl:border-slate-200 xl:pl-4">
                    <button
                      onClick={() => handleOpenAddModal("INVOICE")}
                      className="h-10 px-3 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      + Invoice
                    </button>
                    <button
                      onClick={() => handleOpenAddModal("PAYMENT")}
                      className="h-10 px-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      + Payment
                    </button>
                    <button
                      onClick={() => handleOpenAddModal("BONUS")}
                      className="h-10 px-3 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      + Bonus
                    </button>
                    <button
                      onClick={() => handleOpenAddModal("RETURN")}
                      className="h-10 px-3 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      + Return
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Authentic Customer Ledger Sheet (Matches Image 1) */}
            <div id="printable-customer-ledger" className="printable-ledger-sheet bg-white rounded-xl border border-slate-300 shadow-sm p-3.5 sm:p-8 print:p-0 print:m-0 print:border-none print:shadow-none text-slate-900 font-sans">
              {/* Top Handwritten Note Banner */}
              <div className="flex justify-center mb-2">
                <span className="bg-amber-100 text-amber-950 font-bold px-6 py-1 rounded text-sm sm:text-base border border-amber-300 shadow-2xs font-serif">
                  {periodLabel}
                </span>
              </div>

              {/* Title Header with Official Logo */}
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 shadow-2xs">
                    <img src="/logo.jpeg" alt="Success Agro Logo" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight leading-tight">SUCCESS AGRO LIMITED</h3>
                    <p className="text-[11px] text-slate-500">Bogura Industrial Plant & National Distribution</p>
                  </div>
                </div>
                <div className="text-right">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Customer Ledger
                  </h2>
                  <span className="text-[11px] text-slate-500 font-medium">গ্রাহক খতিয়ান হিসাব বিবরণী</span>
                </div>
              </div>

              {/* Customer Metadata Header Block (Matching Image 1) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200 text-xs sm:text-sm font-medium">
                <div className="space-y-1.5">
                  <div className="flex">
                    <span className="w-36 text-slate-600 font-semibold">Customer Name :</span>
                    <strong className="text-slate-900">{currentDealer?.businessName || "-"}</strong>
                  </div>
                  <div className="flex">
                    <span className="w-36 text-slate-600 font-semibold">Address :</span>
                    <span className="text-slate-800">{currentDealer?.address || "-"}</span>
                  </div>
                </div>

                <div className="space-y-1.5 sm:text-right">
                  <div className="flex sm:justify-end">
                    <span className="w-36 text-slate-600 font-semibold text-left sm:text-right sm:mr-2">Date :</span>
                    <strong className="text-slate-900">{formatDate(new Date())}</strong>
                  </div>
                  <div className="flex sm:justify-end">
                    <span className="w-36 text-slate-600 font-semibold text-left sm:text-right sm:mr-2">Mobile No :</span>
                    <span className="text-slate-800">{currentDealer?.phone || "-"}</span>
                  </div>
                  <div className="flex sm:justify-end">
                    <span className="w-36 text-slate-600 font-semibold text-left sm:text-right sm:mr-2">Customer Code :</span>
                    <strong className="text-slate-900">{currentDealer?.dealerCode || "-"}</strong>
                  </div>
                </div>
              </div>

              {/* The 3-Section Customer Ledger Table (Exact Match to Image 1) */}
              {loadingDealerLedger ? (
                <div className="flex justify-center py-12">
                  <LoadingSpinner size="lg" />
                </div>
              ) : (
                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-xs border-collapse border border-slate-700 min-w-[900px]">
                    {/* Top Multi-Header */}
                    <thead>
                      <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-700">
                        <th colSpan={3} className="py-2 px-3 text-center border-r border-slate-700 uppercase tracking-wider">
                          INVOICE
                        </th>
                        <th colSpan={4} className="py-2 px-3 text-center border-r border-slate-700 uppercase tracking-wider">
                          PAYMENT
                        </th>
                        <th colSpan={2} className="py-2 px-3 text-center border-r border-slate-400 uppercase tracking-wider">
                          Bonus
                        </th>
                        <th colSpan={2} className="py-2 px-3 text-center uppercase tracking-wider">
                          Return
                        </th>
                        {isAdmin && (
                          <th className="py-2 px-2 text-center w-12 border-l border-slate-700 print:hidden">
                            Action
                          </th>
                        )}
                      </tr>
                      <tr className="bg-slate-50 text-slate-800 font-semibold border-b border-slate-700 text-[11px]">
                        {/* Invoice Side */}
                        <th className="py-2 px-3 text-center border-r border-slate-400 w-24">Invoice SL NO</th>
                        <th className="py-2 px-3 text-center border-r border-slate-400 w-32">Invoice Date</th>
                        <th className="py-2 px-3 text-right border-r border-slate-700 w-32">Total Amount</th>

                        {/* Payment Side */}
                        <th className="py-2 px-3 text-center border-r border-slate-400 w-32">Payment Date</th>
                        <th className="py-2 px-3 text-center border-r border-slate-400 w-28">MR No.</th>
                        <th className="py-2 px-3 text-center border-r border-slate-400 w-32">Bank Receipt No.</th>
                        <th className="py-2 px-3 text-right border-r border-slate-700 w-32">Amount</th>

                        {/* Bonus Side */}
                        <th className="py-2 px-3 text-center border-r border-slate-400 w-28">Bonus Date</th>
                        <th className="py-2 px-3 text-right border-r border-slate-700 w-28">Amount</th>

                        {/* Return Side */}
                        <th className="py-2 px-3 text-center border-r border-slate-400 w-28">Return Date</th>
                        <th className="py-2 px-3 text-right w-28">Amount</th>

                        {isAdmin && <th className="py-2 px-2 border-l border-slate-700 print:hidden"></th>}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-300 font-mono">
                      {ledgerEntries.length === 0 ? (
                        <tr>
                          <td colSpan={isAdmin ? 12 : 11} className="py-8 text-center text-slate-400 font-sans">
                            No ledger transactions recorded yet. Add an invoice, payment, bonus, or return above.
                          </td>
                        </tr>
                      ) : (
                        ledgerEntries.map((row: any, idx: number) => {
                          const isInvoice = (row.debit || 0) > 0;
                          const isPayment = (row.credit || 0) > 0;
                          const isBonus = (row.bonusAmount || 0) > 0;
                          const isReturn = (row.returnAmount || 0) > 0;

                          return (
                            <tr key={row._id} className="hover:bg-slate-50/70">
                              {/* Invoice Side */}
                              <td className="py-1.5 px-3 text-center border-r border-slate-400 font-semibold">
                                {isInvoice ? row.invoiceNumber || row.slNo || idx + 1 : ""}
                              </td>
                              <td className="py-1.5 px-3 text-center border-r border-slate-400">
                                {isInvoice && row.date ? formatDate(row.date) : ""}
                              </td>
                              <td className="py-1.5 px-3 text-right font-bold border-r border-slate-700">
                                {isInvoice ? (row.debit).toLocaleString() : ""}
                              </td>

                              {/* Payment Side */}
                              <td className="py-1.5 px-3 text-center border-r border-slate-400">
                                {isPayment && row.paymentDate ? formatDate(row.paymentDate) : ""}
                              </td>
                              <td className="py-1.5 px-3 text-center border-r border-slate-400 font-semibold">
                                {isPayment ? row.moneyReceiptNumber || "" : ""}
                              </td>
                              <td className="py-1.5 px-3 text-center border-r border-slate-400 font-semibold">
                                {isPayment ? row.bankReceiptNumber || "" : ""}
                              </td>
                              <td className="py-1.5 px-3 text-right font-bold border-r border-slate-700 text-emerald-800">
                                {isPayment ? (row.credit).toLocaleString() : ""}
                              </td>

                              {/* Bonus Side */}
                              <td className="py-1.5 px-3 text-center border-r border-slate-400">
                                {isBonus && row.bonusDate ? formatDate(row.bonusDate) : ""}
                              </td>
                              <td className="py-1.5 px-3 text-right font-bold text-amber-800 border-r border-slate-700">
                                {isBonus ? (row.bonusAmount).toLocaleString() : ""}
                              </td>

                              {/* Return Side */}
                              <td className="py-1.5 px-3 text-center border-r border-slate-400">
                                {isReturn && row.returnDate ? formatDate(row.returnDate) : ""}
                              </td>
                              <td className="py-1.5 px-3 text-right font-bold text-rose-800">
                                {isReturn ? (row.returnAmount).toLocaleString() : ""}
                              </td>

                              {isAdmin && (
                                <td className="py-1 px-2 text-center border-l border-slate-700 print:hidden">
                                  <button
                                    onClick={() => {
                                      if (confirm("Delete this ledger entry and reverse balance?")) {
                                        deleteEntryMutation.mutate(row._id);
                                      }
                                    }}
                                    className="text-slate-400 hover:text-rose-600 p-1"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>

                    {/* Footer Summary Rows (Matches Image 1) */}
                    <tfoot>
                      {/* Balance Row */}
                      <tr className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-700">
                        <td colSpan={2} className="py-2 px-3 text-right border-r border-slate-400 font-sans uppercase">
                          Balance :
                        </td>
                        <td className="py-2 px-3 text-right border-r border-slate-700 font-mono text-sm">
                          {(ledgerSummary.totalInvoiced || 0).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-center border-r border-slate-400 font-mono"></td>
                        <td className="py-2 px-3 text-center border-r border-slate-400 font-mono"></td>
                        <td className="py-2 px-3 text-center border-r border-slate-400 font-mono"></td>
                        <td className="py-2 px-3 text-right border-r border-slate-700 font-mono text-emerald-800 text-sm">
                          {(ledgerSummary.totalPaid || 0).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-center border-r border-slate-400 font-mono text-amber-900 text-sm"></td>
                        <td className="py-2 px-3 text-right border-r border-slate-700 font-mono text-amber-900 text-sm">
                          {(ledgerSummary.totalBonus || 0).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-center border-r border-slate-400 font-mono text-rose-900 text-sm"></td>
                        <td className="py-2 px-3 text-right font-mono text-rose-900 text-sm">
                          {(ledgerSummary.totalReturn || 0).toLocaleString()}
                        </td>
                        {isAdmin && <td className="border-l border-slate-700 print:hidden"></td>}
                      </tr>

                      {/* Closing Balance Row */}
                      <tr className="bg-slate-200/90 font-black text-slate-900 border-t border-slate-400">
                        <td colSpan={2} className="py-2.5 px-3 text-right border-r border-slate-400 font-sans uppercase text-sm">
                          Closing Balance :
                        </td>
                        <td className="py-2.5 px-3 text-right border-r border-slate-700 font-mono text-sm">
                          {/* Left blank / total */}
                        </td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-400 font-mono">
                          {(ledgerSummary.closingBalance || 0).toLocaleString()} ৳
                        </td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-700 font-mono">
                          0
                        </td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-400 font-mono"></td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-400 font-mono"></td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-700 font-mono">
                          0
                        </td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-400 font-mono">
                          0
                        </td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-700 font-mono">
                          0
                        </td>
                        <td className="py-2.5 px-3 text-center border-r border-slate-400 font-mono">
                          0
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-rose-900">
                          0
                        </td>
                        {isAdmin && <td className="border-l border-slate-700 print:hidden"></td>}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {/* Signatures Footer for Print */}
              <div className="mt-16 pt-8 grid grid-cols-3 gap-8 text-center text-xs font-bold text-slate-700 hidden print:grid">
                <div>
                  <div className="border-t border-slate-400 pt-1">Prepared By</div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-1">Sales Officer Signature</div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-1">Authorized Management</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: SALES OFFICER DEALER LEDGER (EXACTLY MATCHING IMAGE 2)        */}
        {/* =================================================================== */}
        {activeTab === "salesOfficer" && (
          <div className="space-y-4 print:space-y-0 print:m-0 print:p-0">
            {/* Sales Officer Ledger Filter Bar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs print:hidden">
              <div className="flex flex-col lg:flex-row lg:items-end gap-4">
                <div className="grid flex-1 grid-cols-1 sm:grid-cols-3 gap-3">
                  <LedgerFilterField label="Sales Officer" className="sm:col-span-1">
                    <select
                      value={selectedOfficerId}
                      onChange={(e) => setSelectedOfficerId(e.target.value)}
                      className={filterControlClass}
                    >
                      {salesOfficers?.map((so: any) => (
                        <option key={so._id} value={so._id}>
                          {so.officerCode} - {so.name} ({so.territory?.name || "N/A"})
                        </option>
                      ))}
                    </select>
                  </LedgerFilterField>

                  <LedgerFilterField label="Session">
                    <select
                      value={selectedSession}
                      onChange={(e) => setSelectedSession(e.target.value as LedgerSession)}
                      className={filterControlClass}
                    >
                      <option value="JAN_JUN">January - June</option>
                      <option value="JUL_DEC">July - December</option>
                    </select>
                  </LedgerFilterField>

                  <LedgerFilterField label="Year">
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className={filterControlClass}
                    >
                      {LEDGER_YEARS.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </LedgerFilterField>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:border-l lg:border-slate-200 lg:pl-4 text-xs text-slate-500">
                  <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                    {periodLabel}
                  </span>
                  <span>
                    Dealers: <strong className="text-slate-900">{officerLedgerData?.rows?.length || 0}</strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Authentic Sales Officer Customer Ledger Sheet (Matches Image 2) */}
            <div id="printable-officer-ledger" className="printable-ledger-sheet bg-white rounded-xl border border-slate-300 shadow-sm p-3.5 sm:p-8 print:p-0 print:m-0 print:border-none print:shadow-none text-slate-900 font-sans">
              {/* Title Header with Official Logo */}
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 shadow-2xs">
                    <img src="/logo.jpeg" alt="Success Agro Logo" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight leading-tight">SUCCESS AGRO LIMITED</h3>
                    <p className="text-[11px] text-slate-500">Bogura Industrial Plant & National Distribution</p>
                  </div>
                </div>
                <div className="text-right">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Customer Ledger
                  </h2>
                  <span className="text-[11px] text-slate-500 font-medium">এস ও গ্রাহক খতিয়ান হিসাব</span>
                </div>
              </div>

              {/* Officer Metadata Header (Matches Image 2) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-slate-300 text-xs sm:text-sm font-medium">
                <div className="space-y-1">
                  <div className="flex">
                    <span className="w-28 text-slate-600 font-bold">Officer Name:</span>
                    <strong className="text-slate-900">{officerLedgerData?.officer?.name || "N/A"}</strong>
                  </div>
                  <div className="flex">
                    <span className="w-28 text-slate-600 font-bold">Name / Area:</span>
                    <span className="text-slate-800 font-semibold">{officerLedgerData?.officer?.territory || "N/A"}</span>
                  </div>
                </div>

                <div className="space-y-1 sm:text-right">
                  <div className="flex sm:justify-end">
                    <span className="w-28 text-slate-600 font-bold text-left sm:text-right sm:mr-2">Date:</span>
                    <strong className="text-slate-900">{formatDate(new Date())}</strong>
                  </div>
                  <div className="flex sm:justify-end">
                    <span className="w-28 text-slate-600 font-bold text-left sm:text-right sm:mr-2">Mobile No:</span>
                    <span className="text-slate-800">{officerLedgerData?.officer?.phone || "N/A"}</span>
                  </div>
                </div>

                <div className="space-y-1 sm:text-right">
                  <div className="flex sm:justify-end">
                    <span className="w-32 text-slate-600 font-bold text-left sm:text-right sm:mr-2">Customer Code:</span>
                    <strong className="text-slate-900">{officerLedgerData?.officer?.officerCode || "N/A"}</strong>
                  </div>
                </div>
              </div>

              {/* 11-Column Table (Exact Columns of Image 2) */}
              {loadingOfficerLedger ? (
                <div className="flex justify-center py-12">
                  <LoadingSpinner size="lg" />
                </div>
              ) : (
                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-[11px] border-collapse border border-slate-700 min-w-[850px]">
                    <thead className="bg-slate-100 text-slate-900 font-bold border-b-2 border-slate-700">
                      <tr className="divide-x divide-slate-400">
                        <th className="py-2 px-2 text-center w-12">Code</th>
                        <th className="py-2 px-3 text-left">Customer Name</th>
                        <th className="py-2 px-3 text-left">Address</th>
                        <th className="py-2 px-2 text-right">Total Inv. Amo. Tk</th>
                        <th className="py-2 px-2 text-right">Return</th>
                        <th className="py-2 px-2 text-right bg-slate-50">Net Sales</th>
                        <th className="py-2 px-2 text-right">Payment</th>
                        <th className="py-2 px-2 text-right">Bonus</th>
                        <th className="py-2 px-2 text-right bg-slate-50">Balance</th>
                        <th className="py-2 px-2 text-right">Over Dues</th>
                        <th className="py-2 px-2 text-right bg-slate-200/90 font-black">Grand Total</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-300 font-mono">
                      {!officerLedgerData?.rows || officerLedgerData.rows.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="py-8 text-center text-slate-400 font-sans">
                            No dealers assigned to this sales officer yet.
                          </td>
                        </tr>
                      ) : (
                        officerLedgerData.rows.map((row: any) => (
                          <tr key={row._id} className="hover:bg-slate-50/70 divide-x divide-slate-300">
                            <td className="py-1 px-2 text-center font-bold text-slate-900 font-sans">
                              {row.code}
                            </td>
                            <td className="py-1 px-3 font-semibold text-slate-900 font-sans truncate max-w-xs">
                              {row.customerName}
                            </td>
                            <td className="py-1 px-3 text-slate-600 font-sans truncate max-w-xs">
                              {row.address}
                            </td>
                            <td className="py-1 px-2 text-right font-bold">
                              {row.totalInvAmoTk ? row.totalInvAmoTk.toLocaleString() : "0"}
                            </td>
                            <td className="py-1 px-2 text-right text-rose-700">
                              {row.returnAmount ? row.returnAmount.toLocaleString() : "0"}
                            </td>
                            <td className="py-1 px-2 text-right font-bold bg-slate-50/50">
                              {row.netSales ? row.netSales.toLocaleString() : "0"}
                            </td>
                            <td className="py-1 px-2 text-right text-emerald-800 font-bold">
                              {row.payment ? row.payment.toLocaleString() : "0"}
                            </td>
                            <td className="py-1 px-2 text-right text-amber-800">
                              {row.bonus ? row.bonus.toLocaleString() : "0"}
                            </td>
                            <td className="py-1 px-2 text-right font-bold bg-slate-50/50">
                              {row.balance ? row.balance.toLocaleString() : "0"}
                            </td>
                            <td className="py-1 px-2 text-right text-slate-600">
                              {row.overDues ? row.overDues.toLocaleString() : "0"}
                            </td>
                            <td className="py-1 px-2 text-right font-black text-slate-900 bg-slate-100">
                              {row.grandTotal ? row.grandTotal.toLocaleString() : "0"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>

                    {/* Bottom Summary Totals Row (Matches Image 2) */}
                    <tfoot>
                      <tr className="bg-slate-200/95 font-black text-slate-900 border-t-2 border-slate-700 divide-x divide-slate-400">
                        <td colSpan={3} className="py-2.5 px-3 text-right font-sans uppercase text-xs">
                          Total:
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {(officerLedgerData?.totals?.totalInvAmoTk || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right text-rose-800">
                          {(officerLedgerData?.totals?.returnAmount || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold">
                          {(officerLedgerData?.totals?.netSales || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right text-emerald-800">
                          {(officerLedgerData?.totals?.payment || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right text-amber-800">
                          {(officerLedgerData?.totals?.bonus || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold">
                          {(officerLedgerData?.totals?.balance || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          {(officerLedgerData?.totals?.overDues || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2 text-right font-black text-sm bg-slate-300/80">
                          {(officerLedgerData?.totals?.grandTotal || 0).toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {/* Signatures Footer for Print */}
              <div className="mt-16 pt-8 grid grid-cols-3 gap-8 text-center text-xs font-bold text-slate-700 hidden print:grid">
                <div>
                  <div className="border-t border-slate-400 pt-1">Sales Officer Signature</div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-1">Accounts Verification</div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-1">Managing Director / Admin</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Add Manual Customer Ledger Entry (Invoice, Payment, Bonus, Return) */}
        <Modal
          isOpen={isManualModalOpen}
          onClose={() => setIsManualModalOpen(false)}
          title={`Add ${
            entryType === "INVOICE"
              ? "Invoice Entry"
              : entryType === "PAYMENT"
              ? "Payment Entry"
              : entryType === "BONUS"
              ? "Bonus Entry"
              : "Product Return Entry"
          } to Ledger`}
          maxWidth="md"
        >
          <form onSubmit={handleManualSubmit} className="space-y-4 text-xs">
            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Customer</span>
              <strong className="text-slate-900 text-sm">{currentDealer?.businessName}</strong>
              <span className="text-slate-500 text-xs block">Code: {currentDealer?.dealerCode}</span>
              <span className="text-emerald-700 text-xs font-bold block">
                Session: {sessionLabel(selectedSession)} - {selectedYear}
              </span>
            </div>

            {/* Entry Type Selector */}
            <div className="flex gap-2">
              {(["INVOICE", "PAYMENT", "BONUS", "RETURN"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setEntryType(t)}
                  className={`flex-1 py-1.5 rounded-lg font-bold text-xs border transition ${
                    entryType === t
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Date Input */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">
                  {entryType === "PAYMENT"
                    ? "Payment Date *"
                    : entryType === "BONUS"
                      ? "Bonus Date *"
                      : entryType === "RETURN"
                        ? "Return Date *"
                        : "Entry Date *"}
                </label>
                <input
                  type="date"
                  required
                  value={
                    entryType === "PAYMENT"
                      ? formData.paymentDate
                      : entryType === "BONUS"
                        ? formData.bonusDate
                        : entryType === "RETURN"
                          ? formData.returnDate
                          : formData.date
                  }
                  onChange={(e) => {
                    if (entryType === "PAYMENT") {
                      setFormData({ ...formData, paymentDate: e.target.value });
                    } else if (entryType === "BONUS") {
                      setFormData({ ...formData, bonusDate: e.target.value, date: e.target.value });
                    } else if (entryType === "RETURN") {
                      setFormData({ ...formData, returnDate: e.target.value, date: e.target.value });
                    } else {
                      setFormData({ ...formData, date: e.target.value });
                    }
                  }}
                  className="w-full py-2 px-3 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              {entryType === "INVOICE" && (
                <div>
                  <label className="block font-semibold text-slate-700 uppercase mb-1">
                    Invoice SL NO *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1, 2, 3..."
                    value={formData.invoiceSlNo}
                    onChange={(e) => setFormData({ ...formData, invoiceSlNo: e.target.value })}
                    className="w-full py-2 px-3 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              )}

              {entryType === "PAYMENT" && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 uppercase mb-1">
                      M.R. No. (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. MR-1045"
                      value={formData.moneyReceiptNumber}
                      onChange={(e) => setFormData({ ...formData, moneyReceiptNumber: e.target.value })}
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 uppercase mb-1">
                      Bank Receipt No. (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. BR-2045"
                      value={formData.bankReceiptNumber}
                      onChange={(e) => setFormData({ ...formData, bankReceiptNumber: e.target.value })}
                      className="w-full py-2 px-3 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Amount Input */}
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                {entryType === "INVOICE"
                  ? "Total Invoice Amount (BDT ৳) *"
                  : entryType === "PAYMENT"
                  ? "Payment Amount (BDT ৳) *"
                  : entryType === "BONUS"
                  ? "Bonus Amount (BDT ৳) *"
                  : "Return Amount (BDT ৳) *"}
              </label>
              <input
                type="number"
                required
                min="1"
                placeholder="e.g. 50000"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                className="w-full py-2 px-3 border border-slate-300 rounded-lg text-base font-bold text-slate-900"
              />
            </div>

            {/* Notes */}
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Description / Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Cheque / Cash / Rebate / Adjustment notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full py-2 px-3 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addEntryMutation.isPending}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-sm disabled:opacity-50"
              >
                {addEntryMutation.isPending ? "Adding..." : "Add to Customer Ledger"}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
