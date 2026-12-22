"""
A fake `garminconnect` for end-to-end tests: the same `Garmin` surface that
packages/garmin/main.py calls, answering from deterministic synthetic data
for an account whose device data starts on DEVICE_START and runs to today.
Days before that answer the way Garmin does for days without data (fields
null, or None). Its activities cover several sports, one of them a type Tillia
has no kind for, each with details that suit it.

Every call is appended to $FAKE_GARMIN_LOG as
"<method> <args...>", one line each: "login" for a sign-in from saved tokens,
"password_login" for one with the password.

$FAKE_GARMIN_CONTROL names an optional JSON file, read on every call, that
makes Garmin misbehave: {"password": "x"} refuses any other password,
{"revoked_at": <unix seconds>} ends sessions issued before then, and
{"fail": "auth" | "rate_limit" | "network"} fails every real call, and
{"fail": "<method>"} only that one. get_full_name is cached by the library, so
none of these reach it.
"""

import json
import os
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

DEVICE_START = date(2023, 3, 1)
LOG = os.environ.get("FAKE_GARMIN_LOG")
PAGE = 20
CONTROL = os.environ.get("FAKE_GARMIN_CONTROL")


def _log(method: str, *args) -> None:
    if LOG:
        with open(LOG, "a") as f:
            f.write(" ".join([method, *map(str, args)]) + "\n")


def _control() -> dict:
    if CONTROL and os.path.exists(CONTROL):
        return json.loads(Path(CONTROL).read_text())
    return {}


def _day(text: str) -> date:
    return date.fromisoformat(text)


def _has_data(day: date) -> bool:
    return DEVICE_START <= day <= date.today()


def _n(day: date, salt: int, low: int, high: int) -> int:
    """A deterministic number in [low, high] for a day."""
    h = (day.toordinal() * 2654435761 + salt * 40503) & 0xFFFFFFFF
    return low + h % (high - low + 1)


def _ms(moment: datetime) -> int:
    return int(moment.replace(tzinfo=timezone.utc).timestamp() * 1000)


def _gmt(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M:%S.0")


class GarminConnectAuthenticationError(Exception):
    pass


class GarminConnectConnectionError(Exception):
    pass


class GarminConnectTooManyRequestsError(Exception):
    pass


class GarminConnectNotFoundError(GarminConnectConnectionError):
    pass


# Sports recorded outdoors: they alone have a route, elevation and weather.
OUTDOOR = {"running", "trail_running", "road_biking", "hiking"}
RUNS = {"running", "treadmill_running", "trail_running"}
RIDES = {"road_biking", "indoor_cycling"}


def _session(day: date, n: int, key: str, name: str) -> dict:
    """One activity, its distance and speed agreeing with its duration."""
    start = datetime(day.year, day.month, day.day, 7, _n(day, n, 0, 59))
    duration = float(_n(day, n + 1, 1500, 5400))
    speed = None
    if key in RUNS:
        speed = _n(day, n + 5, 260, 320) / 100
    elif key in RIDES:
        speed = _n(day, n + 5, 700, 800) / 100
    elif key == "hiking":
        duration = float(_n(day, n + 1, 5400, 18000))
        speed = _n(day, n + 5, 100, 140) / 100
    elif key == "lap_swimming":
        speed = _n(day, n + 5, 85, 95) / 100
        duration = round(_n(day, n + 7, 1000, 3000) / speed)
    item: dict = {
        "activityId": 10_000_000_000 + n,
        "activityName": f"{name} {day.isoformat()}",
        "activityType": {"typeKey": key},
        "startTimeLocal": start.strftime("%Y-%m-%d %H:%M:%S"),
        "startTimeGMT": (start - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S"),
        "duration": duration,
        "elapsedDuration": duration + 30,
        "movingDuration": duration - 20,
        "calories": float(_n(day, n + 2, 150, 900)),
        "averageHR": float(_n(day, n + 3, 110, 160)),
        "maxHR": float(_n(day, n + 4, 165, 190)),
    }
    # Garmin has no load for some sessions: here every hike and about one
    # strength session in five.
    unscored = key == "hiking" or (key == "strength_training" and _n(day, 30, 0, 4) == 0)
    if not unscored:
        item["activityTrainingLoad"] = float(_n(day, n + 8, 30, 180))
    if key == "strength_training":
        item.update(distance=0.0, totalSets=12, activeSets=10, totalReps=100)
    if speed is not None:
        item.update(distance=round(speed * (duration - 20), 1), averageSpeed=speed)
    if key in OUTDOOR:
        item.update(
            elevationGain=float(_n(day, n + 6, 5, 300)),
            startLatitude=51.5,
            startLongitude=-0.1,
            hasPolyline=True,
        )
    if key in RIDES:
        power = float(_n(day, n + 9, 140, 220))
        item.update(
            averageBikingCadenceInRevPerMinute=float(_n(day, n + 10, 75, 95)),
            maxBikingCadenceInRevPerMinute=float(_n(day, n + 11, 100, 120)),
            avgPower=power,
            normPower=power + 15,
            maxPower=power * 3,
        )
    if key == "lap_swimming":
        item.update(
            averageSwimCadenceInStrokesPerMinute=float(_n(day, n + 10, 24, 32)),
            maxSwimCadenceInStrokesPerMinute=float(_n(day, n + 11, 33, 40)),
        )
    return item


def _reach_garmin(method: str) -> None:
    fail = _control().get("fail")
    if fail == "auth":
        raise GarminConnectAuthenticationError("401 Unauthorized")
    if fail == "rate_limit":
        raise GarminConnectTooManyRequestsError("429 Too Many Requests")
    if fail in ("network", method):
        raise GarminConnectConnectionError("network unreachable")


def _check_session(issued_at: float) -> None:
    revoked_at = _control().get("revoked_at")
    if revoked_at is not None and issued_at < revoked_at:
        raise GarminConnectAuthenticationError("401 Unauthorized")


def _activities() -> list[dict]:
    """Each week from DEVICE_START: a run, a strength session, a long run or
    trail run, a ride (road and indoor in turn) and a swim; a hike every other
    week; and on each month's first Friday underwater hockey, a type Tillia
    doesn't list."""
    out: list[dict] = []
    n = 0
    week = DEVICE_START - timedelta(days=DEVICE_START.weekday())
    while week <= date.today():
        w = (week - DEVICE_START).days // 7
        plan = [
            (0, "treadmill_running" if w % 3 == 0 else "running", "Run"),
            (1, "road_biking" if w % 2 == 0 else "indoor_cycling", "Ride"),
            (2, "strength_training", "Strength"),
            (3, "lap_swimming", "Swim"),
            (4, "underwater_hockey", "Underwater hockey"),
            (5, "trail_running" if w % 2 == 0 else "running", "Long run"),
        ]
        if w % 2 == 0:
            plan.append((6, "hiking", "Hike"))
        for offset, key, name in plan:
            day = week + timedelta(days=offset)
            if not _has_data(day) or (key == "underwater_hockey" and day.day > 7):
                continue
            n += 1
            out.append(_session(day, n, key, name))
        week += timedelta(days=7)
    return out


def _activity(activity_id) -> dict:
    for item in _activities():
        if str(item["activityId"]) == str(activity_id):
            return item
    raise GarminConnectConnectionError("404 Not Found")


class Garmin:
    def __init__(self, email=None, password=None, *args, **kwargs):
        self.email = email
        self.password = password
        self.issued_at = 0.0

    def login(self, tokenstore=None):
        """Saved tokens first, then the password, as the library does. They are
        a file in the folder, so deleting the folder ends the session."""
        token = Path(tokenstore) / "garmin_tokens.json" if tokenstore else None
        if token and token.exists():
            _log("login")
            _reach_garmin("login")
            saved = json.loads(token.read_text())
            _check_session(saved["issued_at"])
            self.email, self.issued_at = saved["email"], saved["issued_at"]
            return None, None
        if not self.email or not self.password:
            raise GarminConnectAuthenticationError("no saved tokens")
        _log("password_login")
        _reach_garmin("password_login")
        if self.password != _control().get("password", self.password):
            raise GarminConnectAuthenticationError("401 Unauthorized")
        self.issued_at = time.time()
        if token:
            token.parent.mkdir(parents=True, exist_ok=True)
            token.write_text(
                json.dumps({"email": self.email, "issued_at": self.issued_at})
            )
        return None, None

    def _call(self, method: str, *args) -> None:
        _log(method, *args)
        _reach_garmin(method)
        _check_session(self.issued_at)

    def get_full_name(self):
        _log("get_full_name")
        return "Fake Runner"

    def get_user_profile(self):
        self._call("get_user_profile")
        return {"userData": {"measurementSystem": "metric"}}

    def get_sleep_data(self, cdate: str):
        self._call("get_sleep_data", cdate)
        day = _day(cdate)
        if not _has_data(day):
            # What Garmin answers for a day the watch didn't exist.
            return {
                "dailySleepDTO": {
                    "calendarDate": cdate,
                    "sleepTimeSeconds": None,
                    "sleepStartTimestampGMT": None,
                    "sleepEndTimestampGMT": None,
                    "sleepScores": None,
                },
                "sleepLevels": None,
                "sleepHeartRate": None,
            }
        deep = _n(day, 1, 3600, 6000)
        light = _n(day, 2, 12000, 16000)
        rem = _n(day, 3, 4000, 7000)
        awake = _n(day, 4, 600, 1800)
        total = deep + light + rem
        start = datetime(day.year, day.month, day.day) - timedelta(hours=1)
        end = start + timedelta(seconds=total + awake)
        quality = ["POOR", "FAIR", "GOOD", "EXCELLENT"][_n(day, 5, 0, 3)]
        levels = []
        cursor = start
        for level, secs in ((1, light), (0, deep), (2, rem), (3, awake)):
            nxt = cursor + timedelta(seconds=secs)
            levels.append(
                {
                    "startGMT": _gmt(cursor),
                    "endGMT": _gmt(nxt),
                    "activityLevel": level,
                }
            )
            cursor = nxt
        return {
            "dailySleepDTO": {
                "calendarDate": cdate,
                "sleepTimeSeconds": total,
                "deepSleepSeconds": deep,
                "lightSleepSeconds": light,
                "remSleepSeconds": rem,
                "awakeSleepSeconds": awake,
                "awakeCount": _n(day, 6, 0, 5),
                "sleepStartTimestampGMT": _ms(start),
                "sleepEndTimestampGMT": _ms(end),
                "sleepStartTimestampLocal": _ms(start) + 3600_000,
                "sleepScores": {
                    "overall": {"value": _n(day, 7, 55, 95), "qualifierKey": quality},
                    "lightPercentage": {"value": 55, "qualifierKey": "GOOD"},
                    "deepPercentage": {"value": 20, "qualifierKey": "GOOD"},
                    "remPercentage": {"value": 25, "qualifierKey": "GOOD"},
                },
            },
            "sleepLevels": levels,
            "sleepHeartRate": [
                {"startGMT": _ms(start) + i * 3600_000, "value": _n(day, 8 + i, 45, 60)}
                for i in range(6)
            ],
        }

    def get_heart_rates(self, cdate: str):
        self._call("get_heart_rates", cdate)
        day = _day(cdate)
        if not _has_data(day):
            return {
                "calendarDate": cdate,
                "restingHeartRate": None,
                "maxHeartRate": None,
                "minHeartRate": None,
                "heartRateValues": None,
            }
        midnight = datetime(day.year, day.month, day.day)
        # Hourly rather than every two minutes: the importer inserts each
        # reading one by one, and years of 720 a day would take hours.
        values = [
            [_ms(midnight + timedelta(hours=h)), _n(day, 20 + h, 50, 150)]
            for h in range(24)
        ]
        return {
            "calendarDate": cdate,
            "restingHeartRate": _n(day, 9, 48, 62),
            "maxHeartRate": _n(day, 10, 150, 185),
            "minHeartRate": _n(day, 11, 40, 47),
            "heartRateValues": values,
        }

    def get_hrv_data(self, cdate: str):
        self._call("get_hrv_data", cdate)
        day = _day(cdate)
        if not _has_data(day):
            return None
        night = datetime(day.year, day.month, day.day, 2)
        return {
            "hrvSummary": {
                "calendarDate": cdate,
                "lastNightAvg": _n(day, 12, 35, 80),
                "baseline": {
                    "lowUpper": 40,
                    "balancedLow": 45,
                    "balancedUpper": 70,
                    "markerValue": 0.5,
                },
            },
            "hrvReadings": [
                {
                    "hrvValue": _n(day, 13 + i, 30, 90),
                    "readingTimeGMT": _gmt(night + timedelta(minutes=5 * i)),
                    "readingTimeLocal": _gmt(night + timedelta(minutes=5 * i, hours=1)),
                }
                for i in range(3)
            ],
        }

    def get_all_day_stress(self, cdate: str):
        self._call("get_all_day_stress", cdate)
        day = _day(cdate)
        return {
            "calendarDate": cdate,
            "avgStressLevel": _n(day, 14, 15, 60) if _has_data(day) else None,
            "maxStressLevel": _n(day, 15, 60, 99) if _has_data(day) else None,
        }

    def get_spo2_data(self, cdate: str):
        self._call("get_spo2_data", cdate)
        day = _day(cdate)
        return {
            "calendarDate": cdate,
            "avgSleepSpO2": _n(day, 16, 92, 98) if _has_data(day) else None,
        }

    def get_respiration_data(self, cdate: str):
        self._call("get_respiration_data", cdate)
        day = _day(cdate)
        return {
            "calendarDate": cdate,
            "avgSleepRespirationValue": (
                float(_n(day, 17, 12, 17)) if _has_data(day) else None
            ),
        }

    def get_user_summary(self, cdate: str):
        self._call("get_user_summary", cdate)
        day = _day(cdate)
        if not _has_data(day):
            return {
                "calendarDate": cdate,
                "totalSteps": None,
                "moderateIntensityMinutes": None,
                "vigorousIntensityMinutes": None,
                "bodyBatteryHighestValue": None,
                "bodyBatteryLowestValue": None,
                "totalKilocalories": None,
                "activeKilocalories": None,
                "bmrKilocalories": None,
            }
        bmr = _n(day, 18, 1500, 1800)
        active = _n(day, 19, 300, 1200)
        return {
            "calendarDate": cdate,
            "totalSteps": _n(day, 20, 2000, 20000),
            "moderateIntensityMinutes": _n(day, 21, 0, 60),
            "vigorousIntensityMinutes": _n(day, 22, 0, 40),
            "bodyBatteryHighestValue": _n(day, 23, 70, 100),
            "bodyBatteryLowestValue": _n(day, 24, 5, 30),
            "totalKilocalories": bmr + active,
            "activeKilocalories": active,
            "bmrKilocalories": bmr,
        }

    def get_body_battery(self, startdate: str, enddate: str | None = None):
        self._call("get_body_battery", startdate, enddate)
        out = []
        day = _day(startdate)
        last = _day(enddate or startdate)
        while day <= last:
            has = _has_data(day)
            out.append(
                {
                    "date": day.isoformat(),
                    "charged": _n(day, 25, 30, 80) if has else None,
                    "drained": _n(day, 26, 30, 80) if has else None,
                }
            )
            day += timedelta(days=1)
        return out

    def get_activities_by_date(
        self, startdate, enddate=None, activitytype=None, sortorder=None
    ):
        """Pages 20 at a time and returns the whole list, like the library."""
        self._call("get_activities_by_date", startdate, enddate, activitytype, sortorder)
        start = _day(startdate)
        end = _day(enddate) if enddate else date.today()
        matching = [
            a
            for a in _activities()
            if start <= _day(a["startTimeLocal"][:10]) <= end
            and _matches(a["activityType"]["typeKey"], activitytype)
        ]
        matching.sort(
            key=lambda a: a["startTimeLocal"], reverse=sortorder != "asc"
        )
        result: list[dict] = []
        for i in range(0, len(matching), PAGE):
            _log("get_activities_by_date.page", i)
            result.extend(matching[i : i + PAGE])
        return result

    def get_activity(self, activity_id):
        _log("get_activity", activity_id)
        return _activity(activity_id)

    def get_activity_details(self, activity_id, *args, **kwargs):
        _log("get_activity_details", activity_id)
        item = _activity(activity_id)
        key = item["activityType"]["typeKey"]
        start = datetime.strptime(item["startTimeGMT"], "%Y-%m-%d %H:%M:%S")
        points = 60
        step = item["duration"] / points
        speed = item.get("averageSpeed")
        columns: dict = {
            "directTimestamp": lambda i: _ms(start + timedelta(seconds=i * step)),
            "directHeartRate": lambda i: item["averageHR"] + i % 7 - 3,
        }
        if speed is not None:
            columns["sumDistance"] = lambda i: round(speed * i * step, 1)
            columns["directSpeed"] = lambda i: speed
        if key in OUTDOOR:
            columns["directElevation"] = lambda i: 20.0 + i % 10
        if key in RUNS:
            columns["directRunCadence"] = lambda i: 84 + i % 4
        if key in RIDES:
            columns["directBikeCadence"] = lambda i: (
                item["averageBikingCadenceInRevPerMinute"] + i % 5 - 2
            )
            columns["directPower"] = lambda i: item["avgPower"] + i % 11 - 5
        if key == "lap_swimming":
            columns["directSwimCadence"] = lambda i: (
                item["averageSwimCadenceInStrokesPerMinute"] + i % 3 - 1
            )
        route = (
            [
                {"lat": 51.5 + i / 2000, "lon": -0.1 + i / 3000, "altitude": 20.0}
                for i in range(points)
            ]
            if key in OUTDOOR
            else []
        )
        return {
            "activityId": item["activityId"],
            "metricDescriptors": [
                {"key": name, "metricsIndex": i} for i, name in enumerate(columns)
            ],
            "activityDetailMetrics": [
                {"metrics": [value(i) for value in columns.values()]}
                for i in range(points)
            ],
            "geoPolylineDTO": {"polyline": route},
        }

    def get_activity_splits(self, activity_id):
        _log("get_activity_splits", activity_id)
        item = _activity(activity_id)
        lap = {
            "lapIndex": 1,
            "startTimeGMT": item["startTimeGMT"],
            "distance": item.get("distance"),
            "duration": item["duration"],
            "movingDuration": item["movingDuration"],
            "averageSpeed": item.get("averageSpeed"),
            "averageHR": item["averageHR"],
            "maxHR": item["maxHR"],
            "averageBikeCadence": item.get("averageBikingCadenceInRevPerMinute"),
            "averageSwimCadence": item.get("averageSwimCadenceInStrokesPerMinute"),
            "averagePower": item.get("avgPower"),
        }
        return {"lapDTOs": [lap]}

    def get_activity_weather(self, activity_id):
        _log("get_activity_weather", activity_id)
        if _activity(activity_id)["activityType"]["typeKey"] not in OUTDOOR:
            return None
        return {"temp": 59, "relativeHumidity": 70, "windSpeed": 6}

    def get_activity_hr_in_timezones(self, activity_id):
        _log("get_activity_hr_in_timezones", activity_id)
        each = _activity(activity_id)["duration"] / 5
        return [
            {"zoneNumber": z, "secsInZone": each, "zoneLowBoundary": 80 + 20 * z}
            for z in range(1, 6)
        ]

    def get_activity_power_in_timezones(self, activity_id):
        _log("get_activity_power_in_timezones", activity_id)
        item = _activity(activity_id)
        if item["activityType"]["typeKey"] not in RIDES:
            return None
        return [
            {"zoneNumber": z, "secsInZone": item["duration"] / 5, "zoneLowBoundary": 60 * z}
            for z in range(1, 6)
        ]

    def get_activity_exercise_sets(self, activity_id):
        _log("get_activity_exercise_sets", activity_id)
        if _activity(activity_id)["activityType"]["typeKey"] != "strength_training":
            return None
        return {
            "exerciseSets": [
                {
                    "setType": "ACTIVE",
                    "exercises": [{"category": "SQUAT", "name": None}],
                    "repetitionCount": 10,
                    "weight": 60000,
                    "duration": 40.0,
                }
                for _ in range(10)
            ]
        }


_PARENTS = {
    "running": {"running", "trail_running", "treadmill_running"},
    "fitness_equipment": {"strength_training"},
    "cycling": {"cycling"},
}


def _matches(type_key: str, filter_: str | None) -> bool:
    if not filter_:
        return True
    if filter_ == "strength_training":
        # Garmin refuses a child type as a filter.
        raise GarminConnectConnectionError("400 Bad Request")
    return type_key in _PARENTS.get(filter_, {filter_})
