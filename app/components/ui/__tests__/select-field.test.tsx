/** @jest-environment jsdom */

import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { SelectField } from "../select-field";

function FilterHarness({ onChangeSpy }: { onChangeSpy: (value: string) => void }) {
  const [value, setValue] = useState("1");
  return (
    <SelectField
      ariaLabel="筛选门店"
      value={value}
      onChange={(next) => {
        onChangeSpy(next);
        setValue(next);
      }}
      options={[
        { value: "", label: "全部门店" },
        { value: "1", label: "总店" },
        { value: "2", label: "二店" },
      ]}
      placeholder="全部门店"
    />
  );
}

function selectOption(option: HTMLElement) {
  fireEvent.pointerDown(option);
  fireEvent.mouseDown(option);
  fireEvent.pointerUp(option);
  fireEvent.mouseUp(option);
  fireEvent.click(option);
}

describe("SelectField", () => {
  it("选定具体项后可切回空串「全部」选项", async () => {
    const onChangeSpy = jest.fn();
    render(<FilterHarness onChangeSpy={onChangeSpy} />);

    const trigger = screen.getByRole("combobox", { name: "筛选门店" });
    expect(trigger).toHaveTextContent("总店");

    fireEvent.click(trigger);
    const secondOption = await screen.findByRole("option", { name: "二店" });
    selectOption(secondOption);
    expect(onChangeSpy).toHaveBeenCalledWith("2");
    expect(trigger).toHaveTextContent("二店");

    fireEvent.click(trigger);
    const allOption = await screen.findByRole("option", { name: "全部门店" });
    selectOption(allOption);

    expect(onChangeSpy).toHaveBeenLastCalledWith("");
    expect(trigger).toHaveTextContent("全部门店");
  });
});
