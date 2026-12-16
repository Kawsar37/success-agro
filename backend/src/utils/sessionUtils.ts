export const LEDGER_SESSIONS = ["JAN_JUN", "JUL_DEC"] as const;

export type LedgerSession = (typeof LEDGER_SESSIONS)[number];

export interface LedgerSessionRange {
  start: Date;
  end: Date;
}

export const isLedgerSession = (value: any): value is LedgerSession =>
  value === "JAN_JUN" || value === "JUL_DEC";

const getBangladeshDateParts = (value: Date): { year: number; month: number } => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "numeric",
  });

  const parts = formatter.formatToParts(value);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);

  return { year, month };
};

export const getSessionFromDate = (value: Date | string | number): LedgerSession => {
  const date = new Date(value);
  const { month } = Number.isNaN(date.getTime())
    ? getBangladeshDateParts(new Date())
    : getBangladeshDateParts(date);

  return month <= 6 ? "JAN_JUN" : "JUL_DEC";
};

export const getYearFromDate = (value: Date | string | number): number => {
  const date = new Date(value);
  const { year } = Number.isNaN(date.getTime())
    ? getBangladeshDateParts(new Date())
    : getBangladeshDateParts(date);

  return year;
};

export const getSessionRange = (
  session: LedgerSession,
  year: number
): LedgerSessionRange => {
  const startMonth = session === "JAN_JUN" ? 0 : 6;
  const endMonth = session === "JAN_JUN" ? 5 : 11;

  return {
    start: new Date(year, startMonth, 1, 0, 0, 0, 0),
    end: new Date(year, endMonth + 1, 0, 23, 59, 59, 999),
  };
};

export const resolveLedgerSession = (
  date: Date | string | number,
  explicitSession?: any,
  explicitYear?: any
): { session: LedgerSession; year: number } => ({
  session: isLedgerSession(explicitSession) ? explicitSession : getSessionFromDate(date),
  year: explicitYear !== undefined && explicitYear !== null && explicitYear !== ""
    ? Number(explicitYear)
    : getYearFromDate(date),
});

/**
 * Matches both new session-tagged entries and legacy entries that only have a date.
 * Legacy records are assigned to a session by their calendar date.
 */
export const buildSessionEntryFilter = (
  session: LedgerSession,
  year: number,
  dateField: string = "date"
): Record<string, any> => {
  const { start, end } = getSessionRange(session, year);

  return {
    $or: [
      { session, sessionYear: year },
      {
        $and: [
          { $or: [{ session: { $exists: false } }, { session: null }, { session: "" }] },
          { $or: [{ sessionYear: { $exists: false } }, { sessionYear: null }] },
          { [dateField]: { $gte: start, $lte: end } },
        ],
      },
    ],
  };
};

export const resolveRequestedSession = (
  query: Record<string, any> | undefined
): { session?: LedgerSession; year?: number } => {
  const rawSession = query?.session ?? query?.period;
  const rawYear = query?.sessionYear ?? query?.year;

  return {
    session: isLedgerSession(rawSession) ? rawSession : undefined,
    year:
      rawYear !== undefined && rawYear !== null && rawYear !== ""
        ? Number(rawYear)
        : undefined,
  };
};

export const getSessionKey = (session: LedgerSession, year: number): string =>
  `${year}-${session}`;

export const withSessionMetadata = <T extends Record<string, any>>(
  payload: T,
  date: Date | string | number,
  explicitSession?: any,
  explicitYear?: any
): T & { session: LedgerSession; sessionYear: number } => {
  const { session, year } = resolveLedgerSession(date, explicitSession, explicitYear);
  return { ...payload, session, sessionYear: year };
};

export const getDealerSessionBalance = (
  dealer: any,
  session: LedgerSession,
  year: number
): any | undefined => {
  const balances: any[] = Array.isArray(dealer?.sessionBalances) ? dealer.sessionBalances : [];
  return balances.find(
    (balance) => balance?.session === session && Number(balance?.year) === Number(year)
  );
};

/**
 * Lazily creates an independent balance record for a dealer/session/year.
 * January-June inherits the dealer's legacy opening balance; July-December starts at zero.
 */
export const ensureDealerSessionBalance = (
  dealer: any,
  session: LedgerSession,
  year: number
): any => {
  if (!Array.isArray(dealer.sessionBalances)) {
    dealer.sessionBalances = [];
  }

  let balance = getDealerSessionBalance(dealer, session, year);
  if (!balance) {
    const openingBalance =
      session === "JAN_JUN" ? Math.max(0, Number(dealer.openingBalance) || 0) : 0;

    balance = {
      year: Number(year),
      session,
      openingBalance,
      currentBalance: openingBalance,
    };
    dealer.sessionBalances.push(balance);
    dealer.markModified?.("sessionBalances");
  }

  return balance;
};

export const getDealerSessionOpeningBalance = (
  dealer: any,
  session: LedgerSession,
  year: number
): number => {
  const balance = getDealerSessionBalance(dealer, session, year);
  if (balance) return Number(balance.openingBalance) || 0;
  return session === "JAN_JUN" ? Math.max(0, Number(dealer?.openingBalance) || 0) : 0;
};

/**
 * Applies a balance change only to the selected session and keeps the legacy
 * currentBalance field in sync for backward compatibility.
 */
export const applyDealerSessionDelta = (
  dealer: any,
  session: LedgerSession,
  year: number,
  delta: number
): number => {
  const balance = ensureDealerSessionBalance(dealer, session, year);
  balance.currentBalance = (Number(balance.currentBalance) || 0) + delta;
  dealer.markModified?.("sessionBalances");

  // Legacy field: keeps existing modules that read dealer.currentBalance working.
  dealer.currentBalance = Number(balance.currentBalance) || 0;
  return dealer.currentBalance;
};

export const getDealerSessionCurrentBalance = (
  dealer: any,
  session: LedgerSession,
  year: number
): number => {
  const balance = getDealerSessionBalance(dealer, session, year);
  if (balance) return Number(balance.currentBalance) || 0;
  return getDealerSessionOpeningBalance(dealer, session, year);
};
