import { datasetDefinitionSchema, type DatasetDefinition } from "./datasets.schema";

// The city withholds the most recent 14 days, so a current-month filter can be empty.
const recent = "violation_date >= (to_floating_timestamp(get_utc_date(), 'America/Chicago') - 'P30D'::interval)";

const definition: DatasetDefinition = {
  backend: "socrata",
  id: "chicago-red-light-camera-violations",
  resourceId: "spqx-js37",
  domain: "data.cityofchicago.org",
  name: "Chicago Red Light Camera Violations",
  description:
    "Daily violation counts from Chicago's Red Light Camera Program cameras at signalized intersections. Each row is one camera-day count, not an individual violation record. The city withholds the most recent 14 days.",
  geo: { mode: "native", field: "location" },
  mapColor: "#8c1f28",
  categoryField: "intersection",
  fields: [
    { name: "intersection", type: "text", description: "Intersection where the camera is located, e.g. 'ASHLAND AND IRVING PARK'", facetable: true },
    { name: "camera_id", type: "text", description: "Unique identifier for the camera" },
    { name: "address", type: "text", description: "Street address of the camera" },
    { name: "violation_date", type: "floating_timestamp", description: "Date the violations were recorded" },
    { name: "violations", type: "number", description: "Count of violations recorded at this camera on this date" },
    { name: "latitude", type: "number", description: "Latitude of the camera" },
    { name: "longitude", type: "number", description: "Longitude of the camera" },
    { name: "location", type: "point", description: "Point geometry of the camera, used for map rendering" },
  ],
  exemplars: [
    {
      question: "Red light camera counts at Ashland and Irving Park in the past 30 days",
      soql: {
        where: `${recent} AND intersection = 'ASHLAND AND IRVING PARK'`,
        order: "violation_date DESC",
        limit: 50,
      },
    },
    {
      question: "Latest available red light camera counts in Chicago from the past 30 days",
      soql: {
        where: recent,
        order: "violation_date DESC",
        limit: 50,
      },
    },
    {
      question: "Red light camera counts in the Chicago Loop in the past 30 days",
      soql: {
        where: `${recent} AND within_box(location, 41.8883, -87.6425, 41.8675, -87.6125)`,
        order: "violation_date DESC",
        limit: 50,
      },
    },
    {
      question: "Chicago cameras with at least 20 red light violations in one day in the past 30 days",
      soql: {
        where: `${recent} AND violations >= 20`,
        order: "violation_date DESC",
        limit: 50,
      },
    },
    {
      question: "Red light camera counts on Irving Park Road in the past 30 days",
      soql: {
        where: `${recent} AND intersection LIKE '%IRVING PARK%'`,
        order: "violation_date DESC",
        limit: 50,
      },
    },
    {
      question: "Map recent Chicago red light camera reports with at least one violation and show the intersection",
      soql: {
        select: "camera_id, intersection, violation_date, violations",
        where: `${recent} AND violations > 0`,
        order: "violation_date DESC",
        limit: 50,
      },
    },
  ],
};

export default datasetDefinitionSchema.parse(definition);
