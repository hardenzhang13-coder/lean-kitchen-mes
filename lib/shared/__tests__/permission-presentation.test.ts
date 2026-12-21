import {
  ALL_PERMISSION_CODES,
  PERMISSION_DEFINITIONS,
} from "@/lib/shared/permissions";
import {
  PERMISSION_RESPONSIBILITY_GROUPS,
  getPermissionPresentation,
  getPermissionResponsibilityGroups,
} from "@/lib/shared/permission-presentation";

describe("permission presentation", () => {
  it("covers every permission code exactly once", () => {
    const codes = PERMISSION_RESPONSIBILITY_GROUPS.flatMap((group) =>
      group.items.map((item) => item.code)
    );

    expect(codes).toHaveLength(ALL_PERMISSION_CODES.length);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(codes)).toEqual(new Set(ALL_PERMISSION_CODES));
  });

  it("keeps group keys unique", () => {
    const keys = PERMISSION_RESPONSIBILITY_GROUPS.map((group) => group.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("hides only the system administrator capability from ordinary role editing", () => {
    const hiddenCodes = PERMISSION_RESPONSIBILITY_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => "hidden" in item && item.hidden)
        .map((item) => item.code)
    );

    expect(hiddenCodes).toEqual(["system.admin"]);
  });

  it("resolves presentation copy by permission code", () => {
    expect(getPermissionPresentation("purchase_order.view")).toMatchObject({
      label: "查看采购单、台账与汇总",
      shortLabel: "查看",
    });
    expect(getPermissionPresentation("missing.permission")).toBeNull();
  });

  it("returns only groups that have available permissions", () => {
    const groups = getPermissionResponsibilityGroups([
      { code: "purchase_order.view" },
      { code: "purchase_order.create" },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("purchase");
    expect(groups[0].items.map((item) => item.code)).toEqual([
      "purchase_order.view",
      "purchase_order.create",
    ]);
  });

  it("keeps permission definitions as the source of truth for codes", () => {
    expect(PERMISSION_DEFINITIONS.map((item) => item.code)).toEqual(
      ALL_PERMISSION_CODES
    );
  });
});
