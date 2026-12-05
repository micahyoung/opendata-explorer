import { datasetDefinitionSchema, type DatasetDefinition } from "./datasets.schema";

const definition: DatasetDefinition = {
  backend: "arcgis",
  id: "denver-public-schools",
  featureServerUrl: "https://services1.arcgis.com/Ua5sjt3LWTPigjyD/arcgis/rest/services/School_Characteristics_Current/FeatureServer/1",
  baseWhere: "LEAID = '0803360'",
  name: "Denver Public Schools",
  description:
    "District-run and charter schools in Denver Public Schools (Denver County 1) from the latest published NCES Common Core of Data.",
  mapColor: "#c98a1f",
  categoryField: "SCHOOL_LEVEL",
  fields: [
    { name: "SCH_NAME", type: "esriFieldTypeString", description: "Name of the school" },
    { name: "CHARTER_TEXT", type: "esriFieldTypeString", description: "Charter designation: 'Yes' or 'No'", facetable: true },
    { name: "SCHOOL_LEVEL", type: "esriFieldTypeString", description: "School level, e.g. 'Elementary', 'Middle', 'High'", facetable: true },
    { name: "GSLO", type: "esriFieldTypeString", description: "Lowest grade served, e.g. '09'" },
    { name: "GSHI", type: "esriFieldTypeString", description: "Highest grade served, e.g. '12'" },
    { name: "LSTREET1", type: "esriFieldTypeString", description: "Street address of the school" },
    { name: "LZIP", type: "esriFieldTypeString", description: "ZIP code of the school" },
  ],
  exemplars: [
    {
      question: "High schools in Denver",
      query: { where: "SCHOOL_LEVEL = 'High'" },
    },
    {
      question: "Charter schools in Denver",
      query: { where: "CHARTER_TEXT = 'Yes'" },
    },
    {
      question: "District-run middle schools in Denver",
      query: { where: "CHARTER_TEXT = 'No' AND SCHOOL_LEVEL = 'Middle'" },
    },
    {
      question: "Denver public schools with a grade span of 9–12",
      query: { where: "GSLO = '09' AND GSHI = '12'" },
    },
    {
      question: "Denver public schools near downtown",
      query: {
        where: "1=1",
        minLat: 39.744,
        maxLat: 39.754,
        minLon: -104.995,
        maxLon: -104.985,
      },
    },
  ],
};

export default datasetDefinitionSchema.parse(definition);
