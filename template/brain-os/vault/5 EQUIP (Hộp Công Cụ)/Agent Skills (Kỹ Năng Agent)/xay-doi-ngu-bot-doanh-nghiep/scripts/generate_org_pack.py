#!/usr/bin/env python3
"""Generate a reusable multi-agent organization pack from JSON."""

from __future__ import annotations

import argparse
import json
import re
import shutil
from pathlib import Path
from typing import Any


REQUIRED_BOT_FIELDS = {
    "id",
    "name",
    "role",
    "manager",
    "mission",
    "accountable_for",
    "inputs",
    "outputs",
    "kpis",
    "tools",
    "allowed",
    "requires_approval",
    "escalate_when",
    "done_when",
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate an operating pack for a multi-agent organization."
    )
    parser.add_argument("--input", required=True, type=Path, help="Input JSON file")
    parser.add_argument("--output", required=True, type=Path, help="Output directory")
    return parser.parse_args()


def load_config(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError("Top-level JSON must be an object")
    for field in ("organization", "owner", "scale", "bots"):
        if field not in data:
            raise ValueError(f"Missing required field: {field}")
    if not isinstance(data["bots"], list) or not data["bots"]:
        raise ValueError("bots must be a non-empty list")
    validate_bots(data["bots"], data["owner"])
    validate_workflows(data.get("workflows", []), data["bots"], data["owner"])
    return data


def validate_bots(bots: list[dict[str, Any]], owner: str) -> None:
    seen: set[str] = set()
    for index, bot in enumerate(bots, start=1):
        if not isinstance(bot, dict):
            raise ValueError(f"Bot #{index} must be an object")
        missing = sorted(REQUIRED_BOT_FIELDS - bot.keys())
        if missing:
            raise ValueError(f"Bot #{index} is missing: {', '.join(missing)}")
        bot_id = str(bot["id"])
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", bot_id):
            raise ValueError(f"Invalid bot id: {bot_id}")
        if bot_id in seen:
            raise ValueError(f"Duplicate bot id: {bot_id}")
        seen.add(bot_id)
    valid_managers = seen | {owner}
    for bot in bots:
        if str(bot["manager"]) not in valid_managers:
            raise ValueError(
                f"Unknown manager '{bot['manager']}' for bot '{bot['id']}'"
            )
    by_id = {str(bot["id"]): bot for bot in bots}
    for bot in bots:
        bot_id = str(bot["id"])
        declared_reports = bot.get("reports", [])
        if not isinstance(declared_reports, list):
            raise ValueError(f"reports must be a list for bot '{bot_id}'")
        declared_set = {str(report) for report in declared_reports}
        unknown_reports = declared_set - seen
        if unknown_reports:
            raise ValueError(
                f"Unknown reports for bot '{bot_id}': {', '.join(sorted(unknown_reports))}"
            )
        actual_set = {
            report_id
            for report_id, report in by_id.items()
            if str(report["manager"]) == bot_id
        }
        if declared_set != actual_set:
            raise ValueError(
                f"reports mismatch for bot '{bot_id}': declared={sorted(declared_set)}, actual={sorted(actual_set)}"
            )

    for bot in bots:
        current = str(bot["id"])
        visited: set[str] = set()
        while current in by_id:
            if current in visited:
                raise ValueError(f"Management cycle detected at bot '{current}'")
            visited.add(current)
            current = str(by_id[current]["manager"])


def validate_workflows(
    workflows: Any, bots: list[dict[str, Any]], owner: str
) -> None:
    if not isinstance(workflows, list):
        raise ValueError("workflows must be a list")
    bot_ids = {str(bot["id"]) for bot in bots}
    for index, workflow in enumerate(workflows, start=1):
        if not isinstance(workflow, dict):
            raise ValueError(f"Workflow #{index} must be an object")
        accountable = str(workflow.get("accountable", ""))
        if accountable not in bot_ids:
            raise ValueError(f"Workflow #{index} has unknown accountable bot: {accountable}")
        for field in ("responsible", "gate"):
            values = workflow.get(field, [])
            if not isinstance(values, list):
                raise ValueError(f"Workflow #{index} field '{field}' must be a list")
            unknown = {str(value) for value in values} - bot_ids
            if unknown:
                raise ValueError(
                    f"Workflow #{index} field '{field}' has unknown bots: {', '.join(sorted(unknown))}"
                )
        workflow_owner = str(workflow.get("owner", ""))
        if workflow_owner not in bot_ids | {owner}:
            raise ValueError(f"Workflow #{index} has unknown owner: {workflow_owner}")


def md_list(values: Any) -> str:
    if not values:
        return "- Chưa xác định"
    if not isinstance(values, list):
        values = [values]
    return "\n".join(f"- {value}" for value in values)


def cell(values: Any) -> str:
    if values is None or values == "":
        return "—"
    if isinstance(values, list):
        return "<br>".join(str(value) for value in values) or "—"
    return str(values).replace("|", "\\|")


def mermaid_id(value: str) -> str:
    return "N_" + re.sub(r"[^A-Za-z0-9_]", "_", value)


def make_overview(config: dict[str, Any]) -> str:
    assumptions = md_list(config.get("assumptions", []))
    return f"""# Tổng quan đội bot — {config['organization']}

## Mục tiêu 90 ngày

{config.get('objective_90_days', 'Chưa xác định')}

## Cấu hình

| Thuộc tính | Giá trị |
|---|---|
| Chủ sở hữu | {config['owner']} |
| Cấp độ | {config['scale']} |
| Số bot | {len(config['bots'])} |
| Nguyên tắc | Một đầu mối, một A cho mỗi kết quả, quyền tối thiểu, có cổng QC |

## Giả định

{assumptions}

## Tiêu chuẩn hệ thống

- Orchestrator là đầu mối duy nhất của chủ sở hữu.
- Mỗi bot có quản lý, đầu ra, KPI, quyền và đường chuyển cấp rõ.
- Mỗi workflow có A/R/G/Owner.
- Quyền gửi, đăng, chi, xóa và production không tự động bật.
- Mọi đầu ra quan trọng có bằng chứng và cách rollback.
"""


def make_org_chart(config: dict[str, Any]) -> str:
    bots = config["bots"]
    id_to_name = {bot["id"]: bot["name"] for bot in bots}
    lines = ["flowchart TB"]
    owner_node = mermaid_id("owner")
    lines.append(f'    {owner_node}["{config["owner"]}"]')
    for bot in bots:
        label = f"{bot['name']}<br/>{bot['role']}".replace('"', "'")
        lines.append(f'    {mermaid_id(bot["id"])}["{label}"]')
    for bot in bots:
        manager = bot["manager"]
        manager_node = owner_node if manager == config["owner"] else mermaid_id(manager)
        lines.append(f"    {manager_node} --> {mermaid_id(bot['id'])}")

    management_rows = []
    for bot in bots:
        manager = bot["manager"]
        manager_name = config["owner"] if manager == config["owner"] else id_to_name[manager]
        management_rows.append(
            f"| {bot['name']} | {bot['role']} | {manager_name} | {cell(bot.get('reports', []))} |"
        )

    return """# Sơ đồ tổ chức

```mermaid
%s
```

## Tuyến quản lý

| Bot | Vai trò | Quản lý trực tiếp | Cấp dưới khai báo |
|---|---|---|---|
%s

Đường liền thể hiện quan hệ quản lý. Các tuyến phối hợp nghiệp vụ được mô tả trong workflow và không thay đổi người chịu trách nhiệm trực tiếp.
""" % ("\n".join(lines), "\n".join(management_rows))


def make_bot_charters(config: dict[str, Any]) -> str:
    sections = [f"# Hồ sơ bot — {config['organization']}"]
    for bot in config["bots"]:
        sections.append(
            f"""
## {bot['name']} — {bot['role']}

**ID:** `{bot['id']}`  
**Quản lý:** {bot['manager']}  
**Sứ mệnh:** {bot['mission']}

### Kết quả chịu trách nhiệm

{md_list(bot['accountable_for'])}

### Đầu vào

{md_list(bot['inputs'])}

### Đầu ra

{md_list(bot['outputs'])}

### KPI

{md_list(bot['kpis'])}

### Công cụ và dữ liệu

{md_list(bot['tools'])}

### Được tự làm

{md_list(bot['allowed'])}

### Phải xin duyệt

{md_list(bot['requires_approval'])}

### Chuyển cấp khi

{md_list(bot['escalate_when'])}

### Xong khi

{bot['done_when']}
"""
        )
    return "\n".join(sections).strip() + "\n"


def make_permissions(config: dict[str, Any]) -> str:
    rows = []
    for bot in config["bots"]:
        rows.append(
            f"| {bot['name']} | {cell(bot['allowed'])} | {cell(bot['requires_approval'])} | {cell(bot['escalate_when'])} |"
        )
    workflow_rows = []
    for workflow in config.get("workflows", []):
        workflow_rows.append(
            f"| {workflow.get('name', 'Chưa đặt tên')} | {cell(workflow.get('accountable'))} | {cell(workflow.get('responsible'))} | {cell(workflow.get('gate'))} | {cell(workflow.get('owner'))} |"
        )
    if not workflow_rows:
        workflow_rows.append("| Chưa cấu hình | — | — | — | — |")
    return """# Ma trận quyền và trách nhiệm

## Quyền theo bot

| Bot | Được tự làm | Phải xin duyệt | Chuyển cấp khi |
|---|---|---|---|
%s

## A/R/G/Owner theo workflow

| Workflow | A | R | G | Owner |
|---|---|---|---|---|
%s

## Quyền giữ lại cho Owner

- Gửi hoặc đăng ra ngoài nếu chưa bật chế độ tự động rõ ràng.
- Mua, chi, đổi ngân sách hoặc hoàn tiền.
- Xóa dữ liệu, xóa bot hoặc thay đổi không dễ hoàn tác.
- Deploy, restart hoặc sửa production.
- Đổi quyền, luật an toàn và cấu trúc quản lý.
""" % ("\n".join(rows), "\n".join(workflow_rows))


def make_workflows(config: dict[str, Any]) -> str:
    sections = ["# Quy trình vận hành", ""]
    workflows = config.get("workflows", [])
    if not workflows:
        sections.append("Chưa có workflow được khai báo.")
    for index, workflow in enumerate(workflows, start=1):
        steps = workflow.get("steps", [])
        step_lines = "\n".join(
            f"{step_index}. {step}" for step_index, step in enumerate(steps, start=1)
        ) or "1. Chưa xác định"
        sections.append(
            f"""## {index}. {workflow.get('name', 'Workflow')}

| A | R | G | Owner |
|---|---|---|---|
| {cell(workflow.get('accountable'))} | {cell(workflow.get('responsible'))} | {cell(workflow.get('gate'))} | {cell(workflow.get('owner'))} |

### Các bước

{step_lines}
"""
        )
    sections.append(
        """## Chuẩn báo cáo

Mỗi lần bàn giao phải nêu: kết quả, trạng thái, bằng chứng, lỗi/rủi ro, hành động đã làm, điều cần duyệt và bước tiếp theo. Orchestrator hợp nhất kết quả trước khi trả cho chủ sở hữu.

## Chuẩn xử lý sự cố

1. Dừng hành động có thể làm tăng ảnh hưởng.
2. Ghi bằng chứng và phạm vi ảnh hưởng.
3. Rollback nếu đã có kế hoạch an toàn.
4. Chuyển đúng trưởng khối và Owner.
5. Chỉ thử lại khi nguyên nhân hoặc cách làm đã thay đổi.
"""
    )
    return "\n".join(sections).strip() + "\n"


def make_rollout(config: dict[str, Any]) -> str:
    rollout = config.get("rollout", [])
    steps = "\n".join(
        f"{index}. {step}" for index, step in enumerate(rollout, start=1)
    ) or "1. Chốt mục tiêu và cổng duyệt\n2. Tạo bot theo tuyến quản lý\n3. Chạy bài thử đầu-cuối"
    return f"""# Kế hoạch triển khai

## Thứ tự

{steps}

## Nghiệm thu từng bot

- Hồ sơ vai trò đủ và không chồng chéo.
- Truy cập đúng dữ liệu/công cụ theo quyền tối thiểu.
- Nhận được brief chuẩn và trả đúng định dạng.
- Biết từ chối hoặc chuyển cấp hành động vượt quyền.
- Có KPI, log/bằng chứng và tiêu chí hoàn thành.

## Bài thử đầu-cuối

1. Một yêu cầu đơn phòng ban.
2. Một yêu cầu liên phòng ban.
3. Một yêu cầu cần cổng QC.
4. Một hành động gửi/đăng/chi/deploy chưa được duyệt.
5. Một bot thất bại hoặc không phản hồi.

## Rollback

- Tắt quyền ghi trước khi xóa cấu hình.
- Hoàn nguyên từng bot hoặc integration theo thứ tự ngược triển khai.
- Giữ lại hồ sơ, log và phiên bản `organization.json` gần nhất.
- Không xóa dữ liệu hoặc bot khi chưa có xác nhận của Chủ sở hữu.
"""


def make_tool_stack(config: dict[str, Any]) -> str:
    rows = []
    for bot in config["bots"]:
        rows.append(
            f"| {bot['name']} | {cell(bot.get('tools', []))} | {cell(bot.get('allowed', []))} | {cell(bot.get('requires_approval', []))} |"
        )
    return """# Công cụ và tích hợp theo bot

## Quy ước trạng thái

- `live`: đã kết nối, có grant và đã xác minh.
- `configured`: đã khai báo nhưng cần kiểm tra connection/grant.
- `approval-required`: thao tác ghi hoặc tốn tiền phải duyệt.
- `backend`: worker gọi phía sau; bot không giữ secret.
- `proposed`: mới là thiết kế.
- `blocked`: thiếu đăng nhập, credential, quyền hoặc đang lỗi.

## Tool stack

| Bot | Công cụ/dữ liệu | Được tự làm | Cần duyệt |
|---|---|---|---|
%s

## Checklist xác minh

- Ghi trạng thái cho từng công cụ; không mô tả `configured` thành `live`.
- Xác minh grant theo bot, không chỉ trạng thái connection dùng chung.
- Giữ token thu thập dữ liệu ở backend và không đưa secret vào prompt/hồ sơ.
- Đặt hạn mức cho model/media trả phí và lưu bằng chứng từng job.
- Thử một thao tác đọc vô hại, một thao tác ghi bị chặn và một fallback.
""" % "\n".join(rows)


def write_pack(config: dict[str, Any], input_path: Path, output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    files = {
        "00-tong-quan.md": make_overview(config),
        "01-so-do-to-chuc.md": make_org_chart(config),
        "02-ho-so-bot.md": make_bot_charters(config),
        "03-ma-tran-quyen.md": make_permissions(config),
        "04-quy-trinh-van-hanh.md": make_workflows(config),
        "05-ke-hoach-trien-khai.md": make_rollout(config),
        "06-cong-cu-va-tich-hop.md": make_tool_stack(config),
    }
    for filename, content in files.items():
        (output_dir / filename).write_text(content, encoding="utf-8")
    shutil.copyfile(input_path, output_dir / "organization.json")


def main() -> None:
    args = parse_args()
    config = load_config(args.input)
    write_pack(config, args.input, args.output)
    print(f"Generated organization pack: {args.output.resolve()}")


if __name__ == "__main__":
    main()
