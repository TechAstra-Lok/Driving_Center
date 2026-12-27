"""Automated unit tests for Python backend: BS calendar, auth/RBAC, CRUD, inquiries, uploads."""
import base64
import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)

import bs_calendar
import db
import server as backend_server


class BackendTestSuite(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmpdir = tempfile.TemporaryDirectory()
        os.environ["DATABASE_PATH"] = os.path.join(cls.tmpdir.name, "test.db")
        os.environ.pop("ADMIN_INITIAL_PASSWORD", None)
        db.init_db()
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), backend_server.APIHandler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.port}"

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.tmpdir.cleanup()

    def _req(self, method, path, body=None, token=None):
        headers = {}
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if token:
            headers["Authorization"] = f"Bearer {token}"
        req = urllib.request.Request(f"{self.base}{path}", data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode("utf-8"))

    def test_01_bs_calendar_roundtrip(self):
        samples = [
            ("2020-04-13", "2077-01-01"),
            ("2024-04-13", "2081-01-01"),
            ("2026-12-27", "2083-09-12"),
            ("2027-01-01", "2083-09-17"),
            ("2030-05-15", "2087-02-01"),
        ]
        for ad_iso, expected_bs in samples:
            res = bs_calendar.ad_to_bs(ad_iso)
            self.assertEqual(res["bs"], expected_bs)
            back = bs_calendar.bs_to_ad(expected_bs)
            self.assertEqual(back["ad"], ad_iso)

    def test_02_public_endpoints(self):
        status, data = self._req("GET", "/api/v1/health")
        self.assertEqual(status, 200)
        self.assertEqual(data["nepal"]["timezone"], "Asia/Kathmandu")

        status, boot = self._req("GET", "/api/v1/site/bootstrap")
        self.assertEqual(status, 200)
        self.assertEqual(boot["data"]["settings"]["phone_primary"], "9817964414")
        self.assertEqual(boot["data"]["settings"]["phone_secondary"], "9842762568")

        status, svcs = self._req("GET", "/api/v1/services")
        self.assertEqual(status, 200)
        codes = [c["code"] for c in svcs["data"]]
        self.assertEqual(codes, ["B", "A/K", "G", "F"])

    def test_03_admin_requires_auth(self):
        status, _ = self._req("GET", "/api/v1/admin/overview")
        self.assertEqual(status, 401)
        status, _ = self._req("POST", "/api/v1/admin/posts", {"title_en": "X"})
        self.assertEqual(status, 401)

    def test_04_setup_and_crud_lifecycle(self):
        status, st = self._req("GET", "/api/v1/auth/status")
        self.assertTrue(st["data"]["needsSetup"])

        status, setup = self._req("POST", "/api/v1/auth/setup", {
            "full_name": "Nanda Kumar Prasai",
            "email": "admin@example.com",
            "password": "StrongTestPassword123!",
        })
        self.assertEqual(status, 201)
        token = setup["data"]["token"]

        # Second setup must be locked
        status, _ = self._req("POST", "/api/v1/auth/setup", {
            "full_name": "Hacker",
            "email": "bad@example.com",
            "password": "StrongTestPassword123!",
        })
        self.assertEqual(status, 403)

        # Create bilingual post using BS date conversion
        status, created = self._req("POST", "/api/v1/admin/posts", {
            "title_en": "Trial Schedule Update",
            "title_ne": "ट्रायल तालिका अपडेट",
            "summary_en": "Check updated timing.",
            "summary_ne": "नयाँ समय हेर्नुहोस्।",
            "content_en": "Details inside.",
            "content_ne": "विस्तृत विवरण।",
            "category_slug": "trial-updates",
            "published_date_bs": "2083-09-12",
            "status": "published",
        }, token=token)
        self.assertEqual(status, 201)
        self.assertEqual(created["data"]["published_date_ad"], "2026-12-27")
        post_id = created["data"]["id"]

        # Update settings
        status, updated = self._req("PUT", "/api/v1/admin/settings", {
            "office_notice_en": "Updated notice",
            "office_notice_ne": "अद्यावधिक सूचना",
        }, token=token)
        self.assertEqual(status, 200)
        self.assertEqual(updated["data"]["office_notice_en"], "Updated notice")

        # Create offer with BS validity
        status, offer = self._req("POST", "/api/v1/admin/offers", {
            "title_en": "Practice Session Package",
            "title_ne": "अभ्यास प्याकेज",
            "description_en": "Inquiry-based package.",
            "description_ne": "सोधपुछमा आधारित प्याकेज।",
            "applicable_category": "B",
            "valid_from_bs": "2083-09-01",
            "valid_until_bs": "2083-09-30",
            "is_active": True,
        }, token=token)
        self.assertEqual(status, 201)
        offer_id = offer["data"]["id"]

        # Cleanup
        self._req("DELETE", f"/api/v1/admin/posts/{post_id}", token=token)
        self._req("DELETE", f"/api/v1/admin/offers/{offer_id}", token=token)

    def test_05_inquiry_validation_and_duplicate_protection(self):
        status, _ = self._req("POST", "/api/v1/inquiries", {"full_name": "A", "mobile": "bad"})
        self.assertEqual(status, 400)

        payload = {
            "full_name": "Sita Gurung",
            "mobile": "9800000001",
            "preferred_language": "ne",
            "category_code": "B",
            "vehicle_type": "Car",
            "message": "Morning batch inquiry",
        }
        status, res1 = self._req("POST", "/api/v1/inquiries", payload)
        self.assertEqual(status, 201)
        self.assertIn("submitted_date_bs", res1["data"])

        status, _ = self._req("POST", "/api/v1/inquiries", payload)
        self.assertEqual(status, 409)

    def test_06_upload_rejects_fake_image(self):
        _, login = self._req("POST", "/api/v1/auth/login", {
            "email": "admin@example.com",
            "password": "StrongTestPassword123!",
        })
        token = login["data"]["token"]
        fake_b64 = base64.b64encode(b"<script>alert(1)</script>not an image").decode("ascii")
        status, _ = self._req("POST", "/api/v1/admin/uploads", {"filename": "evil.png", "data_base64": fake_b64}, token=token)
        self.assertEqual(status, 400)

    def test_07_featured_posts_likhit_and_connected_layouts(self):
        # Featured posts query
        status, feat = self._req("GET", "/api/v1/posts?featured=1&limit=3")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(feat["data"]), 2)
        for p in feat["data"]:
            self.assertEqual(p["is_featured"], 1)

        # DOTM 25-MCQ mock exam sampler
        status, qres = self._req("GET", "/api/v1/likhit/questions?count=25&category=B")
        self.assertEqual(status, 200)
        self.assertEqual(len(qres["data"]), 25)
        self.assertEqual(qres["meta"]["pass_mark"], 60)
        self.assertEqual(qres["meta"]["marks_per_question"], 4)
        for q in qres["data"]:
            self.assertEqual(len(q["options_en"]), 4)
            self.assertEqual(len(q["options_ne"]), 4)
            self.assertIn(q["correct_index"], (0, 1, 2, 3))

        # Submit practice attempt
        status, att = self._req("POST", "/api/v1/likhit/attempts", {
            "category_scope": "B",
            "question_count": 25,
            "correct_count": 18,
            "duration_sec": 420.5,
        })
        self.assertEqual(status, 201)
        self.assertEqual(att["data"]["score"], 72)
        self.assertEqual(att["data"]["passed"], 1)
        self.assertIn("completed_bs_en", att["data"])

        # Admin Likhit CRUD & featured toggle
        _, login = self._req("POST", "/api/v1/auth/login", {
            "email": "admin@example.com",
            "password": "StrongTestPassword123!",
        })
        token = login["data"]["token"]

        status, created_q = self._req("POST", "/api/v1/admin/likhit", {
            "question_en": "Test question about seatbelt?",
            "question_ne": "सिटबेल्ट बारे परीक्षण प्रश्न?",
            "options_en": ["Always wear", "Never wear", "Only highway", "Optional"],
            "options_ne": ["सधैं लगाउने", "नलाउने", "राजमार्गमा मात्र", "ऐच्छिक"],
            "correct_index": 0,
            "topic": "driving_knowledge",
            "category_scope": "ALL",
            "is_active": True,
        }, token=token)
        self.assertEqual(status, 201)
        qid = created_q["data"]["id"]

        status, updated_q = self._req("PUT", f"/api/v1/admin/likhit/{qid}", {
            "question_en": "Test question about seatbelt?",
            "question_ne": "सिटबेल्ट बारे परीक्षण प्रश्न?",
            "options_en": ["Always wear", "Never wear", "Only highway", "Optional"],
            "options_ne": ["सधैं लगाउने", "नलाउने", "राजमार्गमा मात्र", "ऐच्छिक"],
            "correct_index": 0,
            "topic": "vehicle_rules",
            "category_scope": "ALL",
            "is_active": True,
        }, token=token)
        self.assertEqual(status, 200)
        self.assertEqual(updated_q["data"]["id"], qid)

        status, _ = self._req("DELETE", f"/api/v1/admin/likhit/{qid}", token=token)
        self.assertEqual(status, 200)

        # Simulator connected loop layouts from official PDF
        status, sim = self._req("GET", "/api/v1/simulator/config")
        self.assertEqual(status, 200)
        layouts = {l["code"]: l for l in sim["data"]["layouts"]}
        self.assertEqual(layouts["two_wheeler"]["config"]["circuitStyle"], "connected_loop")
        self.assertEqual(layouts["four_wheeler"]["config"]["circuitStyle"], "connected_loop")
        self.assertEqual(layouts["two_wheeler"]["config"]["ramp"]["flat"], 3.0)
        self.assertEqual(layouts["four_wheeler"]["config"]["ramp"]["flat"], 6.0)
        self.assertEqual(len(sim["data"]["levels"]), 11)

    def test_08_addendum_features(self):
        # Verify 102 seeded verified bilingual questions and page-67 rules
        status, meta = self._req("GET", "/api/v1/likhit/meta")
        self.assertEqual(status, 200)
        self.assertGreaterEqual(meta["data"]["total_verified"], 100)
        rules_by_cat = meta["data"]["rules"]
        self.assertEqual(rules_by_cat["B"]["question_count"], 25)
        self.assertEqual(rules_by_cat["B"]["marks_per_question"], 4)
        self.assertEqual(rules_by_cat["B"]["pass_mark"], 60)
        self.assertEqual(rules_by_cat["B"]["time_limit_sec"], 1800)

        # Verify client_uuid deduplication on attempts
        uuid_key = "test-uuid-dedup-001"
        s1, a1 = self._req("POST", "/api/v1/likhit/attempts", {
            "category_scope": "B",
            "mode": "mock",
            "question_count": 25,
            "correct_count": 20,
            "duration_sec": 300,
            "wrong_ids": [1, 2],
            "client_uuid": uuid_key,
        })
        self.assertEqual(s1, 201)
        s2, a2 = self._req("POST", "/api/v1/likhit/attempts", {
            "category_scope": "B",
            "mode": "mock",
            "question_count": 25,
            "correct_count": 20,
            "duration_sec": 300,
            "wrong_ids": [1, 2],
            "client_uuid": uuid_key,
        })
        self.assertEqual(s2, 200)
        self.assertTrue(a2["data"].get("deduplicated"))
        self.assertEqual(a1["data"]["id"], a2["data"]["id"])

        # Login as admin
        _, login = self._req("POST", "/api/v1/auth/login", {
            "email": "admin@example.com",
            "password": "StrongTestPassword123!",
        })
        token = login["data"]["token"]

        # Featured post ordering + future scheduling + expiration filtering
        s_o1, p_ord1 = self._req("POST", "/api/v1/admin/posts", {
            "title_en": "Ordered First Notice",
            "title_ne": "पहिलो सूचना",
            "content_en": "Top ordered post.",
            "category_slug": "training-announcements",
            "status": "published",
            "is_featured": True,
            "featured_order": 0,
            "published_date_ad": "2026-12-27",
        }, token=token)
        self.assertEqual(s_o1, 201)
        s_pf, p_future = self._req("POST", "/api/v1/admin/posts", {
            "title_en": "Future Scheduled Notice",
            "content_en": "Should stay hidden.",
            "category_slug": "training-announcements",
            "status": "published",
            "is_featured": True,
            "featured_order": 0,
            "publish_at_ad": "2032-01-01",
            "published_date_ad": "2026-12-27",
        }, token=token)
        self.assertEqual(s_pf, 201)
        s_pe, p_exp = self._req("POST", "/api/v1/admin/posts", {
            "title_en": "Expired Notice",
            "content_en": "Should stay hidden.",
            "category_slug": "training-announcements",
            "status": "published",
            "is_featured": True,
            "featured_order": 0,
            "expire_at_ad": "2020-01-01",
            "published_date_ad": "2020-01-01",
        }, token=token)
        self.assertEqual(s_pe, 201)
        _, pub_feat = self._req("GET", "/api/v1/posts?featured=1&limit=6")
        titles = [p["title_en"] for p in pub_feat["data"]]
        self.assertEqual(titles[0], "Ordered First Notice")
        self.assertNotIn("Future Scheduled Notice", titles)
        self.assertNotIn("Expired Notice", titles)
        self._req("DELETE", f"/api/v1/admin/posts/{p_ord1['data']['id']}", token=token)
        self._req("DELETE", f"/api/v1/admin/posts/{p_future['data']['id']}", token=token)
        self._req("DELETE", f"/api/v1/admin/posts/{p_exp['data']['id']}", token=token)

        # featured_posts_limit setting
        s_lim, lim_res = self._req("PUT", "/api/v1/admin/settings", {"featured_posts_limit": 5}, token=token)
        self.assertEqual(s_lim, 200)
        self.assertEqual(int(lim_res["data"]["featured_posts_limit"]), 5)

        # Pending review question must not appear in public exam bank
        _, pend = self._req("POST", "/api/v1/admin/likhit", {
            "question_en": "UNIQUE_PENDING_REVIEW_PROMPT_999?",
            "question_ne": "समीक्षामा रहेको प्रश्न?",
            "options_en": ["A", "B", "C", "D"],
            "options_ne": ["क", "ख", "ग", "घ"],
            "correct_index": 0,
            "topic": "driving_knowledge",
            "verification_status": "pending_review",
            "is_active": True,
        }, token=token)
        _, bank = self._req("GET", "/api/v1/likhit/questions?mode=bank&count=150")
        bank_prompts = [q["question_en"] for q in bank["data"]]
        self.assertNotIn("UNIQUE_PENDING_REVIEW_PROMPT_999?", bank_prompts)
        self._req("DELETE", f"/api/v1/admin/likhit/{pend['data']['id']}", token=token)

        # Likhit Export + Import
        s_exp, exp_res = self._req("GET", "/api/v1/admin/likhit/export", token=token)
        self.assertEqual(s_exp, 200)
        self.assertGreaterEqual(len(exp_res["data"]["questions"]), 100)

        s_imp, imp_res = self._req("POST", "/api/v1/admin/likhit/import", {
            "questions": [{
                "question_en": "IMPORTED_TEST_QUESTION_777?",
                "question_ne": "आयात परीक्षण प्रश्न?",
                "options_en": ["One", "Two", "Three", "Four"],
                "options_ne": ["एक", "दुई", "तीन", "चार"],
                "correct_index": 1,
                "topic": "technical",
                "difficulty": "easy",
                "source_ref": "Unit Test",
                "verification_status": "verified",
            }]
        }, token=token)
        self.assertEqual(s_imp, 200)
        self.assertEqual(imp_res["data"]["inserted"], 1)

        # Clean up imported question
        _, all_q = self._req("GET", "/api/v1/admin/likhit", token=token)
        for q in all_q["data"]:
            if q["question_en"] == "IMPORTED_TEST_QUESTION_777?":
                self._req("DELETE", f"/api/v1/admin/likhit/{q['id']}", token=token)

        # Simulator vehicles & levels PUT — exact 5 fixed vehicles required
        _, sim_cfg = self._req("GET", "/api/v1/simulator/config")
        sim_codes = {v["code"]: v for v in sim_cfg["data"]["vehicles"]}
        self.assertEqual(set(sim_codes.keys()), {"scooter", "motorcycle", "car", "minibus", "bus"})
        self.assertIn("Alto 800", sim_codes["car"]["name_en"])
        self.assertIn("Honda Shine", sim_codes["motorcycle"]["name_en"])
        self.assertIn("Scooter", sim_codes["scooter"]["name_en"])
        self.assertIn("Toyota Hiace", sim_codes["minibus"]["name_en"])
        self.assertIn("Bus", sim_codes["bus"]["name_en"])
        self.assertLess(sim_codes["scooter"]["mass_kg"], sim_codes["motorcycle"]["mass_kg"])
        self.assertLess(sim_codes["car"]["mass_kg"], sim_codes["minibus"]["mass_kg"])
        self.assertLess(sim_codes["minibus"]["mass_kg"], sim_codes["bus"]["mass_kg"])

        sv, _ = self._req("PUT", "/api/v1/admin/simulator/vehicles/car", {
            "name_en": "Category B — Maruti Suzuki Alto 800",
            "name_ne": "वर्ग B — मारुती सुजुकी अल्टो ८००",
            "max_speed_kmh": 38,
            "max_steer_deg": 35,
            "acceleration_ms2": 2.6,
            "braking_ms2": 7.4,
            "turning_radius_m": 4.6,
            "is_enabled": True,
        }, token=token)
        self.assertEqual(sv, 200)

        sl, _ = self._req("PUT", "/api/v1/admin/simulator/levels/parallel_parking", {
            "name_en": "Parallel Parking Challenge",
            "name_ne": "प्यारलल पार्किङ चुनौती",
            "params": {"parkType": "parallel", "bayLength": 6.5, "bayWidth": 2.4, "holdSec": 2.0},
            "is_enabled": True,
            "sort_order": 2,
        }, token=token)
        self.assertEqual(sl, 200)


if __name__ == "__main__":
    unittest.main()

