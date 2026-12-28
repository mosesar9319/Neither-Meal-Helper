export type Lang = 'he' | 'en';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';
export const ALL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner'];

export type KashrutLevel = 'none' | 'kosher' | 'mehadrin';
export type MealType = 'any' | 'meat' | 'dairy' | 'parve';

export const KASHRUT_EXTRAS = ['glatt', 'chalav_yisrael', 'pas_yisrael', 'bishul_yisrael', 'no_kitniyot'] as const;
export type KashrutExtra = (typeof KASHRUT_EXTRAS)[number];

export const DIETARY_TAGS = [
  'vegetarian',
  'vegan',
  'gluten_free',
  'dairy_free',
  'nut_free',
  'egg_free',
  'low_salt',
  'not_spicy',
  'kid_friendly',
] as const;
export type DietaryTag = (typeof DIETARY_TAGS)[number];

/** Everything about a board that neighbors are allowed to see. */
export interface BoardDetails {
  organizerName: string;
  adults: number;
  children: number;
  childrenAges: string;
  kashrut: KashrutLevel;
  kashrutExtras: KashrutExtra[];
  mealType: MealType;
  dietary: DietaryTag[];
  allergies: string;
  foodNotes: string;
  deliveryFrom: string; // HH:MM
  deliveryTo: string;
  earlyFrom: string; // Fridays and holiday eves
  earlyTo: string;
  skipShabbat: boolean;
  skipHolidays: boolean;
  inIsrael: boolean;
  /** Days the organizer closed by hand. */
  manualBlocked: string[];
  /** Shabbat / holiday days the organizer re-opened by hand. */
  manualOpen: string[];
}

/** Shown only to a neighbor who signed up, and to organizers. */
export interface PrivateDetails {
  address: string;
  instructions: string;
  phone: string;
}

export interface OrganizerPrivate extends PrivateDetails {
  organizerEmail: string;
}

export type BoardStatus = 'pending' | 'approved' | 'declined' | 'offline';

export interface Board {
  slug: string;
  /** New requests wait for an admin; only approved boards are public. */
  status: BoardStatus;
  /** An admin's note to the organizer, e.g. why a request was declined. */
  reviewNote: string;
  familyName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  slots: MealSlot[];
  perSlot: number;
  /** Effective closed days (auto + manual), computed when saved. */
  blockedDates: string[];
  details: BoardDetails;
}

export interface BoardInput {
  familyName: string;
  startDate: string;
  endDate: string;
  slots: MealSlot[];
  perSlot: number;
  details: BoardDetails;
  private: OrganizerPrivate;
}

/** What everyone sees about a sign-up. */
export interface PublicSignup {
  id: string;
  date: string;
  slot: MealSlot;
  name: string;
  dish: string;
}

export interface Signup extends PublicSignup {
  phone: string;
  email: string;
  note: string;
  createdAt: string;
  /** Admins only: when an admin ticked "Reminded", and which admin. */
  remindedAt?: string | null;
  remindedBy?: string;
}

export interface SignupInput {
  date: string;
  slot: MealSlot;
  name: string;
  phone: string;
  email: string;
  dish: string;
  note: string;
}

export interface Manager {
  id: string;
  name: string;
  role: 'owner' | 'co';
  createdAt: string;
}

/** A request as an admin sees it. */
export interface AdminRequest extends Board {
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string;
  private: OrganizerPrivate;
  manageToken: string;
  signupCount: number;
}

/** One meal someone signed up to cook, with its board, for the admins' "all meals" list. */
export interface AdminMeal extends Signup {
  board: Omit<Board, 'status' | 'reviewNote'>;
}

/** The signed-in person (Continue with Google). */
export interface AccountUser {
  email: string;
  name: string;
  avatarUrl: string;
}

/** What a signed-in person sent and signed up for, across devices. */
export interface MyActivity {
  boards: { slug: string; familyName: string; status: BoardStatus; startDate: string; endDate: string; createdAt: string; manageToken: string }[];
  signups: { date: string; slot: MealSlot; dish: string; editToken: string; familyName: string; slug: string }[];
}

export interface AdminEntry {
  email: string;
  addedBy: string;
  createdAt: string;
  /** The one admin who approves and declines meal requests. */
  isMain?: boolean;
}

export interface ManageData {
  board: Board;
  private: OrganizerPrivate;
  signups: Signup[];
  managers: Manager[];
  me: Manager & { seenAt: string };
}

export interface PublicBoardData {
  board: Board;
  /** The family's delivery address, shown at the top of the board (the phone and instructions stay private). */
  address?: string;
  signups: PublicSignup[];
}

export interface MySignupData {
  board: Board;
  private: PrivateDetails;
  signup: Signup;
}

export interface SignUpResult {
  editToken: string;
  signupId: string;
  private: PrivateDetails;
}

export const LIMITS = {
  familyName: 120,
  name: 80,
  phone: 30,
  email: 200,
  dish: 200,
  note: 500,
  shortText: 200,
  longText: 1000,
  maxDays: 120,
  maxPerSlot: 5,
} as const;

export function defaultDetails(): BoardDetails {
  return {
    organizerName: '',
    adults: 2,
    children: 0,
    childrenAges: '',
    kashrut: 'kosher',
    kashrutExtras: [],
    mealType: 'any',
    dietary: [],
    allergies: '',
    foodNotes: '',
    deliveryFrom: '17:00',
    deliveryTo: '19:00',
    earlyFrom: '11:00',
    earlyTo: '13:00',
    skipShabbat: true,
    skipHolidays: true,
    inIsrael: true,
    manualBlocked: [],
    manualOpen: [],
  };
}

/** Kinds of "more help" an admin can write for a family (owner's list, 2026-12-28). */
export const HELP_KINDS = ['babysitting', 'cleaning', 'rides', 'shopping', 'school', 'other'] as const;
export type HelpKind = (typeof HELP_KINDS)[number];

/** One "more help" entry: who helps a family, which day and what hours. Admins only. */
export interface HelpEntry {
  id: string;
  slug: string;
  familyName: string;
  startDate: string;
  endDate: string;
  kind: HelpKind;
  /** The kind's name when kind is "other". */
  label: string;
  helperName: string;
  helperPhone: string;
  date: string;
  start: string;
  end: string;
  note: string;
}

export type HelpInput = Pick<HelpEntry, 'slug' | 'kind' | 'label' | 'helperName' | 'helperPhone' | 'date' | 'start' | 'end' | 'note'> & { id?: string };
