import { Button } from "antd";
import { FileTextOutlined } from "@ant-design/icons";

// "View Receipt" button for table rows (Subscribers, Mentor Booking).
// Icon and text sit in ONE centred span: the global table-button rules in index.css give every direct
// child span of a button width:100% and remove the padding, which would split the icon and text apart.
export default function ViewReceiptButton({ onClick }) {
  return (
    <Button size="small" onClick={onClick} style={{ width: 140, color: "#9a2119", borderColor: "#9a2119" }}>
      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%" }}>
        <FileTextOutlined />
        <span>View Receipt</span>
      </span>
    </Button>
  );
}
