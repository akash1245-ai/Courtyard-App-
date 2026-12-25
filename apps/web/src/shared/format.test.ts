import {
  formatDate,
  formatDateTime,
  formatTime,
  fromZonedDateTimeLocal,
  maskMobile,
  shortId,
  toZonedDateTimeLocal,
} from "./format";

const TZ = "Asia/Kolkata"; // UTC+5:30

describe("format helpers", () => {
  const iso = "2026-01-31T08:30:00Z"; // 14:00 IST

  it("formatDateTime renders in the society timezone", () => {
    const out = formatDateTime(iso, TZ);
    expect(out).toContain("31 Jan 2026");
    expect(out).toContain("2:00 PM");
  });

  it("formatDate renders date only", () => {
    expect(formatDate(iso, TZ)).toBe("31 Jan 2026");
  });

  it("formatTime renders time only", () => {
    expect(formatTime(iso, TZ)).toBe("2:00 PM");
  });

  it("handles invalid dates gracefully", () => {
    expect(formatDateTime("not-a-date", TZ)).toBe("—");
    expect(formatDate("", TZ)).toBe("—");
    expect(formatTime("garbage", TZ)).toBe("—");
  });

  it("toZonedDateTimeLocal produces a datetime-local value", () => {
    expect(toZonedDateTimeLocal(iso, TZ)).toBe("2026-01-31T14:00");
  });

  it("fromZonedDateTimeLocal round-trips back to an ISO instant", () => {
    const local = toZonedDateTimeLocal(iso, TZ);
    const back = fromZonedDateTimeLocal(local, TZ);
    expect(new Date(back).getTime()).toBe(new Date(iso).getTime());
  });

  it("fromZonedDateTimeLocal returns empty for invalid input", () => {
    expect(fromZonedDateTimeLocal("", TZ)).toBe("");
  });

  it("maskMobile shows only the last 4 digits", () => {
    expect(maskMobile("+919810012345")).toBe("••••••••2345");
    expect(maskMobile("9810012345")).toBe("••••••2345");
  });

  it("maskMobile handles short numbers", () => {
    expect(maskMobile("1234")).toBe("1234");
    expect(maskMobile("")).toBe("");
  });

  it("shortId returns the first 8 characters", () => {
    expect(shortId("9c704c35-83af-452e-92d2-7f58623c9889")).toBe("9c704c35");
    expect(shortId("")).toBe("");
  });
});
