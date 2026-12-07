import api from "./axios";

export const getAdminMentorBookings = async (params) => {
  const response = await api.get("/api/admin/mentor-bookings", params ? { params } : undefined);
  return response.data;
};

// Payment receipts (the same page the user received by e-mail) -> { receipt, html }
export const getSubscriptionReceipt = async (subscriptionId) => {
  const response = await api.get(`/api/admin/subscribers/${subscriptionId}/receipt`);
  return response.data?.data;
};

export const getMentorBookingReceipt = async (bookingId) => {
  const response = await api.get(`/api/admin/mentor-bookings/${bookingId}/receipt`);
  return response.data?.data;
};

export const saveAndEmailMentorMeetingLink = async (bookingId, meetingUrl) => {
  const response = await api.put(`/api/mentor-booking/admin/bookings/${bookingId}/meeting-link`, { meetingUrl });
  return response.data;
};

export const cancelAdminMentorBooking = async (bookingId, reason) => {
  const response = await api.post(`/api/mentor-booking/admin/bookings/${bookingId}/cancel`, { reason });
  return response.data;
};

export const rescheduleAdminMentorBooking = async (bookingId, data) => {
  const response = await api.post(`/api/mentor-booking/admin/bookings/${bookingId}/reschedule`, data);
  return response.data;
};

// After a session has ended: book a new (free) session with the same mentor. data = { studentEmail, date: "YYYY-MM-DD", timeSlot: "HH:mm-HH:mm" }
export const createAdminFollowUpSession = async (bookingId, data) => {
  const response = await api.post(`/api/mentor-booking/admin/bookings/${bookingId}/follow-up`, data);
  return response.data;
};

// A cancelled paid booking: book it again on the same row. data = { date: "YYYY-MM-DD", timeSlot: "HH:mm-HH:mm" }
export const rebookAdminMentorBooking = async (bookingId, data) => {
  const response = await api.post(`/api/mentor-booking/admin/bookings/${bookingId}/rebook`, data);
  return response.data;
};

// Creates the Google Meet link for a booking that has none (e.g. Google was unavailable at payment time).
export const createAdminGoogleMeetLink = async (bookingId) => {
  const response = await api.post(`/api/mentor-booking/admin/bookings/${bookingId}/google-meet`);
  return response.data;
};

export const getAdminMentorAvailability = async (mentorId) => {
  const response = await api.get(`/api/mentor/${mentorId}`);
  return response.data;
};

export const getAdminBookedMentorSlots = async (mentorId, date) => {
  const response = await api.get("/api/mentor-booking/booked-slots", { params: { mentorId, date } });
  return response.data;
};

export const getAdminTransactions = async (params) => {
  const response = await api.get("/api/admin/transactions", params ? { params } : undefined);
  return response.data;
};
