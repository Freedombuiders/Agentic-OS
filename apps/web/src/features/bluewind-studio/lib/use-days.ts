// [BW] Hook dùng chung cho các màn Studio: chuỗi ngày đã khớp sổ đơn (cùng nguồn với tab Hôm nay, màn Bán hàng, bot báo cáo).
import { useMemo } from "react";
import type { ComSummary } from "@aios/shared";
import { useComSummary } from "@/features/commerce/commerce-api";
import { useNow } from "@/features/bluewind-studio/components/ui";
import { dayFraction, getDays, rememberCalibration, type Calibration } from "./metrics";

/** Sổ đơn chưa có đơn nào thì trả undefined: màn Studio giữ nguyên số mô phỏng. */
export function toCalibration(s?: ComSummary): Calibration | undefined {
  if (!s?.hasData) return undefined;
  const last = s.daily[s.daily.length - 1];
  const todayByChannel: Calibration["todayByChannel"] = {};
  if (last) for (const [k, v] of Object.entries(last)) if (k !== "day" && typeof v === "number") todayByChannel[k] = v;
  return { today: s.today, d30: { revenue: s.d30.revenue, orders: s.d30.orders }, todayByChannel };
}

export function useCalibration() {
  const { data } = useComSummary();
  const cal = useMemo(() => toCalibration(data), [data]);
  rememberCalibration(cal);
  return cal;
}

export function useDays() {
  const now = useNow(60000);
  const frac = dayFraction(now);
  const cal = useCalibration();
  const dayKey = now.toDateString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const days = useMemo(() => getDays(frac, now, cal), [frac, cal, dayKey]);
  return { days, frac, now, real: !!cal };
}
