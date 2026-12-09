import useSubmitGuard from "../../hooks/useSubmitGuard";
import React from "react";
import { Form, Select, Checkbox, Button, Tag } from "antd";
import { validationRules } from "../../utils/formValidation";
import { navSections } from "../../components/layout/navSections";
import { toSidebarModules, useGrantableModules } from "../../utils/moduleAccess";

// The module list is exactly the sidebar's modules, grouped under the same
// section headings as the sidebar (single source of truth).
const MODULE_GROUPS = navSections
  .map((section) => ({
    label: section.label,
    modules: Array.from(new Set(section.items.map((item) => item.module).filter(Boolean))),
  }))
  .filter((group) => group.modules.length > 0);

function PermissionForm({ roles = [], onSubmit, initialValues: rawInitialValues, disabled }) {
  const [form] = Form.useForm();
  const selectedRoleId = Form.useWatch("roleId", form);
  const selectedRole = roles.find((role) => role.id === selectedRoleId);

  // Everyone sees every module. Admins can give all of them; staff only the ones
  // they have themselves - the rest are greyed out. Modules already on the role
  // that the staff member doesn't have stay ticked but locked (the backend keeps them).
  const grantable = useGrantableModules();
  const canGive = React.useCallback((m) => !grantable || grantable.includes(m), [grantable]);

  // Only sidebar modules are shown and saved. Legacy names on older records are
  // converted to the sidebar modules they grant (e.g. "PlansQuiz" -> Plans + Quiz);
  // names with no sidebar page are dropped, so re-saving cleans the record.
  const initialValues = React.useMemo(() => {
    if (!rawInitialValues || !Array.isArray(rawInitialValues.modules)) return rawInitialValues;
    return { ...rawInitialValues, modules: toSidebarModules(rawInitialValues.modules) };
  }, [rawInitialValues]);

  React.useEffect(() => {
    if (initialValues) {
      form.setFieldsValue(initialValues);
    } else {
      form.resetFields();
    }
  }, [initialValues, form]);

  const handleFinish = async (values) => {
    try {
      // Staff only send the modules they can give; locked ones are kept by the backend.
      const payload = grantable
        ? { ...values, modules: (values.modules || []).filter(canGive) }
        : values;
      await onSubmit(payload);
      form.resetFields();
    } catch (err) {
      // keep values so the user can retry
    }
  };

  const [guardedSubmit, submitting] = useSubmitGuard(handleFinish);
  return (
    <Form
      layout="vertical"
      form={form}
      onFinish={guardedSubmit}
      validateTrigger={["onChange", "onBlur"]}
      initialValues={{ modules: [] }}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <h3 className="mb-1 text-lg font-semibold text-[#9a2119] md:col-span-2">
          Permission Details
        </h3>

        <Form.Item
          name="roleId"
          label="Role"
          rules={[validationRules.required("Role")]}
        >
          <Select
            placeholder="Select role"
            disabled={disabled}
            options={roles.map((role) => ({ label: role.name, value: role.id }))}
          />
        </Form.Item>

        <Form.Item
          name="modules"
          label="Modules"
          extra={
            grantable
              ? "Greyed-out modules are ones you don't have yourself, so you can't give or remove them."
              : undefined
          }
          className="md:col-span-2"
          rules={[
            {
              validator: (_, value) =>
                value && value.length > 0
                  ? Promise.resolve()
                  : Promise.reject(new Error("Please select at least one module")),
            },
          ]}
        >
          <Checkbox.Group
            disabled={disabled}
            className="flex max-h-96 w-full flex-col !flex-nowrap gap-4 overflow-y-auto overflow-x-hidden rounded-lg border p-4"
          >
            {MODULE_GROUPS.map((group) => (
              <div key={group.label} className="w-full shrink-0">
                <p className="mb-2 text-xs font-semibold tracking-widest text-slate-500">
                  {group.label}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {group.modules.map((item) => (
                    <Checkbox key={item} value={item} disabled={!canGive(item)}>
                      {item}
                    </Checkbox>
                  ))}
                </div>
              </div>
            ))}
          </Checkbox.Group>
        </Form.Item>

       
      </div>

      {!disabled && (
        <Button
          type="primary"
          htmlType="submit" loading={submitting}
          block
          style={{ background: "#9a2119", borderColor: "#9a2119" }}
        >
          Submit
        </Button>
      )}
    </Form>
  );
}

export default PermissionForm;
