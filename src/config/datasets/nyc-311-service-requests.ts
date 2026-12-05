import { SOCRATA_DOMAIN } from "../constants";
import { datasetDefinitionSchema, type DatasetDefinition } from "./datasets.schema";

// NYC stores created_date as local wall time, not as a UTC timestamp.
const localNow = "to_floating_timestamp(get_utc_date(), 'America/New_York')";
const recent = (days: number) => `created_date >= ${localNow} - 'P${days}D'::interval`;

const definition: DatasetDefinition = {
  backend: "socrata",
  id: "nyc-311-service-requests",
  resourceId: "erm2-nwe9",
  domain: SOCRATA_DOMAIN,
  name: "NYC 311 Service Requests",
  description:
    "NYC 311 service requests from 2020 to present. Complaints and requests made by residents to city agencies, including type, location, and status.",
  geo: { mode: "native", field: "location" },
  mapColor: "#d65a1f",
  categoryField: "complaint_type",
  fields: [
    { name: "unique_key", type: "text", description: "Unique identifier for the request" },
    { name: "created_date", type: "floating_timestamp", description: "Date/time the request was created" },
    { name: "closed_date", type: "floating_timestamp", description: "Date/time the request was closed" },
    { name: "agency", type: "text", description: "Acronym of the responding city agency, e.g. NYPD, DOT, DSNY", facetable: true },
    { name: "complaint_type", type: "text", description: "High-level complaint category, e.g. 'Noise - Residential', 'Illegal Parking', 'Street Condition'", facetable: true },
    { name: "descriptor", type: "text", description: "More specific description of the complaint type" },
    { name: "status", type: "text", description: "Status of the request, e.g. 'Open', 'Closed', 'In Progress'", facetable: true },
    { name: "borough", type: "text", description: "Borough, one of: MANHATTAN, BRONX, BROOKLYN, QUEENS, STATEN ISLAND", facetable: true },
    { name: "incident_zip", type: "text", description: "Incident location ZIP code" },
    { name: "city", type: "text", description: "City name of the incident location" },
    { name: "latitude", type: "number", description: "Latitude of the incident location" },
    { name: "longitude", type: "number", description: "Longitude of the incident location" },
    { name: "location", type: "point", description: "Point geometry of the incident location, used for map rendering" },
  ],
  exemplars: [
    {
      question: "Show me noise complaints in Queens this month",
      soql: {
        where: `created_date >= date_trunc_ym(${localNow}) AND complaint_type LIKE 'Noise%' AND borough = 'QUEENS'`,
        order: "created_date DESC",
        limit: 100,
      },
    },
    {
      question: "Show me open 311 requests filed in NYC in the past week",
      soql: {
        where: `${recent(7)} AND status = 'Open'`,
        order: "created_date DESC",
        limit: 100,
      },
    },
    {
      question: "Illegal parking complaints in Brooklyn in the past week",
      soql: {
        where: `${recent(7)} AND complaint_type = 'Illegal Parking' AND borough = 'BROOKLYN'`,
        order: "created_date DESC",
        limit: 100,
      },
    },
    {
      question: "Rat sightings reported in the Bronx in the past week",
      soql: {
        where: `${recent(7)} AND complaint_type = 'Rodent' AND borough = 'BRONX' AND descriptor = 'Rat Sighting'`,
        order: "created_date DESC",
        limit: 100,
      },
    },
    {
      question: "Noise complaints near Times Square in NYC in the past week",
      soql: {
        where: `${recent(7)} AND complaint_type LIKE 'Noise%' AND incident_zip IN ('10018', '10019', '10036') AND within_circle(location, 40.7580, -73.9855, 800)`,
        order: "created_date DESC",
        limit: 100,
      },
    },
    {
      question: "Show recent NYC noise complaints and their responding agencies",
      soql: {
        select: "unique_key, created_date, complaint_type, agency",
        where: `${recent(7)} AND complaint_type LIKE 'Noise%'`,
        order: "created_date DESC",
        limit: 100,
      },
    },
    {
      question: "Street pothole complaints in Queens in the past 30 days",
      soql: {
        where: `${recent(30)} AND borough = 'QUEENS' AND complaint_type = 'Street Condition' AND descriptor = 'Pothole'`,
        order: "created_date DESC",
        limit: 100,
      },
    },
  ],
};

export default datasetDefinitionSchema.parse(definition);
