import { TypedMaterialPage } from "@/app/components/ingredients/typed-material-page";

export default function SpiceIngredientsPage() {
  return (
    <TypedMaterialPage
      domain="spice"
      path="/ingredients/spice"
      title="香料"
      description="香料原料只选择一级分类；转化香料产品时再选择二级分类，供菜品 BOM 按克选用"
    />
  );
}
