#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
=====================================================================
VĂN ĐẠO ENGINE - TOOL: MINIFY DATA (MÁY NÉN DỮ LIỆU)
=====================================================================
Tác giả: Văn Đạo
Version: 1.0.0

TRIẾT LÝ THIẾT KẾ:
1. Tiết kiệm băng thông: JSON thông thường chứa rất nhiều khoảng trắng 
   và dấu xuống dòng (indent=2). Việc xóa chúng giúp giảm 40-50% dung lượng.
2. Tự động hóa: Quét toàn bộ thư mục data/, bao gồm cả thư mục con.
3. An toàn: Chỉ ghi đè nếu file tồn tại và parse JSON thành công.
=====================================================================
"""

import argparse
import hashlib
import os
import sys
import json
from pathlib import Path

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
# II. ĐƯỜNG DẪN
# =====================================================================
ROOT_DIR = Path(__file__).parent.parent.resolve()
os.chdir(ROOT_DIR)

DATA_DIR = ROOT_DIR / "data"

def print_header():
    print(f"\n{C_TEAL}====================================================================={C_RESET}")
    print(f"{C_GOLD}  VĂN ĐẠO ENGINE - TỐI ƯU HÓA DUNG LƯỢNG JSON{C_RESET}")
    print(f"{C_TEAL}====================================================================={C_RESET}")
    print(f"{C_GRAY}  Thư mục làm việc: {ROOT_DIR}{C_RESET}\n")

def minify_file(filepath, write=False):
    """Đọc và kiểm tra JSON; chỉ ghi khi người vận hành truyền --write."""
    try:
        data = json.loads(filepath.read_text(encoding="utf-8"))
        minified = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        if write:
            filepath.write_text(minified, encoding="utf-8")
        else:
            print(f"  {C_GRAY}[DRY-RUN]{C_RESET} {filepath.relative_to(ROOT_DIR)}")
        return True
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        print(f"  {C_RED}[LỖI]{C_RESET} Không thể xử lý {filepath.name}: {exc}")
        return False


def refresh_offline_revision_tokens():
    """Đồng bộ Git blob SHA-1 sau khi dữ liệu được ghi lại."""
    manifest_path = DATA_DIR / "manifests" / "data-version.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    files = manifest.get("files")
    if not isinstance(files, dict):
        raise ValueError("data-version.json must contain a files object")

    for relative_path in files:
        target = ROOT_DIR / relative_path.removeprefix("./")
        raw = target.read_bytes()
        header = b"blob " + str(len(raw)).encode("ascii") + b"\0"
        files[relative_path] = hashlib.sha1(header + raw).hexdigest()

    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\\n",
        encoding="utf-8",
    )

def main():
    parser = argparse.ArgumentParser(description="Minify JSON data without changing its meaning.")
    parser.add_argument(
        "--write",
        action="store_true",
        help="Apply minification. Without this flag the tool is read-only.",
    )
    args = parser.parse_args()

    print_header()
    if not DATA_DIR.exists():
        print(f"{C_RED}[LỖI]{C_RESET} Thư mục 'data/' không tồn tại.")
        return 1

    json_files = sorted(DATA_DIR.rglob("*.json"))
    targets = [path for path in json_files if "manifests" not in path.parts]
    if not targets:
        print(f"{C_GOLD}[CẢNH BÁO]{C_RESET} Không tìm thấy file JSON nào cần xử lý.")
        return 0

    mode = "WRITE" if args.write else "READ-ONLY DRY-RUN"
    print(f"{C_GOLD}> {mode}: kiểm tra trước {len(targets)} file JSON.{C_RESET}")
    valid_count = sum(1 for file_path in targets if minify_file(file_path, write=False))
    if valid_count != len(targets):
        print(f"{C_RED}[DỪNG]{C_RESET} Có JSON lỗi; không ghi bất kỳ file nào.")
        return 1

    if args.write:
        written_count = sum(1 for file_path in targets if minify_file(file_path, write=True))
        try:
            # Refresh hashes even after a partial write failure so the manifest
            # describes the bytes that are actually present on disk.
            refresh_offline_revision_tokens()
            print(f"{C_GREEN}[OK]{C_RESET} Đã đồng bộ Git blob SHA-1 trong data-version.json.")
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
            print(f"{C_RED}[LỖI]{C_RESET} Không thể cập nhật data-version.json: {exc}")
            return 1
        print(f"{C_GREEN}[KẾT QUẢ]{C_RESET} Đã ghi {written_count}/{len(targets)} file JSON.")
        return 0 if written_count == len(targets) else 1

    print(f"{C_GREEN}[KẾT QUẢ]{C_RESET} {valid_count}/{len(targets)} file JSON hợp lệ.")
    print(f"{C_GRAY}Không có tệp nào bị thay đổi. Dùng --write để xác nhận ghi dữ liệu.{C_RESET}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
