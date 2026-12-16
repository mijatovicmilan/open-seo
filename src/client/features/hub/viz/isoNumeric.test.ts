import { describe, expect, it } from "vitest";
import topology from "world-atlas/countries-110m.json";
import { alpha2OfShape } from "./isoNumeric";

// Every country shape on the map must find its row in the hub's data,
// which is keyed by alpha-2.
describe("alpha2OfShape", () => {
  it("maps every shape with a code, and Kosovo by name", () => {
    const shapes = topology.objects.countries.geometries;
    const unmapped = shapes
      .filter(
        (shape) => alpha2OfShape(shape.id, shape.properties.name) === null,
      )
      .map((shape) => shape.properties.name);
    // Disputed areas without a code of their own stay grey.
    expect(unmapped).toEqual(["N. Cyprus", "Somaliland"]);
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const byName = new Map(
      shapes.map((shape) => [
        shape.properties.name,
        alpha2OfShape(shape.id, shape.properties.name),
      ]),
    );
    expect(byName.get("Serbia")).toBe("RS");
    expect(byName.get("Kosovo")).toBe("XK");
    expect(byName.get("United Kingdom")).toBe("GB");
    for (const code of byName.values()) {
      if (code) expect(names.of(code)).not.toBe(code);
    }
  });
});
