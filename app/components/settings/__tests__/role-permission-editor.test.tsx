/** @jest-environment jsdom */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { PERMISSION_DEFINITIONS } from "@/lib/shared/permissions";
import {
  RolePermissionEditor,
  type PermissionItem,
} from "@/app/components/settings/role-permission-editor";

const permissions: PermissionItem[] = PERMISSION_DEFINITIONS.map((item) => ({
  code: item.code,
  module: item.module,
  action: item.action,
  description: item.description,
}));

describe("RolePermissionEditor", () => {
  it("renders business responsibility groups instead of a permission matrix", () => {
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={["purchase_order.view", "purchase_order.create"]}
        onChange={jest.fn()}
      />
    );

    expect(
      screen.getByRole("button", { name: /采购工作/ })
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("checkbox", { name: "查看采购单、台账与汇总" })
    ).toBeChecked();
    expect(
      within(screen.getByRole("button", { name: /采购工作/ })).getByText(
        "部分授权"
      )
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("button", { name: /库存与出库/ })).getByText(
        "未授权"
      )
    ).toBeInTheDocument();
    expect(screen.queryByText("专项操作")).not.toBeInTheDocument();
    expect(screen.queryByText("权限域")).not.toBeInTheDocument();
  });

  it("uses concise responsibility states instead of repeating action labels", () => {
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={["purchase_order.view"]}
        onChange={jest.fn()}
      />
    );

    const purchaseGroup = screen.getByRole("region", { name: "采购工作权限" });
    expect(purchaseGroup).toBeInTheDocument();
    expect(screen.getByText("只读")).toBeInTheDocument();
    expect(screen.queryByText("查看、新增、修改 等")).not.toBeInTheDocument();
  });

  it.each([
    {
      label: "未授权",
      selectedCodes: [],
    },
    {
      label: "只读",
      selectedCodes: ["purchase_order.view"],
    },
    {
      label: "部分授权",
      selectedCodes: ["purchase_order.view", "purchase_order.create"],
    },
    {
      label: "全部授权",
      selectedCodes: [
        "purchase_order.view",
        "purchase_order.create",
        "purchase_order.update",
        "purchase_order.export",
      ],
    },
  ])("renders the $label responsibility summary", ({ label, selectedCodes }) => {
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={selectedCodes}
        onChange={jest.fn()}
      />
    );

    const purchaseGroup = screen.getByRole("button", { name: /采购工作/ });
    expect(within(purchaseGroup).getByText(label)).toBeInTheDocument();
    expect(
      within(purchaseGroup).queryByText(/已配置|未配置|可操作/)
    ).not.toBeInTheDocument();
  });

  it("does not render the hidden system administrator capability", () => {
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={["system.admin"]}
        onChange={jest.fn()}
      />
    );

    expect(
      screen.queryByRole("checkbox", { name: "管理系统级能力" })
    ).not.toBeInTheDocument();
  });

  it("emits the next selected code set when a permission is toggled", () => {
    const onChange = jest.fn();
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={["purchase_order.view"]}
        onChange={onChange}
      />
    );

    fireEvent.click(
      screen.getByRole("checkbox", { name: "新增采购单" })
    );

    expect(onChange).toHaveBeenCalledWith([
      "purchase_order.view",
      "purchase_order.create",
    ]);
  });

  it("disables every visible permission in read-only mode", () => {
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={["purchase_order.view"]}
        onChange={jest.fn()}
        readOnly
      />
    );

    for (const checkbox of screen.getAllByRole("checkbox")) {
      expect(checkbox).toBeDisabled();
    }
  });

  it("associates each permission with its business description", () => {
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={["purchase_order.view"]}
        onChange={jest.fn()}
      />
    );

    const checkbox = screen.getByRole("checkbox", {
      name: "查看采购单、台账与汇总",
    });
    const descriptionId = checkbox.getAttribute("aria-describedby");
    expect(descriptionId).toBeTruthy();
    expect(document.getElementById(descriptionId ?? "")).toHaveTextContent(
      "查看采购记录、明细分页台账和汇总数据。"
    );
  });

  it("opens another responsibility group on demand", () => {
    render(
      <RolePermissionEditor
        permissions={permissions}
        selectedCodes={["purchase_order.view"]}
        onChange={jest.fn()}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /排程与生产/ })
    );

    expect(
      screen.getByRole("checkbox", { name: "查看排程" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /采购工作/ })
    ).toHaveAttribute("aria-expanded", "false");
  });
});
