"""Sign-in and token keeping, against the real garminconnect exceptions with a
fake Garmin: what must never happen is a password login (Garmin rate-limits
and flags them) or a lost token over a passing failure."""

import json
import logging
import shutil
import tempfile
import threading
import unittest
from http.server import HTTPServer
from pathlib import Path
from unittest import mock
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from garminconnect import (
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)

import main

EMAIL = "runner@example.com"
PASSING_FAILURES = (
    GarminConnectTooManyRequestsError("429"),
    GarminConnectConnectionError("network down"),
)


class FakeGarmin:
    """Tokens are a file in the folder, as in the library. The class attributes
    set what Garmin answers next."""

    password = "right"
    load_error: Exception | None = None
    profile_error: Exception | None = None
    password_error: Exception | None = None
    password_logins = 0

    def __init__(self, email=None, password=None):
        self.email = email
        self.secret = password

    def login(self, folder):
        token = Path(folder) / "garmin_tokens.json"
        if token.exists():
            if FakeGarmin.load_error:
                raise FakeGarmin.load_error
            return
        if not self.secret:
            raise GarminConnectAuthenticationError("Username and password are required")
        FakeGarmin.password_logins += 1
        if FakeGarmin.password_error:
            raise FakeGarmin.password_error
        if self.secret != FakeGarmin.password:
            raise GarminConnectAuthenticationError("wrong password")
        token.write_text(f"token {FakeGarmin.password_logins}")

    def get_full_name(self):
        return "Fake Runner"  # cached by the library: answers for a dead session

    def get_user_profile(self):
        if FakeGarmin.profile_error:
            raise FakeGarmin.profile_error
        return {}


class Base(unittest.TestCase):
    def setUp(self):
        logging.disable(logging.CRITICAL)
        self.addCleanup(logging.disable, logging.NOTSET)
        store = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, store)
        for patch in (
            mock.patch.object(main.config, "tokenstore", store),
            mock.patch.object(main.config, "admin_key", "key"),
            mock.patch.object(main, "Garmin", FakeGarmin),
            mock.patch.dict(main.sessions, clear=True),
            mock.patch.multiple(
                FakeGarmin,
                load_error=None,
                profile_error=None,
                password_error=None,
                password_logins=0,
            ),
        ):
            patch.start()
            self.addCleanup(patch.stop)
        self.accounts = Path(store) / "accounts"

    def connect(self, account="a1"):
        main.login(account, EMAIL, "right")
        FakeGarmin.password_logins = 0

    def files(self):
        return {
            str(p.relative_to(self.accounts)): p.read_bytes()
            for p in self.accounts.rglob("*")
            if p.is_file()
        }


class Login(Base):
    def test_only_a_revoked_session_gets_a_password_login(self):
        self.connect()
        main.login("a1", EMAIL, "right")
        self.assertEqual(FakeGarmin.password_logins, 0)
        FakeGarmin.profile_error = GarminConnectAuthenticationError("revoked")
        main.login("a1", EMAIL, "right")
        self.assertEqual(FakeGarmin.password_logins, 1)

    def test_passing_failure_on_liveness_call_keeps_tokens(self):
        self.connect()
        before = self.files()
        for error in PASSING_FAILURES:
            with self.subTest(error=error):
                FakeGarmin.profile_error = error
                with self.assertRaises(type(error)):
                    main.login("a1", EMAIL, "right")
                self.assertEqual(FakeGarmin.password_logins, 0)
                self.assertEqual(self.files(), before)

    def test_passing_failure_loading_tokens_keeps_tokens(self):
        self.connect()
        before = self.files()
        for error in PASSING_FAILURES:
            with self.subTest(error=error):
                main.sessions.clear()  # as after a restart
                FakeGarmin.load_error = error
                with self.assertRaises(type(error)):
                    main.login("a1", EMAIL, "right")
                self.assertEqual(FakeGarmin.password_logins, 0)
                self.assertEqual(self.files(), before)

    def test_failed_password_login_puts_old_tokens_back(self):
        self.connect()
        before = self.files()
        FakeGarmin.profile_error = GarminConnectAuthenticationError("revoked")
        FakeGarmin.password_error = GarminConnectTooManyRequestsError("429")
        with self.assertRaises(GarminConnectTooManyRequestsError):
            main.login("a1", EMAIL, "right")
        self.assertEqual(self.files(), before)

    def test_fresh_checks_the_password_and_failing_keeps_the_session(self):
        self.connect()
        before = self.files()
        session = main.sessions["a1"]
        with self.assertRaises(GarminConnectAuthenticationError):
            main.login("a1", EMAIL, "wrong", fresh=True)
        self.assertEqual(FakeGarmin.password_logins, 1)
        self.assertIs(main.sessions["a1"], session)
        self.assertEqual(self.files(), before)

        main.login("a1", EMAIL, "right", fresh=True)
        self.assertIsNot(main.sessions["a1"], session)
        self.assertNotEqual(self.files(), before)
        self.assertFalse((self.accounts / "a1.old").exists())

    def test_marker_is_not_the_email(self):
        self.connect()
        self.assertNotIn(EMAIL, (self.accounts / "a1.email").read_text())

    def test_plaintext_marker_matches_without_login_and_is_rewritten(self):
        self.connect()
        marker = self.accounts / "a1.email"
        marker.write_text(EMAIL)
        main.login("a1", EMAIL, "right")
        self.assertEqual(FakeGarmin.password_logins, 0)
        self.assertNotIn(EMAIL, marker.read_text())


class Endpoints(Base):
    def setUp(self):
        super().setUp()
        server = HTTPServer(("127.0.0.1", 0), main.GarminHandler)
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.url = f"http://127.0.0.1:{server.server_address[1]}"

    def call(self, method, path, account=None, body=None, key="key"):
        headers = {"X-API-Key": key}
        if account:
            headers["X-Garmin-Account"] = account
        data = None if body is None else json.dumps(body).encode()
        request = Request(self.url + path, data, headers, method=method)
        try:
            with urlopen(request) as response:
                return response.status, json.load(response)
        except HTTPError as e:
            with e:
                return e.code, json.load(e)

    def update(self, password="right", **extra):
        body = {"account": "a1", "email": EMAIL, "password": password, **extra}
        return self.call("POST", "/update-credentials", body=body)

    def test_error_status_says_what_went_wrong(self):
        self.assertEqual(self.update("wrong")[0], 401)
        for error, status in zip(PASSING_FAILURES, (429, 502)):
            FakeGarmin.password_error = error
            code, body = self.update()
            self.assertEqual(code, status)
            self.assertIn("error", body)

    def test_fresh_in_the_body_checks_the_password(self):
        self.assertEqual(self.update()[0], 200)
        self.assertEqual(self.update("wrong")[0], 200)
        self.assertEqual(self.update("wrong", fresh=True)[0], 401)

    def test_delete_forgets_that_account_only(self):
        self.connect("a1")
        others = {"a2.email", "a2/garmin_tokens.json"}
        self.connect("a2")
        (self.accounts / "a1.old").mkdir()
        deleted = (200, {"status": "deleted"})
        self.assertEqual(self.call("DELETE", "/account", "a1"), deleted)
        self.assertEqual(set(self.files()), others)
        self.assertFalse((self.accounts / "a1").exists())
        self.assertFalse((self.accounts / "a1.old").exists())
        self.assertEqual(set(main.sessions), {"a2"})
        # Again, with nothing left.
        self.assertEqual(self.call("DELETE", "/account", "a1"), deleted)

    def test_delete_needs_the_key(self):
        self.connect()
        before = self.files()
        self.assertEqual(self.call("DELETE", "/account", "a1", key="no")[0], 401)
        self.assertEqual(self.files(), before)


if __name__ == "__main__":
    unittest.main()
