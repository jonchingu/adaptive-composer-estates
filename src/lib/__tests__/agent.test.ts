import { afterEach, describe, expect, test } from "bun:test";
import { fetchAgentListings, setListingStatus, UnauthorizedError } from "@/lib/agent/api";
import { cleanToken, clearToken, readToken, saveToken, TOKEN_KEY } from "@/lib/agent/token";
import type { AgentListing } from "@/lib/agent/types";
import { countListings, formatTime, listingFacts, listingFormHref } from "@/lib/agent/workspace";

const listing = (over: Partial<AgentListing> = {}): AgentListing => ({
  id: "a1",
  deal: "sale",
  name: "示例大廈",
  district: "九龍",
  kind: "唐樓",
  price: 230,
  sqft: 332,
  beds: 1,
  baths: 1,
  tags: [],
  belowMarket: 0,
  floor: "低層",
  address: "示例街 1 號",
  summary: "",
  updated: "2026-09-21",
  hue: 20,
  area: null,
  schoolNet: null,
  sample: true,
  status: "published",
  title: "示例標題",
  createdAt: Date.UTC(2026, 7, 14, 8, 32),
  ...over,
});

const values = (l: AgentListing) => {
  const facts = listingFacts(l);
  return Object.fromEntries([...facts.property, ...facts.listing].flat().map((f) => [f.label, f.value]));
};

describe("agent listing mapping", () => {
  test("counts what is on show by deal, and what is hidden", () => {
    const counts = countListings([
      listing(),
      listing({ id: "a2", deal: "rent" }),
      listing({ id: "a3", deal: "rent" }),
      listing({ id: "a4", status: "hidden" }),
    ]);
    expect(counts).toEqual({ published: 3, rent: 2, sale: 1, hidden: 1 });
    expect(countListings([])).toEqual({ published: 0, rent: 0, sale: 0, hidden: 0 });
  });

  test("maps a sale", () => {
    expect(values(listing())).toMatchObject({
      "售價(萬)": "$230萬",
      放盤類型: "放售",
      "實用面積(呎)": "332",
      "呎價(實用)": "@$6,927.71",
      樓市片區: "九龍",
      顯示狀態: "顯示",
      刊登時間: "2026-08-14 16:32",
      更新日期: "2026-09-21",
    });
  });

  test("maps a hidden rental", () => {
    const rent = values(listing({ deal: "rent", price: 14800, sqft: 500, status: "hidden", area: "大角咀", tags: ["近地鐵站", "名校網"] }));
    expect(rent).toMatchObject({
      月租: "$14,800",
      放盤類型: "放租",
      "呎價(實用)": "@$29.6",
      樓市片區: "大角咀",
      樓盤標籤: "近地鐵站、名校網",
      顯示狀態: "隱藏",
    });
  });

  test("shows - for facts the data does not have", () => {
    const facts = values(listing({ price: 0, sqft: 0, createdAt: 0, updated: "" }));
    for (const label of ["售價(萬)", "實用面積(呎)", "呎價(實用)", "刊登時間", "更新日期", "瀏覽人次", "參考排名(預設)", "付款狀態"]) {
      expect(facts[label]).toBe("-");
    }
    expect(formatTime(Number.NaN)).toBe("-");
    expect(formatTime(1e20)).toBe("-");
  });

  test("links to the listing form, escaping the id", () => {
    expect(listingFormHref()).toBe("/agent/new");
    expect(listingFormHref("a&b #1")).toBe("/agent/new?id=a%26b%20%231");
  });
});

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("agent token", () => {
  test("is saved, read and cleared under the shared key", () => {
    const store = memoryStore();
    expect(readToken(store)).toBeNull();
    saveToken("secret-1", store);
    expect(TOKEN_KEY).toBe("onesay.agentToken");
    expect(store.data.get("onesay.agentToken")).toBe("secret-1");
    expect(readToken(store)).toBe("secret-1");
    clearToken(store);
    expect(readToken(store)).toBeNull();
  });

  test("rejects input that cannot go in a header", () => {
    expect(cleanToken("  abc-123  ")).toBe("abc-123");
    for (const bad of ["", "   ", "a b", "a\nb", "密碼"]) expect(cleanToken(bad)).toBeNull();
  });

  test("survives storage that is blocked or missing", () => {
    const fail = () => {
      throw new Error("blocked");
    };
    const blocked = { getItem: fail, setItem: fail, removeItem: fail };
    for (const store of [blocked, null]) {
      expect(readToken(store)).toBeNull();
      expect(() => saveToken("x", store)).not.toThrow();
      expect(() => clearToken(store)).not.toThrow();
    }
  });
});

describe("agent API calls", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const stub = (response: Response) => {
    const calls: { url: string; init: RequestInit }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return response;
    }) as unknown as typeof fetch;
    return calls;
  };

  test("sends the token as a Bearer header, never in the URL", async () => {
    const calls = stub(Response.json({ listings: [listing()] }));
    expect(await fetchAgentListings("secret-1")).toHaveLength(1);
    expect(calls[0].url).toBe("/api/agent/listings");
    expect(new Headers(calls[0].init.headers).get("authorization")).toBe("Bearer secret-1");
  });

  test("patches one listing's status", async () => {
    const calls = stub(new Response(null, { status: 204 }));
    await setListingStatus("secret-1", "a/1", "hidden");
    expect(calls[0].url).toBe("/api/agent/listings/a%2F1");
    expect(calls[0].init.method).toBe("PATCH");
    expect(calls[0].init.body).toBe('{"status":"hidden"}');
    expect(new Headers(calls[0].init.headers).get("authorization")).toBe("Bearer secret-1");
  });

  test("tells a refused token apart from other failures", async () => {
    stub(new Response(null, { status: 401 }));
    await expect(fetchAgentListings("x")).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(setListingStatus("x", "a1", "hidden")).rejects.toBeInstanceOf(UnauthorizedError);

    stub(new Response(null, { status: 500 }));
    const error = await fetchAgentListings("x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UnauthorizedError);

    stub(Response.json({ nope: true }));
    await expect(fetchAgentListings("x")).rejects.toThrow("unexpected response");
  });
});
