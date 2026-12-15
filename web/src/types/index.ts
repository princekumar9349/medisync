export type UserRole = 'patient' | 'doctor' | 'caretaker';

export interface CallingPreferences {
  enable_auto_calling?: boolean;
  language?: 'en' | 'hi';
  voice_type?: 'female' | 'male';
  critical_only?: boolean;
  caregiver_escalation?: boolean;
}

export interface UserProfile {
  user_id: string;
  patient_id?: string | null;
  name: string;
  email: string;
  role: UserRole;
  age?: number | null;
  gender?: string | null;
  weight?: number | null;
  blood_group?: string | null;
  phone?: string | null;
  phone_verified?: boolean;
  caregiver_name?: string | null;
  caregiver_phone?: string | null;
  caregiver_relation?: string | null;
  calling_preferences?: CallingPreferences;
  created_at?: string | null;
  has_caretaker_pin?: boolean;
  caretaker_access_enabled?: boolean;
  caretaker_access_name?: string | null;
  caretaker_relationship?: string | null;
  caretaker_last_login?: string | null;
  caretaker_session_count?: number;
  // Caretaker context extras
  linked_patient_id?: string;
  patient_name?: string;
  caretaker_name?: string | null;
  relationship?: string | null;
  // Doctor profile extras
  specialization?: string | null;
  clinic_name?: string | null;
  clinic_address?: string | null;
  availability_status?: 'available' | 'busy' | 'emergency_only' | 'offline';
  emergency_available?: boolean;
  consultation_timings?: string | null;
  verification_pending?: boolean;
  self_assign_enabled?: boolean;
}

export interface CaretakerContext {
  linked_patient_id: string;
  patient_name: string;
  caretaker_name?: string | null;
  relationship?: string | null;
  expires_in: number;
  logged_at: number;
  session_number?: number;
}

export interface CaretakerStatus {
  has_caretaker_pin: boolean;
  access_enabled: boolean;
  patient_id?: string;
  caretaker_name?: string | null;
  relationship?: string | null;
  session_count?: number;
  last_login?: string | null;
  pin_version?: number;
}

export type DoseState =
  | 'upcoming'
  | 'active'
  | 'late'
  | 'missed'
  | 'skipped'
  | 'taken'
  | 'pending';

export interface PillboxEntry {
  med_id: string;
  name: string;
  dosage: string;
  timing: 'morning' | 'afternoon' | 'night';
  status: DoseState;
  rx_id: string;
  is_critical: boolean;
  window_open_ist: string;
  window_close_ist: string;
  late_window_ist: string;
  can_take: boolean;
  can_skip: boolean;
}

export interface PillboxResponse {
  slots: {
    morning: PillboxEntry[];
    afternoon: PillboxEntry[];
    night: PillboxEntry[];
  };
  alert_message: string | null;
  summary: {
    total: number;
    taken: number;
    missed: number;
    late: number;
    upcoming: number;
    active: number;
    skipped: number;
  };
  last_updated_ist: string;
}

export interface PrescriptionMedicine {
  name: string;
  dosage?: string;
  timing?: string;
  morning?: boolean;
  afternoon?: boolean;
  night?: boolean;
  duration?: string;
  instructions?: string;
  is_critical?: boolean;
  rx_id?: string;
  rx_index?: number;
}

export interface UserPrescription {
  id: string;
  medicines: PrescriptionMedicine[];
  possible_condition?: string;
  doctor_advice?: string[];
  precautions?: string[];
  created_at?: string;
  source?: string;
  image_ids?: string[];
  verified_by_patient?: boolean;
  verified_at?: string;
}

/** A scanned prescription: the saved medicines and the original photos. */
export interface ScannedRx {
  id: string;
  created_at?: string;
  condition?: string;
  image_ids: string[];
  verified_by_patient?: boolean;
  medicines: Array<{ name: string; dosage?: string; schedule?: string[]; duration?: string }>;
}

export interface InsightsResponse {
  adherence_rate: number;
  adherence_pct?: number;
  risk_level: 'low' | 'medium' | 'high';
  total_doses_taken: number;
  total_doses_missed: number;
  total_doses_expected: number;
  current_streak: number;
  longest_streak?: number;
  recommendations: string[];
}

export interface WeeklyAdherenceResponse {
  labels: string[];
  taken: number[];
  missed: number[];
  percentages: number[];
}

export interface MedicineExtraction {
  id?: string;
  name: string;
  name_confidence: number;
  shorthand: string;
  shorthand_confidence: number;
  duration: string;
  duration_confidence: number;
  instructions: string;
  meal_instruction: string;
  inferred_timing: string[];
  dosage?: string;
  needs_review?: boolean;
}

export interface DeepScanResult {
  medicines: Array<{
    name: string;
    dosage?: string;
    frequency?: string;
    duration?: string;
    timing?: string;
    instructions?: string;
    confidence?: number;
    morning?: boolean;
    afternoon?: boolean;
    night?: boolean;
  }>;
  patient_summary?: {
    probable_conditions?: string[];
    symptoms?: string[];
    medical_advice?: string[];
    risk_flags?: string[];
  };
  tests_recommended?: string[];
  doctor_notes?: string[];
  confidence_score?: number;
  possible_condition?: string;
  diagnosis?: string;
  safety_flags?: string[];
  doctor_advice?: string[];
  image_ids?: string[];
}

export interface AnalyticsSummary {
  adherence: {
    score_7d: number;
    score_30d: number;
    consistency_score: number;
    confidence: string;
    streak_current: number;
    streak_longest: number;
    taken_7d: number;
  };
  risk: {
    level: string;
    factors: string[];
  };
  notification?: Record<string, unknown>;
  caregiver?: Record<string, unknown>;
  updated_at?: string | null;
}

export interface AnalyticsTrendPoint {
  date: string;
  score_pct: number;
  status: 'excellent' | 'good' | 'fair' | 'poor' | 'no_data';
}

export interface AnalyticsTimelineEvent {
  event_type: string;
  timestamp: string;
  medicine_name?: string;
  slot?: string;
  detail?: string;
}

export interface ChatMessage {
  id?: string;
  sender: 'user' | 'doctor' | 'system';
  message: string;
  timestamp: string;
  read?: boolean;
  type?: string;
  prescription_id?: string;
}

export interface DoctorInboxThread {
  patient_id: string;
  patient_name: string;
  latest_message: string;
  timestamp: string;
  unread_count: number;
}

export interface DoctorPatientItem {
  id: string;
  name: string;
  age: number;
  condition: string;
  avatar?: string;
  status: 'critical' | 'active' | 'stable';
}

export interface DoctorPatientDetail {
  patient_id: string;
  name: string;
  age: number;
  condition: string;
  medicines: PrescriptionMedicine[];
  adherence_stats: {
    today_taken: number;
    today_missed: number;
    weekly_percentage: number;
    missed_medicines_today: string[];
  };
  symptoms: string[];
  risk_level: string;
  graph_data: {
    daily_adherence: Array<{ day: string; percentage: number }>;
    missed_vs_taken: { taken: number; missed: number };
    time_slot_adherence: { morning: number; afternoon: number; night: number };
  };
  recommendations: string[];
  scans?: ScannedRx[];
}

export interface LinkedDoctor {
  id: string;
  doctor_code: string;
  name: string;
  specialization: string;
  clinic_name: string;
  clinic_address: string;
  consultation_timings: string;
  availability_status: string;
  verified: boolean;
}

export interface EmergencyRecord {
  id: string;
  emergency_id?: string;
  user_id: string;
  patient_name: string;
  status: 'pending' | 'accepted' | 'resolved' | 'cancelled';
  note?: string | null;
  location?: string | null;
  responder_id?: string | null;
  responder_name?: string | null;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
  retry_count: number;
}

export interface AppNotification {
  id: string;
  type: 'doctor_message' | 'medicine' | 'ai_warning' | 'emergency' | 'caretaker' | 'system';
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  body: string;
  read: boolean;
  created_at: string;
  action_route?: string | null;
  metadata?: Record<string, unknown>;
}

export interface NotificationPreferences {
  medicine_reminders: boolean;
  doctor_messages: boolean;
  caretaker_alerts: boolean;
  ai_warnings: boolean;
  daily_summary: boolean;
  emergency_alerts: boolean;
  vibration: boolean;
  critical_only_mode: boolean;
  silent_hours_start: string;
  silent_hours_end: string;
  reminder_frequency_minutes?: number;
  patient_summary_time?: string;
  doctor_summary_time?: string;
  caretaker_summary_time?: string;
}

export interface RxTemplate {
  clinic_name: string;
  clinic_address: string;
  clinic_phone: string;
  qualification: string;
  registration_number: string;
  header_note: string;
  footer_note: string;
  accent_color: string;
  paper_size: 'A4' | 'A5';
  show_vitals: boolean;
}

export interface RxMedicineInput {
  name: string;
  dosage: string;
  morning: boolean;
  afternoon: boolean;
  night: boolean;
  sos: boolean;
  duration_days: number;
  instructions: string;
  stopped_on?: string | null;
  stop_reason?: string | null;
}

export interface DigitalRx {
  id: string;
  rx_number: string;
  status: 'active' | 'cancelled';
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  issued_on: string;
  diagnosis: string;
  complaints?: string;
  allergies?: string;
  vitals?: {
    blood_pressure?: string;
    pulse?: string;
    temperature?: string;
    weight?: string;
    spo2?: string;
  };
  medicines: RxMedicineInput[];
  tests?: string;
  advice?: string;
  follow_up_date?: string | null;
  doctor: {
    name: string;
    specialization?: string;
  };
  template?: Partial<RxTemplate>;
  signed?: boolean;
  patient: {
    id?: string;
    name: string;
    age?: number | null;
    gender?: string | null;
    patient_id?: string | null;
  };
}

export interface DoctorDashboardData {
  total_patients: number;
  critical_patients: number;
  high_risk_patients: number;
  unread_messages: number;
  missed_doses_today: number;
  weekly_adherence: number;
  recent_alerts: Array<{
    patient_id: string;
    patient_name: string;
    symptom: string;
    severity: number;
    timestamp: string;
  }>;
  activity_feed: Array<{
    patient_id: string;
    patient_name: string;
    type: string;
    content: string;
    timestamp: string;
  }>;
}
