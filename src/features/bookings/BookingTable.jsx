import React, { useEffect } from "react";
import { Table, Input, Tag, Modal, Button, Alert, message, DatePicker, TimePicker, Select, Input as AntInput } from "antd";
import {
  SendOutlined,
  SearchOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import ReceiptModal from "../receipts/ReceiptModal";
import ViewReceiptButton from "../receipts/ViewReceiptButton";
import { useState } from "react";
import { getSerialNumber } from "../../utils/slNo";
import { getAdminMentorBookings, saveAndEmailMentorMeetingLink, cancelAdminMentorBooking, rescheduleAdminMentorBooking, rebookAdminMentorBooking, createAdminGoogleMeetLink } from "../../api/adminRecords";
import dayjs from "dayjs";
import { formatCurrency } from "../../utils/format";
import { isPaidStatus } from "../../utils/paymentStatus";
import useDebouncedValue from "../../hooks/useDebouncedValue";

const IST = "Asia/Kolkata";
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
// Calendar date (YYYY-MM-DD) of a value in Asia/Kolkata, never UTC.
const toIstDateKey = (value) => {
  if (value instanceof Date || (typeof value === "string" && !DATE_ONLY.test(value.trim()))) {
    const parsed = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value || "").trim().slice(0, 10);
    return parsed.toLocaleDateString("en-CA", { timeZone: IST });
  }
  return String(value || "").trim().slice(0, 10);
};
const { RangePicker } = DatePicker;
const BOOKING_STATUS_OPTIONS = [
  { value: "all", label: "All Status" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "rescheduled", label: "Rescheduled" },
  { value: "cancelled", label: "Cancelled" },
];
const PAYMENT_STATUS_OPTIONS = [
  { value: "all", label: "All Payments" },
  { value: "paid", label: "Paid" },
  { value: "pending", label: "Payment Pending" },
  { value: "failed", label: "Payment Failed" },
];

const rowsFrom = (response) => {
  const rows = Array.isArray(response) ? response : response?.data ?? response?.bookings ?? response?.mentorBookings ?? [];
  return Array.isArray(rows) ? rows : [];
};
const getBookingChangeErrorMessage = (error, fallback) => {
  const serverMessage = error?.response?.data?.message || error?.message || "";
  // The backend this portal talks to (VITE_API_URL) is older than the portal and lacks this action.
  if (error?.response?.status === 404 && /^Route not found/i.test(serverMessage)) {
    return "This action is not available on the server yet. Please deploy the latest backend and try again.";
  }
  if (/Mentorbooking.*Mentorpayment_bookingId_fkey|Mentorpayment_bookingId_fkey/i.test(serverMessage)) {
    return "This mentor already has a paid booking for this session. Please cancel or reschedule the existing booking before making this change.";
  }
  return serverMessage || fallback;
};
const firstValue = (...values) => values.find((value) => value !== undefined && value !== null && value !== "");
const displayValue = (value, fallback = "—") => value === undefined || value === null || value === "" ? fallback : value;
const getMeetingStart = (dateValue, timeSlot) => {
  const dateKey = toIstDateKey(dateValue);
  const match = String(timeSlot || "").trim().split("-")[0].trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3]?.toUpperCase();
  if (minutes > 59 || hours > 23 || (period && (hours < 1 || hours > 12))) return null;
  if (period === "PM" && hours < 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return new Date(`${dateKey}T${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00+05:30`);
};
// Same rule as the backend (src/utils/mentorBookingTime.js): the end of the slot, or start + 45 minutes.
const DEFAULT_SESSION_MINUTES = 45;
const getMeetingEnd = (dateValue, timeSlot) => {
  const startsAt = getMeetingStart(dateValue, timeSlot);
  if (!startsAt || Number.isNaN(startsAt.getTime())) return null;
  const endPart = String(timeSlot || "").split("-")[1]?.trim();
  const endsAt = endPart ? getMeetingStart(dateValue, endPart) : null;
  if (!endsAt || Number.isNaN(endsAt.getTime())) return new Date(startsAt.getTime() + DEFAULT_SESSION_MINUTES * 60000);
  return endsAt > startsAt ? endsAt : new Date(endsAt.getTime() + 24 * 60 * 60000);
};
// upcoming (before start) · live (start → end) · completed (after end) · invalid
const sessionPhaseAt = (booking, now) => {
  const startsAt = getMeetingStart(booking.bookingDateValue, booking.bookingTimeValue);
  const endsAt = getMeetingEnd(booking.bookingDateValue, booking.bookingTimeValue);
  if (!startsAt || !endsAt || Number.isNaN(startsAt.getTime())) return "invalid";
  if (now < startsAt) return "upcoming";
  return now < endsAt ? "live" : "completed";
};
const meetingStatusAt = (booking, now) => {
  const phase = sessionPhaseAt(booking, now);
  if (phase === "invalid") return "Schedule invalid";
  if (phase === "completed") return "Completed";
  if (phase === "live") return booking.meetingUrl ? "In progress" : "In progress · No link";
  return booking.meetingUrl ? "Link sent" : "Link required";
};
const isActivePaid = (record) => ["confirmed", "rescheduled"].includes(String(record.status).toLowerCase()) && isPaidStatus(record.paymentStatus);
const isCancelledPaid = (record) => String(record.status).toLowerCase() === "cancelled" && isPaidStatus(record.paymentStatus);
// Until the session ENDS: reschedule, cancel, send link. After it ends: only "Book new session".
const isBeforeEnd = (record, now) => ["upcoming", "live"].includes(sessionPhaseAt(record, now));
// Time-picker limits shared by the Reschedule and Book new session dialogs. Every hour and minute is
// shown; only times that have already passed are disabled.
const range = (length) => Array.from({ length }, (_, index) => index);
// Disables every time up to and including `limit` (a dayjs value).
const disableUpTo = (limit) => ({
  disabledHours: () => range(limit.minute() === 59 ? limit.hour() + 1 : limit.hour()),
  disabledMinutes: (hour) => (hour === limit.hour() ? range(limit.minute() + 1) : []),
});
// Start time: on today, only times after now.
const startTimeLimits = (selectedDate) => (selectedDate?.isSame(dayjs(), "day") ? disableUpTo(dayjs()) : {});
// End time: only times after the start time (the session must end on the same day).
const endTimeLimits = (startTime) => (startTime ? disableUpTo(startTime) : {});
// Suggested end time: start + 45 minutes, unless that runs past midnight.
const suggestedEnd = (startTime) => {
  if (!startTime) return null;
  const end = startTime.add(DEFAULT_SESSION_MINUTES, "minute");
  return end.isSame(startTime, "day") ? end : null;
};
const formatPickedSession = (date, start, end) => `${date.format("dddd, D MMMM YYYY")} · ${start.format("h:mm A")} – ${end.format("h:mm A")}`;
const mapBooking = (item, index) => {
  const user = firstValue(item.user, item.student, item.customer, item.userName, item.studentName);
  const mentor = firstValue(item.mentor, item.member, item.mentorName);
  const dateValue = firstValue(item.date, item.bookingDate, item.createdAt, item.created_at);
  const date = dateValue ? new Date(dateValue) : null;
  return {
    ...item,
    key: item.id ?? item._id ?? index,
    bookingDateValue: dateValue,
    bookingTimeValue: firstValue(item.timeSlot, item.time, item.bookingTime),
    user: typeof user === "object" ? firstValue(user.name, user.fullName, user.email) : displayValue(user),
    member: typeof mentor === "object" ? firstValue(mentor.name, mentor.fullName, mentor.email) : displayValue(mentor),
    date: date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("en-IN", { timeZone: IST }) : displayValue(dateValue),
    time: displayValue(item.time ?? item.timeSlot ?? item.bookingTime ?? (date && !Number.isNaN(date.getTime()) ? date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: IST }) : null)),
    receivedPayment: formatCurrency(firstValue(item.receivedPayment, item.amount, item.paymentAmount)),
    transactionId: displayValue(firstValue(item.transactionId, item.txnId, item.paymentIntentId)),
    paymentConfirmationId: firstValue(item.paymentConfirmationId, item.confirmationId, item.razorpayPaymentId),
    meetingLinkStatus: item.meetingLinkStatus || (item.meetingUrl ? "Link sent" : "Link required"),
    status: String(firstValue(item.bookingStatus, item.status, "pending")).trim().toLowerCase(),
    paymentStatus: String(firstValue(item.paymentStatus, item.payment?.status, "pending")).trim().toLowerCase(),
    mentorId: item.mentorId ?? item.mentor?.id,
    userEmail: firstValue(item.userEmail, typeof item.user === "object" ? item.user?.email : null, ""),
    parentBookingId: item.parentBookingId ?? null,
    // Time before the last reschedule / "Book new session" (shown in the Previous Session column).
    previousDate: item.previousDate ? new Date(item.previousDate).toLocaleDateString("en-IN", { timeZone: IST }) : null,
    previousTimeSlot: item.previousTimeSlot || null,
    // Rescheduled rows from before this field existed have no changeType: treat them as "rescheduled".
    changeType: item.changeType || (String(firstValue(item.bookingStatus, item.status, "")).toLowerCase() === "rescheduled" ? "rescheduled" : null),
  };
};
// History label shown above the meeting status in the Status column.
const CHANGE_LABELS = {
  rescheduled: "Rescheduled",
  cancelled_rebooked: "Cancelled · New session booked",
  completed_rebooked: "Completed · New session booked",
};

export default function BookingTable() {
  const [search, setSearch] = useState("");
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [total, setTotal] = useState(0);
  const [dateRange, setDateRange] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [refreshKey, setRefreshKey] = useState(0);
  const debouncedSearch = useDebouncedValue(search.trim(), 400);
  // Modal state
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [meetingUrl, setMeetingUrl] = useState("");
  const [savingMeetingUrl, setSavingMeetingUrl] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(null);
  const [rescheduleStartTime, setRescheduleStartTime] = useState(null);
  const [rescheduleEndTime, setRescheduleEndTime] = useState(null);
  const [savingChange, setSavingChange] = useState(false);
  const [creatingMeet, setCreatingMeet] = useState(false);
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [newSessionDate, setNewSessionDate] = useState(null);
  const [newSessionStart, setNewSessionStart] = useState(null);
  const [newSessionEnd, setNewSessionEnd] = useState(null);
  const [receiptTarget, setReceiptTarget] = useState(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const { current: currentPage, pageSize: currentPageSize } = pagination;
  const dateFrom = dateRange?.[0] ? dateRange[0].format("YYYY-MM-DD") : "";
  const dateTo = dateRange?.[1] ? dateRange[1].format("YYYY-MM-DD") : "";

  useEffect(() => {
    let cancelled = false;
    const params = { page: currentPage, limit: currentPageSize };
    if (debouncedSearch) params.search = debouncedSearch;
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    if (statusFilter !== "all") params.status = statusFilter;
    if (paymentFilter !== "all") params.paymentStatus = paymentFilter;
    setLoading(true);
    getAdminMentorBookings(params)
      .then((response) => {
        if (cancelled) return;
        const rows = rowsFrom(response).map(mapBooking);
        setData(rows);
        setTotal(Number(response?.pagination?.total ?? rows.length));
        setError("");
      })
      .catch((err) => { if (!cancelled) setError(err?.response?.data?.message || err?.message || "Could not load mentor bookings."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [currentPage, currentPageSize, debouncedSearch, dateFrom, dateTo, statusFilter, paymentFilter, refreshKey]);

  const goToFirstPage = () => setPagination((p) => ({ ...p, current: 1 }));

  const canRescheduleBooking = (record) => isActivePaid(record) && isBeforeEnd(record, now);
  const canCancelBooking = (record) => isActivePaid(record) && isBeforeEnd(record, now);
  const canSendLink = (record) => isActivePaid(record) && !record.meetingUrl && isBeforeEnd(record, now);
  // After a paid session ends, or once it is cancelled, the admin can book a new (free) session.
  const canBookNewSession = (record) => (isActivePaid(record) && sessionPhaseAt(record, now) === "completed") || isCancelledPaid(record);

  // Success toast, or a longer warning when an email failed or Google Meet had a problem.
  const showResult = (response, fallback) => {
    const result = response?.data || {};
    if (result.meetingWarning || (result.emailNotification && !result.emailNotification.sent)) {
      message.warning(response?.message || fallback, 10);
    } else {
      message.success(response?.message || fallback);
    }
  };

  const handleReset = () => {
    setSearch("");
    setDateRange(null);
    setStatusFilter("all");
    setPaymentFilter("all");
    goToFirstPage();
  };

  const handleSaveMeetingUrl = async () => {
    const bookingId = selected?.id ?? selected?.key;
    if (!bookingId || !meetingUrl.trim()) {
      message.error("Enter the meeting URL first.");
      return;
    }
    const enteredUrl = meetingUrl.trim();
    setSavingMeetingUrl(true);
    try {
      const response = await saveAndEmailMentorMeetingLink(bookingId, enteredUrl);
      const savedUrl = response?.data?.meetingUrl || enteredUrl;
      setData((current) => current.map((item) => item.id === bookingId || item.key === bookingId ? { ...item, meetingUrl: savedUrl, meetingLinkStatus: "Link sent" } : item));
      showResult(response, "Meeting link emailed to the student and mentor.");
      setOpen(false);
      setSelected(null);
      setMeetingUrl("");
    } catch (err) {
      message.error(err?.response?.data?.message || err?.message || "Could not save or email the meeting link.");
    } finally {
      setSavingMeetingUrl(false);
    }
  };

  const handleCreateGoogleMeet = async () => {
    const bookingId = selected?.id ?? selected?.key;
    if (!bookingId) return;
    setCreatingMeet(true);
    try {
      const response = await createAdminGoogleMeetLink(bookingId);
      const savedUrl = response?.data?.meetingUrl;
      setData((current) => current.map((item) => item.id === bookingId || item.key === bookingId ? { ...item, meetingUrl: savedUrl, meetingLinkStatus: "Link sent" } : item));
      showResult(response, "Google Meet link created and emailed to the student and mentor.");
      setOpen(false);
      setSelected(null);
      setMeetingUrl("");
    } catch (err) {
      message.error(err?.response?.data?.message || err?.message || "Could not create the Google Meet link.");
    } finally {
      setCreatingMeet(false);
    }
  };

  const openNewSession = (record) => {
    setSelected(record);
    setNewSessionDate(null);
    setNewSessionStart(null);
    setNewSessionEnd(null);
    setNewSessionOpen(true);
  };

  // Cancelled or ended booking: the SAME row is booked again with the new time (no new row). The backend
  // keeps the old time, shown in the Previous Session column.
  const handleCreateNewSession = async () => {
    if (!selected?.id || !newSessionDate || !newSessionStart || !newSessionEnd) return;
    if (!newSessionEnd.isAfter(newSessionStart)) {
      message.error("End time must be after start time.");
      return;
    }
    setSavingChange(true);
    try {
      const timeSlot = `${newSessionStart.format("HH:mm")}-${newSessionEnd.format("HH:mm")}`;
      const response = await rebookAdminMentorBooking(selected.id, { date: newSessionDate.format("YYYY-MM-DD"), timeSlot });
      showResult(response, "New session booked and emailed to the student and mentor.");
      setNewSessionOpen(false); setSelected(null);
      await reloadBookings();
    } catch (err) { message.error(getBookingChangeErrorMessage(err, "Could not book the new session.")); }
    finally { setSavingChange(false); }
  };

  const reloadBookings = async () => {
    setRefreshKey((key) => key + 1);
  };

  const handleCancelBooking = async () => {
    if (!selected?.id || !cancelReason.trim()) { message.error("Enter a cancellation reason."); return; }
    setSavingChange(true);
    try {
      const response = await cancelAdminMentorBooking(selected.id, cancelReason.trim());
      showResult(response, "Booking cancelled.");
      setCancelOpen(false); setOpen(false); setCancelReason(""); setSelected(null);
      await reloadBookings();
    } catch (err) { message.error(getBookingChangeErrorMessage(err, "Could not cancel booking.")); }
    finally { setSavingChange(false); }
  };

  const openReschedule = async (record) => {
    setSelected(record);
    setRescheduleDate(null);
    setRescheduleStartTime(null);
    setRescheduleEndTime(null);
    setRescheduleOpen(true);
  };

  // The meeting link never changes on a reschedule: the backend emails the current link again.
  const handleReschedule = async () => {
    if (!selected?.id || !rescheduleDate || !rescheduleStartTime || !rescheduleEndTime) return;
    if (!rescheduleEndTime.isAfter(rescheduleStartTime)) {
      message.error("End time must be after start time.");
      return;
    }
    setSavingChange(true);
    try {
      const timeSlot = `${rescheduleStartTime.format("HH:mm")}-${rescheduleEndTime.format("HH:mm")}`;
      const response = await rescheduleAdminMentorBooking(selected.id, { date: rescheduleDate.format("YYYY-MM-DD"), timeSlot });
      showResult(response, "Booking rescheduled.");
      setRescheduleOpen(false); setOpen(false); setSelected(null);
      await reloadBookings();
    } catch (err) { message.error(getBookingChangeErrorMessage(err, "Could not reschedule booking.")); }
    finally { setSavingChange(false); }
  };

  const columns = [
    {
      title: "SL",
      render: (_, __, index) => getSerialNumber(index, pagination),
      width: 60,
    },
    {
      title: "User Name",
      dataIndex: "user",
      width: 220,
      ellipsis: true,
    },
    {
      title: "Member Name",
      dataIndex: "member",
      width: 220,
      ellipsis: true,
      render: (value, record) => (
        <span>
          {value}
          {record.parentBookingId ? <Tag color="purple" style={{ marginLeft: 8 }} title={`Follow-up of booking #${record.parentBookingId}`}>Follow-up</Tag> : null}
        </span>
      ),
    },
    {
      title: "Date",
      dataIndex: "date",
      width: 140,
    },
    {
      title: "Time",
      dataIndex: "time",
      width: 120,
    },
    {
      title: "Previous Session",
      width: 190,
      render: (_, record) => record.previousTimeSlot
        ? <span className="text-slate-500" title="Date and time before the last reschedule or new session">{record.previousDate} · {record.previousTimeSlot}</span>
        : <span className="text-slate-400">—</span>,
    },
      {
      title: "Received Payment",
      dataIndex: "receivedPayment",
      width: 160,
    },
    {
      title: "Transaction ID",
      dataIndex: "transactionId",
      width: 180,
      ellipsis: true,
    },
    {
      // Payment receipt of the Razorpay payment (free follow-up sessions have none).
      title: "Receipt",
      align: "center",
      width: 180,
      render: (_, record) => record.receiptAvailable
        ? <ViewReceiptButton onClick={() => setReceiptTarget({ type: "mentorBooking", id: record.id })} />
        : <span className="text-slate-400" title={record.parentBookingId ? "Free follow-up session: no payment, so no receipt" : "No completed payment"}>{record.parentBookingId ? "Free session" : "—"}</span>,
    },
   
    {
      title: "Status",
      // Two tags: what happened to the booking (Rescheduled / Cancelled · New session booked / Completed ·
      // New session booked), then the current session's meeting status.
      render: (_, record) => {
        const bookingStatus = String(record.status || "pending").toLowerCase();
        if (bookingStatus === "cancelled") return <Tag color="red">Cancelled</Tag>;
        const linkStatus = meetingStatusAt(record, now);
        const phase = sessionPhaseAt(record, now);
        const color = phase === "invalid"
          ? "red"
          : phase === "completed"
            ? "default"
            : phase === "live"
              ? "blue"
              : linkStatus === "Link sent" ? "green" : bookingStatus === "confirmed" || bookingStatus === "rescheduled" ? "orange" : "default";
        const history = CHANGE_LABELS[record.changeType];
        return (
          <div className="flex flex-col items-start gap-1">
            {history ? <Tag color="purple">{history}</Tag> : null}
            <Tag color={color}>{linkStatus}</Tag>
          </div>
        );
      },
      width: 240,
    },
    {
      title: "Cancel",
      align: "center",
      width: 110,
      render: (_, record) => canCancelBooking(record)
        ? <Button size="small" type="primary" style={{ backgroundColor: "#dc2626", borderColor: "#dc2626", color: "#fff", opacity: 1, visibility: "visible", width: 84, fontWeight: 600 }} onClick={() => { setSelected(record); setCancelReason(""); setCancelOpen(true); }}>Cancel</Button>
        : null,
    },
    {
      title: "Reschedule",
      align: "center",
      width: 130,
      render: (_, record) => canRescheduleBooking(record)
        ? <Button size="small" type="primary" className="!border-[#9a2119] !bg-[#9a2119] !text-white hover:!border-[#7f1913] hover:!bg-[#7f1913] hover:!text-white" style={{ width: 112 }} onClick={() => openReschedule(record)}>Reschedule</Button>
        : null,
    },
    {
      title: "Send",
      align: "center",
      width: 80,
      render: (_, record) => canSendLink(record)
        ? <Button title="Send meeting link" onClick={() => { setSelected({ ...record, meetingLinkStatus: meetingStatusAt(record, new Date()) }); setMeetingUrl(record.meetingUrl || ""); setOpen(true); }} className="!flex !h-8 !w-8 !items-center !justify-center !border !border-[#9a2119] !text-[#9a2119] !opacity-100 !visible"><SendOutlined /></Button>
        : null,
    },
    {
      title: "New Session",
      align: "center",
      width: 160,
      render: (_, record) => canBookNewSession(record)
        ? <Button size="small" type="primary" className="!border-[#9a2119] !bg-[#9a2119] !text-white hover:!border-[#7f1913] hover:!bg-[#7f1913] hover:!text-white" style={{ width: 140 }} title={isCancelledPaid(record) ? "This session was cancelled. Book a new session with this mentor." : "The session has ended. Book a new session with this mentor."} onClick={() => openNewSession(record)}>Book new session</Button>
        : null,
    },
  ];

  return (
    <div className="w-full">

      {/* MAIN HEADING */}
      <h1 className="text-xl font-semibold text-[#9a2119] mb-6">
        Booking Management
      </h1>

      {/* CARD */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5">

        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-semibold text-[#9a2119]">
            Mentor Bookings
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Search user, mentor, txn, status..."
              value={search}
              prefix={<SearchOutlined className="text-[#9a2119]" />}
              className="h-8 w-full rounded-md border-[#9a2119] sm:w-64"
             
              onChange={(e) => { setSearch(e.target.value); goToFirstPage(); }}
            />

            <RangePicker
              value={dateRange}
              onChange={(value) => { setDateRange(value); goToFirstPage(); }}
              allowClear
            />

            <Select
              value={statusFilter}
              options={BOOKING_STATUS_OPTIONS}
              onChange={(value) => { setStatusFilter(value); goToFirstPage(); }}
              style={{ width: 150 }}
            />

            <Select
              value={paymentFilter}
              options={PAYMENT_STATUS_OPTIONS}
              onChange={(value) => { setPaymentFilter(value); goToFirstPage(); }}
              style={{ width: 160 }}
            />

            <Button
              onClick={handleReset}
               style={{ background: "#9a2119", borderColor: "#9a2119" ,color:"white"}}  >
              <ReloadOutlined />
              Reset
            </Button>
          </div>
        </div>

        {/* TABLE */}
        {error && <Alert className="mb-4" type="error" showIcon message={error} />}
        <Table
          columns={columns}
        dataSource={data}
          loading={loading}
          pagination={{ current: pagination.current, pageSize: pagination.pageSize, total, showSizeChanger: true, pageSizeOptions: [5, 10, 20, 50] }}
          onChange={(pag) => setPagination({ current: pag.current, pageSize: pag.pageSize })}
          scroll={{ x: "max-content" }}
        />
      </div>

      {/* VIEW MODAL */}
      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        title="Booking Details"
      >
        {selected && (
          <div className="space-y-2">
            {(() => {
              const phase = sessionPhaseAt(selected, now);
              const isExpired = phase === "completed" || phase === "invalid";
              return (
            <>
            {phase === "completed" && <Alert type="error" showIcon message="This session has ended. A meeting link can only be sent before the session ends. Use “Book new session” instead." />}
            {phase === "invalid" && <Alert type="error" showIcon message="This booking has an invalid date or start time, so the meeting link cannot be sent." />}
            <p><b>User:</b> {selected.user}</p>
            <p><b>Member:</b> {selected.member}</p>
            <p><b>Date:</b> {selected.date}</p>
            <p><b>Time:</b> {selected.time}</p>
            <p><b>Received Payment:</b> {selected.receivedPayment}</p>
            <p><b>Transaction ID:</b> {selected.transactionId}</p>
            {selected.paymentConfirmationId && String(selected.paymentConfirmationId).toUpperCase() !== "NA" && (
              <p><b>Payment Confirmation ID:</b> {selected.paymentConfirmationId}</p>
            )}
            <p>
              <b>Status:</b>{" "}
              <Tag color={String(selected.status).toLowerCase() === "confirmed" ? "green" : String(selected.status).toLowerCase() === "cancelled" ? "red" : "orange"} style={{ textTransform: "capitalize" }}>
                {selected.status}
              </Tag>
            </p>
            <div className="space-y-2 border-t pt-4">
              <label htmlFor="mentor-meeting-url" className="block text-sm font-semibold text-slate-700">Meeting URL</label>
              {isExpired ? null : (
              <>
              <Button type="primary" loading={creatingMeet} onClick={handleCreateGoogleMeet} className="!bg-[#9a2119]">
                Create Google Meet link
              </Button>
              <p className="m-0 text-xs text-slate-500">Creates a Google Meet link on the CareerMap Google account and emails it to the student and mentor. Or paste a link below.</p>
              <Input
                id="mentor-meeting-url"
                type="text"
                placeholder="meet.google.com/... or zoom.us/..."
                value={meetingUrl}
                onChange={(event) => setMeetingUrl(event.target.value)}
              />
              <p className="m-0 text-xs text-slate-500">Saving sends the link exactly as entered to both the student and mentor.</p>
              <Button type="primary" loading={savingMeetingUrl} disabled={!meetingUrl.trim()} onClick={handleSaveMeetingUrl} className="!bg-[#9a2119]">
                Save & Email Meeting Link
              </Button>
              </>
              )}
            </div>
            </>
              );
            })()}
          </div>
        )}
      </Modal>

      <Modal open={cancelOpen} title="Cancel booking" onCancel={() => setCancelOpen(false)} footer={<div className="flex justify-end gap-2"><Button onClick={() => setCancelOpen(false)}>Keep booking</Button><Button type="primary" loading={savingChange} disabled={!cancelReason.trim()} onClick={handleCancelBooking} style={{ backgroundColor: "#dc2626", borderColor: "#dc2626", color: "#fff", opacity: 1, visibility: "visible", minWidth: 160 }}>Confirm cancellation</Button></div>}>
        <p>Please enter the cancellation reason. The booking status will change to cancelled and both parties will receive an email.</p>
        <AntInput.TextArea rows={4} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} placeholder="Reason for cancellation" maxLength={1000} />
      </Modal>

      <Modal open={rescheduleOpen} title="Reschedule booking" onCancel={() => setRescheduleOpen(false)} footer={<div className="flex justify-end gap-2"><Button onClick={() => setRescheduleOpen(false)}>Cancel</Button><Button type="primary" loading={savingChange} disabled={!rescheduleDate || !rescheduleStartTime || !rescheduleEndTime || !rescheduleEndTime.isAfter(rescheduleStartTime)} onClick={handleReschedule} style={{ backgroundColor: "#9a2119", borderColor: "#9a2119", color: "#fff", opacity: 1, visibility: "visible", minWidth: 170 }}>Confirm reschedule</Button></div>}>
        <p className="mb-2">Choose today or any future date, then a start and end time. Only times that have already passed are disabled.</p>
        {selected && <p className="mb-4 text-sm"><b>Current session:</b> {selected.date} · {selected.time}</p>}
        <label htmlFor="reschedule-date" className="block text-sm font-semibold text-slate-700 mb-1">Date</label>
        <DatePicker
          id="reschedule-date"
          className="w-full mb-4"
          placeholder="Select date"
          value={rescheduleDate}
          onChange={(value) => { setRescheduleDate(value); setRescheduleStartTime(null); setRescheduleEndTime(null); }}
          disabledDate={(date) => !date || date.isBefore(dayjs().startOf("day"), "day")}
        />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="reschedule-start" className="block text-sm font-semibold text-slate-700 mb-1">Start time</label>
            <TimePicker
              id="reschedule-start"
              popupClassName="reschedule-time-picker-popup"
              className="w-full"
              value={rescheduleStartTime}
              onChange={(value) => { setRescheduleStartTime(value); setRescheduleEndTime(suggestedEnd(value)); }}
              placeholder="Start time"
              format="HH:mm"
              disabled={!rescheduleDate}
              disabledTime={() => startTimeLimits(rescheduleDate)}
            />
          </div>
          <div>
            <label htmlFor="reschedule-end" className="block text-sm font-semibold text-slate-700 mb-1">End time</label>
            <TimePicker
              id="reschedule-end"
              popupClassName="reschedule-time-picker-popup"
              className="w-full"
              placeholder="End time"
              value={rescheduleEndTime}
              onChange={setRescheduleEndTime}
              format="HH:mm"
              disabled={!rescheduleStartTime}
              disabledTime={() => endTimeLimits(rescheduleStartTime)}
            />
          </div>
        </div>
        {rescheduleDate && rescheduleStartTime && rescheduleEndTime && rescheduleEndTime.isAfter(rescheduleStartTime) && (
          <p className="mt-3 mb-0 text-sm"><b>New session:</b> {formatPickedSession(rescheduleDate, rescheduleStartTime, rescheduleEndTime)}</p>
        )}
        <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
          <b>Meeting link:</b>{" "}
          <span className="break-all">{selected?.meetingUrl || "No link yet. A Google Meet link will be created."}</span>
          <p className="m-0 mt-1 text-xs text-slate-500">The meeting link does not change. It is emailed again, as a Join meeting button, to the student and the mentor with the new time.</p>
        </div>
      </Modal>

      <Modal open={newSessionOpen} title="Book new session" onCancel={() => setNewSessionOpen(false)} footer={<div className="flex justify-end gap-2"><Button onClick={() => setNewSessionOpen(false)}>Cancel</Button><Button type="primary" loading={savingChange} disabled={!newSessionDate || !newSessionStart || !newSessionEnd || !newSessionEnd.isAfter(newSessionStart)} onClick={handleCreateNewSession} style={{ backgroundColor: "#9a2119", borderColor: "#9a2119", color: "#fff", opacity: 1, visibility: "visible", minWidth: 170 }}>Book & email link</Button></div>}>
        <p>
          {isCancelledPaid(selected || {})
            ? <>This session was cancelled. Choose a new date and time to book it again with <b>{selected?.member}</b>.</>
            : <>This session has ended. Choose a date and time for a new, free session with <b>{selected?.member}</b>.</>}{" "}
          This same booking row is updated with the new time (no new row is added, and the old time is shown under Previous Session). A new Google Meet link is created and emailed to the student and the mentor.
        </p>
        <p className="mb-2 text-sm"><b>Student:</b> {selected?.user}{selected?.userEmail ? ` (${selected.userEmail})` : ""}</p>
        <p className="mb-4 text-sm"><b>Current session:</b> {selected?.date} · {selected?.time}</p>
        <label htmlFor="new-session-date" className="block text-sm font-semibold text-slate-700 mb-1">Date</label>
        <DatePicker
          id="new-session-date"
          className="w-full mb-4"
          placeholder="Select date"
          value={newSessionDate}
          onChange={(value) => { setNewSessionDate(value); setNewSessionStart(null); setNewSessionEnd(null); }}
          disabledDate={(date) => !date || date.isBefore(dayjs().startOf("day"), "day")}
        />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="new-session-start" className="block text-sm font-semibold text-slate-700 mb-1">Start time</label>
            <TimePicker
              id="new-session-start"
              popupClassName="reschedule-time-picker-popup"
              className="w-full"
              value={newSessionStart}
              onChange={(value) => { setNewSessionStart(value); setNewSessionEnd(suggestedEnd(value)); }}
              placeholder="Start time"
              format="HH:mm"
              disabled={!newSessionDate}
              disabledTime={() => startTimeLimits(newSessionDate)}
            />
          </div>
          <div>
            <label htmlFor="new-session-end" className="block text-sm font-semibold text-slate-700 mb-1">End time</label>
            <TimePicker
              id="new-session-end"
              popupClassName="reschedule-time-picker-popup"
              className="w-full"
              placeholder="End time"
              value={newSessionEnd}
              onChange={setNewSessionEnd}
              format="HH:mm"
              disabled={!newSessionStart}
              disabledTime={() => endTimeLimits(newSessionStart)}
            />
          </div>
        </div>
        {newSessionDate && newSessionStart && newSessionEnd && newSessionEnd.isAfter(newSessionStart) && (
          <p className="mt-3 mb-0 text-sm"><b>New session:</b> {formatPickedSession(newSessionDate, newSessionStart, newSessionEnd)}</p>
        )}
        <p className="mt-3 mb-0 text-xs text-slate-500">The end time is filled in as start + 45 minutes; you can change it.</p>
      </Modal>

      <ReceiptModal target={receiptTarget} onClose={() => setReceiptTarget(null)} />
    </div>
  );
}
