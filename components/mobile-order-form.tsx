"use client";

import {
  CircleCheck,
  LoaderCircle,
  PackagePlus,
  Phone,
  PlugZap,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type {
  BootstrapResponse,
  Contragent,
  Nomenclature,
  NomenclaturePrice,
  Organization,
  Paybox,
  PriceType,
  SaleInput,
  SaleResponse,
  TableCrmListResponse,
  Warehouse,
} from "@/lib/tablecrm-types";

const TOKEN_STORAGE_KEY = "tablecrm_mobile_order_token";
const DRAFT_STORAGE_KEY = "tablecrm_mobile_order_draft";
const DEMO_TOKEN =
  "af1874616430e04cfd4bce30035789907e899fc7c3a1a4bb27254828ff304a77";
const DEMO_PHONE = "79992687578";
const DEMO_PRODUCT_QUERY = "1";
const COMMENT_LIMIT = 500;

type SubmitMode = "create" | "conduct" | null;
type ErrorKey =
  | "token"
  | "phone"
  | "organization"
  | "warehouse"
  | "paybox"
  | "priceType"
  | "cart"
  | "comment";

type FormErrors = Partial<Record<ErrorKey, string>>;

type CartItem = {
  nomenclatureId: number;
  name: string;
  unitName: string | null;
  quantity: number;
  price: number;
  prices: NomenclaturePrice[];
  manualPrice: boolean;
};

type DraftState = {
  clientPhone: string;
  selectedClientId: string;
  selectedOrganizationId: string;
  selectedWarehouseId: string;
  selectedPayboxId: string;
  selectedPriceTypeId: string;
  productQuery: string;
  comment: string;
  cart: CartItem[];
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 2,
  }).format(value);
}

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function normalizePhoneDigits(value: string) {
  let digits = value.replace(/\D/g, "").slice(0, 11);

  if (digits.startsWith("8")) {
    digits = `7${digits.slice(1)}`;
  }

  if (digits.length === 10) {
    digits = `7${digits}`;
  }

  return digits;
}

function isPhoneComplete(digits: string) {
  return digits.length === 11 && digits.startsWith("7");
}

function formatPhoneMask(digits: string) {
  if (!digits) {
    return "";
  }

  const normalizedDigits =
    digits.length <= 10 && !digits.startsWith("7") ? `7${digits}` : digits;
  const countryCode = normalizedDigits[0] ?? "7";
  const body = normalizedDigits.slice(1, 11);
  const area = body.slice(0, 3);
  const first = body.slice(3, 6);
  const second = body.slice(6, 8);
  const third = body.slice(8, 10);

  let result = `+${countryCode}`;

  if (area) {
    result += ` (${area}`;
  }

  if (area.length === 3) {
    result += ")";
  }

  if (first) {
    result += ` ${first}`;
  }

  if (second) {
    result += `-${second}`;
  }

  if (third) {
    result += `-${third}`;
  }

  return result;
}

function toLookupPhone(digits: string) {
  return `+${digits}`;
}

function pickProductPrice(
  prices: NomenclaturePrice[] | undefined,
  priceTypeName: string,
) {
  if (!Array.isArray(prices) || prices.length === 0) {
    return 0;
  }

  const normalizedPriceType = normalizeText(priceTypeName);

  if (normalizedPriceType) {
    const matchedPrice = prices.find(
      (price) =>
        normalizeText(price.price_type) === normalizedPriceType &&
        Number.isFinite(Number(price.price)),
    );

    if (matchedPrice) {
      return Number(matchedPrice.price);
    }
  }

  const fallbackPrice = Number(prices[0]?.price ?? 0);
  return Number.isFinite(fallbackPrice) ? fallbackPrice : 0;
}

function extractErrorMessage(payload: unknown, fallback: string) {
  if (!payload) {
    return fallback;
  }

  if (typeof payload === "string") {
    return payload;
  }

  if (typeof payload === "object") {
    const message =
      Reflect.get(payload, "error") ??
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

async function appRequest<T>(input: string, init?: RequestInit) {
  const response = await fetch(input, {
    ...init,
    cache: "no-store",
  });

  const text = await response.text();
  let payload: unknown = null;

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    throw new Error(extractErrorMessage(payload, `Ошибка ${response.status}`));
  }

  return payload as T;
}

function getOrganizationLabel(organization: Organization) {
  return (
    organization.work_name ||
    organization.short_name ||
    organization.full_name ||
    `Организация #${organization.id}`
  );
}

function getWarehouseLabel(warehouse: Warehouse) {
  return warehouse.name || warehouse.description || `Склад #${warehouse.id}`;
}

function getContragentLabel(contragent: Contragent) {
  return contragent.name || contragent.phone || `Клиент #${contragent.id}`;
}

function pickValidId<T extends { id: number }>(
  items: T[],
  currentValue: string,
  fallbackPredicate?: (item: T) => boolean,
) {
  if (currentValue && items.some((item) => String(item.id) === currentValue)) {
    return currentValue;
  }

  const fallbackItem =
    (fallbackPredicate ? items.find(fallbackPredicate) : undefined) ?? items[0];

  return fallbackItem ? String(fallbackItem.id) : "";
}

function isDraftState(value: unknown): value is DraftState {
  if (!value || typeof value !== "object") {
    return false;
  }

  return Array.isArray(Reflect.get(value, "cart"));
}

function readDraft() {
  if (typeof window === "undefined") {
    return null;
  }

  const rawDraft = window.localStorage.getItem(DRAFT_STORAGE_KEY);

  if (!rawDraft) {
    return null;
  }

  try {
    const parsedDraft = JSON.parse(rawDraft);
    return isDraftState(parsedDraft) ? parsedDraft : null;
  } catch {
    return null;
  }
}

function updateCartPrices(items: CartItem[], nextPriceTypeName: string) {
  if (!nextPriceTypeName) {
    return items;
  }

  return items.map((item) =>
    item.manualPrice
      ? item
      : {
          ...item,
          price: pickProductPrice(item.prices, nextPriceTypeName),
        },
  );
}

function validateToken(value: string) {
  const cleanValue = value.trim();

  if (!cleanValue) {
    return "Введите token кассы.";
  }

  if (cleanValue.includes(" ")) {
    return "Token не должен содержать пробелы.";
  }

  return "";
}

function validatePhone(digits: string) {
  if (!digits) {
    return "Введите телефон клиента.";
  }

  if (!isPhoneComplete(digits)) {
    return "Введите номер полностью в формате +7 (999) 999-99-99.";
  }

  return "";
}

function validateOrder(args: {
  connected: boolean;
  token: string;
  selectedOrganizationId: string;
  selectedWarehouseId: string;
  selectedPayboxId: string;
  selectedPriceTypeId: string;
  warehouses: Warehouse[];
  payboxes: Paybox[];
  priceTypes: PriceType[];
  cart: CartItem[];
  comment: string;
}) {
  const errors: FormErrors = {};

  if (!args.connected) {
    errors.token = "Сначала подключите кассу.";
  } else {
    const tokenError = validateToken(args.token);

    if (tokenError) {
      errors.token = tokenError;
    }
  }

  if (!args.selectedOrganizationId) {
    errors.organization = "Выберите организацию.";
  }

  if (args.warehouses.length > 0 && !args.selectedWarehouseId) {
    errors.warehouse = "Выберите склад.";
  }

  if (args.payboxes.length > 0 && !args.selectedPayboxId) {
    errors.paybox = "Выберите счёт.";
  }

  if (args.priceTypes.length > 0 && !args.selectedPriceTypeId) {
    errors.priceType = "Выберите тип цены.";
  }

  if (args.cart.length === 0) {
    errors.cart = "Добавьте хотя бы одну позицию.";
  } else if (
    args.cart.some(
      (item) =>
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        !Number.isFinite(item.price) ||
        item.price <= 0,
    )
  ) {
    errors.cart = "Для каждой позиции укажите количество и цену больше нуля.";
  }

  if (args.comment.trim().length > COMMENT_LIMIT) {
    errors.comment = `Комментарий не должен превышать ${COMMENT_LIMIT} символов.`;
  }

  return errors;
}

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="text-xs text-destructive">{message}</p>;
}

function StepCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon?: typeof PlugZap;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="mb-4 border-border/60 bg-card/95 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {Icon ? <Icon className="size-4" /> : null}
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function MobileOrderSkeleton() {
  return (
    <div className="min-h-dvh bg-[radial-gradient(1200px_420px_at_50%_-55%,rgba(249,115,22,0.24),transparent),radial-gradient(1000px_320px_at_100%_110%,rgba(13,148,136,0.18),transparent)]">
      <div className="mx-auto w-full max-w-md px-3 pb-10 pt-4">
        <section className="mb-4 rounded-[1.75rem] border border-border/70 bg-card/95 p-4 shadow-sm backdrop-blur">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-3 h-8 w-60" />
          <Skeleton className="mt-2 h-4 w-full" />
        </section>

        <StepCard
          icon={PlugZap}
          title="Касса"
          description="Загрузка интерфейса"
        >
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </StepCard>

        <StepCard
          icon={PackagePlus}
          title="Заказ"
          description="Подготавливаем форму"
        >
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </StepCard>
      </div>
    </div>
  );
}

export function MobileOrderForm() {
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!isClient) {
    return <MobileOrderSkeleton />;
  }

  return (
    <MobileOrderFormClient
      initialDraft={readDraft()}
      initialToken={window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? ""}
    />
  );
}

function MobileOrderFormClient({
  initialToken,
  initialDraft,
}: {
  initialToken: string;
  initialDraft: DraftState | null;
}) {
  const [token, setToken] = useState(initialToken);
  const [connected, setConnected] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [payboxes, setPayboxes] = useState<Paybox[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);

  const [selectedOrganizationId, setSelectedOrganizationId] = useState(
    initialDraft?.selectedOrganizationId ?? "",
  );
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(
    initialDraft?.selectedWarehouseId ?? "",
  );
  const [selectedPayboxId, setSelectedPayboxId] = useState(
    initialDraft?.selectedPayboxId ?? "",
  );
  const [selectedPriceTypeId, setSelectedPriceTypeId] = useState(
    initialDraft?.selectedPriceTypeId ?? "",
  );

  const [clientPhone, setClientPhone] = useState(
    normalizePhoneDigits(initialDraft?.clientPhone ?? ""),
  );
  const [clients, setClients] = useState<Contragent[]>([]);
  const [selectedClientId, setSelectedClientId] = useState(
    initialDraft?.selectedClientId ?? "",
  );
  const [isSearchingClient, setIsSearchingClient] = useState(false);

  const [productQuery, setProductQuery] = useState(
    initialDraft?.productQuery ?? "",
  );
  const deferredProductQuery = useDeferredValue(productQuery);
  const [products, setProducts] = useState<Nomenclature[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const productRequestSequence = useRef(0);

  const [cart, setCart] = useState<CartItem[]>(initialDraft?.cart ?? []);
  const [comment, setComment] = useState(initialDraft?.comment ?? "");
  const [submitMode, setSubmitMode] = useState<SubmitMode>(null);

  const selectedPriceTypeName =
    priceTypes.find((item) => String(item.id) === selectedPriceTypeId)?.name ?? "";
  const total = cart.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const maskedPhone = formatPhoneMask(clientPhone);
  const phoneIsComplete = isPhoneComplete(clientPhone);

  function setFieldError(field: ErrorKey, message = "") {
    setErrors((currentErrors) => {
      const nextErrors = { ...currentErrors };

      if (message) {
        nextErrors[field] = message;
      } else {
        delete nextErrors[field];
      }

      return nextErrors;
    });
  }

  useEffect(() => {
    const draft: DraftState = {
      clientPhone,
      selectedClientId,
      selectedOrganizationId,
      selectedWarehouseId,
      selectedPayboxId,
      selectedPriceTypeId,
      productQuery,
      comment,
      cart,
    };

    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  }, [
    cart,
    clientPhone,
    comment,
    productQuery,
    selectedClientId,
    selectedOrganizationId,
    selectedPayboxId,
    selectedPriceTypeId,
    selectedWarehouseId,
  ]);

  async function searchProducts(query: string, tokenOverride?: string) {
    const activeToken = (tokenOverride ?? token).trim();

    if (!activeToken) {
      return;
    }

    const requestId = ++productRequestSequence.current;
    setIsLoadingProducts(true);

    try {
      const result = await appRequest<TableCrmListResponse<Nomenclature>>(
        `/api/tablecrm/nomenclature?token=${encodeURIComponent(activeToken)}&query=${encodeURIComponent(query)}`,
      );

      if (requestId !== productRequestSequence.current) {
        return;
      }

      setProducts(result.result);
    } catch (error) {
      if (requestId === productRequestSequence.current) {
        toast.error(
          error instanceof Error ? error.message : "Ошибка загрузки товаров",
        );
      }
    } finally {
      if (requestId === productRequestSequence.current) {
        setIsLoadingProducts(false);
      }
    }
  }

  async function lookupClients(phoneDigits: string, tokenOverride?: string) {
    const activeToken = (tokenOverride ?? token).trim();
    const phoneError = validatePhone(phoneDigits);

    if (phoneError) {
      setFieldError("phone", phoneError);
      throw new Error(phoneError);
    }

    const result = await appRequest<TableCrmListResponse<Contragent>>(
      `/api/tablecrm/contragents?token=${encodeURIComponent(activeToken)}&phone=${encodeURIComponent(toLookupPhone(phoneDigits))}`,
    );

    setClients(result.result);
    setSelectedClientId(result.result[0] ? String(result.result[0].id) : "");
    setFieldError("phone");

    return result;
  }

  const runProductSearch = useEffectEvent((query: string) => {
    void searchProducts(query);
  });

  useEffect(() => {
    if (!connected) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      runProductSearch(deferredProductQuery.trim());
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [connected, deferredProductQuery]);

  async function connectCashbox(options?: { demo?: boolean }) {
    const nextToken = (options?.demo ? DEMO_TOKEN : token).trim();
    const tokenError = validateToken(nextToken);

    if (tokenError) {
      setFieldError("token", tokenError);
      toast.error(tokenError);
      return;
    }

    setIsBootstrapping(true);
    setConnected(false);

    if (options?.demo) {
      setToken(DEMO_TOKEN);
      setClientPhone(DEMO_PHONE);
      setProductQuery(DEMO_PRODUCT_QUERY);
    }

    try {
      const result = await appRequest<BootstrapResponse>(
        `/api/tablecrm/bootstrap?token=${encodeURIComponent(nextToken)}`,
      );

      const nextOrganizationId = pickValidId(
        result.organizations,
        selectedOrganizationId,
      );
      const nextWarehouseId = pickValidId(
        result.warehouses,
        selectedWarehouseId,
        (warehouse) => warehouse.status,
      );
      const nextPayboxId = pickValidId(result.payboxes, selectedPayboxId);
      const nextPriceTypeId = pickValidId(result.priceTypes, selectedPriceTypeId);
      const nextPriceTypeName =
        result.priceTypes.find((item) => String(item.id) === nextPriceTypeId)?.name ??
        "";

      setOrganizations(result.organizations);
      setWarehouses(result.warehouses);
      setPayboxes(result.payboxes);
      setPriceTypes(result.priceTypes);
      setSelectedOrganizationId(nextOrganizationId);
      setSelectedWarehouseId(nextWarehouseId);
      setSelectedPayboxId(nextPayboxId);
      setSelectedPriceTypeId(nextPriceTypeId);
      setCart((currentCart) => updateCartPrices(currentCart, nextPriceTypeName));
      setConnected(true);
      setFieldError("token");
      setFieldError("organization");
      setFieldError("warehouse");
      setFieldError("paybox");
      setFieldError("priceType");

      window.localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);

      if (options?.demo) {
        try {
          await lookupClients(DEMO_PHONE, nextToken);
        } catch {
          // Demo client lookup should not block the rest of the flow.
        }
      }

      toast.success("Касса подключена");
      void searchProducts(
        options?.demo ? DEMO_PRODUCT_QUERY : productQuery.trim(),
        nextToken,
      );
    } catch (error) {
      setOrganizations([]);
      setWarehouses([]);
      setPayboxes([]);
      setPriceTypes([]);
      setProducts([]);

      toast.error(
        error instanceof Error ? error.message : "Не удалось подключить кассу",
      );
    } finally {
      setIsBootstrapping(false);
    }
  }

  async function findClientByPhone() {
    if (!connected) {
      const message = "Сначала подключите кассу.";
      setFieldError("token", message);
      toast.error(message);
      return;
    }

    setIsSearchingClient(true);

    try {
      const result = await lookupClients(clientPhone);

      if (result.result.length === 0) {
        toast.info("Клиент по телефону не найден");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Ошибка поиска клиента",
      );
    } finally {
      setIsSearchingClient(false);
    }
  }

  function addProduct(product: Nomenclature) {
    setCart((currentCart) => {
      const existingItem = currentCart.find(
        (item) => item.nomenclatureId === product.id,
      );

      if (existingItem) {
        return currentCart.map((item) =>
          item.nomenclatureId === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }

      return [
        ...currentCart,
        {
          nomenclatureId: product.id,
          name: product.name,
          unitName: product.unit_name,
          quantity: 1,
          price: pickProductPrice(product.prices, selectedPriceTypeName),
          prices: product.prices ?? [],
          manualPrice: false,
        },
      ];
    });

    setFieldError("cart");
  }

  function updateQuantity(nomenclatureId: number, nextValue: number) {
    if (!Number.isFinite(nextValue)) {
      return;
    }

    setCart((currentCart) =>
      currentCart.map((item) =>
        item.nomenclatureId === nomenclatureId
          ? { ...item, quantity: Math.max(0.01, nextValue) }
          : item,
      ),
    );

    setFieldError("cart");
  }

  function updatePrice(nomenclatureId: number, nextValue: number) {
    if (!Number.isFinite(nextValue)) {
      return;
    }

    setCart((currentCart) =>
      currentCart.map((item) =>
        item.nomenclatureId === nomenclatureId
          ? {
              ...item,
              price: Math.max(0, nextValue),
              manualPrice: true,
            }
          : item,
      ),
    );

    setFieldError("cart");
  }

  function updatePriceType(nextValue: string) {
    const nextPriceTypeName =
      priceTypes.find((item) => String(item.id) === nextValue)?.name ?? "";

    setSelectedPriceTypeId(nextValue);
    setCart((currentCart) => updateCartPrices(currentCart, nextPriceTypeName));
    setFieldError("priceType");
  }

  function removeProduct(nomenclatureId: number) {
    setCart((currentCart) =>
      currentCart.filter((item) => item.nomenclatureId !== nomenclatureId),
    );
  }

  async function submitOrder(conduct: boolean) {
    const nextErrors = validateOrder({
      connected,
      token,
      selectedOrganizationId,
      selectedWarehouseId,
      selectedPayboxId,
      selectedPriceTypeId,
      warehouses,
      payboxes,
      priceTypes,
      cart,
      comment,
    });

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      toast.error(
        nextErrors.cart || nextErrors.token || "Проверьте обязательные поля формы.",
      );
      return;
    }

    const payload: SaleInput = {
      organization: Number(selectedOrganizationId),
      operation: "Заказ",
      comment: comment.trim() || undefined,
      contragent: selectedClientId ? Number(selectedClientId) : undefined,
      warehouse: selectedWarehouseId ? Number(selectedWarehouseId) : undefined,
      paybox: selectedPayboxId ? Number(selectedPayboxId) : undefined,
      goods: cart.map((item) => ({
        nomenclature: item.nomenclatureId,
        nomenclature_name: item.name,
        quantity: Number(item.quantity.toFixed(3)),
        price: Number(item.price.toFixed(2)),
        unit_name: item.unitName ?? undefined,
        price_type: selectedPriceTypeId ? Number(selectedPriceTypeId) : undefined,
      })),
    };

    setSubmitMode(conduct ? "conduct" : "create");

    try {
      const result = await appRequest<SaleResponse[]>(
        `/api/tablecrm/docs-sales?token=${encodeURIComponent(token.trim())}&conduct=${conduct}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const createdSale = Array.isArray(result) ? result[0] : null;
      const description = createdSale
        ? `ID: ${createdSale.id}, сумма: ${formatCurrency(Number(createdSale.sum ?? 0))}`
        : "Успешно";

      toast.success(
        conduct ? "Продажа создана и проведена" : "Продажа создана",
        { description },
      );

      setCart([]);
      setComment("");
      setFieldError("cart");
      setFieldError("comment");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Ошибка создания продажи",
      );
    } finally {
      setSubmitMode(null);
    }
  }

  return (
    <div className="min-h-dvh bg-[radial-gradient(1200px_420px_at_50%_-55%,rgba(249,115,22,0.24),transparent),radial-gradient(1000px_320px_at_100%_110%,rgba(13,148,136,0.18),transparent)]">
      <div className="mx-auto w-full max-w-md px-3 pb-44 pt-4">
        <section className="mb-4 rounded-[1.75rem] border border-border/70 bg-card/95 p-4 shadow-sm backdrop-blur">
          <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">
            tablecrm.com
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Оформление заказа
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Компактная мобильная форма создания продажи для кассы TableCRM.
          </p>

          <div className="mt-3">
            <Badge variant={connected ? "default" : "secondary"}>
              {connected ? "Касса подключена" : "Касса не подключена"}
            </Badge>
          </div>
        </section>

        {!connected ? (
          <Alert className="mb-4 border-border/60 bg-card/95 shadow-sm">
            <PlugZap className="size-4" />
            <AlertTitle>Начните с подключения кассы</AlertTitle>
            <AlertDescription>
              Для быстрой проверки можно открыть демонстрационную кассу и сразу
              получить рабочий сценарий с клиентом и товарами.
            </AlertDescription>
          </Alert>
        ) : null}

        <StepCard
          icon={PlugZap}
          title="Касса"
          description="Подключение и загрузка справочников"
        >
          <Label htmlFor="token">Token кассы</Label>
          <Input
            id="token"
            value={token}
            onChange={(event) => {
              setToken(event.target.value);
              setFieldError("token");
            }}
            placeholder="Введите token"
            aria-invalid={Boolean(errors.token)}
            autoComplete="off"
            spellCheck={false}
          />
          <FieldError message={errors.token} />

          <div className="grid grid-cols-1 gap-2">
            <Button onClick={() => void connectCashbox()} disabled={isBootstrapping}>
              {isBootstrapping ? (
                <LoaderCircle className="mr-2 size-4 animate-spin" />
              ) : null}
              {isBootstrapping ? "Подключение..." : "Подключить кассу"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => void connectCashbox({ demo: true })}
              disabled={isBootstrapping}
            >
              Открыть демо-кассу
            </Button>
          </div>
        </StepCard>

        <StepCard
          icon={Phone}
          title="Клиент"
          description="Поиск по номеру телефона"
        >
          <Label htmlFor="client-phone">Телефон</Label>
          <div className="flex items-center gap-2">
            <Input
              id="client-phone"
              value={maskedPhone}
              onChange={(event) => {
                setClientPhone(normalizePhoneDigits(event.target.value));
                setFieldError("phone");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void findClientByPhone();
                }
              }}
              placeholder="+7 (999) 999-99-99"
              inputMode="tel"
              aria-invalid={Boolean(errors.phone)}
              autoComplete="tel"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!connected || isSearchingClient || !phoneIsComplete}
              onClick={findClientByPhone}
            >
              {isSearchingClient ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Search className="size-4" />
              )}
            </Button>
          </div>
          <FieldError message={errors.phone} />

          <Label>Найденный клиент</Label>
          <Select
            value={selectedClientId}
            onValueChange={setSelectedClientId}
            disabled={!connected || clients.length === 0}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Клиент не выбран" />
            </SelectTrigger>
            <SelectContent>
              {clients.map((client) => (
                <SelectItem key={client.id} value={String(client.id)}>
                  {getContragentLabel(client)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </StepCard>

        <StepCard
          title="Параметры продажи"
          description="Организация, счёт, склад и тип цены"
        >
          {isBootstrapping ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <>
              <Label>Организация</Label>
              <Select
                value={selectedOrganizationId}
                onValueChange={(value) => {
                  setSelectedOrganizationId(value);
                  setFieldError("organization");
                }}
                disabled={!connected || organizations.length === 0}
              >
                <SelectTrigger
                  className="w-full"
                  aria-invalid={Boolean(errors.organization)}
                >
                  <SelectValue placeholder="Выберите организацию" />
                </SelectTrigger>
                <SelectContent>
                  {organizations.map((organization) => (
                    <SelectItem
                      key={organization.id}
                      value={String(organization.id)}
                    >
                      {getOrganizationLabel(organization)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.organization} />

              <Label>Счёт</Label>
              <Select
                value={selectedPayboxId}
                onValueChange={(value) => {
                  setSelectedPayboxId(value);
                  setFieldError("paybox");
                }}
                disabled={!connected || payboxes.length === 0}
              >
                <SelectTrigger
                  className="w-full"
                  aria-invalid={Boolean(errors.paybox)}
                >
                  <SelectValue placeholder="Выберите счёт" />
                </SelectTrigger>
                <SelectContent>
                  {payboxes.map((paybox) => (
                    <SelectItem key={paybox.id} value={String(paybox.id)}>
                      {paybox.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.paybox} />

              <Label>Склад</Label>
              <Select
                value={selectedWarehouseId}
                onValueChange={(value) => {
                  setSelectedWarehouseId(value);
                  setFieldError("warehouse");
                }}
                disabled={!connected || warehouses.length === 0}
              >
                <SelectTrigger
                  className="w-full"
                  aria-invalid={Boolean(errors.warehouse)}
                >
                  <SelectValue placeholder="Выберите склад" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((warehouse) => (
                    <SelectItem key={warehouse.id} value={String(warehouse.id)}>
                      {getWarehouseLabel(warehouse)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.warehouse} />

              <Label>Тип цены</Label>
              <Select
                value={selectedPriceTypeId}
                onValueChange={updatePriceType}
                disabled={!connected || priceTypes.length === 0}
              >
                <SelectTrigger
                  className="w-full"
                  aria-invalid={Boolean(errors.priceType)}
                >
                  <SelectValue placeholder="Выберите тип цены" />
                </SelectTrigger>
                <SelectContent>
                  {priceTypes.map((priceType) => (
                    <SelectItem key={priceType.id} value={String(priceType.id)}>
                      {priceType.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError message={errors.priceType} />
            </>
          )}
        </StepCard>

        <StepCard
          icon={PackagePlus}
          title="Товары"
          description="Поиск и добавление номенклатуры"
        >
          <Input
            value={productQuery}
            onChange={(event) => setProductQuery(event.target.value)}
            placeholder="Найдите товар по названию"
            disabled={!connected}
            autoComplete="off"
          />

          <ScrollArea className="h-56 rounded-xl border">
            <div className="space-y-1 p-2">
              {isLoadingProducts ? (
                <div className="flex items-center gap-2 px-2 py-4 text-sm text-muted-foreground">
                  <LoaderCircle className="size-4 animate-spin" />
                  Загрузка товаров...
                </div>
              ) : null}

              {!connected ? (
                <p className="px-2 py-4 text-sm text-muted-foreground">
                  Сначала подключите кассу.
                </p>
              ) : null}

              {connected && !isLoadingProducts && products.length === 0 ? (
                <p className="px-2 py-4 text-sm text-muted-foreground">
                  Подходящие товары не найдены.
                </p>
              ) : null}

              {products.map((product) => {
                const productPrice = pickProductPrice(
                  product.prices,
                  selectedPriceTypeName,
                );

                return (
                  <div
                    key={product.id}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left transition hover:bg-accent"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {product.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {productPrice > 0
                          ? formatCurrency(productPrice)
                          : "Цена не указана"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => addProduct(product)}
                    >
                      Добавить
                    </Button>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </StepCard>

        <StepCard
          icon={ShoppingCart}
          title="Корзина"
          description="Количество, цена и сумма по позициям"
        >
          {cart.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Добавьте хотя бы один товар.
            </p>
          ) : null}

          {cart.map((item) => (
            <div key={item.nomenclatureId} className="rounded-xl border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  {item.unitName ? (
                    <p className="text-xs text-muted-foreground">
                      Ед. изм.: {item.unitName}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Удалить позицию"
                  onClick={() => removeProduct(item.nomenclatureId)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>

              <Separator className="my-3" />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Количество</Label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={item.quantity}
                    aria-invalid={item.quantity <= 0}
                    onChange={(event) =>
                      updateQuantity(
                        item.nomenclatureId,
                        Number(event.target.value),
                      )
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Цена</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.price}
                    aria-invalid={item.price <= 0}
                    onChange={(event) =>
                      updatePrice(item.nomenclatureId, Number(event.target.value))
                    }
                  />
                </div>
              </div>

              <p className="mt-3 text-right text-sm font-medium">
                Сумма: {formatCurrency(item.quantity * item.price)}
              </p>
            </div>
          ))}

          <FieldError message={errors.cart} />
        </StepCard>

        <Card className="border-border/60 bg-card/95 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Комментарий</CardTitle>
            <CardDescription>
              До {COMMENT_LIMIT} символов, поле необязательное.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Textarea
              value={comment}
              maxLength={COMMENT_LIMIT}
              aria-invalid={Boolean(errors.comment)}
              onChange={(event) => {
                setComment(event.target.value);
                setFieldError("comment");
              }}
              placeholder="Комментарий к заказу"
              rows={3}
            />
            <div className="flex items-center justify-between">
              <FieldError message={errors.comment} />
              <span className="ml-auto text-xs text-muted-foreground">
                {comment.length}/{COMMENT_LIMIT}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/95 backdrop-blur">
        <div className="mx-auto w-full max-w-md px-3 py-3">
          <div className="mb-3 flex items-center justify-between rounded-xl border bg-card px-3 py-2">
            <p className="text-sm text-muted-foreground">Итого</p>
            <p className="text-lg font-semibold">{formatCurrency(total)}</p>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <Button
              className="w-full"
              disabled={submitMode !== null}
              onClick={() => void submitOrder(false)}
            >
              {submitMode === "create" ? (
                <LoaderCircle className="mr-2 size-4 animate-spin" />
              ) : null}
              Создать продажу
            </Button>

            <Button
              className="w-full"
              variant="secondary"
              disabled={submitMode !== null}
              onClick={() => void submitOrder(true)}
            >
              {submitMode === "conduct" ? (
                <LoaderCircle className="mr-2 size-4 animate-spin" />
              ) : (
                <CircleCheck className="mr-2 size-4" />
              )}
              Создать и провести
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
