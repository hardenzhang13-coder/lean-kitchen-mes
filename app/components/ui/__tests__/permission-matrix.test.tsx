/** @jest-environment jsdom */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { PermissionMatrix, type PermissionItem } from "../permission-matrix";

const catalog: PermissionItem[] = [
  { code: "dashboard.view", module: "工作台", action: "查看", description: null },
  { code: "dish.view", module: "菜品档案", action: "查看", description: null },
  { code: "dish.create", module: "菜品档案", action: "新增", description: null },
  { code: "dish.update", module: "菜品档案", action: "编辑", description: null },
  { code: "dish.publish", module: "菜品档案", action: "发布", description: null },
  { code: "schedule.view", module: "菜品排程", action: "查看", description: null },
  { code: "schedule.confirm", module: "菜品排程", action: "确认", description: null },
  { code: "system.admin", module: "系统", action: "管理", description: null },
];

const renderMatrix = (selectedCodes: string[]) => {
  const onChange = jest.fn();
  const view = render(
    <PermissionMatrix permissions={catalog} selectedCodes={selectedCodes} onChange={onChange} />
  );
  return { onChange, ...view };
};

describe("PermissionMatrix 勾选一致性联动", () => {
  it("勾选写权限时自动带上该模块「查看」", () => {
    const { onChange } = renderMatrix([]);
    fireEvent.click(screen.getByRole("checkbox", { name: "菜品档案·编辑" }));
    expect(onChange).toHaveBeenCalledWith(
      expect.arrayContaining(["dish.update", "dish.view"])
    );
    const next = onChange.mock.calls[0][0] as string[];
    expect(next).toHaveLength(2);
  });

  it("专项操作同样触发查看联动", () => {
    const { onChange } = renderMatrix([]);
    fireEvent.click(screen.getByRole("checkbox", { name: "菜品排程·确认" }));
    expect(onChange).toHaveBeenCalledWith(["schedule.confirm", "schedule.view"]);
  });

  it("取消「查看」时同步移除该模块写权限", () => {
    const { onChange } = renderMatrix(["dish.view", "dish.create", "dish.update", "dish.publish"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "菜品档案·查看" }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("取消单个写权限不影响其余勾选", () => {
    const { onChange } = renderMatrix(["dish.view", "dish.create", "dish.update"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "菜品档案·新增" }));
    expect(onChange).toHaveBeenCalledWith(["dish.view", "dish.update"]);
  });

  it("无查看动作的模块（系统）不联动", () => {
    const { onChange } = renderMatrix([]);
    fireEvent.click(screen.getByRole("checkbox", { name: "系统·管理" }));
    expect(onChange).toHaveBeenCalledWith(["system.admin"]);
  });

  it("勾选「查看」本身不触发额外权限", () => {
    const { onChange } = renderMatrix([]);
    fireEvent.click(screen.getByRole("checkbox", { name: "菜品档案·查看" }));
    expect(onChange).toHaveBeenCalledWith(["dish.view"]);
  });

  it("行级 N/M 切换勾上整行（含查看，天然一致）", () => {
    const { onChange } = renderMatrix([]);
    const row = screen.getByRole("row", { name: /菜品档案/ });
    fireEvent.click(within(row).getByTitle("勾选本行全部权限"));
    expect(onChange).toHaveBeenCalledWith(
      expect.arrayContaining(["dish.view", "dish.create", "dish.update", "dish.publish"])
    );
  });

  it("只读时不触发任何勾选", () => {
    const onChange = jest.fn();
    render(
      <PermissionMatrix permissions={catalog} selectedCodes={["dish.view"]} onChange={onChange} readOnly />
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "菜品档案·编辑" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
