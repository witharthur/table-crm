import { NextRequest, NextResponse } from "next/server";

import { handleRouteError, readToken, tableCrmRequest } from "@/lib/tablecrm-server";
import type {
  BootstrapResponse,
  Organization,
  Paybox,
  PriceType,
  TableCrmListResponse,
  Warehouse,
} from "@/lib/tablecrm-types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = readToken(request);

  if (!token) {
    return NextResponse.json(
      { error: "Введите token кассы" },
      { status: 400 },
    );
  }

  try {
    const [organizations, warehouses, payboxes, priceTypes] = await Promise.all([
      tableCrmRequest<TableCrmListResponse<Organization>>({
        path: "organizations/",
        token,
        searchParams: { limit: 100 },
      }),
      tableCrmRequest<TableCrmListResponse<Warehouse>>({
        path: "warehouses/",
        token,
        searchParams: { limit: 100 },
      }),
      tableCrmRequest<TableCrmListResponse<Paybox>>({
        path: "payboxes/",
        token,
        searchParams: { limit: 100 },
      }),
      tableCrmRequest<TableCrmListResponse<PriceType>>({
        path: "price_types/",
        token,
        searchParams: { limit: 100 },
      }),
    ]);

    const response: BootstrapResponse = {
      organizations: organizations.result,
      warehouses: warehouses.result,
      payboxes: payboxes.result,
      priceTypes: priceTypes.result,
    };

    return NextResponse.json(response);
  } catch (error) {
    return handleRouteError(error);
  }
}
