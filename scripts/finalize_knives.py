#!/usr/bin/env python3
"""
Validátor a finalizátor dát pre data/noze.json (Fáza 2).

- Zvaliduje každý záznam v data/noze.json oproti rozšírenej SK/EN schéme.
- Voliteľne (--organize-images) skopíruje fotky z images/posts/<post_id>/
  do čistej webovej štruktúry images/knives/<id>/01.webp (+ 01_thumb.webp)
  a aktualizuje cesty v data/noze.json.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from collections import Counter
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

PROJECT_ROOT = Path(__file__).resolve().parent.parent
NOZE_JSON_PATH = PROJECT_ROOT / "data" / "noze.json"
KNIVES_IMG_DIR = PROJECT_ROOT / "images" / "knives"

ALLOWED_STATUSES = {"sold", "available"}
ALLOWED_CATEGORIES = {"outdoor", "edc", "kitchen", "puukko", "hunting", "neck", "other"}
EXPECTED_SPEC_KEYS = {
    "steel",
    "hardness_hrc",
    "construction",
    "blade_finish",
    "grind",
    "blade_thickness_mm",
    "overall_length_cm",
    "blade_length_cm",
    "weight_g",
    "handle",
    "hardware",
    "sheath",
}


def validate_bilingual(obj: Any, field_name: str, allow_null: bool = True) -> list[str]:
    if obj is None:
        return [] if allow_null else [f"Chýba povinné dvojjazyčné pole '{field_name}'"]
    if not isinstance(obj, dict):
        return [f"Pole '{field_name}' musí byť objekt {{'sk': ..., 'en': ...}}"]
    errs: list[str] = []
    for lang in ("sk", "en"):
        if lang not in obj or (not allow_null and not str(obj.get(lang) or "").strip()):
            errs.append(f"Pole '{field_name}.{lang}' chýba alebo je prázdne")
    return errs


def validate_knife(knife: dict[str, Any], index: int) -> list[str]:
    errors: list[str] = []
    kid = knife.get("id")
    prefix = f"[#{index} id={kid!r}]"

    if not kid or not isinstance(kid, str):
        errors.append(f"{prefix} Chýba textové pole 'id'")

    if knife.get("status") not in ALLOWED_STATUSES:
        errors.append(f"{prefix} Neplatný status {knife.get('status')!r} (povolené: {sorted(ALLOWED_STATUSES)})")

    if knife.get("category") not in ALLOWED_CATEGORIES:
        errors.append(
            f"{prefix} Neplatná kategória {knife.get('category')!r} (povolené: {sorted(ALLOWED_CATEGORIES)})"
        )

    if not knife.get("date"):
        errors.append(f"{prefix} Chýba dátum 'date'")

    price_eur = knife.get("price_eur")
    if price_eur is not None:
        if isinstance(price_eur, bool) or not isinstance(price_eur, (int, float)) or price_eur <= 0:
            errors.append(
                f"{prefix} Neplatná cena 'price_eur': {price_eur!r} (musí byť kladné číslo alebo null)"
            )

    errors.extend(f"{prefix} {e}" for e in validate_bilingual(knife.get("name"), "name", allow_null=True))
    errors.extend(
        f"{prefix} {e}" for e in validate_bilingual(knife.get("description"), "description", allow_null=False)
    )

    specs = knife.get("specs")
    if not isinstance(specs, dict):
        errors.append(f"{prefix} Chýba objekt 'specs'")
    else:
        missing_keys = EXPECTED_SPEC_KEYS - set(specs.keys())
        if missing_keys:
            errors.append(f"{prefix} V 'specs' chýbajú kľúče: {sorted(missing_keys)}")
        for bi_key in ("construction", "blade_finish", "grind", "handle", "hardware", "sheath"):
            if bi_key in specs:
                errors.extend(
                    f"{prefix} {e}" for e in validate_bilingual(specs.get(bi_key), f"specs.{bi_key}", allow_null=True)
                )

    images = knife.get("images")
    if not isinstance(images, list) or len(images) == 0:
        errors.append(f"{prefix} Nôž musí mať aspoň 1 fotku v 'images'")
    else:
        for i, img in enumerate(images, start=1):
            if not isinstance(img, dict) or not img.get("full") or not img.get("thumb"):
                errors.append(f"{prefix} Obrázok #{i} musí obsahovať 'full' a 'thumb'")
                continue
            for k in ("full", "thumb"):
                p = PROJECT_ROOT / img[k]
                if not p.exists():
                    errors.append(f"{prefix} Obrázok #{i} ({k}) neexistuje na disku: {img[k]}")

    cover = knife.get("cover")
    if cover is not None:
        if not isinstance(cover, str) or not cover.strip():
            errors.append(f"{prefix} Neplatné pole 'cover': {cover!r}")
        elif not (PROJECT_ROOT / cover).exists():
            errors.append(f"{prefix} Náhľad 'cover' neexistuje na disku: {cover}")

    cover_size = knife.get("cover_size")
    if cover_size is not None:
        if (
            not isinstance(cover_size, list)
            or len(cover_size) != 2
            or any(isinstance(v, bool) or not isinstance(v, (int, float)) or v <= 0 for v in cover_size)
        ):
            errors.append(f"{prefix} Neplatné pole 'cover_size': {cover_size!r}")

    return errors


def organize_images(knives: list[dict[str, Any]], dry_run: bool = False) -> int:
    copied = 0
    for knife in knives:
        kid = knife["id"]
        target_dir = KNIVES_IMG_DIR / kid
        new_images: list[dict[str, str]] = []

        for idx, img in enumerate(knife.get("images", []), start=1):
            src_full = PROJECT_ROOT / img["full"]
            src_thumb = PROJECT_ROOT / img["thumb"]
            dst_full_rel = Path("images") / "knives" / kid / f"{idx:02d}.webp"
            dst_thumb_rel = Path("images") / "knives" / kid / f"{idx:02d}_thumb.webp"
            dst_full = PROJECT_ROOT / dst_full_rel
            dst_thumb = PROJECT_ROOT / dst_thumb_rel

            if not dry_run:
                target_dir.mkdir(parents=True, exist_ok=True)
                if src_full.resolve() != dst_full.resolve():
                    shutil.copy2(src_full, dst_full)
                    copied += 1
                if src_thumb.resolve() != dst_thumb.resolve():
                    shutil.copy2(src_thumb, dst_thumb)
                    copied += 1

            new_images.append({"full": dst_full_rel.as_posix(), "thumb": dst_thumb_rel.as_posix()})

        if not dry_run:
            knife["images"] = new_images

    return copied


def main() -> int:
    parser = argparse.ArgumentParser(description="Zvaliduje data/noze.json a voliteľne zorganizuje fotky do images/knives/.")
    parser.add_argument("--input", type=Path, default=NOZE_JSON_PATH, help="Cesta k noze.json")
    parser.add_argument(
        "--organize-images",
        action="store_true",
        help="Skopíruje obrázky do images/knives/<id>/ a aktualizuje cesty v JSON",
    )
    parser.add_argument("--dry-run", action="store_true", help="Iba vypíše kontrolu bez zápisu")
    args = parser.parse_args()

    if not args.input.exists():
        print(f"Súbor {args.input} zatiaľ neexistuje (vytvorí sa vo Fáze 2 po kurácii raw_posts.json).", file=sys.stderr)
        return 1

    data = json.loads(args.input.read_text(encoding="utf-8"))
    knives = data.get("knives", data) if isinstance(data, dict) else data
    if not isinstance(knives, list):
        print("Neplatná štruktúra JSON – očakáva sa zoznam nožov alebo objekt s kľúčom 'knives'.", file=sys.stderr)
        return 1

    all_errors: list[str] = []
    seen_ids: set[str] = set()
    for idx, knife in enumerate(knives, start=1):
        kid = knife.get("id")
        if kid in seen_ids:
            all_errors.append(f"[#{idx}] Duplicitné ID: {kid!r}")
        if kid:
            seen_ids.add(kid)
        all_errors.extend(validate_knife(knife, idx))

    if all_errors:
        print(f"Nájdené chyby validácie ({len(all_errors)}):", file=sys.stderr)
        for err in all_errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"Validácia OK: {len(knives)} nožov spĺňa schému.")

    if args.organize_images:
        copied = organize_images(knives, dry_run=args.dry_run)
        if not args.dry_run:
            if isinstance(data, dict):
                data["knives"] = knives
                args.input.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            else:
                args.input.write_text(json.dumps(knives, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"Obrázky zorganizované do images/knives/ (skopírovaných súborov: {copied}).")

    # Súhrnná štatistika
    cats = Counter(k.get("category") for k in knives)
    statuses = Counter(k.get("status") for k in knives)
    steels = Counter((k.get("specs") or {}).get("steel") or "neuvedená" for k in knives)
    total_imgs = sum(len(k.get("images", [])) for k in knives)
    total_bytes = sum(
        (PROJECT_ROOT / img[s]).stat().st_size
        for k in knives
        for img in k.get("images", [])
        for s in ("full", "thumb")
        if (PROJECT_ROOT / img[s]).exists()
    )
    print(f"  Počet fotiek (páry full+thumb): {total_imgs} ({total_bytes / (1024 * 1024):.1f} MB)")
    print(f"  Stavy:       {dict(statuses)}")
    print(f"  Kategórie:   {dict(cats)}")
    print(f"  Top ocele:   {dict(steels.most_common(8))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
