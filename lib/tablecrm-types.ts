export type SaleOperation = "Заказ" | "Реализация";

export type TableCrmListResponse<T> = {
  result: T[];
  count: number;
};

export type Organization = {
  id: number;
  type: string;
  short_name: string | null;
  full_name: string | null;
  work_name: string | null;
  updated_at: number;
  created_at: number;
};

export type Warehouse = {
  id: number;
  name: string;
  description: string | null;
  address: string | null;
  type: string | null;
  status: boolean;
  updated_at: number;
  created_at: number;
};

export type Paybox = {
  id: number;
  name: string;
  balance: number;
  organization_id: number | null;
  updated_at: number;
  created_at: number;
};

export type PriceType = {
  id: number;
  name: string;
  tags: string[];
  updated_at: number;
  created_at: number;
};

export type Contragent = {
  id: number;
  name: string | null;
  phone: string | null;
  email?: string | null;
  description?: string | null;
  external_id?: string | null;
  contragent_type?: string | null;
  updated_at?: number;
  created_at?: number;
};

export type NomenclaturePrice = {
  price: number;
  price_type: string;
};

export type Nomenclature = {
  id: number;
  name: string;
  unit_name: string | null;
  prices: NomenclaturePrice[];
  description_short?: string | null;
  code?: string | null;
  updated_at?: number;
  created_at?: number;
};

export type BootstrapResponse = {
  organizations: Organization[];
  warehouses: Warehouse[];
  payboxes: Paybox[];
  priceTypes: PriceType[];
};

export type SaleGoodInput = {
  nomenclature: number;
  nomenclature_name?: string;
  quantity: number;
  price: number;
  unit_name?: string;
  price_type?: number;
};

export type SaleInput = {
  organization: number;
  operation?: SaleOperation;
  comment?: string;
  contragent?: number;
  warehouse?: number;
  paybox?: number;
  goods: SaleGoodInput[];
  status?: boolean;
};

export type SaleResponse = {
  id: number;
  sum?: number;
  status?: boolean;
  number?: string;
};
