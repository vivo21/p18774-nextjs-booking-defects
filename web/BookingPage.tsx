"use client";

import { useCallback, useEffect, useState } from "react";

interface BookingItem {
  booking_id: number;
  title: string;
  start_local: string;
  end_local: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  booking_overlap: "该时段与已有预约冲突",
  attendee_over_capacity: "人数超过场地容量",
  invalid_duration: "时长必须是 15 的倍数（15 到 480）",
  invalid_client_request_id: "缺少请求标识，请刷新页面重试",
};

let reqCounter = 0;

export default function BookingPage() {
  const [tenantId, setTenantId] = useState("t_acme");
  const [venueId, setVenueId] = useState("v_harbor");
  const [date, setDate] = useState("2026-01-20");
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [errorText, setErrorText] = useState("");
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [start, setStart] = useState("09:00");
  const [duration, setDuration] = useState(60);
  const [attendees, setAttendees] = useState(4);

  const fetchList = useCallback(async () => {
    const res = await fetch(`/api/venues/${venueId}/bookings?date=${date}`, {
      headers: { "X-Tenant-Id": tenantId },
    });
    if (res.ok) {
      const data = await res.json();
      setBookings(data.bookings as BookingItem[]);
    }
  }, [tenantId, venueId, date]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorText("");
    try {
      const res = await fetch(`/api/venues/${venueId}/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Tenant-Id": tenantId,
        },
        body: JSON.stringify({
          date,
          start,
          duration_min: duration,
          title,
          attendee_count: attendees,
          client_request_id: `web-${++reqCounter}`,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const code = data?.error?.code ?? "";
        setErrorText(ERROR_MESSAGES[code] ?? "保存失败，请稍后重试");
      } else {
        setTitle("");
        await fetchList();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <main>
      <h1>场地预约台</h1>
      <div className="filters">
        <label>
          租户
          <select
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
            aria-label="租户"
          >
            <option value="t_acme">Acme Freight</option>
            <option value="t_globex">Globex Foods</option>
          </select>
        </label>
        <label>
          场地
          <select
            value={venueId}
            onChange={(e) => setVenueId(e.target.value)}
            aria-label="场地"
          >
            <option value="v_harbor">Harbor Room</option>
            <option value="v_loft">Loft Studio</option>
            <option value="v_atelier">Atelier Hall</option>
          </select>
        </label>
        <label>
          日期
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="日期"
          />
        </label>
      </div>

      {bookings.length === 0 ? (
        <p className="empty">本日暂无预约</p>
      ) : (
        <ul className="booking-list">
          {bookings.map((b) => (
            <li key={b.booking_id} data-testid={`booking-${b.booking_id}`}>
              {b.title} · {b.start_local}–{b.end_local}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={onSubmit} className="booking-form">
        <label>
          预约主题
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="预约主题"
          />
        </label>
        <input
          value={start}
          onChange={(e) => setStart(e.target.value)}
          aria-label="开始时间"
        />
        <select
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          aria-label="时长"
        >
          <option value={30}>30 分钟</option>
          <option value={60}>60 分钟</option>
          <option value={90}>90 分钟</option>
        </select>
        <input
          type="number"
          value={attendees}
          onChange={(e) => setAttendees(Number(e.target.value))}
          aria-label="人数"
        />
        <button type="submit" disabled={saving}>
          提交预约
        </button>
      </form>
      {errorText ? <p className="error">{errorText}</p> : null}
    </main>
  );
}
