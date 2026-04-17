import { NextRequest, NextResponse } from "next/server";

import { handleRouteError, readToken, tableCrmRequest } from "@/lib/tablecrm-server";
import type { Contragent, TableCrmListResponse } from "@/lib/tablecrm-types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = readToken(request);
  const phone = request.nextUrl.searchParams.get("phone")?.trim() ?? "";

  if (!token) {
    return NextResponse.json(
      { error: "Введите token кассы" },
      { status: 400 },
    );
  }

  if (!phone) {
    return NextResponse.json({
      result: [],
      count: 0,
    } satisfies TableCrmListResponse<Contragent>);
  }

  try {
    const result = await tableCrmRequest<TableCrmListResponse<Contragent>>({
      path: "contragents/",
      token,
      searchParams: {
        phone,
        limit: 25,
        sort: "updated_at:desc",
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
