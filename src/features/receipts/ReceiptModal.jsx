import { useEffect, useRef, useState } from "react";
import { Alert, Button, Modal, Spin } from "antd";
import { PrinterOutlined } from "@ant-design/icons";
import { getMentorBookingReceipt, getSubscriptionReceipt } from "../../api/adminRecords";

const LOADERS = {
  subscription: getSubscriptionReceipt,
  mentorBooking: getMentorBookingReceipt,
};

/**
 * Shows a payment receipt: the same page the user received by e-mail, with Print / Save as PDF.
 * target: { type: "subscription" | "mentorBooking", id } to open, or null when closed.
 */
export default function ReceiptModal({ target, onClose }) {
  const frameRef = useRef(null);
  const type = target?.type;
  const id = target?.id;
  const key = type && id !== undefined && id !== null ? `${type}:${id}` : null;
  // Result of the last load, tagged with the receipt it belongs to.
  const [result, setResult] = useState({ key: null, html: "", receiptNo: "", error: "" });

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    LOADERS[type](id)
      .then((data) => {
        if (cancelled) return;
        if (!data?.html) throw new Error("The receipt is empty.");
        setResult({ key, html: data.html, receiptNo: data.receipt?.receiptNo || "", error: "" });
      })
      .catch((error) => {
        if (!cancelled) {
          setResult({ key, html: "", receiptNo: "", error: error?.response?.data?.message || error?.message || "Could not load the receipt." });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key, type, id]);

  const current = key && result.key === key ? result : null;
  const state = {
    loading: Boolean(key) && !current,
    html: current?.html || "",
    receiptNo: current?.receiptNo || "",
    error: current?.error || "",
  };

  const handlePrint = () => {
    try {
      const frameWindow = frameRef.current?.contentWindow;
      frameWindow.focus();
      frameWindow.print();
    } catch {
      // Fallback: print the receipt from a new tab.
      const printWindow = window.open("", "_blank");
      if (!printWindow) return;
      printWindow.document.write(state.html);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    }
  };

  return (
    <Modal
      open={Boolean(target)}
      onCancel={onClose}
      width={760}
      centered
      title={`Payment Receipt${state.receiptNo ? ` · ${state.receiptNo}` : ""}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button
            type="primary"
            icon={<PrinterOutlined />}
            disabled={!state.html}
            onClick={handlePrint}
            style={{ backgroundColor: "#9a2119", borderColor: "#9a2119", color: "#fff" }}
          >
            Print / Save PDF
          </Button>
        </div>
      }
    >
      {state.loading && (
        <div className="flex h-64 items-center justify-center">
          <Spin />
        </div>
      )}
      {state.error && <Alert type="error" showIcon message="Receipt not available" description={state.error} />}
      {state.html && (
        <iframe
          ref={frameRef}
          title="Payment receipt"
          srcDoc={state.html}
          sandbox="allow-same-origin allow-modals"
          style={{ width: "100%", height: "70vh", border: "1px solid #e5e7eb", borderRadius: 8, background: "#f4f4f5" }}
        />
      )}
    </Modal>
  );
}
