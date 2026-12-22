import type { PurchaseCategory, PurchaseOrderStatus, PurchaseRevisionAction } from "@/lib/shared/purchase";

export type PurchaseOrderItem = {
  id?: number;
  ingredientId: number;
  ingredientName: string;
  ingredientKind: string;
  ingredientCategory: string | null;
  brand: string | null;
  expenseCategory: PurchaseCategory;
  spec: string;
  qty: number;
  purchaseUnit: string;
  unitPrice: number;
  amount: number;
  stockUnit: string | null;
  stockQtyPerPurchase: number | null;
  stockQty: number | null;
  gramsPerStockUnit: number | null;
  totalGrams: number | null;
  conversionNote: string | null;
  remark: string | null;
  sortOrder: number;
};

export type PurchaseLedgerRow = PurchaseOrderItem & {
  orderId: number;
  orderCode: string;
  purchaseDate: string;
  storeName: string;
  supplierName: string;
  purchaserName: string | null;
  status: PurchaseOrderStatus;
};

export type PurchaseOrderRevision = {
  id: number;
  orderId: number;
  version: number;
  action: PurchaseRevisionAction;
  actorName: string | null;
  reason: string | null;
  createdAt: string;
  snapshot: {
    code: string;
    purchaseDate: string;
    storeName: string;
    supplierName: string;
    documentNo?: string | null;
    purchaserName?: string | null;
    payerName?: string | null;
    remark?: string | null;
    status: string;
    totalAmount: number;
    itemCount: number;
    version: number;
    voidedReason?: string | null;
    items: Array<{
      id?: number;
      ingredientId?: number | null;
      ingredientName: string;
      expenseCategory: PurchaseCategory;
      spec: string;
      qty: number;
      purchaseUnit: string;
      unitPrice: number;
      amount: number;
    }>;
  };
};

export type PurchaseOrder = {
  id: number;
  code: string;
  purchaseDate: string;
  storeId: number;
  storeName: string;
  store: { id: number; name: string };
  supplierId: number | null;
  supplier: { id: number; name: string } | null;
  supplierName: string;
  documentNo: string | null;
  purchaserName: string | null;
  payerName: string | null;
  remark: string | null;
  status: PurchaseOrderStatus;
  totalAmount: number;
  itemCount: number;
  version: number;
  voidedReason: string | null;
  voidedAt: string | null;
  voidedBy: { name: string | null; username: string } | null;
  createdAt: string;
  updatedAt: string;
  revisionCount?: number;
  createdBy: { name: string | null; username: string } | null;
  updatedBy?: { name: string | null; username: string } | null;
  items: PurchaseOrderItem[];
};

export type PurchaseSummary = {
  totalAmount: number;
  orderCount: number;
  itemCount: number;
  supplierCount: number;
  categories: Array<{
    category: PurchaseCategory;
    itemCount: number;
    amount: number;
    ratio: number;
  }>;
  suppliers: Array<{
    supplierName: string;
    orderCount: number;
    amount: number;
    lastDate: string;
  }>;
};

export type PurchaseExportFilters = {
  startDate?: string;
  endDate?: string;
  storeId?: number;
  supplierId?: number;
  category?: PurchaseCategory;
  q?: string;
  status?: "normal" | "all" | "void";
};
