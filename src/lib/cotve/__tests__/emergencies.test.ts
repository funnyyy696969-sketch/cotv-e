import { describe, expect, it } from "vitest";
import { parseEmergencyDataset } from "../emergencies";

describe("parseEmergencyDataset", () => {
  it("parses CSV with a lat/lng header", () => {
    const csv = "name,lat,lng\nMG Road,12.9756,77.6068\nIndiranagar,12.9719,77.6412\n";
    const res = parseEmergencyDataset(csv);
    expect(res.error).toBeUndefined();
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0]).toEqual({ label: "MG Road", lat: 12.9756, lng: 77.6068 });
  });

  it("parses a JSON array and skips rows without usable coordinates", () => {
    const json = JSON.stringify([
      { name: "A", lat: 12.9, lng: 77.6 },
      { name: "B", lat: null, lng: 77.6 },
      { name: "C", latitude: 12.8, longitude: 77.5 },
    ]);
    const res = parseEmergencyDataset(json);
    expect(res.rows.map((r) => r.label)).toEqual(["A", "C"]);
    expect(res.skipped).toBe(1);
  });

  it("rejects CSVs without coordinate columns", () => {
    const res = parseEmergencyDataset("name,count\nA,1\n");
    expect(res.rows).toHaveLength(0);
    expect(res.error).toContain("lat");
  });
});
