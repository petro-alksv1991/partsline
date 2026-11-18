import { afterEach, describe, expect, it, vi } from "vitest"

const store = vi.hoisted(() => ({
  readStoredDetails: vi.fn(),
  storeDetails: vi.fn(),
}))

vi.mock("../lib/tecdoc-vehicle-store", () => store)

import { getVehicleDetails } from "../lib/tecdoc"

function linkageTargetResponse() {
  return new Response(
    JSON.stringify({ linkageTargets: [{ mfrName: "PEUGEOT", vehicleModelSeriesName: "2008 II" }] }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("getVehicleDetails", () => {
  it("retries the DB write when the previous write failed", async () => {
    const fetchMock = vi.fn(async () => linkageTargetResponse())
    vi.stubGlobal("fetch", fetchMock)
    store.readStoredDetails.mockResolvedValue(undefined)
    store.storeDetails
      .mockRejectedValueOnce(new Error("table missing"))
      .mockResolvedValueOnce(undefined)

    const first = await getVehicleDetails(910001)
    const second = await getVehicleDetails(910001)

    expect(first?.mfrName).toBe("PEUGEOT")
    expect(second?.mfrName).toBe("PEUGEOT")
    expect(store.storeDetails).toHaveBeenCalledTimes(2)
  })

  it("reads the DB on the next call once the write succeeded", async () => {
    const fetchMock = vi.fn(async () => linkageTargetResponse())
    vi.stubGlobal("fetch", fetchMock)
    store.readStoredDetails
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ mfrName: "PEUGEOT", vehicleModelSeriesName: "2008 II" })
    store.storeDetails.mockResolvedValue(undefined)

    const first = await getVehicleDetails(910002)
    const second = await getVehicleDetails(910002)

    expect(first?.mfrName).toBe("PEUGEOT")
    expect(second?.vehicleModelSeriesName).toBe("2008 II")
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(store.storeDetails).toHaveBeenCalledTimes(1)
  })
})
