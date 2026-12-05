import { datasetDefinitionSchema, type DatasetDefinition } from "./datasets.schema";

// The city withholds 14 days, and publication can lag further behind.
const recent = "violation_date >= (to_floating_timestamp(get_utc_date(), 'America/Chicago') - 'P90D'::interval)";

const definition: DatasetDefinition = {
  backend: "socrata",
  id: "chicago-speed-camera-violations",
  resourceId: "hhkd-xvj4",
  domain: "data.cityofchicago.org",
  name: "Chicago Speed Camera Violations",
  description:
    "Daily violation counts from Chicago's Automated Speed Enforcement Program cameras in Children's Safety Zones. Each row is one camera-day count, not an individual violation record. The city withholds the most recent 14 days; publication can lag further behind.",
  geo: { mode: "native", field: "location" },
  mapColor: "#e07a1f",
  categoryField: "address",
  fields: [
    { name: "address", type: "text", description: "Street address of the camera", facetable: true },
    { name: "camera_id", type: "text", description: "Unique identifier for the camera" },
    { name: "violation_date", type: "floating_timestamp", description: "Date the violations were recorded" },
    { name: "violations", type: "number", description: "Count of violations recorded at this camera on this date" },
    { name: "latitude", type: "number", description: "Latitude of the camera" },
    { name: "longitude", type: "number", description: "Longitude of the camera" },
    { name: "location", type: "point", description: "Point geometry of the camera, used for map rendering" },
  ],
  exemplars: [
    {
      question: "Speed camera counts at 10318 S Indianapolis in the past 90 days",
      soql: {
        where: `${recent} AND address = '10318 S INDIANAPOLIS'`,
        order: "violation_date DESC",
        limit: 25,
      },
    },
    {
      question: "Latest available speed camera counts in Chicago from the past 90 days",
      soql: {
        where: recent,
        order: "violation_date DESC",
        limit: 25,
      },
    },
    {
      question: "Speed camera counts in the Chicago Loop in the past 90 days",
      soql: {
        where: `${recent} AND within_box(location, 41.8883, -87.6425, 41.8675, -87.6125)`,
        order: "violation_date DESC",
        limit: 25,
      },
    },
    {
      question: "Chicago speed cameras with at least 50 violations in one day in the past 90 days",
      soql: {
        where: `${recent} AND violations >= 50`,
        order: "violation_date DESC",
        limit: 25,
      },
    },
    {
      question: "Speed camera counts at 200 and 385 S Michigan Avenue in the past 90 days",
      soql: {
        where: `${recent} AND address IN ('200 S Michigan Ave', '385 S MICHIGAN AVE')`,
        order: "violation_date DESC",
        limit: 25,
      },
    },
    {
      question: "Map recent Chicago speed camera reports with at least one violation and show the camera address",
      soql: {
        select: "camera_id, address, violation_date, violations",
        where: `${recent} AND violations > 0`,
        order: "violation_date DESC",
        limit: 25,
      },
    },
  ],
};

export default datasetDefinitionSchema.parse(definition);
