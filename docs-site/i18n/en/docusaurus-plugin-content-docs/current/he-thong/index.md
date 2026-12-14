---
title: AIOS system overview
description: What Founder Agentic OS is made of, and where to read about each part.
sidebar_position: 1
slug: /he-thong/
---

**Founder Agentic OS (AIOS)** is an operating system for business owners: create many AI bots (the GenBot layer) and
coordinate them, alongside business modules such as spa management, CRM, customer care, marketing, video and accounting.

## Parts of the system

| Part | What it does | Docs |
|---|---|---|
| **Lenxy SMP (Spa)** | Customers, appointments, POS, treatment cards, stock, cash book, staff | [Open](../spa/index.mdx) |
| OS Map · Mission Control | Overview of bots, running work, approvals, runs, routines | [OS Map](./dieu-hanh/ban-do-os.mdx) · [Mission Control](./dieu-hanh/dieu-hanh.mdx) · [Review](./dieu-hanh/cho-duyet.mdx) |
| GenBot · Agents · Bot City | Create, assign and monitor AI bots | [Agents](./dieu-hanh/doi-ngu-bot.mdx) · [Bot City](./dieu-hanh/thanh-pho-bot.mdx) |
| Jarvis | Voice / chat assistant that can read the open screen | [Jarvis](./dieu-hanh/jarvis.mdx) |
| Brain · Skills | Notes, bot memory, skills library, business model, products | [Brain](./kien-thuc/kho-kien-thuc.mdx) · [Skills Library](./kien-thuc/thu-vien-ky-nang.mdx) |
| CRM | Customers, companies, sales pipeline, contracts & receivables | [CRM](./ban-hang/crm.mdx) · [Pipeline](./ban-hang/quy-trinh-ban-hang.mdx) |
| Customer care | Zalo, Pancake (Facebook, Instagram, Zalo OA), reply bots, broadcasts | [Zalo Care](./ban-hang/cham-soc-zalo.mdx) · [Broadcasts](./ban-hang/gui-tin-hang-loat.mdx) |
| Marketing | Brands, channels, Dream 100, content studio, results, ads, thumbnails | [Marketing overview](./marketing/tong-quan.mdx) |
| Video Studio | Templates, Talking Head Editor, characters & Flow, jobs | [Template library](./video-studio/thu-vien-mau.mdx) |
| Accounting | Cash flow, receivables, ledger, accounting bots | [Accounting](./tai-chinh-cai-dat/ke-toan-tong-quan.mdx) |
| Connections · Settings | Accounts, external services, keys, login codes | [Connections](./tai-chinh-cai-dat/ket-noi.mdx) · [Settings](./tai-chinh-cai-dat/cai-dat.mdx) |

## How bots work inside AIOS

Each business module hands work to GenBot bots: a bot reads the [Brain](./kien-thuc/kho-kien-thuc.mdx), uses skills from the
[Skills Library](./kien-thuc/thu-vien-ky-nang.mdx), and returns its result to [Review](./dieu-hanh/cho-duyet.mdx) for a person to approve.
Every bot run can be checked in [Runs](./dieu-hanh/luot-chay.mdx); recurring work is set up in [Routines](./dieu-hanh/lich-chay.mdx).

:::info
Screenshots come from the real system. Names, phone numbers, messages and API keys are replaced with fake data or blurred.
Screens with no data yet show their empty state.
:::
