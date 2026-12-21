#!/usr/bin/env python3
"""
Lokálny webový správca nožov pre Nože Janovič / mj knives (Fáza 4).

Spustí lokálny server v prehliadači s rozhraním pre:
- pridávanie nových nožov (auto-číslovanie, drag & drop fotiek -> WebP full + thumb bez EXIF),
- úpravu existujúcich nožov (texty, parametre, zmena poradia a titulnej fotky, doplnenie fotiek),
- rýchle 1-klik prepínanie stavu available <-> sold,
- automatický SK -> EN preklad (Google Gemini API alebo bezplatný prekladač + nožiarsky slovník z DB),
- automatickú validáciu proti schéme (scripts/finalize_knives.py) a živý náhľad webu na /web/.

Spustenie:
    python scripts/add_knife.py
    python scripts/add_knife.py --port 8089 --no-browser
"""

from __future__ import annotations

import argparse
import atexit
import io
import json
import mimetypes
import os
import re
import shutil
import socket
import sys
import threading
import urllib.parse
import uuid
import webbrowser
from collections import Counter
from datetime import date, datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import requests
from PIL import Image, ImageOps

# Zabezpečí správny výpis slovenskej diakritiky vo Windows konzole
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import finalize_knives  # noqa: E402

NOZE_JSON_PATH = PROJECT_ROOT / "data" / "noze.json"
BACKUP_JSON_PATH = PROJECT_ROOT / "data" / ".noze.backup.json"
KNIVES_IMG_DIR = PROJECT_ROOT / "images" / "knives"
COVERS_IMG_DIR = PROJECT_ROOT / "images" / "covers"
TMP_UPLOADS_DIR = SCRIPT_DIR / ".tmp_uploads"
ENV_LOCAL_PATH = SCRIPT_DIR / ".env.local"
ADMIN_HTML_PATH = SCRIPT_DIR / "admin_ui.html"

# Parametre WebP zhodné so scripts/scrape_knife_cz.py
FULL_MAX_DIM = 1600
FULL_QUALITY = 82
THUMB_MAX_DIM = 600
THUMB_QUALITY = 78
COVER_MAX_DIM = 1200
COVER_QUALITY = 80

BILINGUAL_SPEC_KEYS = ("construction", "blade_finish", "grind", "handle", "hardware", "sheath")
GEMINI_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite")

DATA_LOCK = threading.Lock()

# Uistíme sa, že mimetypes pozná .webp aj na staršom Windows registri
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")


# ---------------------------------------------------------------------------
# Práca s lokálnou konfiguráciou (Gemini API kľúč v scripts/.env.local)
# ---------------------------------------------------------------------------

def read_env_local() -> dict[str, str]:
    values: dict[str, str] = {}
    if not ENV_LOCAL_PATH.exists():
        return values
    for raw_line in ENV_LOCAL_PATH.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


def save_gemini_key(api_key: str) -> None:
    clean = api_key.strip()
    env_map = read_env_local()
    if clean:
        env_map["GEMINI_API_KEY"] = clean
    else:
        env_map.pop("GEMINI_API_KEY", None)

    if not env_map:
        if ENV_LOCAL_PATH.exists():
            ENV_LOCAL_PATH.unlink()
        return

    lines = [
        "# Lokálne nastavenia pre scripts/add_knife.py (ignorované v .gitignore)",
        *(f"{k}={v}" for k, v in sorted(env_map.items())),
        "",
    ]
    ENV_LOCAL_PATH.write_text("\n".join(lines), encoding="utf-8")


def get_gemini_key() -> tuple[str | None, str]:
    """Vráti (api_key, zdroj: 'env_local' | 'env' | 'none')."""
    local_key = read_env_local().get("GEMINI_API_KEY", "").strip()
    if local_key:
        return local_key, "env_local"
    for var in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
        val = os.environ.get(var, "").strip()
        if val:
            return val, "env"
    return None, "none"


def mask_key(key: str | None) -> str:
    if not key:
        return ""
    if len(key) <= 8:
        return "*" * len(key)
    return f"{key[:4]}…{key[-4:]}"


# ---------------------------------------------------------------------------
# Práca s data/noze.json a validácia
# ---------------------------------------------------------------------------

def load_noze_data() -> dict[str, Any]:
    if not NOZE_JSON_PATH.exists():
        raise FileNotFoundError(f"Súbor {NOZE_JSON_PATH} neexistuje.")
    data = json.loads(NOZE_JSON_PATH.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("knives"), list):
        raise ValueError("Neplatná štruktúra data/noze.json (chýba zoznam 'knives').")
    return data


def save_noze_data_atomic(data: dict[str, Any]) -> None:
    knives = data.get("knives", [])
    knives.sort(key=lambda k: (int(k.get("number") or 0), str(k.get("id") or "")))
    data["knives"] = knives

    meta = data.setdefault("meta", {})
    meta["total_knives"] = len(knives)
    meta["generated_at"] = datetime.now().isoformat(timespec="seconds")

    # Záloha pôvodného súboru pred prepisom
    if NOZE_JSON_PATH.exists():
        shutil.copy2(NOZE_JSON_PATH, BACKUP_JSON_PATH)

    tmp_path = NOZE_JSON_PATH.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_path, NOZE_JSON_PATH)


def validate_dataset(data: dict[str, Any]) -> list[str]:
    knives = data.get("knives", [])
    errors: list[str] = []
    seen_ids: set[str] = set()
    for idx, knife in enumerate(knives, start=1):
        kid = knife.get("id")
        if kid in seen_ids:
            errors.append(f"[#{idx}] Duplicitné ID: {kid!r}")
        if kid:
            seen_ids.add(kid)
        errors.extend(finalize_knives.validate_knife(knife, idx))
    return errors


def suggest_next_number_and_id(knives: list[dict[str, Any]]) -> tuple[int, str]:
    max_num = max((int(k.get("number") or 0) for k in knives), default=0)
    next_num = max_num + 1
    next_id = f"{next_num:03d}" if next_num < 100 else str(next_num)
    existing_ids = {str(k.get("id")) for k in knives}
    while next_id in existing_ids:
        next_num += 1
        next_id = f"{next_num:03d}" if next_num < 100 else str(next_num)
    return next_num, next_id


def build_suggestions_and_glossary(knives: list[dict[str, Any]]) -> tuple[dict[str, Any], dict[str, dict[str, str]]]:
    """Vyťaží najčastejšie hodnoty a SK->EN slovník z existujúcej databázy."""
    steels: Counter[str] = Counter()
    hardness: Counter[str] = Counter()
    bi_counts: dict[str, Counter[tuple[str, str]]] = {k: Counter() for k in BILINGUAL_SPEC_KEYS}
    glossary: dict[str, dict[str, str]] = {k: {} for k in BILINGUAL_SPEC_KEYS}

    for knife in knives:
        specs = knife.get("specs") or {}
        if specs.get("steel"):
            steels[str(specs["steel"]).strip()] += 1
        if specs.get("hardness_hrc"):
            hardness[str(specs["hardness_hrc"]).strip()] += 1

        for key in BILINGUAL_SPEC_KEYS:
            val = specs.get(key)
            if isinstance(val, dict):
                sk = str(val.get("sk") or "").strip()
                en = str(val.get("en") or "").strip()
                if sk and en:
                    bi_counts[key][(sk, en)] += 1

    suggestions: dict[str, Any] = {
        "steels": [item for item, _ in steels.most_common(30)],
        "hardness_hrc": [item for item, _ in hardness.most_common(20)],
    }

    for key in BILINGUAL_SPEC_KEYS:
        seen_sk: set[str] = set()
        pairs: list[dict[str, str]] = []
        for (sk, en), _count in bi_counts[key].most_common(40):
            norm_sk = sk.lower().strip()
            if norm_sk not in glossary[key]:
                glossary[key][norm_sk] = en
            if norm_sk not in seen_sk:
                seen_sk.add(norm_sk)
                pairs.append({"sk": sk, "en": en})
        suggestions[key] = pairs[:25]

    return suggestions, glossary


# ---------------------------------------------------------------------------
# Spracovanie obrázkov (WebP full + thumb, bez EXIF)
# ---------------------------------------------------------------------------

def convert_image_bytes_to_webp(img_bytes: bytes, full_path: Path, thumb_path: Path) -> dict[str, Any]:
    """Opraví EXIF rotáciu, odstráni všetky metadáta a uloží 1600px + 600px WebP."""
    full_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(img_bytes)) as src:
        img = ImageOps.exif_transpose(src)
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            bg = Image.new("RGB", img.size, (255, 255, 255))
            rgba = img.convert("RGBA")
            bg.paste(rgba, mask=rgba.split()[-1])
            img = bg
        elif img.mode != "RGB":
            img = img.convert("RGB")

        full_img = img.copy()
        full_img.thumbnail((FULL_MAX_DIM, FULL_MAX_DIM), Image.Resampling.LANCZOS)
        full_img.save(full_path, format="WEBP", quality=FULL_QUALITY, method=6)
        width, height = full_img.size

        thumb_img = full_img.copy()
        thumb_img.thumbnail((THUMB_MAX_DIM, THUMB_MAX_DIM), Image.Resampling.LANCZOS)
        thumb_img.save(thumb_path, format="WEBP", quality=THUMB_QUALITY, method=6)

    full_kb = max(1, round(full_path.stat().st_size / 1024))
    thumb_kb = max(1, round(thumb_path.stat().st_size / 1024))
    return {
        "width": width,
        "height": height,
        "full_kb": full_kb,
        "thumb_kb": thumb_kb,
    }


def is_safe_knife_id(kid: str) -> bool:
    return bool(re.fullmatch(r"[0-9A-Za-z][0-9A-Za-z_-]{0,15}", kid))


def resolve_safe_under(base_dir: Path, rel_path: str) -> Path:
    candidate = (PROJECT_ROOT / rel_path).resolve()
    base_resolved = base_dir.resolve()
    if base_resolved not in candidate.parents:
        raise ValueError(f"Nepovolená cesta k obrázku: {rel_path}")
    return candidate


def cleanup_temp_uploads() -> None:
    if TMP_UPLOADS_DIR.exists():
        shutil.rmtree(TMP_UPLOADS_DIR, ignore_errors=True)


# ---------------------------------------------------------------------------
# Normalizácia payloadu noža
# ---------------------------------------------------------------------------

def parse_optional_number(value: Any, as_int: bool = False) -> int | float | None:
    if value is None:
        return None
    s = str(value).strip()
    if not s:
        return None
    s = s.replace(",", ".")
    try:
        num = float(s)
    except ValueError as exc:
        raise ValueError(f"Neplatná číselná hodnota: {value!r}") from exc
    if num < 0:
        raise ValueError(f"Číselná hodnota nemôže byť záporná: {value!r}")
    if as_int:
        return int(round(num))
    return int(num) if num.is_integer() else round(num, 2)


def normalize_bilingual(obj: Any, field_label: str, required: bool = False) -> dict[str, str] | None:
    if obj is None:
        if required:
            raise ValueError(f"Pole '{field_label}' je povinné (SK aj EN).")
        return None
    if not isinstance(obj, dict):
        raise ValueError(f"Pole '{field_label}' musí obsahovať SK a EN verziu.")
    sk = str(obj.get("sk") or "").strip()
    en = str(obj.get("en") or "").strip()

    if not sk and not en:
        if required:
            raise ValueError(f"Pole '{field_label}' je povinné (vyplň SK aj EN).")
        return None
    if not sk:
        raise ValueError(f"V poli '{field_label}' chýba slovenský text (SK).")
    if not en:
        raise ValueError(f"V poli '{field_label}' chýba anglický text (EN) — klikni najprv na 'Preložiť SK → EN' alebo ho doplň.")
    return {"sk": sk, "en": en}


def normalize_knife_payload(
    payload: dict[str, Any],
    existing_knife: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    raw_num = payload.get("number")
    try:
        number = int(str(raw_num).strip())
        if number <= 0:
            raise ValueError
    except Exception as exc:
        raise ValueError("Číslo noža musí byť kladné celé číslo (napr. 107).") from exc

    kid = str(payload.get("id") or "").strip()
    if not kid:
        kid = f"{number:03d}" if number < 100 else str(number)
    if not is_safe_knife_id(kid):
        raise ValueError("ID noža môže obsahovať iba písmená, čísla, '-' a '_' (napr. 107 alebo 107a).")

    category = str(payload.get("category") or "").strip()
    if category not in finalize_knives.ALLOWED_CATEGORIES:
        raise ValueError(f"Neplatná kategória: {category!r}")

    status = str(payload.get("status") or "").strip()
    if status not in finalize_knives.ALLOWED_STATUSES:
        raise ValueError(f"Neplatný stav: {status!r}")

    knife_date = str(payload.get("date") or "").strip() or date.today().isoformat()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", knife_date):
        raise ValueError("Dátum musí byť vo formáte RRRR-MM-DD (napr. 2026-12-18).")

    price_eur = parse_optional_number(payload.get("price_eur"), as_int=False)
    if price_eur is not None and price_eur <= 0:
        raise ValueError("Cena v EUR musí byť kladné číslo väčšie ako 0 (alebo nechaj prázdne).")

    name = normalize_bilingual(payload.get("name"), "Názov noža", required=False)
    description = normalize_bilingual(payload.get("description"), "Popis noža", required=True)

    raw_specs = payload.get("specs") or {}
    if not isinstance(raw_specs, dict):
        raise ValueError("Chýba objekt 'specs'.")

    steel_raw = str(raw_specs.get("steel") or "").strip()
    hrc_raw = str(raw_specs.get("hardness_hrc") or "").strip()
    # Odstráni prípadný nadbytočný text 'HRC', lebo frontend ho pridáva automaticky
    hrc_clean = re.sub(r"\s*hrc\s*$", "", hrc_raw, flags=re.I).strip() if hrc_raw else ""

    specs: dict[str, Any] = {
        "steel": steel_raw or None,
        "hardness_hrc": hrc_clean or None,
        "construction": normalize_bilingual(raw_specs.get("construction"), "Konštrukcia", required=False),
        "blade_finish": normalize_bilingual(raw_specs.get("blade_finish"), "Povrch čepele", required=False),
        "grind": normalize_bilingual(raw_specs.get("grind"), "Výbrus", required=False),
        "blade_thickness_mm": parse_optional_number(raw_specs.get("blade_thickness_mm"), as_int=False),
        "overall_length_cm": parse_optional_number(raw_specs.get("overall_length_cm"), as_int=False),
        "blade_length_cm": parse_optional_number(raw_specs.get("blade_length_cm"), as_int=False),
        "weight_g": parse_optional_number(raw_specs.get("weight_g"), as_int=True),
        "handle": normalize_bilingual(raw_specs.get("handle"), "Materiál rúčky", required=False),
        "hardware": normalize_bilingual(raw_specs.get("hardware"), "Kovanie / spoje", required=False),
        "sheath": normalize_bilingual(raw_specs.get("sheath"), "Púzdro", required=False),
    }

    photos = payload.get("photos")
    if not isinstance(photos, list) or len(photos) == 0:
        raise ValueError("Nôž musí mať pridanú aspoň 1 fotku.")

    knife: dict[str, Any] = {
        "id": kid,
        "number": number,
        "name": name,
        "category": category,
        "date": knife_date,
        "status": status,
        "price_eur": price_eur,
        "specs": specs,
        "description": description,
        "images": [],
    }

    # Pri úprave zachováme pôvodné odkazy na knife.cz a voliteľné vizuálne metadáta, ak existovali
    if existing_knife:
        for preserved_key in (
            "source_post_id",
            "source_url",
            "cover",
            "cover_size",
            "swatch",
            "light_bg",
        ):
            if preserved_key in existing_knife:
                knife[preserved_key] = existing_knife[preserved_key]

    return knife, photos


def prepare_cover_for_knife(
    kid: str,
    staging_dir: Path,
    cover_rotation: str,
    existing_knife: dict[str, Any] | None = None,
    first_photo_unchanged: bool = False,
) -> tuple[str | None, list[int], Path | None]:
    """
    Ak je titulná fotka (01.webp) na výšku (portrait), pripraví otočený landscape náhľad
    do images/covers/<kid>_thumb.webp (originál 01.webp ostáva na výšku pre detail).
    Vráti (cover_rel_or_None, [w, h], tmp_cover_path_or_None).
    """
    rotation = str(cover_rotation or "auto").strip().lower()
    if rotation not in ("auto", "cw", "ccw", "none", "keep"):
        rotation = "auto"

    first_full = staging_dir / "01.webp"
    first_thumb = staging_dir / "01_thumb.webp"

    with Image.open(first_full) as im_full:
        full_w, full_h = im_full.size
    with Image.open(first_thumb) as im_thumb:
        thumb_w, thumb_h = im_thumb.size

    is_portrait = full_h > full_w

    # Ak upravujeme existujúci nôž, titulná fotka sa nezmenila a cover už existuje (a používateľ nezmenil rotáciu)
    if (
        rotation == "keep"
        and first_photo_unchanged
        and existing_knife
        and existing_knife.get("cover")
        and is_portrait
    ):
        existing_cover_path = PROJECT_ROOT / str(existing_knife["cover"])
        if existing_cover_path.exists():
            with Image.open(existing_cover_path) as cov_im:
                cw, ch = cov_im.size
            # Ak sa ID nezmenilo, zachováme existujúci súbor; pri zmene ID ho skopírujeme pod nové ID
            target_rel = (Path("images") / "covers" / f"{kid}_thumb.webp").as_posix()
            if str(existing_knife["cover"]) == target_rel:
                return target_rel, [cw, ch], None
            COVERS_IMG_DIR.mkdir(parents=True, exist_ok=True)
            tmp_cover = COVERS_IMG_DIR / f".{kid}_thumb.staging_{uuid.uuid4().hex[:8]}.webp"
            shutil.copy2(existing_cover_path, tmp_cover)
            return target_rel, [cw, ch], tmp_cover

    if is_portrait and rotation != "none":
        transpose_op = Image.Transpose.ROTATE_90 if rotation == "ccw" else Image.Transpose.ROTATE_270
        COVERS_IMG_DIR.mkdir(parents=True, exist_ok=True)
        tmp_cover = COVERS_IMG_DIR / f".{kid}_thumb.staging_{uuid.uuid4().hex[:8]}.webp"
        with Image.open(first_full) as im:
            rotated = im.transpose(transpose_op)
            rotated.thumbnail((COVER_MAX_DIM, COVER_MAX_DIM), Image.Resampling.LANCZOS)
            rotated.save(tmp_cover, format="WEBP", quality=COVER_QUALITY, method=6)
            cw, ch = rotated.size
        target_rel = (Path("images") / "covers" / f"{kid}_thumb.webp").as_posix()
        return target_rel, [cw, ch], tmp_cover

    # Landscape titulná fotka (alebo explicitne 'none'): samostatný cover netreba
    return None, [thumb_w, thumb_h], None


def commit_cover_swap(
    kid: str,
    tmp_cover: Path | None,
    cover_rel: str | None,
    old_kid: str | None = None,
) -> None:
    """Zapíše staged cover do images/covers/<kid>_thumb.webp alebo odstráni zastaraný cover."""
    target_cover = COVERS_IMG_DIR / f"{kid}_thumb.webp"
    if tmp_cover is not None and cover_rel:
        COVERS_IMG_DIR.mkdir(parents=True, exist_ok=True)
        os.replace(tmp_cover, target_cover)
    elif cover_rel is None:
        if target_cover.exists():
            target_cover.unlink(missing_ok=True)

    if old_kid and old_kid != kid:
        old_cover = COVERS_IMG_DIR / f"{old_kid}_thumb.webp"
        if old_cover.exists():
            old_cover.unlink(missing_ok=True)


def stage_and_commit_photos(
    kid: str,
    photos: list[dict[str, Any]],
    old_kid: str | None = None,
) -> tuple[list[dict[str, str]], Path, Path | None]:
    """
    Skopíruje zvolené fotky (existujúce WebP bez rekompresie + nové z temp)
    do staging priečinka a vráti (zoznam_images_pre_json, staging_dir, target_dir_backup_or_None).
    """
    KNIVES_IMG_DIR.mkdir(parents=True, exist_ok=True)
    staging_dir = KNIVES_IMG_DIR / f".{kid}.staging_{uuid.uuid4().hex[:8]}"
    staging_dir.mkdir(parents=True, exist_ok=True)

    final_images: list[dict[str, str]] = []
    staging_images_for_validation: list[dict[str, str]] = []

    try:
        for idx, item in enumerate(photos, start=1):
            ptype = item.get("type")
            if ptype == "existing":
                src_full = resolve_safe_under(KNIVES_IMG_DIR, str(item.get("full") or ""))
                src_thumb = resolve_safe_under(KNIVES_IMG_DIR, str(item.get("thumb") or ""))
                if not src_full.exists() or not src_thumb.exists():
                    raise ValueError(f"Existujúca fotka #{idx} nebola nájdená na disku.")
            elif ptype == "temp":
                temp_id = str(item.get("temp_id") or "")
                if not re.fullmatch(r"[0-9a-f]{12,64}", temp_id):
                    raise ValueError(f"Neplatný identifikátor nahranej fotky #{idx}.")
                tdir = (TMP_UPLOADS_DIR / temp_id).resolve()
                if TMP_UPLOADS_DIR.resolve() not in tdir.parents:
                    raise ValueError(f"Neplatná cesta dočasnej fotky #{idx}.")
                src_full = tdir / "full.webp"
                src_thumb = tdir / "thumb.webp"
                if not src_full.exists() or not src_thumb.exists():
                    raise ValueError(f"Nahraná fotka #{idx} expirovala — nahraj ju prosím znova.")
            else:
                raise ValueError(f"Neznámy typ fotky #{idx}: {ptype!r}")

            dst_full = staging_dir / f"{idx:02d}.webp"
            dst_thumb = staging_dir / f"{idx:02d}_thumb.webp"
            shutil.copy2(src_full, dst_full)
            shutil.copy2(src_thumb, dst_thumb)

            final_images.append(
                {
                    "full": (Path("images") / "knives" / kid / f"{idx:02d}.webp").as_posix(),
                    "thumb": (Path("images") / "knives" / kid / f"{idx:02d}_thumb.webp").as_posix(),
                }
            )
            staging_images_for_validation.append(
                {
                    "full": dst_full.relative_to(PROJECT_ROOT).as_posix(),
                    "thumb": dst_thumb.relative_to(PROJECT_ROOT).as_posix(),
                }
            )
    except Exception:
        shutil.rmtree(staging_dir, ignore_errors=True)
        raise

    return final_images, staging_dir, None


def finalize_photo_swap(kid: str, staging_dir: Path, old_kid: str | None = None) -> None:
    target_dir = KNIVES_IMG_DIR / kid
    backup_dir: Path | None = None

    if target_dir.exists():
        backup_dir = KNIVES_IMG_DIR / f".{kid}.backup_{uuid.uuid4().hex[:8]}"
        os.replace(target_dir, backup_dir)

    try:
        os.replace(staging_dir, target_dir)
    except Exception:
        # Rollback ak sa premenovanie nepodarilo
        if backup_dir and backup_dir.exists() and not target_dir.exists():
            os.replace(backup_dir, target_dir)
        shutil.rmtree(staging_dir, ignore_errors=True)
        raise

    if backup_dir and backup_dir.exists():
        shutil.rmtree(backup_dir, ignore_errors=True)

    # Ak sa pri editácii zmenilo ID noža, odstránime pôvodný prázdny/starý priečinok
    if old_kid and old_kid != kid:
        old_dir = KNIVES_IMG_DIR / old_kid
        if old_dir.exists():
            shutil.rmtree(old_dir, ignore_errors=True)


# ---------------------------------------------------------------------------
# Preklad SK -> EN (Gemini API + bezplatný fallback + lokálny nožiarsky slovník)
# ---------------------------------------------------------------------------

def translate_with_gemini(
    fields: dict[str, str],
    context: dict[str, Any],
    api_key: str,
) -> tuple[dict[str, str], str]:
    prompt_context = []
    if context.get("number"):
        prompt_context.append(f"Knife number: #{context['number']}")
    if context.get("category"):
        prompt_context.append(f"Category: {context['category']}")
    if context.get("steel"):
        prompt_context.append(f"Blade steel: {context['steel']}")

    system_instruction = (
        "You translate handmade custom knife portfolio entries from Slovak to natural, concise, "
        "idiomatic English for a knifemaker's website (Janovic knives / mj knives).\n"
        "Use authentic knifemaking terminology:\n"
        "- plochý výbrus -> flat grind; vysoký plochý výbrus -> high flat grind; dutý výbrus -> hollow grind; "
        "konvexný výbrus -> convex grind; škandinávsky / scandi -> scandi grind; fazetka -> micro-bevel\n"
        "- fínka -> puukko; kuchyňák -> kitchen knife / camp chef; nôž na krk -> neck knife\n"
        "- tŕň / na tŕň -> hidden tang; fulltang -> full tang; záštita -> guard; bolstr -> bolster\n"
        "- stabilizovaný špaltovaný buk -> stabilized spalted beech; karelská breza -> Karelian birch; "
        "bahenný dub -> bog oak; orech -> walnut; paroh -> antler; micarta / G10 -> Micarta / G10\n"
        "- hovädzia koža -> cowhide leather; kožené púzdro -> leather sheath; kydex -> Kydex sheath\n"
        "- satén -> satin finish; stonewash -> stonewash finish; leptanie -> acid etched / ferric chloride etch\n"
        "Rules:\n"
        "1. Preserve knife numbers like #107 and steel names (Elmax, Sleipner, N690, RWL-34, D2, 19312) unchanged.\n"
        "2. Match capitalization style of each field (short spec fields should start naturally, descriptions as clean sentences).\n"
        "3. Return ONLY a valid JSON object containing the exact same keys as the input JSON and string values."
    )

    user_prompt = (
        f"Context: {', '.join(prompt_context) if prompt_context else 'Custom handmade knife'}\n\n"
        f"Translate these Slovak fields into English and return ONLY JSON:\n"
        f"{json.dumps(fields, ensure_ascii=False, indent=2)}"
    )

    last_err = ""
    for model in GEMINI_MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        body = {
            "systemInstruction": {"parts": [{"text": system_instruction}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
            },
        }
        try:
            resp = requests.post(
                url,
                params={"key": api_key},
                json=body,
                timeout=25,
            )
        except requests.RequestException as exc:
            last_err = f"Chyba pripojenia k Gemini API: {exc}"
            continue

        if resp.status_code == 404:
            last_err = f"Model {model} nie je dostupný (404)."
            continue
        if resp.status_code != 200:
            try:
                msg = resp.json().get("error", {}).get("message", resp.text[:200])
            except Exception:
                msg = resp.text[:200]
            last_err = f"Gemini API ({resp.status_code}): {msg}"
            # Pri neplatnom API kľúči (400/401/403) netreba skúšať ďalšie modely
            if resp.status_code in (400, 401, 403):
                break
            continue

        try:
            payload = resp.json()
            text = payload["candidates"][0]["content"]["parts"][0]["text"].strip()
            # Odstráni prípadné markdown ```json ... ```
            text = re.sub(r"^```(?:json)?\s*", "", text)
            text = re.sub(r"\s*```$", "", text)
            parsed = json.loads(text)
            if not isinstance(parsed, dict):
                raise ValueError("Gemini nevrátil JSON objekt.")
            result = {k: str(parsed.get(k) or "").strip() for k in fields}
            if all(result.values()):
                return result, model
            last_err = "Gemini vrátil neúplnú odpoveď."
        except Exception as exc:
            last_err = f"Nepodarilo sa spracovať odpoveď Gemini: {exc}"

    raise RuntimeError(last_err or "Gemini preklad zlyhal.")


def free_translate_text(text: str) -> str:
    """Bezplatný preklad SK -> EN bez API kľúča (Google Translate GTX -> MyMemory fallback)."""
    # 1) Google Translate public endpoint
    try:
        resp = requests.get(
            "https://translate.googleapis.com/translate_a/single",
            params={
                "client": "gtx",
                "sl": "sk",
                "tl": "en",
                "dt": "t",
                "q": text,
            },
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=12,
        )
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, list) and data and isinstance(data[0], list):
                translated = "".join(seg[0] for seg in data[0] if isinstance(seg, list) and seg and seg[0])
                if translated.strip():
                    return postprocess_knifemaking_en(translated.strip())
    except Exception:
        pass

    # 2) MyMemory fallback
    try:
        resp = requests.get(
            "https://api.mymemory.translated.net/get",
            params={"q": text, "langpair": "sk|en"},
            timeout=12,
        )
        if resp.status_code == 200:
            data = resp.json()
            translated = str((data.get("responseData") or {}).get("translatedText") or "").strip()
            if translated:
                return postprocess_knifemaking_en(translated)
    except Exception:
        pass

    raise RuntimeError("Nepodarilo sa pripojiť k bezplatnému prekladaču (skontroluj internetové pripojenie).")


def postprocess_knifemaking_en(text: str) -> str:
    """Jemné doladenie typických strojových prekladov slovenskej nožiarskej terminológie."""
    replacements = [
        (r"\bflat grinding\b", "flat grind"),
        (r"\bhollow grinding\b", "hollow grind"),
        (r"\bconvex grinding\b", "convex grind"),
        (r"\bscandi grinding\b", "scandi grind"),
        (r"\bsplit beech\b", "spalted beech"),
        (r"\bleather case\b", "leather sheath"),
        (r"\bcowhide case\b", "cowhide leather sheath"),
        (r"\bcowhide leather case\b", "cowhide leather sheath"),
        (r"\bwooden case\b", "wooden sheath"),
        (r"\bkydex case\b", "Kydex sheath"),
    ]
    out = text
    for pat, repl in replacements:
        out = re.sub(pat, repl, out, flags=re.I)
    return out


def translate_fields(fields: dict[str, str], context: dict[str, Any], glossary: dict[str, dict[str, str]]) -> dict[str, Any]:
    non_empty = {k: str(v).strip() for k, v in fields.items() if str(v or "").strip()}
    if not non_empty:
        return {"translations": {}, "provider": "none", "model": None, "warning": None}

    api_key, _source = get_gemini_key()
    warning: str | None = None

    if api_key:
        try:
            translated, model = translate_with_gemini(non_empty, context, api_key)
            return {
                "translations": translated,
                "provider": "gemini",
                "model": model,
                "warning": None,
            }
        except Exception as exc:
            warning = f"Gemini nebol dostupný ({exc}) — použitý bezplatný prekladač."

    # Bezplatný režim: najprv lokálny nožiarsky slovník z DB, zvyšok cez free_translate_text
    translations: dict[str, str] = {}
    used_web = False
    used_glossary = False

    for key, sk_val in non_empty.items():
        norm = sk_val.lower().strip()
        if key in glossary and norm in glossary[key]:
            translations[key] = glossary[key][norm]
            used_glossary = True
        else:
            translations[key] = free_translate_text(sk_val)
            used_web = True

    if used_web and used_glossary:
        provider = "free+glossary"
    elif used_glossary:
        provider = "glossary"
    else:
        provider = "free"

    return {
        "translations": translations,
        "provider": provider,
        "model": None,
        "warning": warning,
    }


# ---------------------------------------------------------------------------
# HTTP server a API handlery
# ---------------------------------------------------------------------------

class KnifeAdminHandler(BaseHTTPRequestHandler):
    server_version = "MJKnivesAdmin/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        # Stručný čistý log len pre API chyby alebo zapisovacie operácie
        if args and str(args[0]).startswith(("POST ", "PUT ", "PATCH ", "DELETE ")):
            print(f"[API] {args[0]} -> {args[1] if len(args) > 1 else ''}")

    def send_json(self, status: int, payload: Any) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path: Path, content_type: str | None = None) -> None:
        if not path.exists() or not path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Súbor neexistuje")
            return
        data = path.read_bytes()
        ctype = content_type or mimetypes.guess_type(str(path))[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype = f"{ctype}; charset=utf-8"
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        if length > 20 * 1024 * 1024:
            raise ValueError("Požiadavka je príliš veľká.")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("Očakáva sa JSON objekt.")
        return data

    # --- GET ---

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)

        try:
            if path in ("/", "/index.html"):
                self.send_file(ADMIN_HTML_PATH, "text/html")
                return

            if path == "/api/state":
                self.handle_get_state()
                return

            if path.startswith("/api/temp/"):
                self.handle_get_temp_file(path[len("/api/temp/"):])
                return

            if path == "/web":
                self.send_response(HTTPStatus.MOVED_PERMANENTLY)
                self.send_header("Location", "/web/")
                self.end_headers()
                return

            if path.startswith("/web/"):
                rel = path[len("/web/"):] or "index.html"
                target = (PROJECT_ROOT / rel).resolve()
                if target != PROJECT_ROOT.resolve() and PROJECT_ROOT.resolve() not in target.parents:
                    self.send_error(HTTPStatus.FORBIDDEN)
                    return
                if target.is_dir():
                    target = target / "index.html"
                self.send_file(target)
                return

            if path.startswith("/images/") or path.startswith("/assets/"):
                rel = path.lstrip("/")
                target = (PROJECT_ROOT / rel).resolve()
                allowed_root = (PROJECT_ROOT / rel.split("/", 1)[0]).resolve()
                if allowed_root not in target.parents:
                    self.send_error(HTTPStatus.FORBIDDEN)
                    return
                self.send_file(target)
                return

            self.send_error(HTTPStatus.NOT_FOUND)
        except Exception as exc:
            self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})

    def handle_get_state(self) -> None:
        with DATA_LOCK:
            data = load_noze_data()
            knives = data["knives"]
            validation_errors = validate_dataset(data)
            next_num, next_id = suggest_next_number_and_id(knives)
            suggestions, _glossary = build_suggestions_and_glossary(knives)
            api_key, key_source = get_gemini_key()

        self.send_json(
            HTTPStatus.OK,
            {
                "meta": data.get("meta", {}),
                "knives": knives,
                "next_number": next_num,
                "next_id": next_id,
                "today": date.today().isoformat(),
                "suggestions": suggestions,
                "validation": {
                    "ok": len(validation_errors) == 0,
                    "errors": validation_errors,
                },
                "translator": {
                    "gemini_configured": bool(api_key),
                    "gemini_source": key_source,
                    "gemini_masked": mask_key(api_key),
                    "gemini_model": GEMINI_MODELS[0],
                },
            },
        )

    def handle_get_temp_file(self, tail: str) -> None:
        parts = [p for p in tail.split("/") if p]
        if len(parts) != 2:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        temp_id, fname = parts
        if not re.fullmatch(r"[0-9a-f]{12,64}", temp_id) or fname not in ("full.webp", "thumb.webp"):
            self.send_error(HTTPStatus.BAD_REQUEST)
            return
        target = (TMP_UPLOADS_DIR / temp_id / fname).resolve()
        if TMP_UPLOADS_DIR.resolve() not in target.parents:
            self.send_error(HTTPStatus.FORBIDDEN)
            return
        self.send_file(target, "image/webp")

    # --- POST ---

    def do_POST(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)

        try:
            if path == "/api/upload-temp":
                self.handle_upload_temp()
                return
            if path == "/api/knives":
                self.handle_create_knife()
                return
            if path == "/api/translate":
                self.handle_translate()
                return
            if path == "/api/settings/gemini-key":
                self.handle_save_gemini_key()
                return
            self.send_error(HTTPStatus.NOT_FOUND)
        except ValueError as exc:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        except Exception as exc:
            self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})

    def handle_upload_temp(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            raise ValueError("Prázdny súbor obrázka.")
        if length > 45 * 1024 * 1024:
            raise ValueError("Obrázok je príliš veľký (max 45 MB).")

        raw_bytes = self.rfile.read(length)
        orig_name = urllib.parse.unquote(self.headers.get("X-Filename") or "photo.jpg")
        temp_id = uuid.uuid4().hex
        tdir = TMP_UPLOADS_DIR / temp_id
        full_path = tdir / "full.webp"
        thumb_path = tdir / "thumb.webp"

        try:
            info = convert_image_bytes_to_webp(raw_bytes, full_path, thumb_path)
        except Exception as exc:
            shutil.rmtree(tdir, ignore_errors=True)
            raise ValueError(f"Súbor '{orig_name}' sa nepodarilo spracovať ako obrázok: {exc}") from exc

        self.send_json(
            HTTPStatus.OK,
            {
                "temp_id": temp_id,
                "original_name": orig_name,
                "thumb_url": f"/api/temp/{temp_id}/thumb.webp",
                "full_url": f"/api/temp/{temp_id}/full.webp",
                **info,
            },
        )

    def handle_create_knife(self) -> None:
        payload = self.read_json_body()

        with DATA_LOCK:
            data = load_noze_data()
            knives = data["knives"]
            knife, photos = normalize_knife_payload(payload, existing_knife=None)

            if any(str(k.get("id")) == knife["id"] for k in knives):
                raise ValueError(f"Nôž s ID '{knife['id']}' už v databáze existuje.")

            final_images, staging_dir, _ = stage_and_commit_photos(knife["id"], photos)
            tmp_cover: Path | None = None
            try:
                cover_rel, cover_size, tmp_cover = prepare_cover_for_knife(
                    knife["id"],
                    staging_dir,
                    str(payload.get("cover_rotation") or "auto"),
                    existing_knife=None,
                    first_photo_unchanged=False,
                )
                if cover_rel:
                    knife["cover"] = cover_rel
                else:
                    knife.pop("cover", None)
                knife["cover_size"] = cover_size
                knife.pop("dims", None)

                # Predbežná validácia proti staging súborom
                knife_check = dict(knife)
                knife_check["images"] = [
                    {
                        "full": (staging_dir / f"{i:02d}.webp").relative_to(PROJECT_ROOT).as_posix(),
                        "thumb": (staging_dir / f"{i:02d}_thumb.webp").relative_to(PROJECT_ROOT).as_posix(),
                    }
                    for i in range(1, len(final_images) + 1)
                ]
                if tmp_cover is not None:
                    knife_check["cover"] = tmp_cover.relative_to(PROJECT_ROOT).as_posix()

                errs = finalize_knives.validate_knife(knife_check, len(knives) + 1)
                if errs:
                    raise ValueError("Chyba validácie: " + "; ".join(errs))

                knife["images"] = final_images
                finalize_photo_swap(knife["id"], staging_dir)
                commit_cover_swap(knife["id"], tmp_cover, cover_rel)
                tmp_cover = None
                knives.append(knife)
                save_noze_data_atomic(data)
                all_errs = validate_dataset(data)
            except Exception:
                shutil.rmtree(staging_dir, ignore_errors=True)
                if tmp_cover and tmp_cover.exists():
                    tmp_cover.unlink(missing_ok=True)
                raise

        self.send_json(
            HTTPStatus.CREATED,
            {
                "knife": knife,
                "validation": {"ok": len(all_errs) == 0, "errors": all_errs},
            },
        )

    def handle_translate(self) -> None:
        payload = self.read_json_body()
        fields = payload.get("fields")
        context = payload.get("context") or {}
        if not isinstance(fields, dict):
            raise ValueError("Chýba objekt 'fields' na preklad.")

        with DATA_LOCK:
            data = load_noze_data()
            _suggestions, glossary = build_suggestions_and_glossary(data["knives"])

        result = translate_fields(fields, context, glossary)
        self.send_json(HTTPStatus.OK, result)

    def handle_save_gemini_key(self) -> None:
        payload = self.read_json_body()
        api_key = str(payload.get("api_key") or "").strip()
        save_gemini_key(api_key)
        saved_key, source = get_gemini_key()
        self.send_json(
            HTTPStatus.OK,
            {
                "gemini_configured": bool(saved_key),
                "gemini_source": source,
                "gemini_masked": mask_key(saved_key),
                "gemini_model": GEMINI_MODELS[0],
            },
        )

    # --- PUT ---

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)

        try:
            m = re.fullmatch(r"/api/knives/([^/]+)", path)
            if m:
                self.handle_update_knife(m.group(1))
                return
            self.send_error(HTTPStatus.NOT_FOUND)
        except ValueError as exc:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        except Exception as exc:
            self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})

    def handle_update_knife(self, old_kid: str) -> None:
        payload = self.read_json_body()

        with DATA_LOCK:
            data = load_noze_data()
            knives = data["knives"]
            idx = next((i for i, k in enumerate(knives) if str(k.get("id")) == old_kid), None)
            if idx is None:
                self.send_json(HTTPStatus.NOT_FOUND, {"error": f"Nôž '{old_kid}' nebol nájdený."})
                return

            existing = knives[idx]
            knife, photos = normalize_knife_payload(payload, existing_knife=existing)

            if knife["id"] != old_kid and any(str(k.get("id")) == knife["id"] for k in knives):
                raise ValueError(f"Nôž s ID '{knife['id']}' už v databáze existuje.")

            existing_first_full = (
                existing.get("images", [{}])[0].get("full") if existing.get("images") else None
            )
            first_photo_unchanged = bool(
                photos
                and photos[0].get("type") == "existing"
                and existing_first_full
                and photos[0].get("full") == existing_first_full
            )

            final_images, staging_dir, _ = stage_and_commit_photos(knife["id"], photos, old_kid=old_kid)
            tmp_cover: Path | None = None
            try:
                cover_rot = str(payload.get("cover_rotation") or ("keep" if first_photo_unchanged else "auto"))
                cover_rel, cover_size, tmp_cover = prepare_cover_for_knife(
                    knife["id"],
                    staging_dir,
                    cover_rot,
                    existing_knife=existing,
                    first_photo_unchanged=first_photo_unchanged,
                )
                if cover_rel:
                    knife["cover"] = cover_rel
                else:
                    knife.pop("cover", None)
                knife["cover_size"] = cover_size
                knife.pop("dims", None)

                knife_check = dict(knife)
                knife_check["images"] = [
                    {
                        "full": (staging_dir / f"{i:02d}.webp").relative_to(PROJECT_ROOT).as_posix(),
                        "thumb": (staging_dir / f"{i:02d}_thumb.webp").relative_to(PROJECT_ROOT).as_posix(),
                    }
                    for i in range(1, len(final_images) + 1)
                ]
                if tmp_cover is not None:
                    knife_check["cover"] = tmp_cover.relative_to(PROJECT_ROOT).as_posix()

                errs = finalize_knives.validate_knife(knife_check, idx + 1)
                if errs:
                    raise ValueError("Chyba validácie: " + "; ".join(errs))

                knife["images"] = final_images
                finalize_photo_swap(knife["id"], staging_dir, old_kid=old_kid)
                commit_cover_swap(knife["id"], tmp_cover, cover_rel, old_kid=old_kid)
                tmp_cover = None
                knives[idx] = knife
                save_noze_data_atomic(data)
                all_errs = validate_dataset(data)
            except Exception:
                shutil.rmtree(staging_dir, ignore_errors=True)
                if tmp_cover and tmp_cover.exists():
                    tmp_cover.unlink(missing_ok=True)
                raise

        self.send_json(
            HTTPStatus.OK,
            {
                "knife": knife,
                "validation": {"ok": len(all_errs) == 0, "errors": all_errs},
            },
        )

    # --- PATCH ---

    def do_PATCH(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)

        try:
            m = re.fullmatch(r"/api/knives/([^/]+)/status", path)
            if m:
                self.handle_patch_status(m.group(1))
                return
            self.send_error(HTTPStatus.NOT_FOUND)
        except ValueError as exc:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        except Exception as exc:
            self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})

    def handle_patch_status(self, kid: str) -> None:
        payload = self.read_json_body()
        new_status = str(payload.get("status") or "").strip()
        if new_status not in finalize_knives.ALLOWED_STATUSES:
            raise ValueError(f"Neplatný stav: {new_status!r}")

        with DATA_LOCK:
            data = load_noze_data()
            knives = data["knives"]
            knife = next((k for k in knives if str(k.get("id")) == kid), None)
            if knife is None:
                self.send_json(HTTPStatus.NOT_FOUND, {"error": f"Nôž '{kid}' nebol nájdený."})
                return
            knife["status"] = new_status
            if new_status == "sold":
                knife.pop("dims", None)
            save_noze_data_atomic(data)
            all_errs = validate_dataset(data)

        self.send_json(
            HTTPStatus.OK,
            {
                "knife": knife,
                "validation": {"ok": len(all_errs) == 0, "errors": all_errs},
            },
        )

    # --- DELETE ---

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(parsed.path)

        try:
            m = re.fullmatch(r"/api/knives/([^/]+)", path)
            if m:
                self.handle_delete_knife(m.group(1))
                return
            self.send_error(HTTPStatus.NOT_FOUND)
        except Exception as exc:
            self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})

    def handle_delete_knife(self, kid: str) -> None:
        with DATA_LOCK:
            data = load_noze_data()
            knives = data["knives"]
            idx = next((i for i, k in enumerate(knives) if str(k.get("id")) == kid), None)
            if idx is None:
                self.send_json(HTTPStatus.NOT_FOUND, {"error": f"Nôž '{kid}' nebol nájdený."})
                return

            removed = knives.pop(idx)
            save_noze_data_atomic(data)

            img_dir = KNIVES_IMG_DIR / kid
            if img_dir.exists() and KNIVES_IMG_DIR.resolve() in img_dir.resolve().parents:
                shutil.rmtree(img_dir, ignore_errors=True)

            cover_file = COVERS_IMG_DIR / f"{kid}_thumb.webp"
            if cover_file.exists():
                cover_file.unlink(missing_ok=True)

            all_errs = validate_dataset(data)

        self.send_json(
            HTTPStatus.OK,
            {
                "deleted_id": removed["id"],
                "validation": {"ok": len(all_errs) == 0, "errors": all_errs},
            },
        )


def pick_free_port(preferred_port: int) -> int:
    for port in range(preferred_port, preferred_port + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Lokálny webový správca nožov pre Nože Janovič / mj knives.")
    parser.add_argument("--port", type=int, default=8089, help="Lokálny port (predvolene 8089)")
    parser.add_argument("--no-browser", action="store_true", help="Neotvárať prehliadač automaticky")
    parser.add_argument(
        "--open",
        choices=("admin", "web", "both"),
        default="admin",
        help="Čo otvoriť v prehliadači: admin (predvolene), web, alebo both (obe karty naraz)",
    )
    args = parser.parse_args()

    if not ADMIN_HTML_PATH.exists():
        print(f"Chyba: chýba súbor rozhrania {ADMIN_HTML_PATH}", file=sys.stderr)
        return 1

    cleanup_temp_uploads()
    atexit.register(cleanup_temp_uploads)

    port = pick_free_port(args.port)
    server = ThreadingHTTPServer(("127.0.0.1", port), KnifeAdminHandler)
    actual_port = server.server_address[1]
    url = f"http://127.0.0.1:{actual_port}/"
    web_url = f"{url}web/"

    print("=" * 62)
    print("  Nože Janovič / mj knives — Web & Správca nožov")
    print("=" * 62)
    print(f"  Náhľad webu (SK): {web_url}")
    print(f"  Náhľad webu (EN): {web_url}?lang=en")
    print(f"  Správca nožov:    {url}")
    api_key, key_src = get_gemini_key()
    if api_key:
        print(f"  Preklad SK->EN:   Gemini ({GEMINI_MODELS[0]}, zdroj: {key_src})")
    else:
        print("  Preklad SK->EN:   Bezplatný prekladač + nožiarsky slovník")
        print("                    (Gemini API kľúč možno zadať priamo v hornej lište)")
    print("  Ukončenie:        Ctrl+C (alebo zavri toto okno)")
    print("=" * 62)

    if not args.no_browser:
        if args.open == "both":
            threading.Timer(0.4, lambda: webbrowser.open(web_url)).start()
            threading.Timer(0.85, lambda: webbrowser.open(url)).start()
        elif args.open == "web":
            threading.Timer(0.4, lambda: webbrowser.open(web_url)).start()
        else:
            threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nZastavujem server...")
    finally:
        server.server_close()
        cleanup_temp_uploads()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
