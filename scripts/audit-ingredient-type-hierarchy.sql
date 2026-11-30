-- 上线前只读盘点：两级分类迁移的数据覆盖检查。
-- 任何 unknown_* 计数不为 0 时，必须先修数据再执行迁移。

SELECT 'legacy_type_count' AS metric, COUNT(*) AS value
FROM ingredient_type_dicts;

SELECT 'ingredient_unmapped_count' AS metric, COUNT(*) AS value
FROM ingredients i
LEFT JOIN ingredient_type_dicts d
       ON d.domain = i.kind
      AND d.name = i.seasoning_type
WHERE i.kind IN ('seasoning', 'spice')
  AND (i.seasoning_type IS NULL OR d.id IS NULL);

SELECT 'product_unmapped_count' AS metric, COUNT(*) AS value
FROM standard_seasonings p
LEFT JOIN ingredients i ON i.id = p.source_ingredient_id
LEFT JOIN ingredient_type_dicts source_type
       ON source_type.domain = i.kind
      AND source_type.name = i.seasoning_type
LEFT JOIN ingredient_type_dicts product_type
       ON product_type.name = p.product_type
WHERE source_type.id IS NULL
  AND product_type.id IS NULL;

SELECT i.kind, i.seasoning_type, COUNT(*) AS rows_count
FROM ingredients i
WHERE i.kind IN ('seasoning', 'spice')
GROUP BY i.kind, i.seasoning_type
ORDER BY i.kind, i.seasoning_type;

SELECT p.product_type, COUNT(*) AS rows_count
FROM standard_seasonings p
GROUP BY p.product_type
ORDER BY p.product_type;
