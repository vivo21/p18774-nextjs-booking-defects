// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import BookingPage from "../booking/web/BookingPage";

const listPayload = {
  bookings: [
    {
      booking_id: 1,
      title: "ops review",
      start_local: "09:00",
      end_local: "10:30",
    },
  ],
  date: "2026-01-20",
  ordering: "start_asc,booking_id_asc",
};

let listCalls = 0;
let postCalls = 0;
let postDelayMs = 0;

const server = setupServer(
  http.get("*/api/venues/:venueId/bookings", async () => {
    listCalls += 1;
    return HttpResponse.json(listPayload);
  }),
  http.post("*/api/venues/:venueId/bookings", async () => {
    postCalls += 1;
    if (postDelayMs > 0) await delay(postDelayMs);
    return HttpResponse.json(
      { error: { code: "booking_overlap", message: "该时段与已有预约冲突" } },
      { status: 409 }
    );
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

afterEach(() => {
  cleanup();
  server.resetHandlers();
  listCalls = 0;
  postCalls = 0;
  postDelayMs = 0;
});

afterAll(() => server.close());

function fillAndSubmit(utils) {
  fireEvent.change(utils.getByLabelText("预约主题"), { target: { value: "dup" } });
  fireEvent.click(utils.getByRole("button", { name: "提交预约" }));
}

describe("前端冲突提示（MSW 拦截 409）", () => {
  it("w1 409 booking_overlap 显示中文冲突提示", async () => {
    const utils = render(<BookingPage />);
    await waitFor(() => expect(listCalls).toBeGreaterThan(0));
    fillAndSubmit(utils);
    await waitFor(() => {
      expect(utils.container.querySelector("p.error")?.textContent).toBe(
        "该时段与已有预约冲突"
      );
    });
  });

  it("w2 409 后重新拉取列表（GET 至少 2 次）", async () => {
    const utils = render(<BookingPage />);
    await waitFor(() => expect(listCalls).toBeGreaterThan(0));
    fillAndSubmit(utils);
    await waitFor(() => expect(postCalls).toBe(1));
    await waitFor(() => expect(listCalls).toBeGreaterThanOrEqual(2));
  });

  it("w3 提交请求在途时按钮禁用，409 返回后恢复可用", async () => {
    postDelayMs = 80;
    const utils = render(<BookingPage />);
    await waitFor(() => expect(listCalls).toBeGreaterThan(0));
    const button = utils.getByRole("button", { name: "提交预约" });
    fillAndSubmit(utils);
    await waitFor(() => expect(button.disabled).toBe(true));
    await waitFor(() => expect(button.disabled).toBe(false), { timeout: 3000 });
    expect(postCalls).toBe(1);
  });
});
