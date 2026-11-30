import { TypedMaterialPage } from "@/app/components/ingredients/typed-material-page";

export default function SeasoningIngredientsPage() {
  return (
    <TypedMaterialPage
      domain="seasoning"
      path="/ingredients/seasoning"
      title="调味品"
      description="调味品原料只选择一级分类；转化调料时再选择二级分类，供菜品 BOM 按克选用"
    />
  );
}
