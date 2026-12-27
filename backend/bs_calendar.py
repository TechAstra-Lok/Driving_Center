"""Verified Bikram Sambat (BS) <-> Gregorian (AD) converter anchored to Asia/Kathmandu.

Reads the exact month-length lookup table exported from the npm `nepali-date-converter`
package into `backend/data/bs_calendar_table.json` so frontend and backend produce
100% identical conversions across 2000 BS – 2090 BS.
"""
from __future__ import annotations

import datetime as dt
import json
import os
from functools import lru_cache
from zoneinfo import ZoneInfo

NEPAL_TZ = ZoneInfo("Asia/Kathmandu")

WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
WEEKDAYS_NE = ["आइतबार", "सोमबार", "मंगलबार", "बुधबार", "बिहीबार", "शुक्रबार", "शनिबार"]
DEVANAGARI_DIGITS = str.maketrans("0123456789", "०१२३४५६७८९")

DATA_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "bs_calendar_table.json")


def to_nepali_digits(value: object) -> str:
    return str(value).translate(DEVANAGARI_DIGITS)


@lru_cache(maxsize=1)
def _load_table() -> dict:
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    epoch_ad = dt.date.fromisoformat(data["epochAD"])
    # Precompute cumulative day offsets per BS year start
    year_offsets: dict[int, int] = {}
    running = 0
    for y in range(int(data["minYear"]), int(data["maxYear"]) + 1):
        year_offsets[y] = running
        running += sum(data["days"][str(y)])
    data["_epoch_ad_date"] = epoch_ad
    data["_year_offsets"] = year_offsets
    data["_total_days"] = running
    return data


def _weekday_sunday_index(d: dt.date) -> int:
    # Python weekday(): Monday=0..Sunday=6 -> Sunday=0..Saturday=6
    return (d.weekday() + 1) % 7


def _format_ad_en(d: dt.date) -> str:
    return d.strftime("%d %B %Y")


def ad_to_bs(ad_iso: str) -> dict:
    """Convert YYYY-MM-DD (Gregorian) to a rich BS dictionary."""
    data = _load_table()
    ad_date = dt.date.fromisoformat(ad_iso[:10])
    delta = (ad_date - data["_epoch_ad_date"]).days
    if delta < 0 or delta >= data["_total_days"]:
        raise ValueError(f"AD date {ad_iso} is outside verified BS table range ({data['minYear']}-{data['maxYear']} BS)")

    bs_year = data["minYear"]
    remaining = delta
    for y in range(data["minYear"], data["maxYear"] + 1):
        year_len = sum(data["days"][str(y)])
        if remaining < year_len:
            bs_year = y
            break
        remaining -= year_len

    bs_month = 1
    bs_day = 1
    lens = data["days"][str(bs_year)]
    for idx, m_len in enumerate(lens):
        if remaining < m_len:
            bs_month = idx + 1
            bs_day = remaining + 1
            break
        remaining -= m_len

    wd = _weekday_sunday_index(ad_date)
    bs_iso = f"{bs_year:04d}-{bs_month:02d}-{bs_day:02d}"
    return {
        "ad": ad_date.isoformat(),
        "bs": bs_iso,
        "year": bs_year,
        "month": bs_month,
        "day": bs_day,
        "month_en": data["monthsEn"][bs_month - 1],
        "month_ne": data["monthsNe"][bs_month - 1],
        "weekday_en": WEEKDAYS_EN[wd],
        "weekday_ne": WEEKDAYS_NE[wd],
        "formatted_en": f"{bs_day} {data['monthsEn'][bs_month - 1]} {bs_year} BS",
        "formatted_ne": f"{to_nepali_digits(bs_day)} {data['monthsNe'][bs_month - 1]} {to_nepali_digits(bs_year)}",
        "ad_formatted": _format_ad_en(ad_date),
    }


def bs_to_ad(bs_iso: str) -> dict:
    """Convert YYYY-MM-DD (Bikram Sambat) to AD + BS dictionary."""
    data = _load_table()
    parts = bs_iso[:10].split("-")
    if len(parts) != 3:
        raise ValueError("BS date must use YYYY-MM-DD format")
    bs_year, bs_month, bs_day = int(parts[0]), int(parts[1]), int(parts[2])
    year_key = str(bs_year)
    if year_key not in data["days"]:
        raise ValueError(f"BS year {bs_year} outside verified range ({data['minYear']}-{data['maxYear']} BS)")
    if not (1 <= bs_month <= 12):
        raise ValueError("BS month must be between 1 and 12")
    lens = data["days"][year_key]
    max_day = lens[bs_month - 1]
    if not (1 <= bs_day <= max_day):
        raise ValueError(f"BS month {bs_year}-{bs_month:02d} only has {max_day} days")

    offset = data["_year_offsets"][bs_year] + sum(lens[: bs_month - 1]) + (bs_day - 1)
    ad_date = data["_epoch_ad_date"] + dt.timedelta(days=offset)
    return ad_to_bs(ad_date.isoformat())


def now_nepal() -> dt.datetime:
    return dt.datetime.now(NEPAL_TZ)


def now_utc_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def today_nepal() -> dict:
    now_ktm = now_nepal()
    converted = ad_to_bs(now_ktm.date().isoformat())
    converted["timezone"] = "Asia/Kathmandu"
    converted["utc_offset"] = "+05:45"
    converted["time_24h"] = now_ktm.strftime("%H:%M:%S")
    converted["time_12h"] = now_ktm.strftime("%I:%M:%S %p")
    converted["iso_nepal"] = now_ktm.replace(microsecond=0).isoformat()
    return converted
