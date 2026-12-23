// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, fireEvent, waitFor, cleanup } from "@testing-library/react";
import BookingPage from "../web/BookingPage";

afterEach(cleanup);

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

const oneBooking = {
  bookings: [
    { booking_id: 1, title: "ops review", start_local: "09:00", end_local: "10:30" },
  ],
  date: "2026-01-20",
  ordering: "start_asc,booking_id_asc",
};

type FetchCall = { url: string; init?: RequestInit };
type MockResult = { status: number; body: unknown };

function mockFetch(handler: (call: FetchCall) => MockResult) {
  const calls: FetchCall[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const call = { url, init };
    calls.push(call);
    const r = handler(call);
    return jsonResponse(r.status, r.body) as unknown as Response;
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

const ok = (body: unknown): MockResult => ({ status: 200, body });

describe("预约页（前端契约回归）", () => {
  it("w1 列表按服务端回显的 start_local/end_local 渲染", async () => {
    mockFetch(() => ok(oneBooking));
    const { container } = render(<BookingPage />);
    await waitFor(() => {
      expect(container.textContent).toContain("ops review");
    });
    expect(container.textContent).toContain("09:00–10:30");
  });

  it("w2 冲突错误按 code 映射为中文提示", async () => {
    const calls = mockFetch((c) =>
      c.init?.method === "POST"
        ? { status: 409, body: { error: { code: "booking_overlap", message: "x" } } }
        : ok(oneBooking)
    );
    const { container, getByLabelText, getByRole } = render(<BookingPage />);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    fireEvent.change(getByLabelText("预约主题"), { target: { value: "dup" } });
    fireEvent.click(getByRole("button", { name: "提交预约" }));
    await waitFor(() => {
      expect(container.querySelector("p.error")?.textContent).toBe(
        "该时段与已有预约冲突"
      );
    });
  });

  it("w3 切换租户后按新 X-Tenant-Id 重新拉取", async () => {
    const calls = mockFetch(() => ok(oneBooking));
    const rendered = render(<BookingPage />);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    fireEvent.change(rendered.getByLabelText("租户"), { target: { value: "t_globex" } });
    await waitFor(() => {
      const headers = calls
        .filter((c) => !c.init?.method)
        .map((c) => (c.init?.headers as Record<string, string>)?.["X-Tenant-Id"]);
      expect(headers).toContain("t_globex");
    });
  });

  it("w4 创建成功后列表重新拉取（至少两次 GET）", async () => {
    const calls = mockFetch((c) =>
      c.init?.method === "POST" ? { status: 201, body: { booking: {}, replayed: false } } : ok(oneBooking)
    );
    const { getByLabelText, getByRole } = render(<BookingPage />);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    fireEvent.change(getByLabelText("预约主题"), { target: { value: "fresh" } });
    fireEvent.click(getByRole("button", { name: "提交预约" }));
    await waitFor(() => {
      const gets = calls.filter((c) => !c.init?.method);
      expect(gets.length).toBeGreaterThanOrEqual(2);
      expect(calls.some((c) => c.init?.method === "POST")).toBe(true);
    });
  });

  it("w5 空列表显示空态文案", async () => {
    mockFetch(() => ok({ bookings: [], date: "2026-01-20", ordering: "start_asc,booking_id_asc" }));
    const { container } = render(<BookingPage />);
    await waitFor(() => {
      expect(container.querySelector("p.empty")?.textContent).toBe("本日暂无预约");
    });
  });
});
