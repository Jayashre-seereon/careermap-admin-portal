import React from "react";
import { Button, Input, Space, Table, Tag } from "antd";
import {
  EditOutlined,
  EyeOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import useTablePagination from "../../utils/useTablePagination";
import { getSerialNumber } from "../../utils/slNo";
import GuardedDeleteButton from "../../components/ui/GuardedDeleteButton";
import { expandModules, useCanManage } from "../../utils/moduleAccess";

function PermissionTable({
  data,
  roles = [],
  loading,
  onAddClick,
  onView,
  onEdit,
  onDelete,
  search,
  onSearch,
}) {
  const getRoleName = (roleId) =>
    roles.find((role) => role.id === roleId)?.name || "-";
  const canManage = useCanManage();

  const { pagination, tableProps } = useTablePagination(Array.isArray(data) ? data.length : 0);
  const columns = [
    { title: "#", render: (_, __, index) => getSerialNumber(index, pagination), width: 60 },
    {
      title: "Role",
      dataIndex: "roleId",
      width: 160,
      render: (roleId) => getRoleName(roleId),
    },
    {
      title: "Modules",
      dataIndex: "modules",
      render: (modules) =>
        Array.isArray(modules) && modules.length ? (
          <div className="flex flex-wrap gap-1">
            {modules.map((m) => (
              <Tag key={m} color="#9a2119">
                {m}
              </Tag>
            ))}
          </div>
        ) : (
          "-"
        ),
    },
    {
      title: "Actions",
      fixed: "right",
      width: 150,
      render: (_, record) => (
        <Space>
          <Button
            className="w-8 h-8 flex items-center justify-center rounded-md border border-[#9a2119] text-[#9a2119] hover:border-[#e57373] hover:text-[#e57373]"
            icon={<EyeOutlined />}
            onClick={() => onView(record)}
          />
          <Button
            className="w-8 h-8 flex items-center justify-center rounded-md border border-[#9a2119] text-[#9a2119] hover:border-[#e57373] hover:text-[#e57373]"
            icon={<EditOutlined />}
            onClick={() => onEdit(record)}
          />
          <GuardedDeleteButton
            allowed={canManage(expandModules(record.modules || []))}
            confirmTitle="Are you sure you want to delete this permission?"
            onConfirm={() => onDelete(record)}
          />
        </Space>
      ),
    },
  ];

  return (
    <div className="w-full bg-white p-5 rounded-2xl border">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold text-[#9a2119]">Permissions</h2>

        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <Input
            placeholder="Search by role or module..."
            prefix={<SearchOutlined className="text-[#9a2119]" />}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            className="w-full sm:w-64 h-8 rounded-md border-[#9a2119]"
          />
          <Button
            onClick={() => onSearch("")}
            style={{ background: "#9a2119", borderColor: "#9a2119", color: "white" }}
          >
            <ReloadOutlined />
            Reset
          </Button>
          <Button
            onClick={onAddClick}
            style={{ background: "#9a2119", borderColor: "#9a2119", color: "white" }}
          >
            + Add
          </Button>
        </div>
      </div>

      <Table
        columns={columns}
        dataSource={Array.isArray(data) ? [...data].reverse() : []}
        loading={loading}
        rowKey="id"
        {...tableProps}
        scroll={{ x: "max-content" }}
      />
    </div>
  );
}

export default PermissionTable;