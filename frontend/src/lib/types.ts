// Shapes returned by the API. Money arrives as strings (exact decimals).
export type Money = string;

export interface Category {
  key: string;
  label: string;
  emoji: string;
}

export interface HabitPreset {
  name: string;
  kind: "bool" | "number";
  target: number;
  unit: string;
  icon: string;
}

export interface Meta {
  categories: Category[];
  habit_presets: HabitPreset[];
}

export interface Profile {
  refunds_reduce_spending: boolean;
  display_name: string;
  monthly_salary: Money;
  salary_day: number;
  rent: Money;
  mess_cost: Money;
  other_fixed: Money;
  savings_target: Money;
  timezone: string;
  day_end_hour: number;
  onboarded: boolean;
}

export interface Me {
  id: number;
  email: string;
  email_updates: boolean;
  show_email_invite: boolean;
  profile: Profile;
}

export interface Expense {
  id: number;
  amount: Money;
  category: string;
  note: string;
  spent_on: string;
  source: string;
}

export interface ExpenseList {
  refunds_applied: Money;
  items: Expense[];
  total: Money;
  by_category: Record<string, Money>;
}

export type BudgetState = "ok" | "tight" | "over" | "no_room";

export interface Budget {
  month_start: string;
  month_end: string;
  days_total: number;
  days_left: number;
  day_of_month: number;
  salary: Money;
  credits: Money;
  gross_spent: Money;
  refunds_applied: Money;
  opening_mode: "spent" | "balance" | null;
  opening_adjustment: Money;
  fixed: Money;
  rent: Money;
  mess_cost: Money;
  other_fixed: Money;
  savings_target: Money;
  savings_reserved: Money;
  spendable: Money;
  spent: Money;
  spent_today: Money;
  money_left: Money;
  over_by: Money;
  daily_allowance: Money;
  /** The share the month allows without a daily limit. */
  auto_allowance: Money;
  /** "0.00" when the user has no daily limit. */
  daily_limit: Money;
  /** Left at month end if every remaining day uses the full daily limit. */
  buffer: Money;
  left_today: Money;
  pockets: PocketToday[];
  /** Unspent pocket money still earmarked for today. */
  pocket_held: Money;
  free_left_today: Money;
  state: BudgetState;
}

export interface PocketToday {
  category: string;
  daily_amount: Money;
  spent_today: Money;
  /** Negative when today's spending went past the pocket. */
  left: Money;
}

export interface DailyPlan {
  daily_limit: Money;
  pockets: { category: string; daily_amount: Money }[];
}

export interface LimitRow {
  category: string;
  limit: Money;
  spent: Money;
  pct: number;
}

export interface HabitDay {
  date: string;
  value: number | null;
  done: boolean;
  active: boolean;
}

export interface Habit {
  id: number;
  name: string;
  kind: "bool" | "number";
  target: number;
  unit: string;
  icon: string;
  today_value: number | null;
  done_today: boolean;
  current_streak: number;
  longest_streak: number;
  last7: HabitDay[];
}

export interface HabitSummary {
  today: string;
  habits: Habit[];
  weekly_score: number | null;
  previous_score: number | null;
  score_change: number | null;
  done_today: number;
  total_today: number;
  soft_cap?: number;
}

export interface Goal {
  id: number;
  name: string;
  emoji: string;
  target_amount: Money;
  saved: Money;
  remaining: Money;
  pct: number;
  due_date: string | null;
  projected_date: string | null;
  on_track: boolean | null;
  completed: boolean;
  completed_on: string | null;
  contributions: { id: number; amount: Money; date: string }[];
  just_completed?: boolean;
}

export interface Dashboard {
  greeting: string;
  name: string;
  today: string;
  budget: Budget;
  limits: LimitRow[];
  alerts: { id: number; category: string; label: string; threshold: number }[];
  categories: { key: string; label: string; amount: Money }[];
  daily: { date: string; amount: Money; future: boolean }[];
  habits: HabitSummary;
  goals: Goal[];
  recent: Expense[];
  last_category: string | null;
  first_run: { expense: boolean; habit: boolean; goal: boolean };
  wrapped_ready: string | null;
}

export interface WrapCategory {
  key: string;
  label: string;
  amount: Money;
  share: number;
  count: number;
}

export interface Personality {
  key: string;
  emoji: string;
  title: string;
  line: string;
}

export interface HabitPeriod {
  habits: { name: string; icon: string; done_days: number; days: number; rate: number }[];
  checkins_done: number;
  completion: number | null;
  best_habit: { name: string; icon: string; done_days: number; days: number; rate: number } | null;
  best_streak: number;
  best_streak_habit: string | null;
}

interface WrapBase {
  refunds_applied: Money;
  label: string;
  start: string;
  end: string;
  complete: boolean;
  spendable: Money;
  under_by: Money;
  spent: Money;
  expense_count: number;
  days: number;
  avg_per_day: Money;
  no_spend_days: number;
  categories: WrapCategory[];
  biggest_expense: { amount: Money; category: string; note: string; date: string } | null;
  top_weekday: string | null;
  weekend_share: number;
  busiest_day: { date: string; amount: Money } | null;
  food_delivery: { count: number; amount: Money };
  sent_home: Money;
  habits: HabitPeriod;
  goals: { saved_to_goals: Money; goals_completed: { name: string; emoji: string }[] };
  personality: Personality;
  name: string;
}

export interface MonthWrap extends WrapBase {
  kind: "month";
  days_elapsed: number;
  days_total: number;
  salary: Money;
  fixed: Money;
  savings_target: Money;
  within_plan: boolean;
  used_pct: number;
  previous: { label: string; spent: Money; change_pct: number | null } | null;
}

export interface YearMonth {
  label: string;
  start: string;
  spent: Money;
  spendable: Money;
  under_by: Money;
  within_plan: boolean;
  complete: boolean;
}

export interface YearWrap extends WrapBase {
  kind: "year";
  year: number;
  months: YearMonth[];
  months_tracked: number;
  months_within_plan: number;
  biggest_month: YearMonth | null;
  best_month: YearMonth | null;
}

export type Wrap = MonthWrap | YearWrap;

export interface WrapIndex {
  months: { start: string; end: string; label: string; complete: boolean }[];
  years: number[];
  latest_complete: string | null;
}
