import { NextRequest, NextResponse } from "next/server";

import {
  handleRouteError,
  parseBoolean,
  readToken,
  tableCrmRequest,
  TableCrmError,
} from "@/lib/tablecrm-server";
import type { SaleInput, SaleResponse } from "@/lib/tablecrm-types";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const token = readToken(request);
  const conduct = parseBoolean(request.nextUrl.searchParams.get("conduct"));

  if (!token) {
    return NextResponse.json(
      { error: "Введите token кассы" },
      { status: 400 },
    );
  }

  try {
    const payload = (await request.json()) as SaleInput;

    if (!payload.organization) {
      throw new TableCrmError("Выберите организацию", 400);
    }

    const goods = (payload.goods ?? [])
      .filter((item) => item.nomenclature && item.quantity > 0)
      .map((item) => ({
        ...item,
        quantity: Number(item.quantity.toFixed(3)),
        price: Number(item.price.toFixed(2)),
      }));

    if (goods.length === 0) {
      throw new TableCrmError("Добавьте хотя бы один товар", 400);
    }

    const result = await tableCrmRequest<SaleResponse[]>({
      path: "docs_sales/",
      token,
      method: "POST",
      searchParams: {
        generate_out: conduct,
      },
      body: [
        {
          ...payload,
          operation: payload.operation ?? "Заказ",
          status: conduct,
          goods,
        },
      ],
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
