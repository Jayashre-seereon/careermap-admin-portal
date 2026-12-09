import React, { useEffect, useMemo, useState } from "react";
import { Form, Input, Select, Button, Switch, message } from "antd";
import { validationRules } from "../../utils/formValidation";
import { getRoleModules, useGrantableModules } from "../../utils/moduleAccess";

function StaffForm({ roles = [], onSubmit, initialValues, disabled, mode }) {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  // Everyone sees every role. Admins can assign any; staff only roles whose
  // modules they all have themselves - the rest are greyed out. The staff
  // member's current role stays selectable when editing.
  const grantable = useGrantableModules();
  const roleOptions = useMemo(
    () =>
      roles.map((role) => {
        const allowed =
          !grantable ||
          role.id === initialValues?.roleId ||
          getRoleModules(role).every((m) => grantable.includes(m));
        return {
          label: role.name,
          value: role.id,
          disabled: !allowed,
          title: allowed ? undefined : "This role has access you don't have yourself.",
        };
      }),
    [roles, grantable, initialValues?.roleId]
  );

  useEffect(() => {
    if (initialValues) {
      form.setFieldsValue({ status: true, ...initialValues });
    } else {
      form.resetFields();
    }
  }, [initialValues, form]);

  const handleFinish = async (values) => {
    if (submitting) return;
    try {
      setSubmitting(true);
      const payload = { ...values };
      // Don't overwrite the existing password with a blank one on edit
      if (mode === "edit" && !payload.password) {
        delete payload.password;
      }
      await onSubmit(payload);
      form.resetFields();
    } catch (err) {
      const errMsg =
        err?.response?.data?.message || err?.message || "Something went wrong. Please try again.";

      // Show as a toast
      message.error(errMsg);

      // If the error is about email, also show it inline under the field
      if (errMsg.toLowerCase().includes("email")) {
        form.setFields([
          {
            name: "email",
            errors: [errMsg],
          },
        ]);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Form
      layout="vertical"
      form={form}
      onFinish={handleFinish}
      validateTrigger={["onChange", "onBlur"]}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <h3 className="mb-1 text-lg font-semibold text-[#9a2119] md:col-span-2">
          Staff Details
        </h3>

        <Form.Item name="name" label="Name" rules={[validationRules.required("Name")]}>
          <Input placeholder="Enter name" disabled={disabled} />
        </Form.Item>

        <Form.Item
          name="email"
          label="Email"
          rules={[validationRules.required("Email"), validationRules.email("Email")]}
        >
          <Input placeholder="Enter email" disabled={disabled} />
        </Form.Item>

        <Form.Item
          name="password"
          label={mode === "edit" ? "Password (leave blank to keep current)" : "Password"}
          rules={
            mode === "edit"
              ? [{ min: 8, message: "Password must be at least 8 characters." }]
              : [
                  validationRules.required("Password"),
                  { min: 8, message: "Password must be at least 8 characters." },
                ]
          }
        >
          <Input.Password placeholder="Enter password" disabled={disabled} />
        </Form.Item>

        <Form.Item name="roleId" label="Role" rules={[validationRules.required("Role")]}>
          <Select
            placeholder="Select role"
            disabled={disabled}
            options={roleOptions}
          />
        </Form.Item>

        <Form.Item name="status" label="Active" valuePropName="checked" initialValue={true}>
          <Switch disabled={disabled} checkedChildren="Active" unCheckedChildren="Inactive" />
        </Form.Item>
      </div>

      {!disabled && (
        <Button
          type="primary"
          htmlType="submit"
          block
          loading={submitting}
          disabled={submitting}
          style={{ background: "#9a2119", borderColor: "#9a2119" }}
        >
          Submit
        </Button>
      )}
    </Form>
  );
}

export default StaffForm;
