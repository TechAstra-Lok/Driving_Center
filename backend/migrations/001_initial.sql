PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at_utc TEXT NOT NULL
);

-- Identity & RBAC
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  label_en TEXT NOT NULL,
  label_ne TEXT NOT NULL,
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS permissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INTEGER NOT NULL,
  permission_id INTEGER NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role_id INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at_utc TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL,
  last_login_utc TEXT,
  FOREIGN KEY (role_id) REFERENCES roles(id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  expires_at_utc TEXT NOT NULL,
  created_at_utc TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at_utc);

-- Centralized Business Settings (single authoritative record)
CREATE TABLE IF NOT EXISTS business_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  business_name_en TEXT NOT NULL,
  business_name_ne TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  address_en TEXT NOT NULL,
  address_ne TEXT NOT NULL,
  trial_ground_en TEXT NOT NULL,
  trial_ground_ne TEXT NOT NULL,
  phone_primary TEXT NOT NULL,
  phone_secondary TEXT NOT NULL,
  email TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Nepal',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kathmandu',
  default_language TEXT NOT NULL DEFAULT 'en',
  hero_headline_en TEXT NOT NULL,
  hero_headline_ne TEXT NOT NULL,
  hero_subtitle_en TEXT NOT NULL,
  hero_subtitle_ne TEXT NOT NULL,
  about_intro_en TEXT NOT NULL,
  about_intro_ne TEXT NOT NULL,
  mission_en TEXT NOT NULL,
  mission_ne TEXT NOT NULL,
  vision_en TEXT NOT NULL,
  vision_ne TEXT NOT NULL,
  philosophy_en TEXT NOT NULL,
  philosophy_ne TEXT NOT NULL,
  office_hours_en TEXT NOT NULL DEFAULT '',
  office_hours_ne TEXT NOT NULL DEFAULT '',
  office_notice_en TEXT NOT NULL DEFAULT '',
  office_notice_ne TEXT NOT NULL DEFAULT '',
  featured_posts_limit INTEGER NOT NULL DEFAULT 4,
  updated_at_utc TEXT NOT NULL
);

-- Editable UI translation overrides
CREATE TABLE IF NOT EXISTS translations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  namespace TEXT NOT NULL DEFAULT 'common',
  value_en TEXT NOT NULL,
  value_ne TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);

-- Posts & Categories
CREATE TABLE IF NOT EXISTS post_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ne TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  category_id INTEGER NOT NULL,
  author_id INTEGER,
  title_en TEXT NOT NULL,
  title_ne TEXT NOT NULL DEFAULT '',
  summary_en TEXT NOT NULL DEFAULT '',
  summary_ne TEXT NOT NULL DEFAULT '',
  content_en TEXT NOT NULL,
  content_ne TEXT NOT NULL DEFAULT '',
  featured_image TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  is_featured INTEGER NOT NULL DEFAULT 0,
  featured_order INTEGER NOT NULL DEFAULT 0,
  publish_at_ad TEXT NOT NULL DEFAULT '',
  publish_at_bs TEXT NOT NULL DEFAULT '',
  expire_at_ad TEXT NOT NULL DEFAULT '',
  expire_at_bs TEXT NOT NULL DEFAULT '',
  published_date_ad TEXT NOT NULL,
  published_date_bs TEXT NOT NULL,
  published_at_utc TEXT,
  seo_title_en TEXT NOT NULL DEFAULT '',
  seo_title_ne TEXT NOT NULL DEFAULT '',
  seo_desc_en TEXT NOT NULL DEFAULT '',
  seo_desc_ne TEXT NOT NULL DEFAULT '',
  created_at_utc TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES post_categories(id),
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_posts_status_date ON posts(status, published_date_ad DESC);
CREATE INDEX IF NOT EXISTS idx_posts_featured ON posts(status, is_featured, featured_order ASC, published_date_ad DESC);
CREATE INDEX IF NOT EXISTS idx_posts_category ON posts(category_id);

-- Offers & Promotions
CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_en TEXT NOT NULL,
  title_ne TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL,
  description_ne TEXT NOT NULL DEFAULT '',
  terms_en TEXT NOT NULL DEFAULT '',
  terms_ne TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  applicable_category TEXT NOT NULL DEFAULT 'ALL',
  original_price REAL,
  discounted_price REAL,
  currency TEXT NOT NULL DEFAULT 'NPR',
  valid_from_ad TEXT NOT NULL,
  valid_from_bs TEXT NOT NULL,
  valid_until_ad TEXT NOT NULL,
  valid_until_bs TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at_utc TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_offers_validity ON offers(is_active, valid_until_ad);

-- Service Categories & Vehicles
CREATE TABLE IF NOT EXISTS service_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ne TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_ne TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ne TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_ne TEXT NOT NULL,
  training_info_en TEXT NOT NULL DEFAULT '',
  training_info_ne TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at_utc TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES service_categories(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_vehicles_category ON vehicles(category_id);

-- Student Inquiries
CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  preferred_language TEXT NOT NULL DEFAULT 'ne' CHECK (preferred_language IN ('en', 'ne')),
  category_code TEXT NOT NULL DEFAULT '',
  vehicle_type TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'interested', 'enrolled', 'closed')),
  admin_notes TEXT NOT NULL DEFAULT '',
  dedupe_hash TEXT NOT NULL,
  submitted_date_ad TEXT NOT NULL,
  submitted_date_bs TEXT NOT NULL,
  submitted_at_utc TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(status, submitted_at_utc DESC);
CREATE INDEX IF NOT EXISTS idx_inquiries_dedupe ON inquiries(dedupe_hash, submitted_at_utc DESC);

-- Simulator Configuration & Results
CREATE TABLE IF NOT EXISTS simulator_vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ne TEXT NOT NULL,
  length_m REAL NOT NULL,
  width_m REAL NOT NULL,
  height_m REAL NOT NULL,
  wheelbase_m REAL NOT NULL,
  turning_radius_m REAL NOT NULL,
  mass_kg REAL NOT NULL,
  max_speed_kmh REAL NOT NULL,
  max_steer_deg REAL NOT NULL,
  acceleration_ms2 REAL NOT NULL,
  braking_ms2 REAL NOT NULL,
  color_hex TEXT NOT NULL,
  default_layout_code TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trial_layouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ne TEXT NOT NULL,
  description_en TEXT NOT NULL DEFAULT '',
  description_ne TEXT NOT NULL DEFAULT '',
  is_official_reference INTEGER NOT NULL DEFAULT 0,
  verification_note_en TEXT NOT NULL DEFAULT '',
  verification_note_ne TEXT NOT NULL DEFAULT '',
  config_json TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS simulator_levels (
  code TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ne TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'parking',
  layout_code TEXT NOT NULL DEFAULT 'four_wheeler',
  description_en TEXT NOT NULL DEFAULT '',
  description_ne TEXT NOT NULL DEFAULT '',
  params_json TEXT NOT NULL DEFAULT '{}',
  is_enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trial_obstacles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  layout_id INTEGER NOT NULL,
  code TEXT NOT NULL,
  kind TEXT NOT NULL,
  label_en TEXT NOT NULL,
  label_ne TEXT NOT NULL,
  params_json TEXT NOT NULL,
  FOREIGN KEY (layout_id) REFERENCES trial_layouts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scoring_rules (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  starting_score INTEGER NOT NULL DEFAULT 100,
  pass_threshold INTEGER NOT NULL DEFAULT 70,
  line_touch_penalty INTEGER NOT NULL DEFAULT 10,
  cone_hit_penalty INTEGER NOT NULL DEFAULT 15,
  rollback_penalty INTEGER NOT NULL DEFAULT 10,
  plank_drop_penalty INTEGER NOT NULL DEFAULT 25,
  garage_outside_penalty INTEGER NOT NULL DEFAULT 20,
  disclaimer_en TEXT NOT NULL,
  disclaimer_ne TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS simulator_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_uuid TEXT NOT NULL UNIQUE,
  vehicle_code TEXT NOT NULL,
  layout_code TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('practice', 'exam')),
  started_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS simulator_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER,
  vehicle_code TEXT NOT NULL,
  layout_code TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('practice', 'exam')),
  difficulty TEXT NOT NULL DEFAULT 'standard',
  score INTEGER NOT NULL,
  passed_practice INTEGER NOT NULL DEFAULT 0,
  mistakes_count INTEGER NOT NULL DEFAULT 0,
  mistakes_json TEXT NOT NULL DEFAULT '[]',
  duration_sec REAL NOT NULL DEFAULT 0,
  completed_date_ad TEXT NOT NULL,
  completed_date_bs TEXT NOT NULL,
  completed_at_utc TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES simulator_sessions(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_sim_results_date ON simulator_results(completed_at_utc DESC);

-- Uploads metadata
CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by INTEGER,
  created_at_utc TEXT NOT NULL,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Audit logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  user_email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  created_at_utc TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at_utc DESC);

-- Likhit Written Exam Categories, Rules & Practice Bank
CREATE TABLE IF NOT EXISTS likhit_categories (
  code TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ne TEXT NOT NULL,
  vehicles_en TEXT NOT NULL DEFAULT '',
  vehicles_ne TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS likhit_exam_rules (
  category_code TEXT PRIMARY KEY,
  question_count INTEGER NOT NULL DEFAULT 25,
  marks_per_question INTEGER NOT NULL DEFAULT 4,
  pass_mark INTEGER NOT NULL DEFAULT 60,
  time_limit_sec INTEGER NOT NULL DEFAULT 1800,
  distribution_json TEXT NOT NULL,
  source_note_en TEXT NOT NULL DEFAULT '',
  source_note_ne TEXT NOT NULL DEFAULT '',
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS likhit_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_scope TEXT NOT NULL DEFAULT 'ALL',
  topic TEXT NOT NULL CHECK (topic IN ('driving_knowledge', 'traffic_signs', 'vehicle_rules', 'technical', 'accident_safety', 'environment')),
  sign_code TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  source_ref TEXT NOT NULL DEFAULT 'DoTM Nepal Official PDF Bank',
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending_review')),
  last_reviewed_ad TEXT NOT NULL DEFAULT '',
  question_en TEXT NOT NULL,
  question_ne TEXT NOT NULL DEFAULT '',
  options_json_en TEXT NOT NULL,
  options_json_ne TEXT NOT NULL DEFAULT '[]',
  correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation_en TEXT NOT NULL DEFAULT '',
  explanation_ne TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at_utc TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_likhit_active_topic ON likhit_questions(is_active, topic, category_scope);

CREATE TABLE IF NOT EXISTS likhit_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_uuid TEXT NOT NULL DEFAULT '',
  category_scope TEXT NOT NULL DEFAULT 'ALL',
  mode TEXT NOT NULL DEFAULT 'mock',
  topic TEXT NOT NULL DEFAULT 'all',
  question_count INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  score INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  duration_sec REAL NOT NULL DEFAULT 0,
  wrong_ids_json TEXT NOT NULL DEFAULT '[]',
  completed_date_ad TEXT NOT NULL,
  completed_date_bs TEXT NOT NULL,
  completed_at_utc TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_likhit_attempts_uuid ON likhit_attempts(client_uuid);


