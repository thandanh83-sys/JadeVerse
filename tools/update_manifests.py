#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
=====================================================================
JADEVERSE — MỘC - TOOL: AUTO UPDATE MANIFESTS (FULL AUTOMATION)
Tên file: tools/update_manifests.py
Version: 0.0.0 (Synchronize Offline Revision Tokens)
=====================================================================
Tác giả: Mộc

TRIẾT LÝ THIẾT KẾ:
1. TỰ ĐỘNG HÓA HOÀN TOÀN (Full Automation):
   Tự động phát hiện file mới, sinh lại 2 file manifest.
2. CHỐNG VÒNG LẶP (Anti-Loop):
   Bảo toàn các key lạ, không ghi đè cấu hình tùy chỉnh.
3. PHÂN LOẠI CHÍNH XÁC (Precise Classification):
   Đảm bảo js_ai quét ĐỆ QUY (recursive) cả thư mục con nlp/ để không
   bỏ sót các file quan trọng như literary-engine.js.
=====================================================================
"""

import os
import sys
import json
import argparse
import hashlib
from datetime import date
from pathlib import Path
from typing import List, Dict, Any, Set

# =====================================================================
# I. CẤU HÌNH MÀU SẮC TERMINAL
# =====================================================================
C_TEAL = "\033[96m"
C_GOLD = "\033[93m"
C_GRAY = "\033[90m"
C_GREEN = "\033[92m"
C_RED = "\033[91m"
C_RESET = "\033[0m"

# =====================================================================
# II. CẤU HÌNH ĐƯỜNG DẪN
# =====================================================================
ROOT_DIR = Path(__file__).parent.parent.resolve()
os.chdir(ROOT_DIR)

CAPABILITIES_DIR = ROOT_DIR / "js" / "ai" / "capabilities"
MANIFESTS_DIR   = ROOT_DIR / "data" / "manifests"

STATIC_MANIFEST = MANIFESTS_DIR / "static-assets.json"
DATA_DIR = ROOT_DIR / "data"
DATA_VERSION_MANIFEST = MANIFESTS_DIR / "data-version.json"

ROOT_FILES = [
    "./",
    "./index.html",
    "./manifest.json",
]

PRESERVED_KEYS: Set[str] = set()

# =====================================================================
# III. CÁC HÀM UTILITY
# =====================================================================
def print_header() -> None:
    print(f"\n{C_TEAL}====================================================================={C_RESET}")
    print(f"{C_GOLD}  JADEVERSE — MỘC - TỰ ĐỘNG CẬP NHẬT MANIFESTS (v0.0.0){C_RESET}")
    print(f"{C_TEAL}====================================================================={C_RESET}")
    print(f"{C_GRAY}  Thư mục làm việc: {ROOT_DIR}{C_RESET}\n")

def print_step(step: int, title: str) -> None:
    print(f"{C_GOLD}> BƯỚC {step}: {title}{C_RESET}")

def print_ok(text: str) -> None:
    print(f"  {C_GREEN}[OK]{C_RESET} {text}")

def print_warn(text: str) -> None:
    print(f"  {C_RED}[CẢNH BÁO]{C_RESET} {text}")

def print_info(text: str) -> None:
    print(f"  {C_GRAY}[INFO]{C_RESET} {text}")

def has_symlink_component(path: Path) -> bool:
    try:
        relative = path.relative_to(ROOT_DIR)
        current = ROOT_DIR
        for part in relative.parts:
            current = current / part
            if current.is_symlink():
                return True
    except (OSError, RuntimeError, ValueError):
        return True
    return False

def ensure_dir(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)

def write_json(path: Path, data: Any) -> None:
    if has_symlink_component(path):
        raise ValueError(f"Refusing to write through a symlinked path: {path}")
    ensure_dir(path)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")

def read_json_safe(path: Path) -> Any:
    if has_symlink_component(path):
        print_warn(f"Refusing to read a symlinked path: {path}")
        return None
    if not path.exists():
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as e:
        print_warn(f"File {path.name} bị lỗi cú pháp JSON: {e}")
        return None

# =====================================================================
# IV. CÁC HÀM SCAN
# =====================================================================
def scan_glob(sub_dir: str, pattern: str, recursive: bool = False) -> List[str]:
    base = ROOT_DIR / sub_dir
    if has_symlink_component(base):
        raise ValueError(f"Refusing to scan a symlinked directory: {base}")
    if not base.exists():
        return []

    result: Set[str] = set()
    iterator = base.rglob(pattern) if recursive else base.glob(pattern)

    for p in iterator:
        if has_symlink_component(p):
            raise ValueError(f"Refusing to include a symlinked asset: {p}")
        if not p.is_file():
            continue
        name = p.name
        # Bỏ qua file rác
        if name.startswith(".") and name not in (".nojekyll", ".gitkeep"):
            continue
        if name.endswith((".tmp", ".bak", ".swp", "~")):
            continue
        
        rel = p.relative_to(ROOT_DIR).as_posix()
        result.add(f"./{rel}")

    return sorted(result)

# =====================================================================
# V. CÁC HÀM BUILD — MỘT REGISTRY NĂNG LỰC CỦA MỘC
# =====================================================================
def build_js_capabilities() -> List[str]:
    """Include every nested capability module in the offline capability bucket."""
    return scan_glob("js/ai/capabilities", "*.js", recursive=True)

def build_js_ai() -> List[str]:
    """
    Xây dựng danh sách file JS AI.
    Quét cấp 1 và các thư mục con nlp/, validators/, capabilities/.
    Các năng lực của Mộc chỉ được quản lý trong capabilities/.
    """
    files: Set[str] = set()
    # The Service Worker consumes this bucket as its AI module precache.
    # Scan recursively so agents, native skills and task adapters are not
    # silently omitted when new nested modules are added.
    files.update(scan_glob("js/ai", "*.js", recursive=True))
    return sorted(files)

def build_json_manifests() -> List[str]:
    files: Set[str] = set(scan_glob("data/manifests", "*.json"))
    files.add("./data/manifests/static-assets.json")
    return sorted(files)

def build_static_assets() -> Dict[str, List[str]]:
    return {
        "root":           list(ROOT_FILES),
        "css":            scan_glob("css", "*.css"),
        "js_core":        sorted(set(scan_glob("js", "*.js") + scan_glob("js/runtime", "*.js", recursive=True) + scan_glob("js/games", "*.js", recursive=True))),
        "js_ai":          build_js_ai(),              # Đã fix
        "js_capabilities": build_js_capabilities(),
        "js_network":     scan_glob("js/network", "*.js"),
        "json_data":      sorted(set(scan_glob("data/van", "*.json", recursive=True) + ["./data/ai/prompts/contemplative-prompts.json", "./data/van/tac-pham/muc-luc.json", "./data/van/tac-pham/danh-gia/danh-muc.json", "./data/van/tac-gia/danh-muc.json", "./data/van/the-loai/danh-muc.json", "./data/van/the-loai/tu-dien-the-loai.json", "./data/van/tu-lieu/danh-ngon.json", "./data/van/tu-lieu/loi-binh.json", "./data/van/tu-lieu/ly-thuyet.json", "./data/van/tu-lieu/van-khi.json"] + scan_glob("data/van/tac-pham/danh-gia/phan-loai", "*.json") + scan_glob("data/van/tac-gia", "*.json"))),
        "data_modules":   scan_glob("data/van/the-loai", "*.js", recursive=True),
        "json_manifests": build_json_manifests(),
        "assets":         scan_glob("assets", "*", recursive=True),
    }

# =====================================================================
# VI. GHI MANIFEST & TỔNG KẾT
# =====================================================================
def preserve_unknown_keys(new_data: Dict[str, List[str]]) -> Dict[str, Any]:
    if not STATIC_MANIFEST.exists():
        return new_data

    old_data = read_json_safe(STATIC_MANIFEST)
    if not old_data or not isinstance(old_data, dict):
        return new_data

    schema_keys = set(new_data.keys())

    for key, value in old_data.items():
        if key == "js_agents":
            print(f"  {C_GRAY}[NGỪNG DÙNG]{C_RESET} Bỏ key legacy '{key}' — Mộc chỉ dùng js_capabilities.")
            continue
        if key not in schema_keys:
            new_data[key] = value
            print(f"  {C_GOLD}[BẢO TOÀN]{C_RESET} Giữ nguyên key lạ '{key}'")

    return new_data

def write_static_manifest(static: Dict[str, List[str]]) -> None:
    final_data = preserve_unknown_keys(static)
    write_json(STATIC_MANIFEST, final_data)

def write_data_version_manifest() -> None:
    """
    Refresh Git blob SHA-1 tokens for every non-AI data file.
    This keeps offline delta imports valid when generated manifests change.
    """
    old_data = read_json_safe(DATA_VERSION_MANIFEST)
    if not isinstance(old_data, dict):
        old_data = {}

    files: Dict[str, str] = {}
    for path in sorted(DATA_DIR.rglob("*")):
        if has_symlink_component(path):
            raise ValueError(f"Refusing to hash a symlinked data path: {path}")
        if not path.is_file() or path == DATA_VERSION_MANIFEST:
            continue
        relative = path.relative_to(ROOT_DIR).as_posix()
        if relative.startswith("data/ai/"):
            continue
        raw = path.read_bytes()
        digest = hashlib.sha1(
            b"blob " + str(len(raw)).encode("ascii") + b"\0" + raw
        ).hexdigest()
        files[f"./{relative}"] = digest

    manifest = dict(old_data)
    manifest.setdefault("version", "0.0.0")
    manifest["updatedAt"] = date.today().isoformat()
    manifest["hashAlgorithm"] = "git-blob-sha1"
    manifest["description"] = (
        "Git blob SHA-1 revision tokens for offline delta updates. "
        "Covers every non-AI file under data/ except this self-referential manifest."
    )
    manifest["files"] = files
    write_json(DATA_VERSION_MANIFEST, manifest)

def print_summary(static: Dict[str, List[str]]) -> int:
    print(f"\n{C_TEAL}====================================================================={C_RESET}")
    print(f"{C_GOLD}  TỔNG KẾT (MANIFEST REPORT){C_RESET}")
    print(f"{C_TEAL}====================================================================={C_RESET}")

    total = 0
    order = [
        ("root",           "Root"),
        ("css",            "CSS"),
        ("js_core",        "JS Core"),
        ("js_ai",          "JS AI"),
        ("js_capabilities", "JS Capabilities"),
        ("js_network",     "JS Network"),
        ("json_data",      "JSON Data"),
        ("json_manifests", "JSON Manifests"),
        ("assets",         "Assets"),
    ]

    for key, label in order:
        items = static.get(key, [])
        count = len(items)
        total += count
        status = C_GREEN if count > 0 else C_RED
        print(f"  {C_GOLD}{label:<16}{C_RESET} : {status}{count:>4}{C_RESET} file")

    print(f"  {'-' * 40}")
    print(f"  {C_TEAL}{'TỔNG CỘNG':<16}{C_RESET} : {C_GREEN}{total:>4}{C_RESET} file")
    print(f"{C_TEAL}====================================================================={C_RESET}\n")
    return total

# =====================================================================
# VII. HÀM MAIN
# =====================================================================
def main() -> int:
    parser = argparse.ArgumentParser(description="Ngọc Thanh - Cập nhật Manifests")
    parser.add_argument("--dry-run", action="store_true", help="Chỉ in kết quả, không ghi file.")
    parser.add_argument("--verbose", "-v", action="store_true", help="In chi tiết từng file.")
    args = parser.parse_args()

    print_header()

    if args.dry_run:
        print_warn("Chế độ DRY-RUN: Sẽ không ghi file nào ra đĩa.")

    try:
        # 1. Build the canonical Mộc capability/application manifest.
        print_step(1, "Quét hệ thống Ngọc Thanh và registry năng lực của Mộc")
        static = build_static_assets()
        for key, items in static.items():
            if key != "root" and not items:
                print_warn(f"Nhóm '{key}' rỗng - có thể thư mục tương ứng chưa tồn tại.")

        # 2. Write the static asset manifest and offline revision tokens.
        print_step(2, "Cập nhật static-assets.json và data-version.json")
        if not args.dry_run:
            write_static_manifest(static)
            print_ok("Đã ghi static-assets.json")

            write_data_version_manifest()
            print_ok("Đã cập nhật data-version.json cho import delta/offline")

        # 3. Print manifest coverage.
        total = print_summary(static)
        if args.verbose:
            print(f"\n{C_GOLD}  DANH SÁCH CHI TIẾT:{C_RESET}")
            for key, items in static.items():
                if not items: continue
                print(f"\n  {C_TEAL}[{key}] - {len(items)} file{C_RESET}")
                for item in items:
                    print(f"    {C_GRAY}-{C_RESET} {item}")

        if total == 0:
            print_warn("Tổng số file = 0. Kiểm tra lại cấu trúc dự án.")
            return 1

        print_ok("Hoàn tất quá trình cập nhật manifests của Mộc.")
        return 0

    except Exception as e:
        print_warn(f"Lỗi không mong đợi: {e}")
        import traceback
        traceback.print_exc()
        return 1

if __name__ == "__main__":
    sys.exit(main())
