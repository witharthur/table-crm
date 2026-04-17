import { NextRequest, NextResponse } from "next/server";

import { handleRouteError, readToken, tableCrmRequest } from "@/lib/tablecrm-server";
import type { Nomenclature, TableCrmListResponse } from "@/lib/tablecrm-types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = readToken(request);
  const query = request.nextUrl.searchParams.get("query")?.trim() ?? "";

  if (!token) {
    return NextResponse.json(
      { error: "Введите token кассы" },
      { status: 400 },
    );
  }

  try {
    const result = await tableCrmRequest<TableCrmListResponse<Nomenclature>>({
      path: "nomenclature/",
      token,
      searchParams: {
        limit: 40,
        with_prices: true,
        sort: "updated_at:desc",
        name: query || undefined,
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
