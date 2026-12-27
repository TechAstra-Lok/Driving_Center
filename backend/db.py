"""SQLite database initialization, migrations, and authoritative default seeding."""
from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager

from bs_calendar import ad_to_bs, now_nepal, now_utc_iso
from likhit_extra import LIKHIT_EXTRA_QUESTIONS
from likhit_seed import LIKHIT_QUESTIONS

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(BACKEND_DIR, "data", "driving_center.db")
MIGRATION_PATH = os.path.join(BACKEND_DIR, "migrations", "001_initial.sql")
UPLOADS_DIR = os.path.join(BACKEND_DIR, "uploads")


def get_db_path() -> str:
    env_path = os.environ.get("DATABASE_PATH", "").strip()
    if not env_path:
        return DEFAULT_DB_PATH
    if os.path.isabs(env_path):
        return env_path
    return os.path.join(ROOT_DIR, env_path)


def connect() -> sqlite3.Connection:
    db_path = get_db_path()
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    os.makedirs(UPLOADS_DIR, exist_ok=True)
    conn = sqlite3.connect(db_path, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


@contextmanager
def get_conn():
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        # Safe online column upgrades for existing DBs (must run BEFORE executescript/indexes)
        def _ensure_cols(table: str, cols: dict[str, str]) -> None:
            exists = conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (table,)
            ).fetchone()
            if not exists:
                return
            existing = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
            for col_name, col_def in cols.items():
                if col_name not in existing:
                    conn.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")

        _ensure_cols("posts", {
            "is_featured": "INTEGER NOT NULL DEFAULT 0",
            "featured_order": "INTEGER NOT NULL DEFAULT 0",
            "publish_at_ad": "TEXT NOT NULL DEFAULT ''",
            "publish_at_bs": "TEXT NOT NULL DEFAULT ''",
            "expire_at_ad": "TEXT NOT NULL DEFAULT ''",
            "expire_at_bs": "TEXT NOT NULL DEFAULT ''",
        })
        _ensure_cols("business_settings", {
            "featured_posts_limit": "INTEGER NOT NULL DEFAULT 4",
        })
        _ensure_cols("likhit_questions", {
            "difficulty": "TEXT NOT NULL DEFAULT 'medium'",
            "source_ref": "TEXT NOT NULL DEFAULT 'DoTM Nepal Official PDF Bank'",
            "verification_status": "TEXT NOT NULL DEFAULT 'verified'",
            "last_reviewed_ad": "TEXT NOT NULL DEFAULT ''",
        })
        _ensure_cols("likhit_attempts", {
            "client_uuid": "TEXT NOT NULL DEFAULT ''",
            "mode": "TEXT NOT NULL DEFAULT 'mock'",
            "topic": "TEXT NOT NULL DEFAULT 'all'",
            "wrong_ids_json": "TEXT NOT NULL DEFAULT '[]'",
        })

        with open(MIGRATION_PATH, "r", encoding="utf-8") as f:
            schema_sql = f.read()
        conn.executescript(schema_sql)

        already = conn.execute(
            "SELECT 1 FROM schema_migrations WHERE version = ?", ("001_initial",)
        ).fetchone()
        if not already:
            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at_utc) VALUES (?, ?)",
                ("001_initial", now_utc_iso()),
            )

        conn.execute("CREATE INDEX IF NOT EXISTS idx_posts_featured ON posts(status, is_featured, featured_order ASC, published_date_ad DESC)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_likhit_attempts_uuid ON likhit_attempts(client_uuid)")

        seed_defaults(conn)
        apply_migration_002(conn)
        apply_migration_003(conn)
        apply_migration_004(conn)


def seed_defaults(conn: sqlite3.Connection) -> None:
    now_iso = now_utc_iso()
    today_ad = now_nepal().date().isoformat()
    today_bs = ad_to_bs(today_ad)["bs"]

    # Roles & permissions
    roles_seed = [
        ("super_admin", "Super Administrator", "सुपर प्रशासक", "Full system control including users, roles, audit logs, and simulator rules."),
        ("content_admin", "Content Administrator", "सामग्री प्रशासक", "Manage posts, offers, services, translations, and student inquiries."),
        ("staff", "Staff", "कर्मचारी", "View dashboard and manage student inquiries."),
    ]
    for name, l_en, l_ne, desc in roles_seed:
        conn.execute(
            "INSERT OR IGNORE INTO roles (name, label_en, label_ne, description) VALUES (?, ?, ?, ?)",
            (name, l_en, l_ne, desc),
        )

    perms_seed = [
        ("manage_content", "Create, edit, publish, and delete posts and offers"),
        ("manage_services", "Manage training categories and vehicle catalog"),
        ("manage_settings", "Update business settings and bilingual translations"),
        ("manage_inquiries", "View, update, and close student inquiries"),
        ("manage_simulator", "Configure simulator vehicles, layouts, and scoring rules"),
        ("manage_users", "Create and manage administrator and staff accounts"),
        ("view_audit", "View administrative audit logs"),
    ]
    for code, desc in perms_seed:
        conn.execute(
            "INSERT OR IGNORE INTO permissions (code, description) VALUES (?, ?)",
            (code, desc),
        )

    role_map = {r["name"]: r["id"] for r in conn.execute("SELECT id, name FROM roles").fetchall()}
    perm_map = {p["code"]: p["id"] for p in conn.execute("SELECT id, code FROM permissions").fetchall()}
    role_grants = {
        "super_admin": list(perm_map.keys()),
        "content_admin": ["manage_content", "manage_services", "manage_settings", "manage_inquiries"],
        "staff": ["manage_inquiries"],
    }
    for r_name, codes in role_grants.items():
        for code in codes:
            conn.execute(
                "INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)",
                (role_map[r_name], perm_map[code]),
            )

    # Centralized Business Settings (Authoritative supplied facts only)
    conn.execute(
        """
        INSERT OR IGNORE INTO business_settings (
          id, business_name_en, business_name_ne, owner_name,
          address_en, address_ne, trial_ground_en, trial_ground_ne,
          phone_primary, phone_secondary, email, country, timezone, default_language,
          hero_headline_en, hero_headline_ne, hero_subtitle_en, hero_subtitle_ne,
          about_intro_en, about_intro_ne, mission_en, mission_ne, vision_en, vision_ne,
          philosophy_en, philosophy_ne, office_hours_en, office_hours_ne,
          office_notice_en, office_notice_ne, updated_at_utc
        ) VALUES (
          1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Nepal', 'Asia/Kathmandu', 'en',
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        )
        """,
        (
            "New Ilam Panchthar Motor Driving Center",
            "न्यू इलाम पाँचथर ड्राइभिङ सेन्टर",
            "Nanda Kumar Prasai",
            "Birtamode-1, Ramchowk, North Devi Panchakanya Planning Road No. 3, West of Shiva Statue, Jhapa, Nepal.",
            "बिर्तामोड-१, रामचोक, उत्तर देवी पञ्चकन्या प्लानिङ रोड नं. ३, शिव मुर्ति पश्चिम, झापा, नेपाल।",
            "Behind Balmiki Lincoln College (New Building).",
            "वाल्मिकी लिंकन कलेज (नयाँ भवन) पछाडि।",
            "9817964414",
            "9842762568",
            "ilampanchtardriving@gmail.com",
            "Learn to Drive. Practice with Confidence. Pass Your Trial.",
            "सुरक्षित रूपमा गाडी चलाउन सिक्नुहोस्, आत्मविश्वासका साथ ट्रायल दिनुहोस्।",
            "Professional driving training and virtual trial practice at New Ilam Panchthar Motor Driving Center.",
            "न्यू इलाम पाँचथर ड्राइभिङ सेन्टरमा व्यावसायिक सवारी चालक प्रशिक्षण तथा भर्चुअल ट्रायल अभ्यास।",
            "Located at Ramchowk in Birtamode-1, Jhapa, New Ilam Panchthar Motor Driving Center provides practical driving instruction across light, two-wheeler, minibus, and heavy vehicle categories under proprietor Nanda Kumar Prasai.",
            "झापाको बिर्तामोड-१, रामचोकमा अवस्थित न्यू इलाम पाँचथर ड्राइभिङ सेन्टरले सञ्चालक नन्द कुमार प्रसाईको नेतृत्वमा हलुका, दुई पाङ्ग्रे, मिनी बस र भारी सवारी साधनको व्यावहारिक प्रशिक्षण प्रदान गर्दछ।",
            "To build disciplined, confident, and safety-minded drivers through patient hands-on coaching and structured trial ground practice.",
            "धैर्यपूर्ण व्यावहारिक प्रशिक्षण र व्यवस्थित ट्रायल ग्राउन्ड अभ्यास मार्फत अनुशासित, आत्मविश्वासी र सुरक्षित सवारी चालक तयार गर्नु।",
            "To be a trusted driving education center in eastern Nepal combining practical instruction with clear bilingual information and modern digital practice tools.",
            "व्यावहारिक प्रशिक्षण, स्पष्ट द्विभाषी जानकारी र आधुनिक डिजिटल अभ्यास उपकरणहरूको संयोजनमार्फत पूर्वी नेपालकै विश्वसनीय ड्राइभिङ प्रशिक्षण केन्द्र बन्नु।",
            "Every learner progresses at a steady pace: vehicle control fundamentals first, followed by maneuver precision (Figure-8, ramp, hump, narrow plank, and garage parking) and responsible road habits.",
            "हरेक प्रशिक्षार्थीले क्रमिक रूपमा सिकाइ गर्छन्: पहिले सवारी नियन्त्रणको आधारभूत ज्ञान, त्यसपछि ट्रायल अभ्यास (आठ, उकालो, हम्प, साँघुरो फल्याक र ग्यारेज पार्किङ) तथा जिम्मेवार सडक आचरण।",
            "Sun–Fri · Contact the office to confirm current batch timings.",
            "आइतबार–शुक्रबार · हालको ब्याच समय पुष्टि गर्न कार्यालयमा सम्पर्क गर्नुहोस्।",
            "Please call before visiting the trial ground behind Balmiki Lincoln College (New Building).",
            "वाल्मिकी लिंकन कलेज (नयाँ भवन) पछाडिको ट्रायल ग्राउन्डमा आउनुअघि कृपया फोन गरी जानकारी लिनुहोस्।",
            now_iso,
        ),
    )

    # Post Categories
    post_cats = [
        ("driving-tips", "Driving Tips", "सवारी सुझाव", 1),
        ("license-notices", "License Notices", "लाइसेन्स सूचना", 2),
        ("trial-updates", "Trial Updates", "ट्रायल अपडेट", 3),
        ("training-announcements", "Training Announcements", "प्रशिक्षण घोषणा", 4),
        ("student-information", "Student Information", "प्रशिक्षार्थी जानकारी", 5),
        ("road-safety", "Road Safety", "सडक सुरक्षा", 6),
        ("general-news", "General News", "सामान्य समाचार", 7),
    ]
    for slug, name_en, name_ne, sort_order in post_cats:
        conn.execute(
            "INSERT OR IGNORE INTO post_categories (slug, name_en, name_ne, sort_order) VALUES (?, ?, ?, ?)",
            (slug, name_en, name_ne, sort_order),
        )

    cat_ids = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM post_categories").fetchall()}

    # Seed two honest factual notices only if posts table is empty
    post_count = conn.execute("SELECT COUNT(*) AS c FROM posts").fetchone()["c"]
    if post_count == 0:
        seed_posts = [
            (
                "official-trial-ground-location-birtamode",
                cat_ids["training-announcements"],
                "Practice Ground Location & Enrollment Contact",
                "अभ्यास ग्राउन्ड स्थान र भर्ना सम्पर्क जानकारी",
                "Practical sessions take place behind Balmiki Lincoln College (New Building). Office desk is at Birtamode-1, Ramchowk.",
                "व्यावहारिक अभ्यास वाल्मिकी लिंकन कलेज (नयाँ भवन) पछाडि सञ्चालन हुन्छ। कार्यालय बिर्तामोड-१, रामचोकमा अवस्थित छ।",
                "Prospective learners may visit our office at Birtamode-1, Ramchowk, North Devi Panchakanya Planning Road No. 3, West of Shiva Statue, Jhapa.\n\nPractical driving practice is conducted at our trial ground behind Balmiki Lincoln College (New Building).\n\nFor current training schedules and batch availability, please call 9817964414 or 9842762568, or submit an online inquiry through the Contact page.",
                "इच्छुक प्रशिक्षार्थीहरूले बिर्तामोड-१, रामचोक, उत्तर देवी पञ्चकन्या प्लानिङ रोड नं. ३, शिव मुर्ति पश्चिम, झापास्थित कार्यालयमा सम्पर्क गर्न सक्नुहुन्छ।\n\nव्यावहारिक सवारी प्रशिक्षण वाल्मिकी लिंकन कलेज (नयाँ भवन) पछाडिको ट्रायल ग्राउन्डमा सञ्चालन गरिन्छ।\n\nहालको तालिका र ब्याच उपलब्धताको लागि ९८१७९६४४१४ वा ९८४२७६२५६८ मा फोन गर्नुहोस् वा सम्पर्क पृष्ठबाट अनलाइन सोधपुछ पठाउनुहोस्।",
                "/src/assets/images/hero_driving_ground_1798358810906.jpg",
            ),
            (
                "virtual-trial-simulator-practice-guide",
                cat_ids["driving-tips"],
                "Using the Virtual Trial Simulator for Practice",
                "भर्चुअल ट्रायल सिमुलेटरबाट अभ्यास गर्ने तरिका",
                "Practice Figure-8, ramp start, hump control, narrow plank, and garage parking online before visiting the ground.",
                "ग्राउन्डमा आउनुअघि अनलाइनमै आठ, उकालो, हम्प, साँघुरो फल्याक र ग्यारेज पार्किङको अभ्यास गर्नुहोस्।",
                "Our standalone Virtual Trial Simulator helps learners rehearse steering timing, braking rhythm, and maneuver sequences in 3D before practicing in real vehicles.\n\nAvailable vehicles include Car, Bus, Mini Bus, and Motorcycle. Please remember that simulator scoring is strictly for personal practice feedback and does not represent an official government license examination result.\n\nBus and Mini Bus environments currently use configurable practice layouts while official ground-specific measurements are confirmed.",
                "हाम्रो छुट्टै भर्चुअल ट्रायल सिमुलेटरले वास्तविक सवारी साधन चलाउनुअघि थ्री-डी वातावरणमा स्टियरिङ, ब्रेक र ट्रायल चरणहरूको अभ्यास गर्न मद्दत गर्दछ।\n\nयसमा कार, बस, मिनी बस र मोटरसाइकल उपलब्ध छन्। सिमुलेटरको स्कोर व्यक्तिगत अभ्यासको लागि मात्र हो र यो आधिकारिक सरकारी सवारी चालक अनुमतिपत्र परीक्षाको नतिजा होइन।\n\nबस र मिनी बसका लागि हाल समायोज्य अभ्यास लेआउट राखिएको छ।",
                "/src/assets/images/virtual_simulator_preview_1798358812682.jpg",
            ),
        ]
        for slug, cid, t_en, t_ne, s_en, s_ne, c_en, c_ne, img in seed_posts:
            conn.execute(
                """
                INSERT INTO posts (
                  slug, category_id, title_en, title_ne, summary_en, summary_ne,
                  content_en, content_ne, featured_image, status,
                  published_date_ad, published_date_bs, published_at_utc,
                  seo_title_en, seo_title_ne, seo_desc_en, seo_desc_ne,
                  created_at_utc, updated_at_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (slug, cid, t_en, t_ne, s_en, s_ne, c_en, c_ne, img, today_ad, today_bs, now_iso, t_en, t_ne, s_en, s_ne, now_iso, now_iso),
            )

    # Service Categories — exact supplied names
    svc_cats = [
        (
            "B",
            "CATEGORY B",
            "वर्ग B (कार / जिप)",
            "Light four-wheeler training covering steering precision, Figure-8, ramp start, hump control, and garage parking.",
            "हलुका चारपाङ्ग्रे सवारी प्रशिक्षण — स्टियरिङ नियन्त्रण, आठ, उकालो, हम्प र ग्यारेज पार्किङ अभ्यास सहित।",
            "/src/assets/images/category_four_wheeler_1798358812842.jpg",
            1,
        ),
        (
            "A/K",
            "CATEGORY A/K",
            "वर्ग A/K (बाइक / स्कुटी)",
            "Two-wheeler balance and trial track training covering Figure-8, narrow plank, bumpy track, and ramp maneuvers.",
            "दुईपाङ्ग्रे सन्तुलन र ट्रायल अभ्यास — आठ, साँघुरो फल्याक, बम्पी ट्र्याक र उकालो अभ्यास सहित।",
            "/src/assets/images/category_two_wheeler_1798358812302.jpg",
            2,
        ),
        (
            "G",
            "CATEGORY G",
            "वर्ग G (बस / ट्रक / लरी)",
            "Heavy commercial vehicle handling, wide-turn clearance, mirror discipline, and yard maneuvering practice.",
            "भारी व्यावसायिक सवारी नियन्त्रण, फराकिलो मोड, ऐनाको प्रयोग र यार्ड म्यान्युभर अभ्यास।",
            "/src/assets/images/category_heavy_vehicle_1798358811332.jpg",
            3,
        ),
        (
            "F",
            "CATEGORY F",
            "वर्ग F (मिनी बस / हाइस / EV माइक्रो)",
            "Passenger van and mid-size vehicle training focusing on smooth braking, urban spacing, and controlled turns.",
            "यात्रुबाहक भ्यान र मध्यम आकारका सवारी प्रशिक्षण — सहज ब्रेक, सहरको दूरी र नियन्त्रित मोड अभ्यास।",
            "/src/assets/images/category_heavy_vehicle_1798358811332.jpg",
            4,
        ),
    ]
    for code, name_en, name_ne, desc_en, desc_ne, img, order in svc_cats:
        conn.execute(
            """
            INSERT OR IGNORE INTO service_categories (code, name_en, name_ne, description_en, description_ne, image_url, sort_order, updated_at_utc)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (code, name_en, name_ne, desc_en, desc_ne, img, order, now_iso),
        )

    sc_ids = {r["code"]: r["id"] for r in conn.execute("SELECT id, code FROM service_categories").fetchall()}

    vehicles_seed = [
        ("B", "car", "Car", "कार", "Compact & sedan driving fundamentals, clutch control, and trial track maneuvers.", "कार चलाउने आधारभूत ज्ञान, क्लच नियन्त्रण र ट्रायल अभ्यास।", 1),
        ("B", "jeep", "Jeep", "जिप", "Utility jeep handling, turning radius judgment, and hill control.", "जिप नियन्त्रण, टर्निङ रेडियस र उकालो अभ्यास।", 2),
        ("B", "delivery-van", "Delivery Van", "डेलिभरी भ्यान", "Light cargo van positioning, mirror use, and reverse parking.", "डेलिभरी भ्यान पोजिसन, ऐनाको प्रयोग र रिभर्स पार्किङ।", 3),
        ("B", "scorpio", "Scorpio", "स्कर्पियो", "Longer SUV wheelbase awareness, steady ramp starts, and garage alignment.", "लामो SUV ह्वीलबेसको बुझाइ, उकालो स्टार्ट र ग्यारेज पार्किङ।", 4),
        ("A/K", "bike", "Bike", "बाइक", "Gear shifting, clutch balance, Figure-8, plank, and bumpy track practice.", "गियर परिवर्तन, क्लच सन्तुलन, आठ, फल्याक र बम्पी ट्र्याक।", 1),
        ("A/K", "motorcycle", "Motorcycle", "मोटरसाइकल", "Controlled slow-speed stability and disciplined road observation.", "कम गतिमा सन्तुलन र सुरक्षित सडक अवलोकन।", 2),
        ("A/K", "scooty", "Scooty", "स्कुटी", "Smooth throttle control, balanced turns, and confident braking.", "सहज थ्रोटल नियन्त्रण, सन्तुलित मोड र सुरक्षित ब्रेक।", 3),
        ("G", "bus", "Bus", "बस", "Large passenger bus maneuvering, wide-angle turns, and brake modulation.", "ठूलो यात्रु बस सञ्चालन, फराकिलो मोड र ब्रेक नियन्त्रण।", 1),
        ("G", "truck", "Truck", "ट्रक", "Heavy truck length awareness, backing safety, and controlled grade starts.", "भारी ट्रकको लम्बाइको बुझाइ, सुरक्षित रिभर्स र उकालो स्टार्ट।", 2),
        ("G", "lorry", "Lorry", "लरी", "Commercial lorry handling, lane discipline, and load-aware spacing.", "व्यावसायिक लरी सञ्चालन, लेन अनुशासन र सुरक्षित दूरी।", 3),
        ("F", "mini-bus", "Mini Bus", "मिनी बस", "Mid-size passenger bus control for tight turns and smooth stops.", "साँघुरो मोड र सहज रोकावट सहित मिनी बस नियन्त्रण।", 1),
        ("F", "hiace", "Hiace", "हाइस", "Forward-cab van visibility, turning points, and reverse bay entry.", "अगाडि क्याब भएको भ्यानको दृश्यता र रिभर्स पार्किङ।", 2),
        ("F", "ev-micro", "EV Micro", "EV माइक्रो", "Electric microbus smooth torque control and regenerative braking familiarity.", "विद्युतीय माइक्रोबसको टर्क र ब्रेक नियन्त्रण अभ्यास।", 3),
    ]
    for cat_code, slug, n_en, n_ne, d_en, d_ne, order in vehicles_seed:
        conn.execute(
            """
            INSERT OR IGNORE INTO vehicles (
              category_id, slug, name_en, name_ne, description_en, description_ne,
              training_info_en, training_info_ne, sort_order, is_active, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                sc_ids[cat_code], slug, n_en, n_ne, d_en, d_ne,
                "Contact our office for batch timings and fee details.",
                "ब्याच समय र शुल्क विवरणको लागि कार्यालयमा सम्पर्क गर्नुहोस्।",
                order, now_iso,
            ),
        )

    # Simulator Vehicles (distinct physical parameters in SI units)
    sim_vehicles = [
        ("car", "Car (Category B)", "कार (वर्ग B)", 4.10, 1.72, 1.48, 2.52, 5.1, 1180, 40, 34, 2.8, 7.2, "#e5e7eb", "four_wheeler"),
        ("minibus", "Mini Bus (Category F)", "मिनी बस (वर्ग F)", 5.85, 2.02, 2.38, 3.25, 6.8, 2850, 32, 32, 1.9, 5.8, "#f3f4f6", "minibus"),
        ("bus", "Bus (Category G)", "बस (वर्ग G)", 9.40, 2.48, 3.10, 4.95, 10.2, 8200, 28, 30, 1.35, 4.8, "#d97706", "bus"),
        ("motorcycle", "Motorcycle (Category A/K)", "मोटरसाइकल (वर्ग A/K)", 2.02, 0.78, 1.12, 1.32, 2.4, 145, 30, 36, 3.4, 8.0, "#b91c1c", "two_wheeler"),
    ]
    for row in sim_vehicles:
        conn.execute(
            """
            INSERT OR IGNORE INTO simulator_vehicles (
              code, name_en, name_ne, length_m, width_m, height_m, wheelbase_m,
              turning_radius_m, mass_kg, max_speed_kmh, max_steer_deg,
              acceleration_ms2, braking_ms2, color_hex, default_layout_code,
              is_enabled, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (*row, now_iso),
        )

    # Trial Layouts (SI units)
    layouts = [
        (
            "four_wheeler",
            "Four-Wheeler Trial Ground",
            "चारपाङ्ग्रे ट्रायल ग्राउन्ड",
            "Figure-8, Hump (16m × 4m), Ramp (23m total: 8.5m / 6m / 8.5m), and Garage Parking (3m opening × 8.5m depth).",
            "आठ (Figure-8), हम्प (१६ मी. × ४ मी.), उकालो र्‍याम्प (२३ मी.) र ग्यारेज पार्किङ (३ मी. × ८.५ मी.)।",
            1,
            "Uses transcription target measurements from the project brief. Verify against the original 13-page diagram PDF before official certification.",
            "परियोजना विवरणका मानक नापहरू प्रयोग गरिएको छ। आधिकारिक पुष्टिअघि मूल PDF सँग मिलान गर्नुहोस्।",
            {
                "groundWidth": 72,
                "groundLength": 64,
                "spawn": {"x": -18, "z": 18, "heading": 0},
                "figure8": {"cx": -12, "cz": -2, "outerRadius": 6.4, "innerRadius": 2.9, "centerOffset": 4.9},
                "hump": {"x": 14, "z": -16, "length": 16.0, "width": 4.0, "bumpHeight": 0.14, "bumpCount": 3},
                "ramp": {"x": 14, "z": 2, "approach": 8.5, "flat": 6.0, "exit": 8.5, "width": 4.2, "height": 1.15},
                "garage": {"x": 14, "z": 18, "opening": 3.0, "depth": 8.5, "turningRadius": 1.5},
            },
        ),
        (
            "two_wheeler",
            "Two-Wheeler Trial Ground",
            "दुईपाङ्ग्रे ट्रायल ग्राउन्ड",
            "Figure-8, Narrow Plank (10m × 0.5m × 0.05m), Bumpy Test (5m, 0.05m bumps), and Two-Wheeler Ramp.",
            "आठ, साँघुरो फल्याक (१० मी. × ०.५ मी. × ०.०५ मी.), बम्पी टेस्ट (५ मी.) र र्‍याम्प।",
            1,
            "Uses transcription target measurements from the project brief. Verify against the original 13-page diagram PDF before official certification.",
            "परियोजना विवरणका मानक नापहरू प्रयोग गरिएको छ। आधिकारिक पुष्टिअघि मूल PDF सँग मिलान गर्नुहोस्।",
            {
                "groundWidth": 52,
                "groundLength": 46,
                "spawn": {"x": -14, "z": 12, "heading": 0},
                "figure8": {"cx": -10, "cz": -2, "outerRadius": 3.8, "innerRadius": 1.9, "centerOffset": 3.1},
                "plank": {"x": 8, "z": -10, "length": 10.0, "width": 0.5, "height": 0.05},
                "bumpy": {"x": 8, "z": 2, "length": 5.0, "width": 1.6, "height": 0.05, "bumpCount": 5},
                "ramp": {"x": 8, "z": 12, "approach": 5.5, "flat": 3.5, "exit": 5.5, "width": 2.2, "height": 0.65},
            },
        ),
        (
            "minibus",
            "Mini Bus Practice Ground",
            "मिनी बस अभ्यास ग्राउन्ड",
            "Wider configurable practice track designed for mini bus, Hiace, and EV micro turning radii.",
            "मिनी बस, हाइस र EV माइक्रोको टर्निङ रेडियस अनुसार फराकिलो समायोज्य अभ्यास ग्राउन्ड।",
            0,
            "Configurable practice layout — official minibus-specific trial measurements have not yet been verified.",
            "समायोज्य अभ्यास लेआउट — मिनी बसको आधिकारिक नाप अझै पुष्टि भएको छैन।",
            {
                "groundWidth": 88,
                "groundLength": 76,
                "spawn": {"x": -22, "z": 20, "heading": 0},
                "figure8": {"cx": -14, "cz": -2, "outerRadius": 8.6, "innerRadius": 4.2, "centerOffset": 6.8},
                "hump": {"x": 18, "z": -18, "length": 18.0, "width": 4.8, "bumpHeight": 0.14, "bumpCount": 3},
                "ramp": {"x": 18, "z": 2, "approach": 10.0, "flat": 7.0, "exit": 10.0, "width": 4.8, "height": 1.15},
                "garage": {"x": 18, "z": 20, "opening": 3.8, "depth": 10.5, "turningRadius": 2.2},
            },
        ),
        (
            "bus",
            "Bus Practice Ground",
            "बस अभ्यास ग्राउन्ड",
            "Large configurable practice yard designed for Category G bus length and wide-turn clearance.",
            "वर्ग G बसको लम्बाइ र फराकिलो मोड अनुसारको ठूलो समायोज्य अभ्यास यार्ड।",
            0,
            "Configurable practice layout — official bus-specific trial measurements have not yet been verified.",
            "समायोज्य अभ्यास लेआउट — बसको आधिकारिक नाप अझै पुष्टि भएको छैन।",
            {
                "groundWidth": 116,
                "groundLength": 96,
                "spawn": {"x": -30, "z": 26, "heading": 0},
                "figure8": {"cx": -18, "cz": -2, "outerRadius": 12.2, "innerRadius": 6.2, "centerOffset": 9.8},
                "hump": {"x": 24, "z": -22, "length": 22.0, "width": 5.5, "bumpHeight": 0.14, "bumpCount": 3},
                "ramp": {"x": 24, "z": 2, "approach": 12.0, "flat": 9.0, "exit": 12.0, "width": 5.5, "height": 1.2},
                "garage": {"x": 24, "z": 24, "opening": 4.6, "depth": 13.5, "turningRadius": 3.0},
            },
        ),
    ]
    for code, n_en, n_ne, d_en, d_ne, is_off, v_en, v_ne, cfg in layouts:
        conn.execute(
            """
            INSERT OR IGNORE INTO trial_layouts (
              code, name_en, name_ne, description_en, description_ne,
              is_official_reference, verification_note_en, verification_note_ne,
              config_json, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (code, n_en, n_ne, d_en, d_ne, is_off, v_en, v_ne, json.dumps(cfg), now_iso),
        )

    # Default scoring rules
    conn.execute(
        """
        INSERT OR IGNORE INTO scoring_rules (
          id, starting_score, pass_threshold, line_touch_penalty, cone_hit_penalty,
          rollback_penalty, plank_drop_penalty, garage_outside_penalty,
          disclaimer_en, disclaimer_ne, updated_at_utc
        ) VALUES (
          1, 100, 70, 10, 15, 10, 25, 20, ?, ?, ?
        )
        """,
        (
            "Practice score only — not an official Nepal government driving license examination result.",
            "यो अभ्यास स्कोर मात्र हो — आधिकारिक सरकारी सवारी चालक अनुमतिपत्र परीक्षाको नतिजा होइन।",
            now_iso,
        ),
    )


def get_official_connected_layouts() -> list[tuple]:
    """Connected circuit layouts derived from official 13-page PDF + top-down track diagram."""
    return [
        (
            "two_wheeler",
            "Two-Wheeler Trial Ground (Official PDF)",
            "दुईपाङ्ग्रे ट्रायल ग्राउन्ड (आधिकारिक PDF)",
            "Connected circuit: Figure-8 (R1.5/R3.0m, 4.5m c/c), Narrow Plank (10m×0.5m×0.05m), U-Turn, Zebra+Traffic Light, Bumpy Test (5m, 6 bumps @ 1m c/c), and Ramp (15m: 6/3/6m, 1m high).",
            "जडित ट्र्याक: आठ (R1.5/R3.0 मी.), साँघुरो फल्याक (१०×०.५ मी.), यु-टर्न, जेब्रा+ट्राफिक लाइट, बम्पी (५ मी., ६ हम्प) र र्‍याम्प (१५ मी.: ६/३/६ मी., १ मी. अग्लो)।",
            1,
            "Dimensions match Nepal Government Annex-2 (अनुसूची-२) PDF attached by the user.",
            "नापहरू प्रयोगकर्ताले पठाएको आधिकारिक अनुसूची-२ PDF अनुसार छन्।",
            {
                "circuitStyle": "connected_loop",
                "direction": "ccw_loop",
                "groundWidth": 62,
                "groundLength": 28,
                "laneZBottom": 3.8,
                "laneZTop": -3.8,
                "entryX": 23.0,
                "exitX": 23.0,
                "uTurnCenterX": -14.0,
                "uTurnLaneWidth": 2.0,
                "uTurnInnerR": 2.8,
                "laneWidth": 2.0,
                "curbWidth": 0.20,
                "spawn": {"x": 22.8, "z": 3.8, "heading": 1.5707963},
                "figure8": {"cx": 14.5, "cz": 3.8, "outerRadius": 3.0, "innerRadius": 1.5, "centerOffset": 2.25, "laneWidth": 1.5},
                "plank": {"x": 1.0, "z": 3.8, "length": 10.0, "width": 0.50, "height": 0.05, "rampLen": 0.10, "axis": "x"},
                "zebra": {"x": -9.0, "z": -3.8, "length": 3.0, "width": 2.0, "stripes": 5, "lightX": -7.2, "axis": "x"},
                "bumpy": {"x": -2.5, "z": -3.8, "length": 5.0, "width": 2.0, "platformHeight": 0.10, "height": 0.05, "bumpWidth": 0.30, "bumpCount": 6, "spacing": 1.0, "rampLen": 0.15, "axis": "x"},
                "ramp": {"x": 11.0, "z": -3.8, "approach": 6.0, "flat": 3.0, "exit": 6.0, "width": 3.0, "height": 1.0, "railingH": 0.70, "axis": "x", "dir": 1},
                "booth": {"x": 11.0, "z": -7.8},
            },
        ),
        (
            "four_wheeler",
            "Four-Wheeler Trial Ground (Official PDF)",
            "चारपाङ्ग्रे ट्रायल ग्राउन्ड (आधिकारिक PDF)",
            "Connected circuit: Figure-8 (R3.0/R6.0m, 9m c/c), Garage T-Bay (20m×3m main, 8.5m×3m bay, R1.5m corners), U-Turn, Zebra+Traffic Light (4.5m), Hump Test (16m×4m, 5 humps @ 4m c/c), and Ramp (23m: 8.5/6/8.5m, 1.5m high).",
            "जडित ट्र्याक: आठ (R3.0/R6.0 मी.), ग्यारेज पार्किङ (२०×३ मी., ८.५×३ मी. बे, R1.5 मी.), यु-टर्न, जेब्रा+ट्राफिक लाइट (४.५ मी.), हम्प (१६×४ मी., ५ हम्प) र र्‍याम्प (२३ मी.)।",
            1,
            "Dimensions match Nepal Government Annex-3 (अनुसूची-३) PDF attached by the user.",
            "नापहरू प्रयोगकर्ताले पठाएको आधिकारिक अनुसूची-३ PDF अनुसार छन्।",
            {
                "circuitStyle": "connected_loop",
                "direction": "ccw_loop",
                "groundWidth": 96,
                "groundLength": 56,
                "laneZBottom": 11.0,
                "laneZTop": -11.0,
                "entryX": 36.5,
                "exitX": 39.0,
                "uTurnCenterX": -22.0,
                "uTurnLaneWidth": 4.0,
                "uTurnInnerR": 9.0,
                "laneWidth": 3.0,
                "curbWidth": 0.25,
                "spawn": {"x": 35.5, "z": 11.0, "heading": 1.5707963},
                "figure8": {"cx": 20.0, "cz": 11.0, "outerRadius": 6.0, "innerRadius": 3.0, "centerOffset": 4.5, "laneWidth": 3.0},
                "garage": {"x": -4.0, "z": 11.0, "mainLength": 20.0, "mainWidth": 3.0, "opening": 3.0, "depth": 8.5, "turningRadius": 1.5, "dir": "south"},
                "zebra": {"x": -16.0, "z": -11.0, "length": 4.5, "width": 4.0, "stripes": 5, "lightX": -13.0, "axis": "x"},
                "hump": {"x": -1.5, "z": -11.0, "length": 16.0, "width": 4.0, "bumpHeight": 0.10, "bumpWidth": 1.0, "bumpCount": 5, "spacing": 4.0, "axis": "x"},
                "ramp": {"x": 22.5, "z": -11.0, "approach": 8.5, "flat": 6.0, "exit": 8.5, "width": 5.0, "height": 1.5, "railingH": 0.70, "axis": "x", "dir": 1},
                "booth": {"x": 22.5, "z": -16.8},
            },
        ),
        (
            "minibus",
            "Mini Bus Practice Ground",
            "मिनी बस अभ्यास ग्राउन्ड",
            "Scaled connected practice track for mini bus, Hiace, and EV micro turning radii (configurable).",
            "मिनी बस, हाइस र EV माइक्रोको लागि फराकिलो समायोज्य जडित अभ्यास ग्राउन्ड।",
            0,
            "Configurable practice layout — official minibus-specific trial measurements have not yet been verified.",
            "समायोज्य अभ्यास लेआउट — मिनी बसको आधिकारिक नाप अझै पुष्टि भएको छैन।",
            {
                "circuitStyle": "connected_loop",
                "direction": "ccw_loop",
                "groundWidth": 118,
                "groundLength": 68,
                "laneZBottom": 13.5,
                "laneZTop": -13.5,
                "entryX": 46.0,
                "exitX": 46.0,
                "uTurnCenterX": -28.0,
                "uTurnLaneWidth": 4.8,
                "uTurnInnerR": 11.1,
                "laneWidth": 3.8,
                "curbWidth": 0.25,
                "spawn": {"x": 44.0, "z": 13.5, "heading": 1.5707963},
                "figure8": {"cx": 26.0, "cz": 13.5, "outerRadius": 8.0, "innerRadius": 4.0, "centerOffset": 6.0, "laneWidth": 4.0},
                "garage": {"x": -4.0, "z": 13.5, "mainLength": 24.0, "mainWidth": 4.2, "opening": 3.8, "depth": 10.5, "turningRadius": 2.0, "dir": "south"},
                "zebra": {"x": -20.0, "z": -13.5, "length": 5.0, "width": 4.8, "stripes": 5, "lightX": -16.8, "axis": "x"},
                "hump": {"x": -2.0, "z": -13.5, "length": 18.0, "width": 4.8, "bumpHeight": 0.12, "bumpWidth": 1.0, "bumpCount": 5, "spacing": 4.0, "axis": "x"},
                "ramp": {"x": 27.0, "z": -13.5, "approach": 10.0, "flat": 7.0, "exit": 10.0, "width": 5.6, "height": 1.5, "railingH": 0.70, "axis": "x", "dir": 1},
                "booth": {"x": 27.0, "z": -19.8},
            },
        ),
        (
            "bus",
            "Bus Practice Ground",
            "बस अभ्यास ग्राउन्ड",
            "Large scaled connected practice yard for Category G bus length and wide-turn clearance (configurable).",
            "वर्ग G बसको लम्बाइ र फराकिलो मोड अनुसारको ठूलो समायोज्य जडित अभ्यास यार्ड।",
            0,
            "Configurable practice layout — official bus-specific trial measurements have not yet been verified.",
            "समायोज्य अभ्यास लेआउट — बसको आधिकारिक नाप अझै पुष्टि भएको छैन।",
            {
                "circuitStyle": "connected_loop",
                "direction": "ccw_loop",
                "groundWidth": 146,
                "groundLength": 84,
                "laneZBottom": 16.5,
                "laneZTop": -16.5,
                "entryX": 56.0,
                "exitX": 56.0,
                "uTurnCenterX": -34.0,
                "uTurnLaneWidth": 5.6,
                "uTurnInnerR": 13.7,
                "laneWidth": 4.6,
                "curbWidth": 0.30,
                "spawn": {"x": 54.0, "z": 16.5, "heading": 1.5707963},
                "figure8": {"cx": 33.0, "cz": 16.5, "outerRadius": 10.8, "innerRadius": 5.6, "centerOffset": 8.2, "laneWidth": 5.2},
                "garage": {"x": -4.0, "z": 16.5, "mainLength": 28.0, "mainWidth": 5.0, "opening": 4.6, "depth": 13.5, "turningRadius": 2.6, "dir": "south"},
                "zebra": {"x": -24.0, "z": -16.5, "length": 5.5, "width": 5.6, "stripes": 5, "lightX": -20.5, "axis": "x"},
                "hump": {"x": -2.0, "z": -16.5, "length": 22.0, "width": 5.6, "bumpHeight": 0.12, "bumpWidth": 1.2, "bumpCount": 5, "spacing": 4.8, "axis": "x"},
                "ramp": {"x": 32.0, "z": -16.5, "approach": 12.0, "flat": 9.0, "exit": 12.0, "width": 6.4, "height": 1.5, "railingH": 0.70, "axis": "x", "dir": 1},
                "booth": {"x": 32.0, "z": -23.5},
            },
        ),
    ]


def apply_migration_002(conn: sqlite3.Connection) -> None:
    now_iso = now_utc_iso()
    done = conn.execute(
        "SELECT 1 FROM schema_migrations WHERE version = ?", ("002_featured_likhit_pdf_layouts",)
    ).fetchone()
    if done:
        return

    # Mark initial seeded posts as featured so homepage showcases featured posts immediately
    conn.execute("UPDATE posts SET is_featured = 1 WHERE slug IN (?, ?)", (
        "official-trial-ground-location-birtamode",
        "virtual-trial-simulator-practice-guide",
    ))

    # Seed Likhit MCQ bank (60 authentic bilingual Nepal DOTM questions)
    existing_q = conn.execute("SELECT COUNT(*) AS c FROM likhit_questions").fetchone()["c"]
    if existing_q == 0:
        for row in LIKHIT_QUESTIONS:
            cat_scope, topic, sign_code, q_en, q_ne, opts_en, opts_ne, correct_idx, exp_en, exp_ne = row
            conn.execute(
                """
                INSERT INTO likhit_questions (
                  category_scope, topic, sign_code, question_en, question_ne,
                  options_json_en, options_json_ne, correct_index,
                  explanation_en, explanation_ne, is_active, created_at_utc, updated_at_utc
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    cat_scope, topic, sign_code, q_en, q_ne,
                    json.dumps(opts_en, ensure_ascii=False),
                    json.dumps(opts_ne, ensure_ascii=False),
                    correct_idx, exp_en, exp_ne, now_iso, now_iso,
                ),
            )

    # Upgrade trial layouts to official PDF connected circuit geometry
    for code, n_en, n_ne, d_en, d_ne, is_off, v_en, v_ne, cfg in get_official_connected_layouts():
        conn.execute(
            """
            INSERT INTO trial_layouts (
              code, name_en, name_ne, description_en, description_ne,
              is_official_reference, verification_note_en, verification_note_ne,
              config_json, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(code) DO UPDATE SET
              name_en=excluded.name_en,
              name_ne=excluded.name_ne,
              description_en=excluded.description_en,
              description_ne=excluded.description_ne,
              is_official_reference=excluded.is_official_reference,
              verification_note_en=excluded.verification_note_en,
              verification_note_ne=excluded.verification_note_ne,
              config_json=excluded.config_json,
              updated_at_utc=excluded.updated_at_utc
            """,
            (code, n_en, n_ne, d_en, d_ne, is_off, v_en, v_ne, json.dumps(cfg), now_iso),
        )

    conn.execute(
        "INSERT INTO schema_migrations (version, applied_at_utc) VALUES (?, ?)",
        ("002_featured_likhit_pdf_layouts", now_iso),
    )


def apply_migration_003(conn: sqlite3.Connection) -> None:
    """Master Prompt Addendum: Likhit categories/rules, verification metadata, extended bank, simulator levels."""
    now_iso = now_utc_iso()
    today_ad = now_nepal().date().isoformat()

    done = conn.execute(
        "SELECT 1 FROM schema_migrations WHERE version = ?", ("003_addendum_nepali_likhit_sim",)
    ).fetchone()
    if done:
        return

    # 1. Seed Likhit categories (config-driven)
    categories_seed = [
        ("ALL", "All Categories (Combined Practice)", "सबै वर्ग (संयुक्त अभ्यास)", "Combined A/K & B practice", "A/K र B संयुक्त अभ्यास", 1, 0),
        ("A_K", "Category A / K (Two-Wheeler)", "वर्ग A / K (दुईपाङ्ग्रे)", "Motorcycle, Bike, Scooter, Moped", "मोटरसाइकल, बाइक, स्कुटी", 1, 1),
        ("B", "Category B (Light Four-Wheeler)", "वर्ग B (चारपाङ्ग्रे)", "Car, Jeep, Delivery Van, Scorpio", "कार, जिप, डेलिभरी भ्यान, स्कर्पियो", 1, 2),
    ]
    for row in categories_seed:
        conn.execute(
            """
            INSERT OR IGNORE INTO likhit_categories (
              code, name_en, name_ne, vehicles_en, vehicles_ne, is_active, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            row,
        )

    # 2. Seed official DoTM page-67 exam rules (never hardcoded in UI)
    official_dist = json.dumps({
        "driving_knowledge": 6,
        "vehicle_rules": 5,
        "technical": 3,
        "environment": 2,
        "accident_safety": 3,
        "traffic_signs": 6,
    })
    rules_seed = [
        (
            "ALL", 25, 4, 60, 1800, official_dist,
            "Aligned with attached Nepal DoTM 500-question PDF blueprint (page 67): 25 Qs × 4 marks = 100, pass 60, 30 min.",
            "यातायात व्यवस्था विभागको ५०० प्रश्न PDF (पृष्ठ ६७) अनुसार: २५ प्रश्न × ४ अंक = १००, उत्तीर्णांक ६०, ३० मिनेट।",
            now_iso,
        ),
        (
            "A_K", 25, 4, 60, 1800, official_dist,
            "Category A/K (Motorcycle/Scooter) DoTM PDF page 67: 6 Driving Knowledge, 5 Act/Rules, 3 Technical, 2 Environment, 3 Accident Safety, 6 Traffic Signs.",
            "वर्ग A/K आधिकारिक पाठ्यक्रम (पृष्ठ ६७): सवारी ज्ञान ६, ऐन/नियम ५, प्राविधिक ३, वातावरण २, दुर्घटना ३, चिन्ह ६।",
            now_iso,
        ),
        (
            "B", 25, 4, 60, 1800, official_dist,
            "Category B (Car/Jeep/Delivery Van) DoTM PDF page 67: 6 Driving Knowledge, 5 Act/Rules, 3 Technical, 2 Environment, 3 Accident Safety, 6 Traffic Signs.",
            "वर्ग B आधिकारिक पाठ्यक्रम (पृष्ठ ६७): सवारी ज्ञान ६, ऐन/नियम ५, प्राविधिक ३, वातावरण २, दुर्घटना ३, चिन्ह ६।",
            now_iso,
        ),
    ]
    for row in rules_seed:
        conn.execute(
            """
            INSERT OR IGNORE INTO likhit_exam_rules (
              category_code, question_count, marks_per_question, pass_mark,
              time_limit_sec, distribution_json, source_note_en, source_note_ne, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            row,
        )

    # 3. Backfill last_reviewed_ad on existing questions
    conn.execute(
        "UPDATE likhit_questions SET last_reviewed_ad = ? WHERE last_reviewed_ad = '' OR last_reviewed_ad IS NULL",
        (today_ad,),
    )

    # 4. Append 42 additional verified bilingual questions (deduplicated by question_en)
    existing_prompts = {
        r["question_en"] for r in conn.execute("SELECT question_en FROM likhit_questions").fetchall()
    }
    for row in LIKHIT_EXTRA_QUESTIONS:
        cat_scope, topic, sign_code, diff, src_ref, q_en, q_ne, opts_en, opts_ne, correct_idx, exp_en, exp_ne = row
        if q_en in existing_prompts:
            continue
        conn.execute(
            """
            INSERT INTO likhit_questions (
              category_scope, topic, sign_code, difficulty, source_ref,
              verification_status, last_reviewed_ad,
              question_en, question_ne, options_json_en, options_json_ne,
              correct_index, explanation_en, explanation_ne,
              is_active, created_at_utc, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, 'verified', ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                cat_scope, topic, sign_code, diff, src_ref, today_ad,
                q_en, q_ne,
                json.dumps(opts_en, ensure_ascii=False),
                json.dumps(opts_ne, ensure_ascii=False),
                correct_idx, exp_en, exp_ne, now_iso, now_iso,
            ),
        )
        existing_prompts.add(q_en)

    # 5. Seed simulator levels & 5 parking challenges (Admin configurable)
    levels_seed = [
        ("trial_circuit", "Full Connected Trial Circuit", "पूर्ण जडित ट्रायल सर्किट", "exam", "four_wheeler",
         "Complete Annex-2 / Annex-3 trial sequence from Entry through Figure-8, U-Turn, Zebra/Signal, Hump/Bumpy, and Ramp.",
         "प्रवेशदेखि आठ, यु-टर्न, जेब्रा/बत्ती, हम्प/बम्पी र र्‍याम्पसम्मको पूर्ण ट्रायल।",
         {"focus": "circuit"}, 1, 1),
        ("parallel_parking", "Parallel Parking Challenge", "प्यारलल पार्किङ चुनौती", "parking", "four_wheeler",
         "Slide smoothly into a curbside parallel parking bay marked with yellow lines and cones without striking parked obstacles.",
         "पहेँलो रेखा र कोनले घेरिएको साइड पार्किङ बेमा नठोक्की प्यारलल पार्किङ गर्नुहोस्।",
         {"parkType": "parallel", "bayLength": 6.4, "bayWidth": 2.4, "holdSec": 2.0}, 1, 2),
        ("reverse_parking", "Reverse Bay Parking", "रिभर्स पार्किङ चुनौती", "parking", "four_wheeler",
         "Back straight into a marked perpendicular bay using rear-view mirror and controlled steering.",
         "रियर-भ्यू ऐना र नियन्त्रित स्टेयरिङको सहायताले सिधै रिभर्स पार्किङ गर्नुहोस्।",
         {"parkType": "reverse", "bayLength": 5.6, "bayWidth": 2.6, "holdSec": 2.0}, 1, 3),
        ("garage_parking", "Garage T-Bay Parking", "ग्यारेज टी-बे पार्किङ", "parking", "four_wheeler",
         "Drive through the official 3m × 8.5m garage test bay and reverse back out cleanly.",
         "आधिकारिक ३ मी. × ८.५ मी. ग्यारेज बेमा प्रवेश गरी सुरक्षित रूपमा रिभर्स निस्कनुहोस्।",
         {"parkType": "garage", "bayLength": 8.5, "bayWidth": 3.0, "holdSec": 2.0}, 1, 4),
        ("between_obstacles", "Parking Between Obstacles", "अवरोधहरू बीच पार्किङ", "parking", "four_wheeler",
         "Park cleanly between two stationary obstacle vehicles with balanced left-right clearance.",
         "दुई रोकिएका सवारी/अवरोधको बीचमा दुवैतिर बराबर दूरी राखी पार्किङ गर्नुहोस्।",
         {"parkType": "obstacles", "bayLength": 5.8, "bayWidth": 2.5, "holdSec": 2.0}, 1, 5),
        ("tight_parking", "Tight-Space Precision Parking", "साँघुरो स्थानमा पार्किङ", "parking", "four_wheeler",
         "High-precision narrow slot parking challenge testing steering lock, mirrors, and low-speed throttle control.",
         "अति साँघुरो स्थानमा सूक्ष्म स्टेयरिङ र कम गतिको नियन्त्रण परीक्षण।",
         {"parkType": "tight", "bayLength": 5.0, "bayWidth": 2.15, "holdSec": 2.0}, 1, 6),
        ("obs_figure8", "Obstacle Drill: Figure-8", "एकल अभ्यास: आठ (Figure-8)", "obstacle", "four_wheeler",
         "Spawn directly at the Figure-8 entry to repeat tight steering loops.",
         "सिधै आठ (Figure-8) ट्र्याकको प्रवेशमा अभ्यास गर्नुहोस्।",
         {"obstacle": "figure8"}, 1, 7),
        ("obs_ramp", "Obstacle Drill: Hill Ramp Start", "एकल अभ्यास: उकालो र्‍याम्प", "obstacle", "four_wheeler",
         "Spawn directly before the ramp approach to master clutch biting point and rollback control.",
         "उकालोमा क्लच र ह्यान्डब्रेक सन्तुलन अभ्यास गर्न सिधै र्‍याम्पअगाडि सुरु गर्नुहोस्।",
         {"obstacle": "ramp"}, 1, 8),
        ("obs_humps", "Obstacle Drill: Humps / Bumpy", "एकल अभ्यास: हम्प / बम्पी", "obstacle", "four_wheeler",
         "Practice smooth speed control across speed breakers and uneven concrete bumps.",
         "स्पिड ब्रेकर र बम्पी ट्र्याकमा सहज गति नियन्त्रणको अभ्यास।",
         {"obstacle": "hump"}, 1, 9),
        ("obs_plank", "Obstacle Drill: Narrow Plank", "एकल अभ्यास: साँघुरो फल्याक", "obstacle", "two_wheeler",
         "Two-wheeler balance drill on the 10m × 0.5m elevated plank.",
         "१० मी. × ०.५ मी. उँचो फल्याकमा दुईपाङ्ग्रे सन्तुलन अभ्यास।",
         {"obstacle": "plank"}, 1, 10),
        ("obs_zebra", "Obstacle Drill: Signal & Zebra", "एकल अभ्यास: ट्राफिक लाइट र जेब्रा", "obstacle", "four_wheeler",
         "Practice stopping smoothly before the stop line on red and proceeding on green.",
         "रातो बत्तीमा स्टप लाइनअगाडि रोक्ने र हरियो बत्तीमा अघि बढ्ने अभ्यास।",
         {"obstacle": "zebra"}, 1, 11),
    ]
    for code, n_en, n_ne, mode, lay_code, d_en, d_ne, params, en, order in levels_seed:
        conn.execute(
            """
            INSERT OR IGNORE INTO simulator_levels (
              code, name_en, name_ne, mode, layout_code, description_en, description_ne,
              params_json, is_enabled, sort_order, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (code, n_en, n_ne, mode, lay_code, d_en, d_ne, json.dumps(params), en, order, now_iso),
        )

    conn.execute(
        "INSERT INTO schema_migrations (version, applied_at_utc) VALUES (?, ?)",
        ("003_addendum_nepali_likhit_sim", now_iso),
    )


def apply_migration_004(conn: sqlite3.Connection) -> None:
    """Real vehicle photography mapping + exact 5 fixed simulator vehicles (K, A, B, F, G)."""
    now_iso = now_utc_iso()
    done = conn.execute(
        "SELECT 1 FROM schema_migrations WHERE version = ?", ("004_real_photos_five_vehicles",)
    ).fetchone()
    if done:
        return

    # 1. Update service category photos so every vehicle matches its real photographic asset
    cat_images = [
        ("B", "/src/assets/images/photo_cat_b_alto800_1798380262009.jpg"),
        ("A/K", "/src/assets/images/photo_cat_a_honda_shine_1798380264039.jpg"),
        ("G", "/src/assets/images/photo_cat_g_bus_1798380267054.jpg"),
        ("F", "/src/assets/images/photo_cat_f_hiace_1798380266989.jpg"),
    ]
    for code, img_url in cat_images:
        conn.execute(
            "UPDATE service_categories SET image_url = ?, updated_at_utc = ? WHERE code = ?",
            (img_url, now_iso, code),
        )

    # Update seeded featured post hero image if using old placeholder asset
    conn.execute(
        "UPDATE posts SET featured_image = ?, updated_at_utc = ? WHERE featured_image = ?",
        (
            "/src/assets/images/photo_hero_nepal_trial_1798380261782.jpg",
            now_iso,
            "/src/assets/images/hero_driving_ground_1798358810906.jpg",
        ),
    )

    # 2. Enforce EXACTLY 5 fixed simulator vehicles with authentic real-world SI specs
    fixed_vehicles = [
        (
            "scooter",
            "Category K — Scooter",
            "वर्ग K — स्कुटर",
            1.833, 0.697, 1.156, 1.260, 2.0, 106, 28, 38, 2.9, 7.6, "#e8edf2", "two_wheeler",
        ),
        (
            "motorcycle",
            "Category A — Honda Shine Motorcycle",
            "वर्ग A — होन्डा साइन मोटरसाइकल",
            2.046, 0.737, 1.116, 1.285, 2.2, 114, 32, 36, 3.4, 8.0, "#a61b21", "two_wheeler",
        ),
        (
            "car",
            "Category B — Maruti Suzuki Alto 800",
            "वर्ग B — मारुती सुजुकी अल्टो ८००",
            3.445, 1.490, 1.475, 2.360, 4.6, 730, 38, 35, 2.6, 7.4, "#f1f5f9", "four_wheeler",
        ),
        (
            "minibus",
            "Category F — Toyota Hiace",
            "वर्ग F — टोयोटा हाइस",
            5.380, 1.880, 2.285, 3.110, 6.0, 2050, 32, 33, 2.0, 6.2, "#f8fafc", "minibus",
        ),
        (
            "bus",
            "Category G — Bus",
            "वर्ग G — बस",
            9.400, 2.480, 3.100, 4.950, 10.2, 8200, 26, 30, 1.3, 4.8, "#1d4ed8", "bus",
        ),
    ]
    conn.execute(
        "DELETE FROM simulator_vehicles WHERE code NOT IN ('scooter', 'motorcycle', 'car', 'minibus', 'bus')"
    )
    for row in fixed_vehicles:
        conn.execute(
            """
            INSERT INTO simulator_vehicles (
              code, name_en, name_ne, length_m, width_m, height_m, wheelbase_m,
              turning_radius_m, mass_kg, max_speed_kmh, max_steer_deg,
              acceleration_ms2, braking_ms2, color_hex, default_layout_code,
              is_enabled, updated_at_utc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            ON CONFLICT(code) DO UPDATE SET
              name_en=excluded.name_en,
              name_ne=excluded.name_ne,
              length_m=excluded.length_m,
              width_m=excluded.width_m,
              height_m=excluded.height_m,
              wheelbase_m=excluded.wheelbase_m,
              turning_radius_m=excluded.turning_radius_m,
              mass_kg=excluded.mass_kg,
              max_speed_kmh=excluded.max_speed_kmh,
              max_steer_deg=excluded.max_steer_deg,
              acceleration_ms2=excluded.acceleration_ms2,
              braking_ms2=excluded.braking_ms2,
              color_hex=excluded.color_hex,
              default_layout_code=excluded.default_layout_code,
              is_enabled=1,
              updated_at_utc=excluded.updated_at_utc
            """,
            (*row, now_iso),
        )

    conn.execute(
        "INSERT INTO schema_migrations (version, applied_at_utc) VALUES (?, ?)",
        ("004_real_photos_five_vehicles", now_iso),
    )


def log_audit(
    conn: sqlite3.Connection,
    user: dict | None,
    action: str,
    entity_type: str,
    entity_id: str = "",
    summary: str = "",
    ip_address: str = "",
) -> None:
    conn.execute(
        """
        INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, summary, ip_address, created_at_utc)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user["id"] if user else None,
            user["email"] if user else "",
            action[:64],
            entity_type[:64],
            str(entity_id)[:64],
            summary[:300],
            ip_address[:64],
            now_utc_iso(),
        ),
    )
