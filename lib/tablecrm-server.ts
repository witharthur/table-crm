import { NextRequest, NextResponse } from "next/server";

const TABLECRM_API_BASE = "https://app.tablecrm.com/api/v1/";

type Primitive = string | number | boolean;

type TableCrmRequestOptions = {
  path: string;
  token: string;
  method?: "GET" | "POST";
  searchParams?: Record<string, Primitive | null | undefined>;
  body?: unknown;
};

export class TableCrmError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "TableCrmError";
    this.status = status;
  }
}

function extractErrorMessage(payload: unknown, fallback: string) {
  if (!payload) {
    return fallback;
  }

  if (typeof payload === "string") {
    return payload;
  }

  if (typeof payload === "object") {
    const message = Reflect.get(payload, "error") ??
      Reflect.get(payload, "detail") ??
      Reflect.get(payload, "message");

    if (typeof message === "string") {
      return message;
    }

    if (Array.isArray(message)) {
      return message
        .map((item) => {
          if (typeof item === "string") {
            return item;
          }

          if (item && typeof item === "object" && "msg" in item) {
            return String(item.msg);
          }

          return JSON.stringify(item);
        })
        .join("; ");
    }
  }

  return fallback;
}

async function readPayload(response: Response) {
  const raw = await response.text();

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export async function tableCrmRequest<T>({
  path,
  token,
  method = "GET",
  searchParams,
  body,
}: TableCrmRequestOptions): Promise<T> {
  const url = new URL(path.replace(/^\/+/, ""), TABLECRM_API_BASE);
  url.searchParams.set("token", token);

  for (const [key, value] of Object.entries(searchParams ?? {})) {
    if (value === undefined || value === null || value === "") {
      continue;
    }

    url.searchParams.set(key, String(value));
  }

  const response = await fetch(url, {
    method,
    cache: "no-store",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await readPayload(response);

  if (!response.ok) {
    throw new TableCrmError(
      extractErrorMessage(payload, `Ошибка TableCRM (${response.status})`),
      response.status,
    );
  }

  return payload as T;
}

export function readToken(request: NextRequest) {
  return request.nextUrl.searchParams.get("token")?.trim() ?? "";
}

export function parseBoolean(value: string | null) {
  return value === "true";
}

export function handleRouteError(error: unknown) {
  if (error instanceof TableCrmError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }

  const message =
    error instanceof Error ? error.message : "Неизвестная ошибка сервера";

  return NextResponse.json({ error: message }, { status: 500 });
}
