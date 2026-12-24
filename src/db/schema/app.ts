/**
 * Application (tenant) tables.
 *
 * Every tenant-owned row carries `gym_id`. All reads and writes go through
 * `requireGym()` (src/lib/context.ts) which supplies the gym id from the
 * authenticated session — never from user input.
 *
 * Money is stored as integer centimes (1 DH = 100).
 */
import { sql } from "drizzle-orm";
import { GYM_THEME_IDS } from "../../lib/themes";
import { PHOTO_ZONES } from "../../lib/gym-photos";
import { ACTIVITY_IDS } from "../../lib/activities";
import type { Brand } from "../../lib/gym-colors";
import type { SiteDesign } from "../../lib/site-design";
import type { SiteFacts } from "../../lib/site-facts";
import type { SiteTranslations } from "../../lib/site-i18n";
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
  check,
  customType,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp({ withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();

export const STAFF_ROLES = ["owner", "manager", "receptionist", "coach"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const BILLING_STATUSES = ["trialing", "active", "past_due", "canceled", "suspended"] as const;
export type BillingStatus = (typeof BILLING_STATUSES)[number];

export const PAYMENT_METHODS = ["cash", "card", "transfer", "cheque", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ENTRY_METHODS = ["qr", "manual", "face", "fingerprint", "device"] as const;
export type EntryMethod = (typeof ENTRY_METHODS)[number];

export const DEVICE_KINDS = ["kiosk", "zkteco", "hikvision", "dahua", "anviz", "akuvox", "other"] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];

/** How a ZKTeco terminal talks: attendance push, or access-control push (dates packed in seconds, or as YYYYMMDD). */
export const ZK_PROTOCOLS = ["att", "acc", "acc_dates"] as const;
export type ZkProtocol = (typeof ZK_PROTOCOLS)[number];

export const ZK_DATE_FORMATS = ["datetime", "seconds", "yyyymmdd"] as const;
export type ZkDateFormat = (typeof ZK_DATE_FORMATS)[number];

export const DURATION_UNITS = ["day", "week", "month", "year"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

/* ------------------------------------------------------------------ */
/* Gym (tenant)                                                        */
/* ------------------------------------------------------------------ */

export const gym = pgTable("gym", {
  id: id(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  phone: text(),
  email: text(),
  city: text(),
  address: text(),
  timezone: text().notNull().default("Africa/Casablanca"),
  locale: text().notNull().default("fr"),
  currency: text().notNull().default("MAD"),
  /** Colour theme chosen by the owner (allow-list in src/lib/themes.ts). */
  theme: text({ enum: GYM_THEME_IDS }).notNull().default("crimson"),
  /** Custom colours (1 to 3, src/lib/gym-colors.ts). When set, they replace `theme`. */
  brand: jsonb().$type<Brand>(),
  /** Activities this gym offers (allow-list in src/lib/activities.ts). */
  activities: text({ enum: ACTIVITY_IDS }).array().notNull().default(sql`'{}'::text[]`),
  /** Print the check-in QR code on member cards (off for gyms without a scanner/gate). */
  cardQr: boolean().notNull().default(true),
  /** Premium features (src/lib/premium.ts). Granted by the platform, never by the gym itself. */
  premium: boolean().notNull().default(false),
  /** Members may book classes and ask to renew from their own page (/c/<token>). */
  memberBooking: boolean().notNull().default(true),
  /** Email members around the end of their subscription (daily cron). */
  autoReminders: boolean().notNull().default(false),
  /** Legal details printed on invoices. */
  legalName: text(),
  ice: text(),
  taxId: text(),
  tradeRegister: text(),
  /** VAT percentage included in the prices. null = no VAT line on invoices. */
  vatRate: integer(),
  /** Platform subscription state, kept in sync with PayPal (src/lib/billing.ts). */
  billingStatus: text({ enum: BILLING_STATUSES }).notNull().default("trialing"),
  trialEndsAt: timestamp({ withTimezone: true }).notNull(),
  currentPeriodEnd: timestamp({ withTimezone: true }),
  paypalSubscriptionId: text(),
  suspendedReason: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  // One PayPal subscription can never be linked to two gyms.
  uniqueIndex("gym_paypal_subscription_uidx").on(t.paypalSubscriptionId).where(sql`${t.paypalSubscriptionId} is not null`),
]);

export const staffMember = pgTable(
  "staff_member",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text({ enum: STAFF_ROLES }).notNull(),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("staff_member_gym_user_uidx").on(t.gymId, t.userId),
    index("staff_member_user_idx").on(t.userId),
  ],
);

export const staffInvitation = pgTable(
  "staff_invitation",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    email: text().notNull(),
    role: text({ enum: STAFF_ROLES }).notNull(),
    /** SHA-256 of the invitation token. The raw token is only ever shown once. */
    tokenHash: text().notNull().unique(),
    status: text({ enum: ["pending", "accepted", "revoked"] })
      .notNull()
      .default("pending"),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    invitedBy: text()
      .notNull()
      .references(() => user.id),
    acceptedBy: text().references(() => user.id),
    acceptedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("staff_invitation_gym_idx").on(t.gymId)],
);

/** Per-gym sequential counters (member numbers, receipt numbers). */
export const gymCounter = pgTable(
  "gym_counter",
  {
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    key: text().notNull(),
    value: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.gymId, t.key] })],
);

/* ------------------------------------------------------------------ */
/* Plans & members                                                     */
/* ------------------------------------------------------------------ */

export const plan = pgTable(
  "plan",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    durationValue: integer().notNull(),
    durationUnit: text({ enum: DURATION_UNITS }).notNull(),
    price: integer().notNull(),
    /** Activity this plan belongs to (one of the gym's activities). null = general access. */
    activity: text({ enum: ACTIVITY_IDS }),
    /** Max visits during the subscription. null = unlimited. */
    sessionsLimit: integer(),
    /** Optional daily access window, "HH:MM" local gym time. */
    accessFrom: text(),
    accessTo: text(),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("plan_gym_idx").on(t.gymId),
    index("plan_gym_activity_idx").on(t.gymId, t.activity),
    check("plan_price_nonneg", sql`${t.price} >= 0`),
    check("plan_duration_pos", sql`${t.durationValue} > 0`),
    check("plan_sessions_pos", sql`${t.sessionsLimit} IS NULL OR ${t.sessionsLimit} > 0`),
  ],
);

export const client = pgTable(
  "client",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    memberNumber: integer().notNull(),
    firstName: text().notNull(),
    lastName: text().notNull(),
    gender: text({ enum: ["male", "female"] }),
    phone: text(),
    email: text(),
    birthDate: date(),
    nationalId: text(),
    address: text(),
    emergencyName: text(),
    emergencyPhone: text(),
    medicalNotes: text(),
    notes: text(),
    /** The member asked not to receive automatic emails. */
    emailOptOut: boolean().notNull().default(false),
    photo: bytea(),
    photoMime: text(),
    photoUpdatedAt: timestamp({ withTimezone: true }),
    /** Opaque random token encoded in the member QR code. */
    qrToken: text().notNull().unique(),
    archivedAt: timestamp({ withTimezone: true }),
    createdBy: text().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("client_gym_number_uidx").on(t.gymId, t.memberNumber),
    index("client_gym_name_idx").on(t.gymId, t.lastName, t.firstName),
    index("client_gym_phone_idx").on(t.gymId, t.phone),
  ],
);

export const subscription = pgTable(
  "subscription",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    clientId: text()
      .notNull()
      .references(() => client.id, { onDelete: "cascade" }),
    planId: text().references(() => plan.id, { onDelete: "set null" }),
    /** Snapshot of the plan at sale time — later plan edits never change history. */
    planName: text().notNull(),
    startDate: date().notNull(),
    endDate: date().notNull(),
    /** Final price after discount, centimes. */
    price: integer().notNull(),
    discount: integer().notNull().default(0),
    sessionsLimit: integer(),
    sessionsUsed: integer().notNull().default(0),
    accessFrom: text(),
    accessTo: text(),
    status: text({ enum: ["active", "frozen", "canceled"] })
      .notNull()
      .default("active"),
    frozenAt: date(),
    totalFrozenDays: integer().notNull().default(0),
    canceledAt: timestamp({ withTimezone: true }),
    cancelReason: text(),
    notes: text(),
    createdBy: text().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("subscription_gym_client_idx").on(t.gymId, t.clientId),
    index("subscription_gym_end_idx").on(t.gymId, t.endDate),
    index("subscription_plan_idx").on(t.planId),
    check("subscription_price_nonneg", sql`${t.price} >= 0`),
    check("subscription_discount_nonneg", sql`${t.discount} >= 0`),
    check("subscription_dates", sql`${t.endDate} >= ${t.startDate}`),
  ],
);

/* ------------------------------------------------------------------ */
/* Money                                                               */
/* ------------------------------------------------------------------ */

export const cashSession = pgTable(
  "cash_session",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    openedBy: text()
      .notNull()
      .references(() => user.id),
    openedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    openingFloat: integer().notNull().default(0),
    closedAt: timestamp({ withTimezone: true }),
    closedBy: text().references(() => user.id),
    expectedCash: integer(),
    countedCash: integer(),
    difference: integer(),
    closingNote: text(),
  },
  (t) => [
    index("cash_session_gym_idx").on(t.gymId, t.openedAt),
    // One open register per staff member per gym.
    uniqueIndex("cash_session_one_open_uidx")
      .on(t.gymId, t.openedBy)
      .where(sql`${t.closedAt} IS NULL`),
    check("cash_session_float_nonneg", sql`${t.openingFloat} >= 0`),
  ],
);

export const payment = pgTable(
  "payment",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    clientId: text()
      .notNull()
      .references(() => client.id),
    subscriptionId: text().references(() => subscription.id),
    receiptNumber: integer().notNull(),
    amount: integer().notNull(),
    method: text({ enum: PAYMENT_METHODS }).notNull(),
    cashSessionId: text().references(() => cashSession.id),
    receivedBy: text()
      .notNull()
      .references(() => user.id),
    note: text(),
    createdAt: createdAt(),
    voidedAt: timestamp({ withTimezone: true }),
    voidedBy: text().references(() => user.id),
    voidReason: text(),
  },
  (t) => [
    uniqueIndex("payment_gym_receipt_uidx").on(t.gymId, t.receiptNumber),
    index("payment_gym_created_idx").on(t.gymId, t.createdAt),
    index("payment_subscription_idx").on(t.subscriptionId),
    index("payment_client_idx").on(t.clientId, t.createdAt),
    index("payment_cash_session_idx").on(t.cashSessionId),
    check("payment_amount_pos", sql`${t.amount} > 0`),
    check("payment_cash_needs_session", sql`${t.method} <> 'cash' OR ${t.cashSessionId} IS NOT NULL`),
  ],
);

export const expense = pgTable(
  "expense",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    category: text().notNull(),
    amount: integer().notNull(),
    spentOn: date().notNull(),
    note: text(),
    createdBy: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    voidedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("expense_gym_date_idx").on(t.gymId, t.spentOn), check("expense_amount_pos", sql`${t.amount} > 0`)],
);

/* ------------------------------------------------------------------ */
/* Access devices (face / fingerprint terminals)                       */
/* ------------------------------------------------------------------ */

/** A terminal that reports entries. Biometric templates stay in the device: none are ever stored here. */
export const accessDevice = pgTable(
  "access_device",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    name: text().notNull(),
    kind: text({ enum: DEVICE_KINDS }).notNull(),
    /** ZKTeco terminals identify themselves by serial number. */
    serial: text().unique(),
    /** SHA-256 of the secret in the connection address (shown once). Unused by ZKTeco. */
    tokenHash: text().unique(),
    lastSeenAt: timestamp({ withTimezone: true }),
    /** ZKTeco: send each member's membership dates, so that the terminal itself refuses expired members. */
    accessSync: boolean().notNull().default(false),
    /** Date format sent to the terminal. Null = the usual one for its protocol. */
    dateFormat: text({ enum: ZK_DATE_FORMATS }),
    /** Learnt from the terminal when it starts. Null = it has not said yet. */
    protocol: text({ enum: ZK_PROTOCOLS }),
    /** Last command number given to the terminal. */
    commandSeq: integer().notNull().default(0),
    createdBy: text().references(() => user.id),
    createdAt: createdAt(),
  },
  (t) => [index("access_device_gym_idx").on(t.gymId)],
);

/**
 * What a terminal was told about a member. `sent` and `applied` hold "from:to" dates, "closed" or "open"
 * (no limit: the terminal decides alone, as before the option was turned on).
 */
export const deviceAccess = pgTable(
  "device_access",
  {
    deviceId: text()
      .notNull()
      .references(() => accessDevice.id, { onDelete: "cascade" }),
    clientId: text()
      .notNull()
      .references(() => client.id, { onDelete: "cascade" }),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    sent: text().notNull(),
    /** Confirmed by the terminal. */
    applied: text(),
    commandId: integer().notNull(),
    /** Bits of the commands still to be confirmed. */
    pending: integer().notNull(),
    attempts: integer().notNull().default(0),
    /** Last refusal by the terminal. */
    returnCode: integer(),
    sentAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.deviceId, t.clientId] }),
    uniqueIndex("device_access_command_uidx").on(t.deviceId, t.commandId),
    index("device_access_client_idx").on(t.clientId),
    index("device_access_gym_idx").on(t.gymId),
  ],
);

/* ------------------------------------------------------------------ */
/* Attendance & audit                                                  */
/* ------------------------------------------------------------------ */

export const attendance = pgTable(
  "attendance",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    clientId: text()
      .notNull()
      .references(() => client.id, { onDelete: "cascade" }),
    subscriptionId: text().references(() => subscription.id, { onDelete: "set null" }),
    checkedInAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    method: text({ enum: ENTRY_METHODS }).notNull(),
    /** Set when the entry came from a face/fingerprint device. */
    deviceId: text().references(() => accessDevice.id, { onDelete: "set null" }),
    granted: boolean().notNull(),
    denyReason: text(),
    recordedBy: text().references(() => user.id),
  },
  (t) => [
    index("attendance_gym_time_idx").on(t.gymId, t.checkedInAt),
    index("attendance_client_idx").on(t.clientId, t.checkedInAt),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    gymId: text().references(() => gym.id),
    actorId: text().references(() => user.id),
    action: text().notNull(),
    entityType: text(),
    entityId: text(),
    severity: text({ enum: ["info", "warning", "critical"] })
      .notNull()
      .default("info"),
    metadata: jsonb().$type<Record<string, unknown>>(),
    ip: text(),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_gym_time_idx").on(t.gymId, t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Group classes                                                       */
/* ------------------------------------------------------------------ */

/** A weekly slot of the timetable (e.g. Zumba, Tuesday 18:30). */
export const gymClass = pgTable(
  "gym_class",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    name: text().notNull(),
    activity: text({ enum: ACTIVITY_IDS }),
    coachId: text().references(() => user.id, { onDelete: "set null" }),
    /** ISO weekday: 1 = Monday … 7 = Sunday. */
    weekday: integer().notNull(),
    /** "HH:MM" in the gym's timezone. */
    startTime: text().notNull(),
    durationMin: integer().notNull(),
    /** null = unlimited. */
    capacity: integer(),
    /** Removed from the timetable; past attendance is kept. */
    archivedAt: timestamp({ withTimezone: true }),
    createdBy: text().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("gym_class_gym_idx").on(t.gymId, t.weekday, t.startTime),
    check("gym_class_weekday", sql`${t.weekday} BETWEEN 1 AND 7`),
    check("gym_class_duration_pos", sql`${t.durationMin} > 0`),
    check("gym_class_capacity_pos", sql`${t.capacity} IS NULL OR ${t.capacity} > 0`),
  ],
);

/** A member registered for one occurrence of a class, and whether they came. */
export const classBooking = pgTable(
  "class_booking",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    classId: text()
      .notNull()
      .references(() => gymClass.id, { onDelete: "cascade" }),
    clientId: text()
      .notNull()
      .references(() => client.id, { onDelete: "cascade" }),
    heldOn: date().notNull(),
    status: text({ enum: ["booked", "present", "absent", "waiting"] })
      .notNull()
      .default("booked"),
    recordedBy: text().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("class_booking_uidx").on(t.classId, t.heldOn, t.clientId),
    index("class_booking_gym_day_idx").on(t.gymId, t.heldOn),
    index("class_booking_client_idx").on(t.clientId, t.heldOn),
  ],
);

/* ------------------------------------------------------------------ */
/* Prospects, reminders, invoices                                      */
/* ------------------------------------------------------------------ */

export const LEAD_STATUSES = ["new", "contacted", "trial", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Someone who may join, or a member who asked to renew from their page. */
export const lead = pgTable(
  "lead",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    /** Set for renewal requests, and once a prospect has joined. */
    clientId: text().references(() => client.id, { onDelete: "cascade" }),
    planId: text().references(() => plan.id, { onDelete: "set null" }),
    source: text({ enum: ["staff", "renewal", "site"] }).notNull().default("staff"),
    name: text().notNull(),
    phone: text(),
    status: text({ enum: LEAD_STATUSES }).notNull().default("new"),
    followUpOn: date(),
    notes: text(),
    createdBy: text().references(() => user.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("lead_gym_idx").on(t.gymId, t.status, t.createdAt),
    index("lead_client_idx").on(t.clientId),
    // Tapping "renew" twice never makes two requests.
    uniqueIndex("lead_open_renewal_uidx")
      .on(t.clientId)
      .where(sql`${t.source} = 'renewal' AND ${t.status} IN ('new', 'contacted', 'trial')`),
  ],
);

/** Automatic emails already sent: at most one of each kind per subscription. */
export const memberReminder = pgTable(
  "member_reminder",
  {
    subscriptionId: text()
      .notNull()
      .references(() => subscription.id, { onDelete: "cascade" }),
    kind: text({ enum: ["soon", "expired"] }).notNull(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.subscriptionId, t.kind] }), index("member_reminder_gym_idx").on(t.gymId, t.createdAt)],
);

export type InvoiceParty = { name: string; address?: string | null; ice?: string | null; taxId?: string | null; tradeRegister?: string | null; phone?: string | null };

/** Invoice of one payment. Everything is copied at issue time; never edited or deleted. */
export const invoice = pgTable(
  "invoice",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    paymentId: text()
      .notNull()
      .unique()
      .references(() => payment.id),
    year: integer().notNull(),
    number: integer().notNull(),
    issuedOn: date().notNull(),
    seller: jsonb().$type<InvoiceParty>().notNull(),
    buyer: jsonb().$type<InvoiceParty>().notNull(),
    label: text().notNull(),
    periodStart: date(),
    periodEnd: date(),
    /** Amount paid, VAT included, centimes. */
    amount: integer().notNull(),
    vatRate: integer(),
    createdBy: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("invoice_gym_number_uidx").on(t.gymId, t.year, t.number), check("invoice_amount_pos", sql`${t.amount} > 0`)],
);

/* ------------------------------------------------------------------ */
/* Shop                                                                */
/* ------------------------------------------------------------------ */

export const product = pgTable(
  "product",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    name: text().notNull(),
    price: integer().notNull(),
    /** null = stock not tracked. */
    stock: integer(),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("product_gym_idx").on(t.gymId, t.name),
    check("product_price_pos", sql`${t.price} > 0`),
    check("product_stock_nonneg", sql`${t.stock} IS NULL OR ${t.stock} >= 0`),
  ],
);

/** Name and price are copied at sale time: later product edits never change history. */
export type SaleItem = { productId: string; name: string; price: number; qty: number };

/** Over-the-counter sale. Same rules as payments: numbered, immutable, voided but never deleted. */
export const productSale = pgTable(
  "product_sale",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    receiptNumber: integer().notNull(),
    items: jsonb().$type<SaleItem[]>().notNull(),
    amount: integer().notNull(),
    method: text({ enum: PAYMENT_METHODS }).notNull(),
    cashSessionId: text().references(() => cashSession.id),
    receivedBy: text()
      .notNull()
      .references(() => user.id),
    createdAt: createdAt(),
    voidedAt: timestamp({ withTimezone: true }),
    voidedBy: text().references(() => user.id),
    voidReason: text(),
  },
  (t) => [
    uniqueIndex("product_sale_gym_receipt_uidx").on(t.gymId, t.receiptNumber),
    index("product_sale_gym_created_idx").on(t.gymId, t.createdAt),
    index("product_sale_cash_session_idx").on(t.cashSessionId),
    check("product_sale_amount_pos", sql`${t.amount} > 0`),
    check("product_sale_cash_needs_session", sql`${t.method} <> 'cash' OR ${t.cashSessionId} IS NOT NULL`),
  ],
);

/* ------------------------------------------------------------------ */
/* Gym landing page & branding                                         */
/* ------------------------------------------------------------------ */

/** Photos of the gym and its machines, shown on the landing page (premium gyms). */
export const gymPhoto = pgTable(
  "gym_photo",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id, { onDelete: "cascade" }),
    zone: text({ enum: PHOTO_ZONES }).notNull(),
    /** Machine id (MACHINES); null when the zone says enough. */
    label: text(),
    /** Brand and model, written as on the machine. */
    model: text(),
    /** Hard to find in other gyms: shown first, with a badge. */
    rare: boolean().notNull().default(false),
    /** Path under /public when the file ships with the app; `data` is then empty. */
    src: text(),
    data: bytea().notNull(),
    mime: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("gym_photo_gym_idx").on(t.gymId, t.createdAt)],
);

/**
 * Landing page and branding of a gym (page served at /g/<gym.slug>). Kept out of
 * `gym` so the logo bytes are never loaded with the tenant row on every request.
 * Nothing here is private: the page content is shown to anonymous visitors once
 * published, and the logo is printed on member cards.
 */
export const gymSite = pgTable("gym_site", {
  gymId: text()
    .primaryKey()
    .references(() => gym.id, { onDelete: "cascade" }),
  /** Off until the owner publishes it. */
  enabled: boolean().notNull().default(false),
  tagline: text(),
  about: text(),
  /** Free-form opening hours, one line per row ("Lun–Ven : 6h – 23h"). */
  hours: text(),
  /** WhatsApp number for the contact button (falls back to gym.phone). */
  whatsapp: text(),
  /** Instagram handle without "@". */
  instagram: text(),
  /** Path after facebook.com/ and TikTok handle without "@" (premium gyms). */
  facebook: text(),
  tiktok: text(),
  showPrices: boolean().notNull().default(true),
  /** One hall for men and one for women, stated on the page (premium gyms). */
  separateHalls: boolean().notNull().default(false),
  /** Layout, typography and sections of the landing page (src/lib/site-design.ts). */
  design: jsonb().$type<SiteDesign>(),
  /** Figures of the gym (premium gyms, src/lib/site-facts.ts). */
  facts: jsonb().$type<SiteFacts>(),
  /** The texts above in the other languages (premium gyms, src/lib/site-i18n.ts). */
  translations: jsonb().$type<SiteTranslations>(),
  /** Gym logo (PNG/WebP/JPEG, max ~300 KB), shown on the landing page and member cards. */
  logo: bytea(),
  logoMime: text(),
  logoUpdatedAt: timestamp({ withTimezone: true }),
  updatedAt: updatedAt(),
});
