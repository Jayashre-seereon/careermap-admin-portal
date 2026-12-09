import { Button, Popconfirm, Tooltip } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import { NO_DELETE_TOOLTIP } from "../../utils/moduleAccess";

// Delete button with confirm. When `allowed` is false (a staff member trying to
// delete something with more access than their own) it is disabled and a
// tooltip explains why.
export default function GuardedDeleteButton({ allowed = true, confirmTitle, onConfirm }) {
  if (!allowed) {
    return (
      <Tooltip title={NO_DELETE_TOOLTIP}>
        <span>
          <Button danger icon={<DeleteOutlined />} disabled />
        </span>
      </Tooltip>
    );
  }

  return (
    <Popconfirm title={confirmTitle} onConfirm={onConfirm}>
      <Button danger icon={<DeleteOutlined />} />
    </Popconfirm>
  );
}
