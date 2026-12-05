import { SOCRATA_DOMAIN } from "../constants";
import { datasetDefinitionSchema, type DatasetDefinition } from "./datasets.schema";

const definition: DatasetDefinition = {
  backend: "socrata",
  id: "nyc-tree-census",
  resourceId: "uvpi-gqnh",
  domain: SOCRATA_DOMAIN,
  name: "2015 Street Tree Census",
  description:
    "A historical snapshot of NYC street trees surveyed from May 2015 to October 2016, including species, health, and location. Does not reflect changes after the census.",
  geo: { mode: "latlon", latField: "latitude", lonField: "longitude" },
  mapColor: "#0b5d3b",
  categoryField: "spc_common",
  fields: [
    { name: "tree_id", type: "number", description: "Unique identifier for the tree" },
    { name: "status", type: "text", description: "Tree status: 'Alive', 'Dead', or 'Stump'", facetable: true },
    { name: "health", type: "text", description: "Health rating for living trees: 'Good', 'Fair', or 'Poor'", facetable: true },
    { name: "spc_common", type: "text", description: "Common species name, e.g. 'red maple', 'honeylocust', 'London planetree'", facetable: true },
    { name: "spc_latin", type: "text", description: "Latin species name" },
    { name: "boroname", type: "text", description: "Borough name, one of: Manhattan, Bronx, Brooklyn, Queens, Staten Island", facetable: true },
    { name: "zip_city", type: "text", description: "Postal city/neighborhood name" },
    { name: "zipcode", type: "number", description: "ZIP code of the tree location" },
    { name: "address", type: "text", description: "Nearest street address" },
    { name: "tree_dbh", type: "number", description: "Trunk diameter in inches, measured at breast height" },
    { name: "latitude", type: "number", description: "Latitude of the tree location" },
    { name: "longitude", type: "number", description: "Longitude of the tree location" },
  ],
  exemplars: [
    {
      question: "Show me a sample of trees in Brooklyn",
      soql: {
        where: "boroname = 'Brooklyn'",
        limit: 25,
      },
    },
    {
      question: "Dead trees in the Bronx",
      soql: {
        where: "status = 'Dead' AND boroname = 'Bronx'",
        limit: 100,
      },
    },
    {
      question: "Healthy London planetrees in Manhattan",
      soql: {
        where: "spc_common = 'London planetree' AND health = 'Good' AND boroname = 'Manhattan'",
        limit: 100,
      },
    },
    {
      question: "Trees with poor health citywide in NYC",
      soql: {
        where: "status = 'Alive' AND health = 'Poor'",
        limit: 100,
      },
    },
    {
      question: "Dead trees near Central Park in NYC",
      soql: {
        where:
          "status = 'Dead' AND latitude between 40.7644 and 40.8014 AND longitude between -73.9819 and -73.9490",
        limit: 100,
      },
    },
    {
      question: "Dead trees in Queens with trunks at least 20 inches in diameter",
      soql: {
        where: "status = 'Dead' AND boroname = 'Queens' AND tree_dbh >= 20",
        limit: 25,
      },
    },
  ],
};

export default datasetDefinitionSchema.parse(definition);
